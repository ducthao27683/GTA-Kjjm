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

interface FlowerAssetPool {
  petalTex: THREE.CanvasTexture;
  mossSkirtTex: THREE.CanvasTexture;
  corollaGeo: THREE.BufferGeometry;
  stamenGeo: THREE.SphereGeometry;
  budGeo: THREE.ConeGeometry;
  stemGeo: THREE.CylinderGeometry;
  leafGeo: THREE.PlaneGeometry;
  lobeGeo: THREE.IcosahedronGeometry;
  mossSkirtGeo: THREE.PlaneGeometry;
  stamenGoldMat: THREE.MeshStandardMaterial;
  stamenAmberMat: THREE.MeshStandardMaterial;
  stemMat: THREE.MeshStandardMaterial;
  mossSkirtMat: THREE.MeshStandardMaterial;
  petalMatCache: Map<number, THREE.MeshStandardMaterial>;
}

let flowerPool: FlowerAssetPool | null = null;

function getFlowerAssetPool(): FlowerAssetPool {
  if (flowerPool) return flowerPool;

  // Radial-blended botanical petal texture: shaded throat -> luminous veined mid-petal -> soft organic tip
  const pc = document.createElement('canvas');
  pc.width = 128;
  pc.height = 128;
  const pctx = pc.getContext('2d')!;
  const rg = pctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  rg.addColorStop(0.0, '#b09a90');
  rg.addColorStop(0.24, '#e6ded9');
  rg.addColorStop(0.68, '#ffffff');
  rg.addColorStop(1.0, '#f3ece8');
  pctx.fillStyle = rg;
  pctx.fillRect(0, 0, 128, 128);
  // Subtle radiating botanical petal veins
  pctx.strokeStyle = 'rgba(150, 128, 120, 0.22)';
  pctx.lineWidth = 1.1;
  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * Math.PI * 2;
    pctx.beginPath();
    pctx.moveTo(64 + Math.cos(ang) * 8, 64 + Math.sin(ang) * 8);
    pctx.quadraticCurveTo(
      64 + Math.cos(ang + 0.08) * 34,
      64 + Math.sin(ang + 0.08) * 34,
      64 + Math.cos(ang) * 60,
      64 + Math.sin(ang) * 60,
    );
    pctx.stroke();
  }
  const petalTex = new THREE.CanvasTexture(pc);
  petalTex.colorSpace = THREE.SRGBColorSpace;

  // Soft radial humus-moss blend decal texture so bush bases dissolve organically into planter soil
  const mc = document.createElement('canvas');
  mc.width = 128;
  mc.height = 128;
  const mctx = mc.getContext('2d')!;
  const mg = mctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  mg.addColorStop(0.0, 'rgba(42, 58, 24, 0.92)');
  mg.addColorStop(0.55, 'rgba(50, 44, 24, 0.65)');
  mg.addColorStop(1.0, 'rgba(48, 34, 22, 0.0)');
  mctx.fillStyle = mg;
  mctx.fillRect(0, 0, 128, 128);
  const mossSkirtTex = new THREE.CanvasTexture(mc);
  mossSkirtTex.colorSpace = THREE.SRGBColorSpace;

  // Build single-draw-call 9-petal 3D cupped blossom corolla (5 outer cupped petals + 4 inner upright petals)
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const addPetalRing = (count: number, len: number, wid: number, liftMid: number, liftTip: number, phase: number, yOff: number) => {
    for (let p = 0; p < count; p++) {
      const a = phase + (p / count) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const px = -sa;
      const pz = ca;
      const baseIdx = positions.length / 3;
      // 6 vertices per cupped diamond-oval petal: base, left-mid, right-mid, center-mid, left-upper, tip
      const localPts: [number, number, number, number][] = [
        [0.004, yOff, 0, 0.04],
        [len * 0.46, yOff + liftMid, -wid * 0.5, 0.48],
        [len * 0.46, yOff + liftMid, wid * 0.5, 0.48],
        [len * 0.52, yOff + liftMid * 0.72, 0, 0.5],
        [len * 0.82, yOff + liftTip * 0.88, -wid * 0.3, 0.82],
        [len * 0.82, yOff + liftTip * 0.88, wid * 0.3, 0.82],
        [len, yOff + liftTip, 0, 0.98],
      ];
      for (const [rDist, py, lat, uvR] of localPts) {
        const wx = ca * rDist + px * lat;
        const wz = sa * rDist + pz * lat;
        positions.push(wx, py, wz);
        uvs.push(0.5 + (wx / (len * 1.05)) * 0.48 * (uvR / Math.max(0.05, uvR)), 0.5 + (wz / (len * 1.05)) * 0.48);
      }
      indices.push(
        baseIdx + 0, baseIdx + 1, baseIdx + 3,
        baseIdx + 0, baseIdx + 3, baseIdx + 2,
        baseIdx + 1, baseIdx + 4, baseIdx + 3,
        baseIdx + 3, baseIdx + 4, baseIdx + 6,
        baseIdx + 3, baseIdx + 6, baseIdx + 5,
        baseIdx + 2, baseIdx + 3, baseIdx + 5,
      );
    }
  };
  addPetalRing(5, 0.052, 0.042, 0.011, 0.019, 0, 0);
  addPetalRing(4, 0.036, 0.031, 0.015, 0.026, 0.38, 0.004);

  const corollaGeo = new THREE.BufferGeometry();
  corollaGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  corollaGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  corollaGeo.setIndex(indices);
  corollaGeo.computeVertexNormals();

  // Curved 3D lanceolate botanical leaf blade geometry (arched outward naturally)
  const leafGeo = new THREE.PlaneGeometry(0.14, 0.24, 2, 4);
  const lPos = leafGeo.attributes.position;
  for (let i = 0; i < lPos.count; i++) {
    const lx = lPos.getX(i);
    const ly = lPos.getY(i); // -0.12 .. +0.12
    const t = (ly + 0.12) / 0.24; // 0 at stem -> 1 at tip
    const taper = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const archZ = Math.sin(t * Math.PI) * 0.032 - t * t * 0.028 + Math.abs(lx) * 0.18;
    lPos.setXYZ(i, lx * (0.25 + taper * 0.95), t * 0.24, archZ);
  }
  leafGeo.computeVertexNormals();

  flowerPool = {
    petalTex,
    mossSkirtTex,
    corollaGeo,
    stamenGeo: new THREE.SphereGeometry(0.012, 7, 5),
    budGeo: new THREE.ConeGeometry(0.015, 0.04, 6),
    stemGeo: new THREE.CylinderGeometry(0.0045, 0.007, 0.22, 5),
    leafGeo,
    lobeGeo: new THREE.IcosahedronGeometry(1, 1),
    mossSkirtGeo: new THREE.PlaneGeometry(0.66, 0.66),
    stamenGoldMat: new THREE.MeshStandardMaterial({
      color: 0xf6be3b,
      emissive: 0x4a2c04,
      emissiveIntensity: 0.14,
      roughness: 0.55,
    }),
    stamenAmberMat: new THREE.MeshStandardMaterial({
      color: 0xd97b1e,
      roughness: 0.62,
    }),
    stemMat: new THREE.MeshStandardMaterial({
      color: 0x36591e,
      roughness: 0.82,
    }),
    mossSkirtMat: new THREE.MeshStandardMaterial({
      map: mossSkirtTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    petalMatCache: new Map(),
  };
  return flowerPool;
}

function getPetalMaterial(pool: FlowerAssetPool, hex: number): THREE.MeshStandardMaterial {
  let mat = pool.petalMatCache.get(hex);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      map: pool.petalTex,
      color: hex,
      roughness: 0.54,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.22,
    });
    pool.petalMatCache.set(hex, mat);
  }
  return mat;
}

/**
 * Richly blended, multi-layered botanical flowering bush for House 04's planters:
 * - Organic soil-moss blend skirt on soil bed
 * - Multi-tone sculpted foliage mounds + 16 arched 3D botanical leaf blades + woody-green stems
 * - 24 cupped 9-petal 3D blossoms in 3 harmonious shaded tones with golden pollen stamens + 7 unopened buds!
 */
function createFlowerCluster(
  x: number,
  y: number,
  z: number,
  scale: number,
  flowerColor: number | null,
  mats: MaterialLibrary,
): THREE.Group {
  const pool = getFlowerAssetPool();
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const seed = Math.abs(Math.round(x * 137 + z * 251));
  g.rotation.y = ((seed % 36) / 36) * Math.PI * 2;

  // 1. Soft moss-humus skirt blending bush seamlessly into the dark planter soil
  const skirt = new THREE.Mesh(pool.mossSkirtGeo, pool.mossSkirtMat);
  skirt.rotation.x = -Math.PI / 2;
  skirt.position.y = 0.018;
  skirt.scale.setScalar(scale);
  g.add(skirt);

  // 2. Multi-tone organic foliage cushions (varied heights, flattening & botanical shading)
  const lobes: [number, number, number, number, number][] = [
    [0, 0.2, 0, 0.24, 0],
    [-0.14, 0.16, 0.11, 0.175, 1],
    [0.15, 0.15, -0.1, 0.18, 0],
    [0.11, 0.17, 0.13, 0.165, 1],
    [-0.13, 0.16, -0.11, 0.165, 0],
    [0.06, 0.27, 0.05, 0.155, 1],
    [-0.08, 0.26, -0.04, 0.15, 0],
    [0.0, 0.12, 0.18, 0.135, 1],
    [0.02, 0.12, -0.17, 0.135, 0],
  ];
  lobes.forEach(([ox, oy, oz, rad, matIdx], idx) => {
    const lobe = new THREE.Mesh(
      pool.lobeGeo,
      matIdx === 0 ? mats.foliageDeep : mats.foliageBright,
    );
    lobe.position.set(ox * scale, oy * scale, oz * scale);
    lobe.rotation.set((idx * 0.7) % 1.2, idx * 1.1, (idx * 0.5) % 0.9);
    lobe.scale.set(rad * 1.08 * scale, rad * 0.8 * scale, rad * 1.05 * scale);
    lobe.castShadow = true;
    lobe.receiveShadow = true;
    g.add(lobe);
  });

  // 3. Radiating arched 3D botanical leaf blades around base & mid-canopy for crisp realism
  const leafCount = 16;
  for (let i = 0; i < leafCount; i++) {
    const tier = i < 10 ? 0 : 1;
    const ang = (i / (tier === 0 ? 10 : 6)) * Math.PI * 2 + tier * 0.45 + ((seed + i) % 5) * 0.08;
    const r = (tier === 0 ? 0.15 : 0.09) * scale;
    const leaf = new THREE.Mesh(
      pool.leafGeo,
      (i + seed) % 2 === 0 ? mats.leafBladeBright : mats.leafBladeDark,
    );
    leaf.position.set(Math.cos(ang) * r, (tier === 0 ? 0.07 : 0.18) * scale, Math.sin(ang) * r);
    leaf.rotation.order = 'YXZ';
    leaf.rotation.y = -ang + Math.PI / 2;
    leaf.rotation.x = tier === 0 ? 0.98 + (i % 3) * 0.1 : 0.62 + (i % 2) * 0.12;
    leaf.scale.setScalar((0.82 + (i % 4) * 0.11) * scale);
    g.add(leaf);
  }

  // 4. Slender branching green flower stems rising into the canopy
  for (let s = 0; s < 6; s++) {
    const sa = (s / 6) * Math.PI * 2 + 0.3;
    const stem = new THREE.Mesh(pool.stemGeo, pool.stemMat);
    stem.position.set(Math.cos(sa) * 0.08 * scale, 0.16 * scale, Math.sin(sa) * 0.08 * scale);
    stem.rotation.z = -Math.cos(sa) * 0.28;
    stem.rotation.x = Math.sin(sa) * 0.28;
    stem.scale.setScalar(scale);
    g.add(stem);
  }

  // 5. Dense multi-petal 3D blossoms in 3 blended color tones + golden stamens + unopened buds!
  const effectiveHex = flowerColor ?? 0xfcf8ee; // Even foliage shrubs carry delicate star-jasmine blossoms!
  const baseCol = new THREE.Color(effectiveHex);
  const lightCol = baseCol.clone().lerp(new THREE.Color(0xfff7ef), 0.38);
  const deepCol = baseCol.clone().offsetHSL(0.012, 0.08, -0.11);

  const petalMats = [
    getPetalMaterial(pool, baseCol.getHex()),
    getPetalMaterial(pool, lightCol.getHex()),
    getPetalMaterial(pool, deepCol.getHex()),
  ];

  const blossomCount = flowerColor === null ? 14 : 24;
  const goldenAngle = 2.39996323;
  const upAxis = new THREE.Vector3(0, 1, 0);
  const dirVec = new THREE.Vector3();

  for (let i = 0; i < blossomCount; i++) {
    const frac = (i + 0.5) / blossomCount;
    const theta = i * goldenAngle + (seed % 11) * 0.2;
    const radial = Math.sqrt(frac) * 0.255 * scale;
    const domeY = (0.335 - frac * 0.155 + ((i * 7) % 3) * 0.018) * scale;
    const bx = Math.cos(theta) * radial;
    const bz = Math.sin(theta) * radial;

    const flowerHead = new THREE.Group();
    flowerHead.position.set(bx, domeY, bz);

    // Tilt blossom naturally outward along the bush dome normal
    dirVec.set(bx * 1.15, 0.28 * scale, bz * 1.15).normalize();
    flowerHead.quaternion.setFromUnitVectors(upAxis, dirVec);
    flowerHead.rotateY(theta * 1.7);

    const bScale = (flowerColor === null ? 0.68 : 0.82 + ((i * 5 + seed) % 5) * 0.11) * scale;
    flowerHead.scale.setScalar(bScale);

    const corolla = new THREE.Mesh(pool.corollaGeo, petalMats[(i + seed) % 3]);
    const stamen = new THREE.Mesh(
      pool.stamenGeo,
      i % 3 === 0 ? pool.stamenAmberMat : pool.stamenGoldMat,
    );
    stamen.position.y = 0.01;
    stamen.scale.set(1.15, 0.72, 1.15);
    flowerHead.add(corolla, stamen);
    g.add(flowerHead);
  }

  // Unopened tapered flower buds around the upper & outer sprigs
  const budCount = flowerColor === null ? 4 : 7;
  for (let b = 0; b < budCount; b++) {
    const ba = (b / budCount) * Math.PI * 2 + 0.55;
    const br = (0.14 + (b % 3) * 0.055) * scale;
    const bud = new THREE.Mesh(pool.budGeo, petalMats[2]);
    bud.position.set(Math.cos(ba) * br, (0.31 - (b % 2) * 0.05) * scale, Math.sin(ba) * br);
    bud.rotation.z = -Math.cos(ba) * 0.42;
    bud.rotation.x = Math.sin(ba) * 0.42;
    bud.scale.setScalar(0.88 * scale);
    g.add(bud);
  }

  return g;
}

/** Warm bronze-black architectural up/down wall sconce */
function createWallSconce(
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
  const body = new THREE.Mesh(rBox(0.085, 0.22, 0.075, 0.012, 2), mats.matteBlackMetal);
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.014, 0.058), glowMat);
  topCap.position.y = 0.114;
  const botCap = topCap.clone();
  botCap.position.y = -0.114;
  s.add(body, topCap, botCap);
  s.traverse((o) => {
    o.userData.noCastShadow = true;
    o.castShadow = false;
  });
  return s;
}

function placePlant(
  parent: THREE.Object3D,
  mats: MaterialLibrary,
  x: number,
  z: number,
  scale: number,
  potStyle: 'ceramic' | 'terracotta' | 'wood',
  species: 'monstera' | 'palm' | 'ficus' | 'snake' | 'dracaena',
  y = 0,
): void {
  const p = createPottedPlant(mats, scale, potStyle, species);
  p.position.set(x, y, z);
  parent.add(p);
}

/**
 * HOUSE 04 — CHAMPAGNE COURTYARD VILLA
 * 1:1 Architectural & Interior Implementation of the user's House 04 floorplan:
 * - Compact footprint X: -5.8..+5.8 (11.6m), Z: -9.2..+9.2 (18.4m) + tiered white marble front steps & sidewalk apron only.
 * - Calacatta white-gold marble floors across Hallway, Living, Dining & Kitchen; dark espresso wood in both bedrooms.
 * - West wing: Champagne-beige L-sofa Living Room, Bedroom 2, full Wall-to-Wall Rain Shower Bathroom (rectangular live 3D mirror), Master Bedroom.
 * - East wing: 6-seat White Marble Dining, Marble Kitchen Island + 2 gold stools, full interactive Champagne Kitchen,
 *   3-panel black-framed Sliding Glass Doors opening into the Enclosed Sunlit Indoor Green Courtyard Garden
 *   with white stepping stones, perimeter flowering beds, and NE Slatted Wood Pergola Laundry Patio!
 */
export function buildHouse04Architecture(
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
  setActiveBaseboardAndWall(mats.walnutWood, mats.plasterWall, wallMat);

  // =========================================================================
  // 1. 4TH-FLOOR APARTMENT PLINTH & CORRIDOR THRESHOLD BOUNDS (Zero Outdoor Steps/Planters!)
  // =========================================================================
  const plinth = new THREE.Mesh(rBox(11.9, 0.24, 18.7, 0.02, 2), mats.stonePaver);
  plinth.position.set(0, -0.152, 0);
  plinth.receiveShadow = true;
  group.add(plinth);

  const glowLedMat = new THREE.MeshStandardMaterial({
    color: '#fff5e0',
    emissive: '#ffd285',
    emissiveIntensity: 1.85,
    roughness: 0.2,
  });

  // Tight Floor-4 corridor entrance alcove bounds
  colliders.push(
    { id: 'h4_bound_south', minX: -6.4, maxX: 6.4, minZ: 11.3, maxZ: 11.9, active: true },
    { id: 'h4_bound_west_front', minX: -6.4, maxX: -1.88, minZ: 9.25, maxZ: 11.5, active: true },
    { id: 'h4_bound_east_front', minX: 0.38, maxX: 6.4, minZ: 9.25, maxZ: 11.5, active: true },
  );

  const porchLight = new THREE.PointLight(0xffe1a8, 0, 7.5, 2);
  porchLight.position.set(-0.75, 2.75, 9.8);
  const deckLights = [porchLight];
  let deckLightsOn = true;

  // =========================================================================
  // 2. NON-OVERLAPPING FLOOR ZONES (Calacatta Marble + Dark Wood Bedrooms + Indoor Garden Lawn)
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
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
    m.receiveShadow = true;
    group.add(m);
  };

  // West Wing Bedrooms (Dark Espresso Wood Flooring)
  addFloor(-5.8, -9.2, 0.25, -4.2, mats.darkBedroomWood); // NW Master Bedroom
  addFloor(-5.8, -1.6, -1.75, 3.0, mats.darkBedroomWood); // Mid-West Bedroom 2
  // Mid-West-North Bathroom (Warm Travertine Stone)
  addFloor(-5.8, -4.2, -1.75, -1.6, mats.travertineTile);
  // SW Living Room, Widened Central Hallway & SE Dining/Kitchen (Vivid Calacatta White-Gold Patterned Marble!)
  addFloor(-5.8, 3.0, -1.75, 9.2, mats.calacattaGoldMarble); // Living Room
  addFloor(-1.75, -4.2, 0.25, 9.2, mats.calacattaGoldMarble); // Widened Straight Central Hallway (2.0m center-to-center!)
  addFloor(0.25, 1.8, 5.8, 9.2, mats.calacattaGoldMarble); // Open Dining & Kitchen

  // NE Open-Sky Courtyard Garden Lawn (100% lush matte emerald grass, elevated above plinth — zero glossy tile!)
  addFloor(0.25, -8.6, 5.8, 1.8, mats.courtyardLawnGrass, 0.003);
  // NE Slatted Pergola Laundry Patio Floor (Calacatta White-Gold Marble alcove under pergola only)
  addFloor(2.85, -8.55, 5.72, -5.25, mats.calacattaGoldMarble, 0.016);

  // Courtyard Earthy-Brown Painted Planter Beds (sơn màu nâu đất) with Dark Organic Mulch Soil
  const addPlanterBed = (x1: number, z1: number, x2: number, z2: number, h = 0.24) => {
    const w = x2 - x1;
    const d = z2 - z1;
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const curb = new THREE.Mesh(rBox(w, h, d, 0.015, 2), mats.earthyBrownPlanter);
    curb.position.set(cx, h / 2 + 0.002, cz);
    curb.castShadow = true;
    curb.receiveShadow = true;
    const coping = new THREE.Mesh(rBox(w + 0.04, 0.036, d + 0.04, 0.01, 2), mats.earthyBrownPlanter);
    coping.position.set(cx, h + 0.005, cz);
    coping.receiveShadow = true;
    const soil = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.15, w - 0.12), 0.032, Math.max(0.15, d - 0.12)),
      mats.planterSoil,
    );
    soil.position.set(cx, h + 0.014, cz);
    soil.receiveShadow = true;
    group.add(curb, coping, soil);
    colliders.push({
      id: `h4_gcurb_${x1.toFixed(1)}_${z1.toFixed(1)}`,
      minX: x1,
      maxX: x2,
      minZ: z1,
      maxZ: z2,
      active: true,
    });
  };
  addPlanterBed(0.35, -8.5, 2.72, -7.55, 0.26); // North Garden Planter
  addPlanterBed(0.35, -7.55, 1.16, -2.5, 0.22); // West Garden Planter
  addPlanterBed(4.74, -4.7, 5.7, 1.65, 0.24); // East Garden Planter
  addPlanterBed(0.38, 0.58, 1.16, 1.66, 0.22); // SW Courtyard Corner Planter

  // Clean Square Natural Cream-Ivory Stepping Stones sitting directly on green grass (ZERO black border!)
  const stepStones: [number, number][] = [
    [1.65, -2.6],
    [2.35, -2.6],
    [3.05, -2.6],
    [3.75, -2.6],
    [3.75, -3.4],
    [3.75, -4.2],
    [3.75, -4.95],
  ];
  stepStones.forEach(([sx, sz]) => {
    const stone = new THREE.Mesh(rBox(0.58, 0.034, 0.58, 0.01, 2), mats.gardenSteppingStone);
    stone.position.set(sx, 0.02, sz);
    stone.receiveShadow = true;
    group.add(stone);
  });

  // Subtle 3D instanced grass tufts across the open courtyard lawn for palpable botanical turf depth
  const tuftBladeGeo = new THREE.ConeGeometry(0.016, 0.055, 3);
  tuftBladeGeo.translate(0, 0.027, 0);
  const tuftMat = new THREE.MeshStandardMaterial({
    color: 0x4e8f26,
    roughness: 0.94,
    metalness: 0.0,
  });
  const tuftCoords: [number, number, number, number][] = [];
  for (let i = 0; i < 320; i++) {
    const tx = 1.24 + ((i * 73 + 19) % 340) / 100; // 1.24 .. 4.64
    const tz = -7.4 + ((i * 127 + 41) % 900) / 100; // -7.40 .. +1.60
    // Skip NE laundry marble patio
    if (tx > 2.75 && tz < -5.15) continue;
    // Skip square stepping stones so stones remain crisp & clean
    let onStone = false;
    for (const [sx, sz] of stepStones) {
      if (Math.abs(tx - sx) < 0.34 && Math.abs(tz - sz) < 0.34) {
        onStone = true;
        break;
      }
    }
    if (onStone) continue;
    tuftCoords.push([tx, tz, ((i * 47) % 628) / 100, 0.75 + (i % 5) * 0.14]);
  }
  if (tuftCoords.length > 0) {
    const grassTufts = new THREE.InstancedMesh(tuftBladeGeo, tuftMat, tuftCoords.length);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    tuftCoords.forEach(([tx, tz, rot, sc], idx) => {
      dummy.position.set(tx, 0.003, tz);
      dummy.rotation.set(((idx % 3) - 1) * 0.18, rot, (((idx + 1) % 3) - 1) * 0.18);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      grassTufts.setMatrixAt(idx, dummy.matrix);
      tint.setHSL(0.27 + (idx % 5) * 0.012, 0.58, 0.3 + (idx % 4) * 0.04);
      grassTufts.setColorAt(idx, tint);
    });
    grassTufts.instanceMatrix.needsUpdate = true;
    if (grassTufts.instanceColor) grassTufts.instanceColor.needsUpdate = true;
    grassTufts.computeBoundingSphere();
    grassTufts.receiveShadow = true;
    group.add(grassTufts);
  }

  // =========================================================================
  // 3. WALLS, WINDOWS, DOUBLE FRONT DOOR & 3-PANEL SLIDING GLASS COURTYARD DOORS
  // =========================================================================
  const W_EXT = 0.22;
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
    sillY: number;
    headY: number;
    mullions: number;
    curtain?: { id: string; label: string; interiorSide: 1 | -1; fullFloorDrop?: boolean };
  }) => {
    const { x1, z1, x2, z2, thickness, sillY, headY, mullions, curtain } = opts;
    if (sillY > 0.02) addSeg(x1, z1, x2, z2, thickness, 0, sillY, true);
    if (headY < WALL_H - 0.02) addSeg(x1, z1, x2, z2, thickness, headY, WALL_H, false);
    addWindow(
      group,
      x1,
      z1,
      x2,
      z2,
      sillY,
      headY,
      mats,
      mullions,
      curtain
        ? {
            id: curtain.id,
            label: curtain.label,
            interiorSide: curtain.interiorSide,
            fullFloorDrop: curtain.fullFloorDrop ?? true,
            audio,
            interactables,
            animated,
            registry: curtainRegistry,
          }
        : undefined,
    );
  };

  // --- SOUTH EXTERIOR WALL (Z = +9.2) ---
  addSeg(-5.8, 9.2, -4.6, 9.2, W_EXT);
  addWallWithWindow({
    x1: -4.6,
    z1: 9.2,
    x2: -2.4,
    z2: 9.2,
    thickness: W_EXT,
    sillY: 0.72,
    headY: 2.55,
    mullions: 2,
    curtain: { id: 'h4_win_living_s', label: 'rèm phòng khách', interiorSide: 1, fullFloorDrop: true },
  });
  addSeg(-2.4, 9.2, -1.65, 9.2, W_EXT);

  // Widened Main Double Entrance Door Opening (X: -1.65..+0.15, width 1.80m centered on hallway!) — Swings OUTWARD!
  addSeg(-1.65, 9.2, 0.15, 9.2, W_EXT, 2.34, WALL_H, false);
  const frontDoorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.08, 0.25), mats.walnutDark);
  frontDoorFrameTop.position.set(-0.75, 2.34, 9.2);
  group.add(frontDoorFrameTop);

  const buildMainLeaf = (hingeX: number, dir: 1 | -1) => {
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, 0, 9.2);
    const leafW = 0.88;
    const leafH = 2.3;
    const cx = dir * (leafW / 2);

    // Outer wood stiles & rails framing decorative glass inset (matching House 4 front door!)
    const stileL = new THREE.Mesh(rBox(0.11, leafH, 0.055, 0.01, 2), mats.mahoganyOrnateDoor);
    stileL.position.set(cx - leafW / 2 + 0.055, leafH / 2, 0);
    const stileR = stileL.clone();
    stileR.position.x = cx + leafW / 2 - 0.055;
    const railTop = new THREE.Mesh(rBox(leafW, 0.14, 0.055, 0.01, 2), mats.mahoganyOrnateDoor);
    railTop.position.set(cx, leafH - 0.07, 0);
    const railBot = new THREE.Mesh(rBox(leafW, 0.24, 0.055, 0.01, 2), mats.mahoganyOrnateDoor);
    railBot.position.set(cx, 0.12, 0);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.18, leafH - 0.34, 0.018), mats.architecturalGlass);
    glass.position.set(cx, leafH / 2 + 0.04, 0);

    // Geometric gold lattice grille inside the glass panel
    const gBorderTop = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.24, 0.018, 0.032), mats.polishedGold);
    gBorderTop.position.set(cx, leafH - 0.24, 0);
    const gBorderBot = gBorderTop.clone();
    gBorderBot.position.y = 0.34;
    const gCenterV = new THREE.Mesh(new THREE.BoxGeometry(0.018, leafH - 0.56, 0.032), mats.polishedGold);
    gCenterV.position.set(cx, leafH / 2 + 0.04, 0);
    const gCenterH = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.24, 0.018, 0.032), mats.polishedGold);
    gCenterH.position.set(cx, 1.2, 0);

    // Long gilded brass pull handle + handle-only hit proxy
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.44, 10), mats.polishedGold);
    handle.position.set(dir * (leafW - 0.085), 1.06, 0.055);
    const handleIn = handle.clone();
    handleIn.position.z = -0.055;
    const handleProxy = addHandleHitProxy(pivot, dir * (leafW - 0.085), 1.06, 0, 0.24, 0.62, 0.22);

    pivot.add(stileL, stileR, railTop, railBot, glass, gBorderTop, gBorderBot, gCenterV, gCenterH, handle, handleIn);
    group.add(pivot);
    return { pivot, hits: [handle, handleIn, handleProxy] as THREE.Object3D[] };
  };

  const mainL = buildMainLeaf(-1.64, 1);
  const mainR = buildMainLeaf(0.14, -1);
  // Hide main entrance door leaves once inside the apartment ("Khi đã vào phòng cần ẩn cửa chính đi")
  mainL.pivot.visible = false;
  mainR.pivot.visible = false;
  const mainDoorCol: ColliderBox = {
    id: 'h4_col_main_door',
    minX: -1.65,
    maxX: 0.15,
    minZ: 9.08,
    maxZ: 9.32,
    active: false,
  };
  colliders.push(mainDoorCol);

  // SE Dining/Kitchen South Wall & Window (X: +0.15..+5.8)
  addSeg(0.15, 9.2, 1.85, 9.2, W_EXT);
  addWallWithWindow({
    x1: 1.85,
    z1: 9.2,
    x2: 3.95,
    z2: 9.2,
    thickness: W_EXT,
    sillY: 0.78,
    headY: 2.52,
    mullions: 2,
    curtain: { id: 'h4_win_dining_s', label: 'rèm phòng ăn', interiorSide: 1, fullFloorDrop: true },
  });
  addSeg(3.95, 9.2, 5.8, 9.2, W_EXT);

  // --- WEST EXTERIOR WALL (X = -5.8) ---
  addSeg(-5.8, -9.2, -5.8, -3.55, W_EXT);
  addWallWithWindow({
    x1: -5.8,
    z1: -3.55,
    x2: -5.8,
    z2: -2.25,
    thickness: W_EXT,
    sillY: 1.48,
    headY: 2.48,
    mullions: 2,
  });
  addSeg(-5.8, -2.25, -5.8, -0.25, W_EXT);
  addWallWithWindow({
    x1: -5.8,
    z1: -0.25,
    x2: -5.8,
    z2: 1.75,
    thickness: W_EXT,
    sillY: 0.76,
    headY: 2.55,
    mullions: 2,
    curtain: { id: 'h4_win_bed2_w', label: 'rèm phòng ngủ 2', interiorSide: -1, fullFloorDrop: true },
  });
  addSeg(-5.8, 1.75, -5.8, 9.2, W_EXT);

  // --- NORTH EXTERIOR WALLS ---
  // Master Bedroom North Wall (Z = -9.2, X: -5.8..+0.25) with wide window
  addSeg(-5.8, -9.2, -4.25, -9.2, W_EXT);
  addWallWithWindow({
    x1: -4.25,
    z1: -9.2,
    x2: -1.85,
    z2: -9.2,
    thickness: W_EXT,
    sillY: 0.72,
    headY: 2.65,
    mullions: 2,
    curtain: { id: 'h4_win_master_n', label: 'rèm phòng ngủ 1', interiorSide: -1, fullFloorDrop: true },
  });
  addSeg(-1.85, -9.2, 0.25, -9.2, W_EXT);

  // Indoor Courtyard Garden North Wall (Z = -8.6, X: +0.25..+5.8)
  addSeg(0.25, -8.6, 5.8, -8.6, W_EXT);
  // East Exterior Wall (X = +5.8, Z: -8.6..+9.2)
  addSeg(5.8, -8.6, 5.8, 9.2, W_EXT);

  // --- INTERIOR CORRIDOR WEST WALL (X = -1.75, Z: -4.2..+3.0) — WIDENED STRAIGHT HALLWAY! ---
  // Bath Outward-Swinging Door (Z: -3.45..-2.45, clear of vanity & shower!)
  addSeg(-1.75, -4.2, -1.75, -3.45, W_INT);
  addSeg(-1.75, -3.45, -1.75, -2.45, W_INT, 2.24, WALL_H, false);
  createHingedDoor({
    id: 'h4_door_bath',
    label: 'cửa phòng tắm',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(-1.75, 0, -2.47),
    width: 0.98,
    height: 2.22,
    baseRotY: Math.PI / 2,
    openAngleDelta: -Math.PI * 0.54, // Swings outward into widened 1.84m hallway!
    colliderBounds: { minX: -1.85, maxX: -1.65, minZ: -3.45, maxZ: -2.45 },
  });
  addSeg(-1.75, -2.45, -1.75, -1.3, W_INT);

  // Bedroom 2 Door (Z: -1.30..-0.20, swings cleanly inward into Bed 2 north corner, clear of East wardrobe!)
  addSeg(-1.75, -1.3, -1.75, -0.2, W_INT, 2.24, WALL_H, false);
  createHingedDoor({
    id: 'h4_door_bed2',
    label: 'cửa phòng ngủ 2',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(-1.75, 0, -1.28),
    width: 1.08,
    height: 2.22,
    baseRotY: -Math.PI / 2,
    openAngleDelta: -Math.PI * 0.52,
    colliderBounds: { minX: -1.85, maxX: -1.65, minZ: -1.3, maxZ: -0.2 },
  });
  addSeg(-1.75, -0.2, -1.75, 3.0, W_INT);

  // --- HORIZONTAL WEST-WING DIVIDERS ---
  addSeg(-5.8, -4.2, -1.75, -4.2, W_INT); // Master / Bath
  // Master Bedroom South Door (Z = -4.2, X: -1.55..-0.45, width 1.10m centered in widened hallway!)
  addSeg(-1.75, -4.2, -1.55, -4.2, W_INT);
  addSeg(-1.55, -4.2, -0.45, -4.2, W_INT, 2.24, WALL_H, false);
  addSeg(-0.45, -4.2, 0.25, -4.2, W_INT);
  createHingedDoor({
    id: 'h4_door_master',
    label: 'cửa phòng ngủ 1',
    parent: group,
    colliders,
    interactables,
    animated,
    audio,
    mats,
    hingePos: new THREE.Vector3(-1.55, 0, -4.2),
    width: 1.08,
    height: 2.22,
    baseRotY: 0,
    openAngleDelta: Math.PI * 0.48,
    colliderBounds: { minX: -1.55, maxX: -0.45, minZ: -4.3, maxZ: -4.1 },
  });

  addSeg(-5.8, -1.6, -1.75, -1.6, W_INT); // Bath / Bed 2
  addSeg(-5.8, 3.0, -1.75, 3.0, W_INT); // Bed 2 / Living

  // --- HALLWAY / INDOOR COURTYARD EAST WALL (X = +0.25, Z: -9.2..+1.8) ---
  addSeg(0.25, -9.2, 0.25, -2.55, W_INT);
  // Tall architectural viewing window looking from Widened Hallway right into the green Courtyard Garden!
  addWallWithWindow({
    x1: 0.25,
    z1: -2.55,
    x2: 0.25,
    z2: 0.45,
    thickness: W_INT,
    sillY: 0.45,
    headY: 2.55,
    mullions: 2,
  });
  addSeg(0.25, 0.45, 0.25, 1.8, W_INT);

  // --- DINING/KITCHEN TO INDOOR COURTYARD GARDEN WALL (Z = +1.8) + 3-PANEL SLIDING GLASS DOORS ---
  addSeg(0.25, 1.8, 1.25, 1.8, W_INT);
  addSeg(1.25, 1.8, 4.55, 1.8, W_INT, 2.52, WALL_H, false);
  addSeg(4.55, 1.8, 5.8, 1.8, W_INT);

  // Track frame & 3 Black-Framed Sliding Glass Courtyard Doors (X: 1.25..4.55, span 3.30m)
  const slideTrackTop = new THREE.Mesh(new THREE.BoxGeometry(3.36, 0.06, 0.16), mats.matteBlackMetal);
  slideTrackTop.position.set(2.9, 2.52, 1.8);
  const slideTrackBot = new THREE.Mesh(new THREE.BoxGeometry(3.36, 0.03, 0.16), mats.matteBlackMetal);
  slideTrackBot.position.set(2.9, 0.015, 1.8);
  group.add(slideTrackTop, slideTrackBot);

  const buildSlidePanel = (xCenter: number, zOff: number) => {
    const p = new THREE.Group();
    p.position.set(xCenter, 0, 1.8 + zOff);
    const pw = 1.12;
    const ph = 2.48;
    const topF = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.065, 0.045), mats.matteBlackMetal);
    topF.position.y = ph - 0.032;
    const botF = topF.clone();
    botF.position.y = 0.032;
    const leftF = new THREE.Mesh(new THREE.BoxGeometry(0.065, ph, 0.045), mats.matteBlackMetal);
    leftF.position.set(-pw / 2 + 0.032, ph / 2, 0);
    const rightF = leftF.clone();
    rightF.position.x = pw / 2 - 0.032;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(pw - 0.12, ph - 0.12, 0.016), mats.architecturalGlass);
    glass.position.y = ph / 2;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.28, 0.075), mats.polishedGold);
    handle.position.set(-pw / 2 + 0.11, 1.08, 0);
    const handleProxy = addHandleHitProxy(p, -pw / 2 + 0.11, 1.08, 0, 0.22, 0.42, 0.2);
    p.add(topF, botF, leftF, rightF, glass, handle);
    group.add(p);
    return { group: p, hits: [handle, handleProxy] as THREE.Object3D[] };
  };

  // Left panel fixed (1.81), Center (2.90) & Right (3.99) slide smoothly West to open a 2.2m walk-through!
  const spLeft = buildSlidePanel(1.81, -0.04);
  const spCenter = buildSlidePanel(2.9, 0.0);
  const spRight = buildSlidePanel(3.99, 0.04);

  const slideFixedCol: ColliderBox = { id: 'h4_slide_fixed', minX: 1.25, maxX: 2.36, minZ: 1.7, maxZ: 1.9, active: true };
  const slideOpenCol: ColliderBox = { id: 'h4_slide_open', minX: 2.36, maxX: 4.55, minZ: 1.7, maxZ: 1.9, active: true };
  colliders.push(slideFixedCol, slideOpenCol);

  let gardenDoorOpen = false;
  animated.push({
    update: (dt) => {
      spCenter.group.position.x = THREE.MathUtils.damp(spCenter.group.position.x, gardenDoorOpen ? 1.9 : 2.9, 6.2, dt);
      spRight.group.position.x = THREE.MathUtils.damp(spRight.group.position.x, gardenDoorOpen ? 2.0 : 3.99, 6.2, dt);
    },
  });
  interactables.push({
    id: 'h4_garden_sliding_doors',
    name: 'Cửa kính lùa sân vườn',
    category: 'door',
    hitMeshes: [...spLeft.hits, ...spCenter.hits, ...spRight.hits],
    maxDistance: 1.65,
    getVerb: () => (gardenDoorOpen ? 'Đóng' : 'Mở'),
    getPrompt: () => (gardenDoorOpen ? 'Đóng cửa kính lùa sân vườn' : 'Mở cửa kính lùa ra sân vườn'),
    interact: () => {
      gardenDoorOpen = !gardenDoorOpen;
      slideOpenCol.active = !gardenDoorOpen;
      audio.playCurtain(gardenDoorOpen);
    },
  });

  // =========================================================================
  // 4. NATURAL CEDAR SLATTED WOOD PERGOLA OVER NE LAUNDRY PATIO + COURTYARD WALL SCONCES
  // =========================================================================
  const pergolaPost = new THREE.Mesh(rBox(0.16, 2.95, 0.16, 0.015, 2), mats.pergolaCedarWood);
  pergolaPost.position.set(2.92, 1.475, -5.32);
  pergolaPost.castShadow = true;
  const pBeamW = new THREE.Mesh(rBox(0.16, 0.18, 3.35, 0.015, 2), mats.pergolaCedarWood);
  pBeamW.position.set(2.92, 2.98, -6.92);
  const pBeamS = new THREE.Mesh(rBox(2.92, 0.18, 0.16, 0.015, 2), mats.pergolaCedarWood);
  pBeamS.position.set(4.32, 2.98, -5.32);
  group.add(pergolaPost, pBeamW, pBeamS);
  colliders.push({ id: 'h4_pergola_post', minX: 2.8, maxX: 3.04, minZ: -5.44, maxZ: -5.2, active: true });

  for (let i = 0; i < 13; i++) {
    const slat = new THREE.Mesh(rBox(2.85, 0.11, 0.08, 0.01, 2), mats.pergolaCedarWood);
    slat.position.set(4.32, 3.08, -8.42 + i * 0.255);
    slat.castShadow = true;
    group.add(slat);
  }

  // Warm courtyard perimeter wall sconces (North & East courtyard walls)
  [
    [0.85, 1.65, -8.46, 0],
    [2.05, 1.65, -8.46, 0],
    [5.66, 1.65, -3.4, -Math.PI / 2],
    [5.66, 1.65, -0.8, -Math.PI / 2],
  ].forEach(([sx, sy, sz, ry]) => {
    group.add(createWallSconce(sx, sy, sz, ry, mats, glowLedMat));
  });

  // =========================================================================
  // 5. RECESSED GYPSUM CEILINGS OVER INTERIOR ONLY (Courtyard Garden Open to Sky!)
  // =========================================================================
  const addCeilZone = (x1: number, z1: number, x2: number, z2: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), mats.ceilingWhite);
    m.rotation.x = Math.PI / 2;
    m.position.set((x1 + x2) / 2, WALL_H, (z1 + z2) / 2);
    ceilingGroup.add(m);
  };
  addCeilZone(-5.8, -9.2, 0.25, 9.2); // Entire West Wing + Widened Central Hallway
  addCeilZone(0.25, 1.8, 5.8, 9.2); // Open Dining & Kitchen (NE Garden stays open sky!)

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
  addCove(-3.75, 6.0, 2.7, 3.6); // Living
  addCove(2.95, 5.5, 4.1, 4.4); // Dining & Kitchen
  addCove(-0.75, 1.8, 1.1, 8.2); // Widened Hallway
  addCove(-3.75, 0.7, 2.5, 2.6); // Bed 2
  addCove(-2.85, -6.7, 3.2, 2.8); // Master Bed

  // Prevent any dark ceiling shadow rings cast by cove frames or ceiling planes
  ceilingGroup.traverse((o) => {
    o.userData.noCastShadow = true;
    o.castShadow = false;
    o.receiveShadow = false;
  });

  // Architectural white parapet coping framing exterior walls
  const addCoping = (cx: number, cz: number, w: number, d: number) => {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), mats.ceilingWhite);
    cap.position.set(cx, WALL_H + 0.04, cz);
    group.add(cap);
  };
  addCoping(-2.78, -9.2, 6.28, 0.28);
  addCoping(3.02, -8.6, 5.8, 0.28);
  addCoping(0, 9.2, 11.88, 0.28);
  addCoping(-5.8, 0, 0.28, 18.68);
  addCoping(5.8, 0.3, 0.28, 18.08);

  // Floor 4 Corridor outside Main Entrance Door + Dark Misty Void outside all Curtained Windows!
  group.add(
    createNightGardenAndCityBackdrop(mats, {
      minX: -5.8,
      maxX: 5.8,
      minZ: -9.2,
      maxZ: 9.2,
      frontEntryMinX: -1.75,
      frontEntryMaxX: 0.25,
    }),
  );

  return {
    group,
    ceilingGroup,
    colliders,
    interactables,
    animated,
    deckLights,
    deckStripMat: glowLedMat,
    setDeckLights: (on: boolean) => {
      deckLightsOn = on;
      porchLight.intensity = on ? 1.35 : 0;
      glowLedMat.emissiveIntensity = on ? 1.85 : 0.05;
    },
    isDeckLightsOn: () => deckLightsOn,
    setAllCurtains: (drawn: boolean) => {
      curtainRegistry.forEach((c) => c.setDrawn(drawn));
    },
    areCurtainsDrawn: () => curtainRegistry.some((c) => c.isDrawn()),
  };
}

/**
 * HOUSE 04 — FULL INTERACTIVE CHAMPAGNE LUXURY FURNITURE, KITCHEN, BATHROOM & COURTYARD GARDEN
 */
export function buildHouse04Furniture(
  mats: MaterialLibrary,
  audio: VillaAudio,
  callbacks: FurnitureCallbacks,
  isSoftwareGl = false,
): FurnitureBuildResult {
  const group = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const interactables: Interactable[] = [];
  const animated: AnimatedElement[] = [];
  const interiorLights: THREE.PointLight[] = [];
  const lightRegistry: { set: (on: boolean) => void; isOn: () => boolean }[] = [];

  // Shared TV State (House 04 golden dunes / botanical courtyard / champagne lounge channels!)
  let livingTvOn = true;
  let livingTvChannel = 0;
  let tvTickAccum = 0;
  drawTvFrame(mats.tvCanvas, mats.tvTexture, true, 0, 0, 'house_04');
  const tvScreenMat = new THREE.MeshStandardMaterial({
    map: mats.tvTexture,
    emissive: '#ffffff',
    emissiveMap: mats.tvTexture,
    emissiveIntensity: 0.72,
    roughness: 0.14,
  });
  animated.push({
    update: (dt, elapsed) => {
      const musicActive = getActiveTvMusicOverlay() !== null;
      tvScreenMat.emissiveIntensity = livingTvOn || musicActive ? 0.72 : 0.02;
      if (!livingTvOn && !musicActive) return;
      tvTickAccum += dt;
      if (tvTickAccum > (musicActive ? 0.08 : 0.16)) {
        tvTickAccum = 0;
        drawTvFrame(mats.tvCanvas, mats.tvTexture, livingTvOn, livingTvChannel, elapsed, 'house_04');
      }
    },
  });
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
    tvScreenMat.emissiveIntensity = livingTvOn || musicActive ? 0.72 : 0.02;
    drawTvFrame(mats.tvCanvas, mats.tvTexture, livingTvOn, livingTvChannel, performance.now() * 0.001, 'house_04');
    audio.playSwitch(livingTvOn);
    callbacks.onToast(livingTvOn ? `Smart TV: Kênh ${livingTvChannel + 1}` : 'Đã tắt Smart TV');
  };

  // =========================================================================
  // 1. SW LIVING ROOM (Beige-Champagne L-Sofa facing West TV & Nested Round Marble Tables!)
  // =========================================================================
  const livingRug = new THREE.Mesh(new THREE.BoxGeometry(3.18, 0.018, 3.85), mats.rugChampagneGold);
  livingRug.position.set(-3.82, 0.01, 5.95);
  livingRug.receiveShadow = true;
  livingRug.userData.noShadow = true;
  group.add(livingRug);

  // L-Shaped Champagne Linen Sectional Sofa (shifted cleanly West so straight hallway X: -1.75..+0.25 is wide open!)
  const sofaGroup = new THREE.Group();
  const sofaHits: THREE.Object3D[] = [];

  // North arm (X: -4.55..-2.15, Z: 3.74) — Backrest at Z = 3.42, facing South (+Z) toward coffee tables
  const sNorthBase = new THREE.Mesh(rBox(2.4, 0.34, 0.86, 0.04, 3), mats.linenCream);
  sNorthBase.position.set(-3.35, 0.21, 3.74);
  const sNorthBack = new THREE.Mesh(rBox(2.4, 0.56, 0.24, 0.06, 3), mats.linenCream);
  sNorthBack.position.set(-3.35, 0.58, 3.42);
  const sNorthArmW = new THREE.Mesh(rBox(0.22, 0.52, 0.86, 0.05, 3), mats.linenCream);
  sNorthArmW.position.set(-4.44, 0.44, 3.74);
  sofaGroup.add(sNorthBase, sNorthBack, sNorthArmW);
  sofaHits.push(sNorthBase, sNorthBack);

  // East arm (X: -2.56, Z: 4.18..7.05) — Backrest at X = -2.24, leaving 0.49m clear from hallway edge X = -1.75!
  const sEastBase = new THREE.Mesh(rBox(0.84, 0.34, 2.95, 0.04, 3), mats.linenCream);
  sEastBase.position.set(-2.56, 0.21, 5.62);
  const sEastBack = new THREE.Mesh(rBox(0.24, 0.56, 2.95, 0.06, 3), mats.linenCream);
  sEastBack.position.set(-2.24, 0.58, 5.62);
  const sEastArmS = new THREE.Mesh(rBox(0.84, 0.52, 0.22, 0.05, 3), mats.linenCream);
  sEastArmS.position.set(-2.56, 0.44, 6.98);
  sofaGroup.add(sEastBase, sEastBack, sEastArmS);
  sofaHits.push(sEastBase, sEastBack);

  // Plush tufted seat cushions + caramel-gold accent throw pillows
  [-3.95, -3.12].forEach((cx) => {
    const c = new THREE.Mesh(rBox(0.8, 0.14, 0.72, 0.048, 3), mats.linenSand);
    c.position.set(cx, 0.42, 3.84);
    sofaGroup.add(c);
    sofaHits.push(c);
  });
  [4.55, 5.45, 6.35].forEach((cz) => {
    const c = new THREE.Mesh(rBox(0.7, 0.14, 0.84, 0.048, 3), mats.linenSand);
    c.position.set(-2.62, 0.42, cz);
    sofaGroup.add(c);
    sofaHits.push(c);
  });
  [
    [-4.05, 0.58, 3.66, 0.25, mats.velvetGold],
    [-2.5, 0.58, 4.05, -0.5, mats.linenCream],
    [-2.44, 0.58, 5.1, 0.18, mats.velvetGold],
    [-2.44, 0.58, 6.48, -0.22, mats.velvetGold],
  ].forEach(([px, py, pz, ry, pm]) => {
    const pil = new THREE.Mesh(rBox(0.36, 0.34, 0.14, 0.045, 3), pm as THREE.Material);
    pil.position.set(px as number, py as number, pz as number);
    pil.rotation.set(-0.2, ry as number, 0);
    sofaGroup.add(pil);
  });
  sofaGroup.add(
    createContactShadow(mats, 2.6, 1.1, 0.008, 0.42).translateX(-3.35).translateZ(3.74),
    createContactShadow(mats, 1.05, 3.1, 0.008, 0.42).translateX(-2.56).translateZ(5.62),
  );
  group.add(sofaGroup);

  colliders.push(
    { id: 'h4_sofa_n', minX: -4.56, maxX: -2.14, minZ: 3.3, maxZ: 4.2, active: true },
    { id: 'h4_sofa_e', minX: -3.0, maxX: -2.14, minZ: 4.18, maxZ: 7.1, active: true },
  );
  interactables.push({
    id: 'h4_living_sofa',
    name: 'Sofa chữ L kem champagne',
    category: 'seat',
    hitMeshes: sofaHits,
    maxDistance: 1.85,
    getPrompt: () => 'Ngồi thư giãn trên sofa phòng khách',
    interact: () => {
      callbacks.onEnterPosture({
        kind: 'sitting',
        label: 'Đang ngồi trên sofa phòng khách',
        targetPos: new THREE.Vector3(-2.68, 1.15, 5.65),
        lookTarget: new THREE.Vector3(-5.58, 1.18, 5.75), // Faces directly West toward Coffee Tables & 75" Smart TV!
        returnPos: new THREE.Vector3(-3.38, 1.65, 5.65),
        returnYaw: Math.PI / 2,
      });
    },
  });

  // Twin Nested Round White Calacatta Marble & Brushed Gold Coffee Tables
  const tblLarge = new THREE.Group();
  tblLarge.position.set(-3.88, 0, 5.55);
  const tlTop = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.045, 28), mats.carraraWhiteStone);
  tlTop.position.y = 0.42;
  const tlRim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.014, 8, 28), mats.polishedGold);
  tlRim.rotation.x = Math.PI / 2;
  tlRim.position.y = 0.42;
  const tlBase = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.4, 24), mats.polishedGold);
  tlBase.position.y = 0.2;
  tblLarge.add(tlTop, tlRim, tlBase, createContactShadow(mats, 1.0, 1.0, 0.008, 0.44));

  const tblSmall = new THREE.Group();
  tblSmall.position.set(-4.28, 0, 6.2);
  const tsTop = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.04, 24), mats.linenSand);
  tsTop.position.y = 0.34;
  const tsRim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.012, 8, 24), mats.polishedGold);
  tsRim.rotation.x = Math.PI / 2;
  tsRim.position.y = 0.34;
  const tsBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.32, 20), mats.walnutWood);
  tsBase.position.y = 0.16;
  const vaseLiving = createOrnamentalVase(mats, 0.85);
  vaseLiving.position.set(-0.08, 0.36, 0.08);
  tblSmall.add(tsTop, tsRim, tsBase, vaseLiving, createContactShadow(mats, 0.78, 0.78, 0.008, 0.4));
  group.add(tblLarge, tblSmall);
  colliders.push({ id: 'h4_coffee_tbl', minX: -4.64, maxX: -3.4, minZ: 5.05, maxZ: 6.58, active: true });

  // Two Matching Champagne-Cream Armchairs by South Living Window (facing North toward coffee tables!)
  [
    { id: 'h4_armchair_1', x: -4.35, z: 8.15 },
    { id: 'h4_armchair_2', x: -3.22, z: 8.15 },
  ].forEach((ac, idx) => {
    const chair = createBarrelArmchair({
      id: ac.id,
      label: `ghế đơn kem champagne ${idx + 1}`,
      pos: new THREE.Vector3(ac.x, 0, ac.z),
      rotY: Math.PI, // Faces North (-Z) directly toward coffee tables & sofa!
      mats,
      colliders,
      interactables,
      callbacks,
      accentFabric: mats.linenCream,
      style: 'modern_block',
    });
    group.add(chair);
  });

  // West Wall Fluted Wood TV Feature Backdrop + Walnut Console + 75" Smart OLED TV
  for (let z = 4.25; z <= 7.25; z += 0.14) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.032, 2.75, 0.075), mats.walnutWood);
    slat.position.set(-5.67, 1.44, z);
    group.add(slat);
  }
  const tvConsole = new THREE.Mesh(rBox(0.42, 0.44, 2.35, 0.018, 2), mats.walnutDark);
  tvConsole.position.set(-5.45, 0.25, 5.75);
  const tvConsoleTop = new THREE.Mesh(rBox(0.44, 0.035, 2.38, 0.01, 2), mats.carraraWhiteStone);
  tvConsoleTop.position.set(-5.45, 0.485, 5.75);
  const tvBezel = new THREE.Mesh(rBox(0.05, 1.02, 1.76, 0.014, 2), mats.matteBlackMetal);
  tvBezel.position.set(-5.62, 1.32, 5.75);
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 0.94), tvScreenMat);
  tvScreen.rotation.y = Math.PI / 2;
  tvScreen.position.set(-5.592, 1.32, 5.75);
  group.add(tvConsole, tvConsoleTop, tvBezel, tvScreen);
  colliders.push({ id: 'h4_tv_console', minX: -5.7, maxX: -5.2, minZ: 4.55, maxZ: 6.95, active: true });

  // Hi-Fi Disc Player with Blinking Rhythm LEDs + 2 Random Upright Rectangular Speakers on TV Console
  createTvMusicSystem({
    idPrefix: 'h4_tv_music',
    houseId: 'house_04',
    parent: group,
    playerPos: [-5.42, 0.503, 5.75],
    speakerLeftPos: [-5.42, 0.503, 6.66],
    speakerRightPos: [-5.42, 0.503, 4.84],
    rotY: Math.PI / 2,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });

  interactables.push({
    id: 'h4_living_tv',
    name: 'Smart TV 75" phòng khách',
    category: 'appliance',
    hitMeshes: [tvBezel, tvScreen],
    maxDistance: 1.9,
    getVerb: () => (livingTvOn ? 'Dùng' : 'Bật'),
    getPrompt: () => (livingTvOn ? 'Đổi kênh / Tắt Smart TV' : 'Bật Smart TV'),
    interact: toggleLivingTv,
  });

  // 3 Framed Champagne-Gold Artworks on North Living Wall (Z = +3.12) + Monstera plant safely clear of walls!
  [-4.55, -3.65, -2.75].forEach((ax, idx) => {
    const art = createFramedArt(mats, idx, 0.66, 0.82, idx === 1 && !isSoftwareGl, 'house_04');
    art.position.set(ax, 1.66, 3.11);
    group.add(art);
  });
  placePlant(group, mats, -5.12, 3.82, 0.96, 'ceramic', 'monstera');

  // =========================================================================
  // 2. SE OPEN DINING & KITCHEN (6-Seat Marble Table, Hollow White Island + 2 Stools, Hollow Kitchen + 2-Basin Sink!)
  // =========================================================================
  const diningGroup = new THREE.Group();
  diningGroup.position.set(1.58, 0, 5.55);
  const dTop = new THREE.Mesh(rBox(1.06, 0.055, 2.02, 0.02, 3), mats.carraraWhiteStone);
  dTop.position.y = 0.77;
  const dGoldTrim = new THREE.Mesh(rBox(1.08, 0.022, 2.04, 0.01, 2), mats.polishedGold);
  dGoldTrim.position.y = 0.735;
  [-0.38, 0.38].forEach((lx) => {
    [-0.78, 0.78].forEach((lz) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.02, 0.74, 10), mats.polishedGold);
      leg.position.set(lx, 0.37, lz);
      diningGroup.add(leg);
    });
  });
  const dVase = createOrnamentalVase(mats, 0.95);
  dVase.position.set(0, 0.798, 0);
  diningGroup.add(dTop, dGoldTrim, dVase, createContactShadow(mats, 1.38, 2.3, 0.008, 0.44));
  group.add(diningGroup);
  colliders.push({ id: 'h4_dining_table', minX: 0.98, maxX: 2.18, minZ: 4.5, maxZ: 6.6, active: true });

  // 6 Warm Gold Velvet Dining Chairs around the table (2 West, 2 East, 1 North, 1 South)
  const chairSpecs: [number, number, number][] = [
    [0.84, 5.05, Math.PI / 2],
    [0.84, 6.05, Math.PI / 2],
    [2.32, 5.05, -Math.PI / 2],
    [2.32, 6.05, -Math.PI / 2],
    [1.58, 4.28, 0],
    [1.58, 6.82, Math.PI],
  ];
  chairSpecs.forEach(([cx, cz, ry], idx) => {
    const ch = new THREE.Group();
    ch.position.set(cx, 0, cz);
    ch.rotation.y = ry;
    const seat = new THREE.Mesh(rBox(0.46, 0.09, 0.46, 0.032, 3), mats.velvetGold);
    seat.position.y = 0.46;
    const back = new THREE.Mesh(rBox(0.46, 0.44, 0.09, 0.032, 3), mats.velvetGold);
    back.position.set(0, 0.7, -0.2);
    [-0.18, 0.18].forEach((lx) => {
      [-0.18, 0.18].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.012, 0.44, 8), mats.polishedGold);
        leg.position.set(lx, 0.22, lz);
        ch.add(leg);
      });
    });
    ch.add(seat, back);
    group.add(ch);
    interactables.push({
      id: `h4_dining_chair_${idx}`,
      name: `Ghế ăn bọc nhung vàng ${idx + 1}`,
      category: 'seat',
      hitMeshes: [seat, back],
      maxDistance: 1.7,
      getPrompt: () => `Ngồi vào bàn ăn (${idx + 1})`,
      interact: () => {
        callbacks.onEnterPosture({
          kind: 'sitting',
          label: 'Đang ngồi tại bàn ăn',
          targetPos: new THREE.Vector3(cx, 1.15, cz),
          lookTarget: new THREE.Vector3(1.58, 0.95, 5.55),
          returnPos: new THREE.Vector3(cx - Math.sin(ry) * 0.55, 1.65, cz - Math.cos(ry) * 0.55),
          returnYaw: ry + Math.PI,
        });
      },
    });
  });

  // White Calacatta Marble & Hollow Champagne Wood Kitchen Island (X = 3.58, Z: 4.3..6.8) + Bowl of Green Apples + 2 Stools
  const islandGroup = new THREE.Group();
  islandGroup.position.set(3.58, 0, 5.55);
  // Hollow island base cabinets facing East (+X) toward the kitchen counter!
  group.add(
    createHollowKitchenCabinet({
      id: 'h4_isl_cab_n',
      label: 'ngăn tủ đảo bếp Bắc',
      pos: new THREE.Vector3(3.64, 0, 4.96),
      rotY: Math.PI / 2,
      width: 1.16,
      height: 0.86,
      depth: 0.68,
      carcassMat: mats.champagneCabinet,
      doorMat: mats.champagneCabinet,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'dishes',
    }),
    createHollowKitchenCabinet({
      id: 'h4_isl_cab_s',
      label: 'ngăn tủ đảo bếp Nam',
      pos: new THREE.Vector3(3.64, 0, 6.14),
      rotY: Math.PI / 2,
      width: 1.16,
      height: 0.86,
      depth: 0.68,
      carcassMat: mats.champagneCabinet,
      doorMat: mats.champagneCabinet,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'pantry',
    }),
  );
  const islTop = new THREE.Mesh(rBox(0.94, 0.06, 2.48, 0.016, 2), mats.carraraWhiteStone);
  islTop.position.y = 0.89;
  const islTrim = new THREE.Mesh(rBox(0.84, 0.022, 2.4, 0.008, 2), mats.polishedGold);
  islTrim.position.y = 0.855;
  islandGroup.add(islTop, islTrim, createContactShadow(mats, 1.12, 2.65, 0.008, 0.45));

  // Decorative Bowl of Fresh Green Apples on North End of Kitchen Island (leaving center free for culinary prep station!)
  const appleBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.11, 0.065, 18), mats.ceramicWhite);
  appleBowl.position.set(0, 0.952, -0.82);
  const greenAppleMat = new THREE.MeshPhysicalMaterial({ color: '#6ba82e', roughness: 0.24, clearcoat: 0.65 });
  [
    [-0.055, 0.995, -0.85],
    [0.055, 0.995, -0.84],
    [0, 0.995, -0.76],
    [-0.04, 1.005, -0.79],
    [0.042, 1.005, -0.79],
    [0, 1.032, -0.82],
  ].forEach(([ax, ay, az]) => {
    const ap = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), greenAppleMat);
    ap.position.set(ax, ay, az);
    islandGroup.add(ap);
  });
  islandGroup.add(appleBowl);
  group.add(islandGroup);
  colliders.push({ id: 'h4_kitchen_island', minX: 3.08, maxX: 4.08, minZ: 4.28, maxZ: 6.82, active: true });

  // 2 Gold Velvet Bar Stools along West edge of Kitchen Island
  [5.02, 6.08].forEach((sz, idx) => {
    const stool = new THREE.Group();
    stool.position.set(2.9, 0, sz);
    const sPad = new THREE.Mesh(rBox(0.38, 0.08, 0.38, 0.03, 3), mats.velvetGold);
    sPad.position.y = 0.66;
    const sBack = new THREE.Mesh(rBox(0.08, 0.24, 0.36, 0.025, 2), mats.velvetGold);
    sBack.position.set(-0.16, 0.78, 0);
    [-0.14, 0.14].forEach((lx) => {
      [-0.14, 0.14].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.64, 8), mats.polishedGold);
        leg.position.set(lx, 0.32, lz);
        stool.add(leg);
      });
    });
    stool.add(sPad, sBack);
    group.add(stool);
    interactables.push({
      id: `h4_bar_stool_${idx}`,
      name: `Ghế đảo bếp ${idx + 1}`,
      category: 'seat',
      hitMeshes: [sPad, sBack],
      maxDistance: 1.65,
      getPrompt: () => `Ngồi ghế đảo bếp ${idx + 1}`,
      interact: () => {
        callbacks.onEnterPosture({
          kind: 'sitting',
          label: 'Đang ngồi tại đảo bếp',
          targetPos: new THREE.Vector3(2.9, 1.32, sz),
          lookTarget: new THREE.Vector3(3.75, 1.02, sz),
          returnPos: new THREE.Vector3(2.48, 1.65, sz),
          returnYaw: -Math.PI / 2,
        });
      },
    });
  });

  // --- EAST KITCHEN COUNTER RUN (X = 5.34, Z: 2.35..7.65) — HOLLOW BASE CABINETS + 2-BASIN DEEP RECESSED SINK! ---
  group.add(
    createHollowKitchenCabinet({
      id: 'h4_kcab_north',
      label: 'tủ bếp dưới bên Bắc',
      pos: new THREE.Vector3(5.34, 0, 2.98),
      rotY: -Math.PI / 2,
      width: 1.24,
      height: 0.86,
      depth: 0.66,
      carcassMat: mats.champagneCabinet,
      doorMat: mats.champagneCabinet,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'pantry',
    }),
    createHollowKitchenCabinet({
      id: 'h4_kcab_sink',
      label: 'tủ dưới chậu rửa bếp',
      pos: new THREE.Vector3(5.34, 0, 4.15),
      rotY: -Math.PI / 2,
      width: 1.1,
      height: 0.86,
      depth: 0.66,
      carcassMat: mats.champagneCabinet,
      doorMat: mats.champagneCabinet,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'under_sink',
    }),
    createHollowKitchenCabinet({
      id: 'h4_kcab_south',
      label: 'tủ bếp dưới bên Nam',
      pos: new THREE.Vector3(5.34, 0, 6.96),
      rotY: -Math.PI / 2,
      width: 1.36,
      height: 0.86,
      depth: 0.66,
      carcassMat: mats.champagneCabinet,
      doorMat: mats.champagneCabinet,
      shelfMat: mats.oakParquet,
      handleMat: mats.polishedGold,
      mats,
      audio,
      interactables,
      animated,
      stock: 'dishes',
    }),
  );
  // Oven cabinet surround flanks (Z: 4.70..6.28)
  const ovSideN = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.86, 0.34), mats.champagneCabinet);
  ovSideN.position.set(5.34, 0.43, 4.88);
  const ovSideS = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.86, 0.2), mats.champagneCabinet);
  ovSideS.position.set(5.34, 0.43, 6.18);
  const ovPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.16, 1.58), mats.champagneCabinet);
  ovPlinth.position.set(5.34, 0.08, 5.5);
  group.add(ovSideN, ovSideS, ovPlinth);

  // Carrara Marble Countertop cleanly cut around the 2-basin deep kitchen sink opening (X: 5.10..5.58, Z: 3.71..4.59)
  const kTopN = new THREE.Mesh(rBox(0.72, 0.055, 1.36, 0.01, 2), mats.carraraWhiteStone);
  kTopN.position.set(5.34, 0.885, 3.03);
  const kTopS = new THREE.Mesh(rBox(0.72, 0.055, 3.06, 0.01, 2), mats.carraraWhiteStone);
  kTopS.position.set(5.34, 0.885, 6.12);
  const kTopRimW = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.055, 0.88), mats.carraraWhiteStone);
  kTopRimW.position.set(5.04, 0.885, 4.15);
  const kTopRimE = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.055, 0.88), mats.carraraWhiteStone);
  kTopRimE.position.set(5.64, 0.885, 4.15);

  const kBacksplash = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 5.25), mats.carraraWhiteStone);
  kBacksplash.position.set(5.66, 1.26, 5.0);
  const kUpper = new THREE.Mesh(rBox(0.42, 0.88, 5.2, 0.016, 2), mats.champagneCabinet);
  kUpper.position.set(5.46, 2.06, 5.0);
  kUpper.castShadow = true;
  // Subtle segmented doors & brushed-brass pulls along the 5.2m upper hanging kitchen cabinet
  for (let i = 0; i < 6; i++) {
    const dz = 2.84 + i * 0.86;
    const uDoor = new THREE.Mesh(rBox(0.028, 0.82, 0.82, 0.008, 2), mats.champagneCabinet);
    uDoor.position.set(5.24, 2.06, dz);
    const uPull = new THREE.Mesh(rBox(0.024, 0.16, 0.018, 0.005, 2), mats.brushedBrass);
    uPull.position.set(5.215, 1.78, dz + (i % 2 === 0 ? 0.31 : -0.31));
    group.add(uDoor, uPull);
  }
  // Suspended Upper Kitchen Shelf Cabinet over Island Cutting Board ("bàn thái" at [3.7, 0.921, 5.36])
  const h4IslandPrepShelf = new THREE.Mesh(rBox(0.38, 0.28, 1.62, 0.012, 2), mats.champagneCabinet);
  h4IslandPrepShelf.position.set(3.72, 2.22, 5.36);
  [-0.62, 0.62].forEach((rz) => {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.62, 10), mats.polishedGold);
    rod.position.set(3.72, 2.66, 5.36 + rz);
    group.add(rod);
  });

  group.add(kTopN, kTopS, kTopRimW, kTopRimE, kBacksplash, kUpper, h4IslandPrepShelf);

  // Full-length Under-Cabinet Kitchen LED Bars illuminating East Counter, 2-Basin Sink, Dish Station, Stove & Island Cutting Board!
  mountUnderCabinetKitchenLedBar({
    parent: group,
    pos: [5.33, 1.608, 5.0],
    length: 5.04,
    axis: 'z',
    mats,
    lightOffsets: [-1.72, -0.78, 0.78],
    lightIntensity: 2.8,
    lightRegistry,
  });
  mountUnderCabinetKitchenLedBar({
    parent: group,
    pos: [3.72, 2.068, 5.36],
    length: 1.52,
    axis: 'z',
    mats,
    lightOffsets: [0],
    lightIntensity: 2.65,
    lightRegistry,
  });
  colliders.push({ id: 'h4_kitchen_counter', minX: 4.92, maxX: 5.76, minZ: 2.32, maxZ: 7.68, active: true });

  // 2-Basin Deep Recessed Stainless Kitchen Sink (plunges 21cm into hollow under-sink cabinet, zero clipping!)
  const kDoubleSink = createDoubleKitchenSink({
    id: 'h4_kitchen_sink',
    label: 'vòi chậu rửa 2 ngăn bếp',
    pos: new THREE.Vector3(5.34, 0.912, 4.15),
    rotY: -Math.PI / 2,
    totalWidth: 0.88,
    depth: 0.48,
    basinDepth: 0.21,
    mats,
    audio,
    interactables,
    animated,
  });
  group.add(kDoubleSink);

  let stoveOn = false;
  const toggleStove = () => {
    stoveOn = !stoveOn;
  };

  // Flush 2-Circle Induction Cooktop + Hollow Pot/Pan + Prep/Knives/Spices/Dishes on Island + Soap & Drying Rack + Trash Bin
  createCulinaryAndDishStation({
    idPrefix: 'h4_culinary',
    cooktopParent: group,
    cooktopPos: [5.32, 0.913, 5.75],
    cooktopRotY: -Math.PI / 2,
    prepParent: group,
    prepPos: [3.7, 0.921, 5.36],
    prepRotY: Math.PI / 2,
    dishWashParent: group,
    dishWashPos: [5.34, 0.913, 4.94],
    dishWashRotY: -Math.PI / 2,
    trashParent: group,
    trashPos: [5.24, 0, 2.08],
    sinkController: kDoubleSink.userData.sinkController as SinkDishWashController,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });

  // Detachable Boiling Electric Kettle + Living Room Blended-Pattern Porcelain Tea Service
  createPortableKettleAndTeaService({
    idPrefix: 'h4_tea_service',
    kitchenParent: group,
    kettlePos: [5.36, 0.913, 2.66],
    kettleRotY: -Math.PI / 2,
    teaParent: tblLarge,
    teaPos: [0, 0.443, 0],
    teaRotY: Math.PI / 2,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });

  // Interactive Coffee Grinder & Espresso Brewer + Portable Cup
  createCoffeeStation({
    idPrefix: 'h4_coffee',
    parent: group,
    x: 5.34,
    y: 0.913,
    z: 3.24,
    rotY: -Math.PI / 2,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });

  // Hollow Spinning 5-Second Microwave Whole-Chicken Roaster (5.36, 1.12, 6.95, facing West!)
  const mwGroup = new THREE.Group();
  mwGroup.position.set(5.36, 1.12, 6.95);
  mwGroup.rotation.y = -Math.PI / 2;
  const mwShell = new THREE.Mesh(rBox(0.56, 0.34, 0.42, 0.014, 2), mats.matteBlackMetal);
  const mwCavity = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.24, 0.34), mats.ceramicWhite);
  mwCavity.position.set(-0.03, 0, -0.02);
  const mwPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.012, 20), mats.architecturalGlass);
  mwPlate.position.set(-0.03, -0.105, 0);
  const mwTurntable = new THREE.Group();
  mwTurntable.position.set(-0.03, -0.098, 0);
  const mwLight = new THREE.PointLight(0xffb44d, 0, 2.2, 2);
  mwLight.position.set(-0.03, 0.05, 0);
  const mwDoorPivot = new THREE.Group();
  mwDoorPivot.position.set(-0.26, 0, 0.21);
  const mwDoorFrame = new THREE.Mesh(rBox(0.46, 0.3, 0.024, 0.008, 2), mats.matteBlackMetal);
  mwDoorFrame.position.x = 0.23;
  const mwDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.028), mats.architecturalGlass);
  mwDoorGlass.position.x = 0.23;
  mwDoorPivot.add(mwDoorFrame, mwDoorGlass);
  mwGroup.add(mwShell, mwCavity, mwPlate, mwTurntable, mwLight, mwDoorPivot);
  group.add(mwGroup);

  let mwOpen = false;
  let mwItem: HoldableItem | null = null;
  let mwCooking = false;
  let mwTimer = 0;

  const loadIntoMicrowave = (item: HoldableItem): boolean => {
    if (mwItem) {
      callbacks.onToast('Trong lò quay đã có gà rồi!');
      return false;
    }
    callbacks.onConsumeHeldItem();
    mwItem = item;
    mwTurntable.add(item.mesh);
    item.mesh.position.set(0, 0.008, 0);
    item.mesh.rotation.set(0, 0, 0);
    mwOpen = false;
    mwCooking = true;
    mwTimer = 0;
    mwLight.intensity = 2.6;
    audio.setCookingHum(1);
    callbacks.onToast('Đang quay gà giòn vàng trong 5 giây...');
    return true;
  };

  animated.push({
    update: (dt) => {
      mwDoorPivot.rotation.y = THREE.MathUtils.damp(mwDoorPivot.rotation.y, mwOpen ? -Math.PI * 0.56 : 0, 7, dt);
      if (mwCooking && mwItem) {
        mwTimer += dt;
        mwTurntable.rotation.y += dt * 1.9;
        const p = Math.min(1, mwTimer / 5.0);
        mwItem.setCookProgress?.(p);
        if (p >= 1) {
          mwCooking = false;
          mwLight.intensity = 0.4;
          audio.setCookingHum(-1);
          audio.playCookingDoneDing();
          callbacks.onToast('Ting! Gà quay chín vàng giòn thơm lừng — mở lò lấy ra nhé!');
        }
      }
    },
  });
  interactables.push({
    id: 'h4_microwave',
    name: 'Lò quay vi sóng',
    category: 'appliance',
    hitMeshes: [mwShell, mwDoorFrame, mwDoorGlass],
    maxDistance: 1.65,
    getPrompt: () => {
      if (mwCooking) return 'Lò quay đang quay gà (5 giây)...';
      if (mwItem && mwItem.isCooked?.()) return 'Lấy gà quay chín vàng ra';
      const held = callbacks.getHeldItem();
      if (held && held.id === 'fridge_whole_chicken' && !held.isCooked?.()) return 'Cho con gà vào lò quay (5 giây)';
      return mwOpen ? 'Đóng cửa lò quay' : 'Mở cửa lò quay';
    },
    interact: () => {
      if (mwCooking) return;
      if (mwItem && mwItem.isCooked?.()) {
        const ready = mwItem;
        mwItem = null;
        mwOpen = true;
        mwLight.intensity = 0;
        callbacks.onGiveItemToHand(ready);
        return;
      }
      const held = callbacks.getHeldItem();
      if (held && held.id === 'fridge_whole_chicken' && !held.isCooked?.()) {
        loadIntoMicrowave(held);
        return;
      }
      mwOpen = !mwOpen;
      audio.playCabinet(mwOpen);
    },
  });

  // Glass 5-Second Built-In Oven / Air-Fryer Drumsticks Baker (below cooktop at 5.32, 0.45, 5.75, facing West!)
  const ovGroup = new THREE.Group();
  ovGroup.position.set(5.32, 0.45, 5.75);
  ovGroup.rotation.y = -Math.PI / 2;
  const ovBody = new THREE.Mesh(rBox(0.66, 0.56, 0.58, 0.015, 2), mats.matteBlackMetal);
  const ovRack = new THREE.Group();
  ovRack.position.set(0, -0.06, 0.02);
  const ovLight = new THREE.PointLight(0xff9b38, 0, 2.4, 2);
  ovLight.position.set(0, 0.14, 0.04);
  const ovDoorPivot = new THREE.Group();
  ovDoorPivot.position.set(0, -0.24, 0.295);
  const ovDoorFrame = new THREE.Mesh(rBox(0.62, 0.48, 0.032, 0.01, 2), mats.matteBlackMetal);
  ovDoorFrame.position.y = 0.24;
  const ovDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.34, 0.036), mats.architecturalGlass);
  ovDoorGlass.position.y = 0.24;
  const ovHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.46, 10), mats.polishedGold);
  ovHandle.rotation.z = Math.PI / 2;
  ovHandle.position.set(0, 0.43, 0.045);
  ovDoorPivot.add(ovDoorFrame, ovDoorGlass, ovHandle);
  ovGroup.add(ovBody, ovRack, ovLight, ovDoorPivot);
  group.add(ovGroup);

  let ovOpen = false;
  let ovItem: HoldableItem | null = null;
  let ovCooking = false;
  let ovTimer = 0;

  const loadIntoOven = (item: HoldableItem): boolean => {
    if (ovItem) {
      callbacks.onToast('Trong lò nướng đã có khay đùi gà rồi!');
      return false;
    }
    callbacks.onConsumeHeldItem();
    ovItem = item;
    ovRack.add(item.mesh);
    item.mesh.position.set(0, 0.01, 0);
    item.mesh.rotation.set(0, 0, 0);
    ovOpen = false;
    ovCooking = true;
    ovTimer = 0;
    ovLight.intensity = 2.8;
    audio.setCookingHum(1);
    callbacks.onToast('Đang nướng đùi gà giòn vàng trong 5 giây...');
    return true;
  };

  animated.push({
    update: (dt) => {
      ovDoorPivot.rotation.x = THREE.MathUtils.damp(ovDoorPivot.rotation.x, ovOpen ? Math.PI * 0.45 : 0, 7, dt);
      if (ovCooking && ovItem) {
        ovTimer += dt;
        const p = Math.min(1, ovTimer / 5.0);
        ovItem.setCookProgress?.(p);
        if (p >= 1) {
          ovCooking = false;
          ovLight.intensity = 0.45;
          audio.setCookingHum(-1);
          audio.playCookingDoneDing();
          callbacks.onToast('Ting! Đùi gà nướng đã chín vàng giòn rụm — mở lò lấy ra nhé!');
        }
      }
    },
  });
  interactables.push({
    id: 'h4_oven',
    name: 'Lò nướng kính âm tủ',
    category: 'appliance',
    hitMeshes: [ovHandle],
    maxDistance: 1.65,
    getPrompt: () => {
      if (ovCooking) return 'Lò nướng đang nướng đùi gà (5 giây)...';
      if (ovItem && ovItem.isCooked?.()) return 'Lấy khay đùi gà nướng chín ra';
      const held = callbacks.getHeldItem();
      if (held && held.id === 'fridge_chicken_drumsticks' && !held.isCooked?.()) return 'Cho đùi gà vào lò nướng (5 giây)';
      return ovOpen ? 'Đóng cửa lò nướng' : 'Mở cửa lò nướng';
    },
    interact: () => {
      if (ovCooking) return;
      if (ovItem && ovItem.isCooked?.()) {
        const ready = ovItem;
        ovItem = null;
        ovOpen = true;
        ovLight.intensity = 0;
        callbacks.onGiveItemToHand(ready);
        return;
      }
      const held = callbacks.getHeldItem();
      if (held && held.id === 'fridge_chicken_drumsticks' && !held.isCooked?.()) {
        loadIntoOven(held);
        return;
      }
      ovOpen = !ovOpen;
      audio.playCabinet(ovOpen);
    },
  });

  // Tucked-in Silver Stainless Double-Door Fridge in SE Kitchen Corner (5.28, 0, 8.35, facing West -X!)
  const fridgeGroup = new THREE.Group();
  fridgeGroup.position.set(5.28, 0, 8.35);
  fridgeGroup.rotation.y = -Math.PI / 2;
  const fBack = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.98, 0.06), mats.stainlessSteel);
  fBack.position.set(0, 0.99, -0.36);
  const fTop = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.78), mats.stainlessSteel);
  fTop.position.set(0, 1.95, 0);
  const fBot = fTop.clone();
  fBot.position.y = 0.03;
  const fSideL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.98, 0.78), mats.stainlessSteel);
  fSideL.position.set(-0.43, 0.99, 0);
  const fSideR = fSideL.clone();
  fSideR.position.x = 0.43;
  fridgeGroup.add(fBack, fTop, fBot, fSideL, fSideR);
  [0.67, 1.11, 1.53].forEach((sy) => {
    const sh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.022, 0.64), mats.architecturalGlass);
    sh.position.set(0, sy, -0.02);
    fridgeGroup.add(sh);
  });
  const fIntLight = new THREE.PointLight(0xeef8ff, 0, 3.0, 2);
  fIntLight.position.set(0, 1.75, 0.05);
  fridgeGroup.add(fIntLight);

  const fDoorL = new THREE.Group();
  fDoorL.position.set(-0.44, 0, 0.37);
  const fLeafL = new THREE.Mesh(rBox(0.43, 1.92, 0.055, 0.012, 2), mats.stainlessSteel);
  fLeafL.position.set(0.215, 0.98, 0);
  const fHandL = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.75, 10), mats.chrome);
  fHandL.position.set(0.39, 1.12, 0.045);
  fDoorL.add(fLeafL, fHandL);

  const fDoorR = new THREE.Group();
  fDoorR.position.set(0.44, 0, 0.37);
  const fLeafR = new THREE.Mesh(rBox(0.43, 1.92, 0.055, 0.012, 2), mats.stainlessSteel);
  fLeafR.position.set(-0.215, 0.98, 0);
  const fHandR = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.75, 10), mats.chrome);
  fHandR.position.set(-0.39, 1.12, 0.045);
  fDoorR.add(fLeafR, fHandR);

  const fHandLProxy = addHandleHitProxy(fDoorL, 0.39, 1.12, 0.045, 0.16, 0.8, 0.16);
  const fHandRProxy = addHandleHitProxy(fDoorR, -0.39, 1.12, 0.045, 0.16, 0.8, 0.16);

  fridgeGroup.add(fDoorL, fDoorR);
  group.add(fridgeGroup);
  colliders.push({ id: 'h4_fridge', minX: 4.86, maxX: 5.72, minZ: 7.85, maxZ: 8.85, active: true });

  let fridgeOpen = false;
  let fAngle = 0;
  animated.push({
    update: (dt) => {
      fAngle = THREE.MathUtils.damp(fAngle, fridgeOpen ? Math.PI * 0.56 : 0, 6.8, dt);
      fDoorL.rotation.y = -fAngle;
      fDoorR.rotation.y = fAngle;
    },
  });
  interactables.push({
    id: 'h4_fridge_doors',
    name: 'Tủ lạnh Side-by-Side',
    category: 'cabinet',
    hitMeshes: [fHandL, fHandLProxy, fHandR, fHandRProxy],
    maxDistance: 1.6,
    getPrompt: () => (fridgeOpen ? 'Đóng tủ lạnh' : 'Mở tủ lạnh'),
    interact: () => {
      fridgeOpen = !fridgeOpen;
      fIntLight.intensity = fridgeOpen ? 1.8 : 0;
      audio.playCabinet(fridgeOpen);
    },
  });

  // =========================================================================
  // 3. MID-WEST-NORTH BATHROOM (Sliding Glass Shower Door, Hollow Toilet -> Sit, Hollow Vanity + Static Mirror!)
  // =========================================================================
  group.add(
    createShowerBooth({
      id: 'h4_shower',
      label: 'vòi sen phòng tắm',
      pos: new THREE.Vector3(-5.02, 0, -2.9),
      widthX: 1.4,
      depthZ: 2.42,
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
      id: 'h4_toilet',
      label: 'bồn cầu phòng tắm',
      pos: new THREE.Vector3(-3.68, 0, -3.76),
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
      id: 'h4_vanity',
      label: 'lavabo phòng tắm',
      pos: new THREE.Vector3(-2.52, 0, -3.78),
      rotY: 0,
      width: 0.96,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      lightRegistry,
      mirrorShape: 'rect',
      isSoftwareGl,
    }),
  );

  // =========================================================================
  // 4. MID-WEST BEDROOM 2 (Dark Wood Floor, Textured Champagne Rug, Gold Velvet Bed, Glossy Black-Gold Wardrobe)
  // =========================================================================
  const bed2Rug = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.016, 2.35), mats.rugChampagneGold);
  bed2Rug.position.set(-4.32, 0.01, 0.72);
  bed2Rug.receiveShadow = true;
  bed2Rug.userData.noShadow = true;
  group.add(bed2Rug);

  group.add(
    createBlueprintBed({
      id: 'h4_bed_2',
      label: 'giường phòng ngủ 2',
      pos: new THREE.Vector3(-4.56, 0, 0.72),
      rotY: Math.PI / 2,
      width: 1.85,
      length: 2.15,
      mats,
      colliders,
      interactables,
      callbacks,
      accentFabric: mats.velvetGold,
      headboardStyle: 'champagne_gold',
    }),
  );
  [-0.55, 1.98].forEach((nz, idx) => {
    const ns = createNightstandWithLamp({
      id: `h4_bed2_ns_${idx}`,
      lampLabel: `đèn đầu giường phòng ngủ 2 (${idx + 1})`,
      pos: new THREE.Vector3(-5.36, 0, nz),
      rotY: Math.PI / 2,
      mats,
      audio,
      interactables,
      animated,
      lightRegistry,
      pointLightList: interiorLights,
      addRealLight: false,
    });
    group.add(ns);
  });

  // Glossy Black & 24K Gold Wardrobe along East-South wall (flush against X = -1.75, clear of Bed 2 door!)
  group.add(
    createWalkInWardrobe({
      id: 'h4_bed2_wardrobe',
      label: 'tủ quần áo phòng ngủ 2',
      pos: new THREE.Vector3(-2.12, 0, 1.72),
      rotY: -Math.PI / 2,
      width: 2.02,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      houseId: 'house_04',
      ovalDoorMirror: true,
    }),
  );
  // Twin warm abstract artworks on Bedroom 2 North wall
  [-4.25, -3.3].forEach((ax, idx) => {
    const art = createFramedArt(mats, 3 + idx, 0.72, 0.78, false, 'house_04');
    art.position.set(ax, 1.66, -1.48);
    group.add(art);
  });

  // =========================================================================
  // 5. NW MASTER BEDROOM (Dark Wood Floor, Textured Champagne Rug, King Bed, Glossy Black-Gold Wardrobe)
  // =========================================================================
  const masterRug = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.016, 2.65), mats.rugChampagneGold);
  masterRug.position.set(-4.02, 0.01, -6.75);
  masterRug.receiveShadow = true;
  masterRug.userData.noShadow = true;
  group.add(masterRug);

  group.add(
    createBlueprintBed({
      id: 'h4_master_bed',
      label: 'giường King phòng ngủ 1',
      pos: new THREE.Vector3(-4.48, 0, -6.75),
      rotY: Math.PI / 2,
      width: 2.05,
      length: 2.22,
      mats,
      colliders,
      interactables,
      callbacks,
      accentFabric: mats.leatherCognac,
      headboardStyle: 'champagne_gold',
    }),
  );
  [-8.15, -5.35].forEach((nz, idx) => {
    const ns = createNightstandWithLamp({
      id: `h4_master_ns_${idx}`,
      lampLabel: `đèn đầu giường Master ${idx + 1}`,
      pos: new THREE.Vector3(-5.36, 0, nz),
      rotY: Math.PI / 2,
      mats,
      audio,
      interactables,
      animated,
      lightRegistry,
      pointLightList: interiorLights,
      addRealLight: false,
    });
    group.add(ns);
  });

  // Glossy Black & 24K Gold Wardrobe along East wall of Master Bedroom (flush against X = +0.25!)
  group.add(
    createWalkInWardrobe({
      id: 'h4_master_wardrobe',
      label: 'tủ quần áo phòng ngủ 1',
      pos: new THREE.Vector3(-0.14, 0, -7.1),
      rotY: -Math.PI / 2,
      width: 2.65,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      houseId: 'house_04',
    }),
  );
  // Master Bedroom (NW — largest bedroom in House 04):
  // Stylized LED Makeup Vanity with Large Rounded Mirror & LED Button + Ornate Dark-Wood Standing Mirror!
  group.add(
    createLuxuryLedMakeupVanity({
      id: 'h4_master_makeup_vanity',
      pos: new THREE.Vector3(-2.85, 0, -4.54),
      rotY: Math.PI,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      callbacks,
      lightRegistry,
      stoolAccentMat: mats.velvetGold,
    }),
    createOrnateDarkWoodStandingMirror({
      id: 'h4_master_standing_mirror',
      pos: new THREE.Vector3(-1.42, 0, -8.58),
      rotY: -0.35,
      mats,
      colliders,
      interactables,
      callbacks,
    }),
  );

  // =========================================================================
  // 6. NE OPEN-SKY COURTYARD GARDEN PLANTS, ABUNDANT BLENDED FLOWER BUSHES & PERGOLA LAUNDRY
  // =========================================================================
  // Lush garden trees & dense multi-color flowering bushes along North, West, SW & East earthy-brown planters (ZERO wall clipping!)
  placePlant(group, mats, 0.82, -7.95, 1.0, 'terracotta', 'ficus', 0.27);
  placePlant(group, mats, 0.78, -5.85, 0.9, 'terracotta', 'palm', 0.23);
  placePlant(group, mats, 0.78, -4.15, 0.92, 'terracotta', 'monstera', 0.23);
  placePlant(group, mats, 0.78, 1.12, 0.86, 'terracotta', 'dracaena', 0.23);
  placePlant(group, mats, 5.18, -4.25, 0.9, 'terracotta', 'palm', 0.25);
  placePlant(group, mats, 5.18, 1.25, 0.86, 'terracotta', 'snake', 0.25);

  (
    [
      // North Courtyard Planter Bed (X: 0.35..2.72, Z: -8.50..-7.55, top Y ~ 0.27)
      [1.24, 0.265, -8.12, 0.78, 0xfcf8f0],
      [1.56, 0.265, -7.84, 0.82, 0xe24d86],
      [1.88, 0.265, -8.14, 0.8, 0xf07258],
      [2.18, 0.265, -7.84, 0.82, 0xfbf7ef],
      [2.46, 0.265, -8.08, 0.78, 0xd84680],

      // West Courtyard Planter Bed (X: 0.35..1.16, Z: -7.55..-2.50, top Y ~ 0.23)
      [0.78, 0.225, -7.22, 0.78, 0xe4548c],
      [0.82, 0.225, -6.76, 0.76, 0xfcf8f0],
      [0.76, 0.225, -6.32, 0.8, 0xc35ed8],
      [0.8, 0.225, -5.36, 0.78, 0xf3b83a],
      [0.77, 0.225, -4.92, 0.8, 0xe04a84],
      [0.81, 0.225, -4.56, 0.76, 0xfbf7ef],
      [0.78, 0.225, -3.66, 0.8, 0xee6955],
      [0.82, 0.225, -3.22, 0.78, 0xd94882],
      [0.77, 0.225, -2.78, 0.78, 0xfcf8f0],

      // SW Courtyard Corner Planter Bed (X: 0.38..1.16, Z: 0.58..1.66, top Y ~ 0.23)
      [0.8, 0.225, 0.78, 0.76, 0xe24d86],
      [0.78, 0.225, 1.44, 0.76, 0xfcf8f0],

      // East Courtyard Planter Bed (X: 4.74..5.70, Z: -4.70..+1.65, top Y ~ 0.25 — rich dense staggered border!)
      [5.12, 0.245, -3.72, 0.8, 0xfcf8f0],
      [5.28, 0.245, -3.32, 0.82, 0xf4b93b],
      [5.08, 0.245, -2.92, 0.84, 0xfbf7ef],
      [5.26, 0.245, -2.52, 0.8, 0xe24d86],
      [5.1, 0.245, -2.12, 0.84, 0xd8437c],
      [5.28, 0.245, -1.72, 0.82, 0xfcf8f0],
      [5.08, 0.245, -1.32, 0.84, 0xee6854],
      [5.26, 0.245, -0.92, 0.82, 0xe65890],
      [5.1, 0.245, -0.52, 0.84, 0xc45fd8],
      [5.28, 0.245, -0.12, 0.8, 0xfbf7ef],
      [5.08, 0.245, 0.28, 0.84, 0xe04a84],
      [5.26, 0.245, 0.66, 0.8, 0xfcf8f0],
      [5.1, 0.245, 0.98, 0.78, 0xf07258],
    ] as [number, number, number, number, number | null][]
  ).forEach(([fx, fy, fz, sc, col]) => {
    group.add(createFlowerCluster(fx, fy, fz, sc, col, mats));
  });

  // NE Pergola Laundry Patio: Top-Panel Interactive Washing Machine (Open Lid + Load Laundry + Wash!) at (5.12, 0, -7.45)
  createInteractiveWasher({
    idPrefix: 'h4_laundry',
    parent: group,
    x: 5.12,
    y: 0,
    z: -7.45,
    rotY: -Math.PI / 2,
    basketOffset: [-0.48, 0, 0.02],
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });
  colliders.push({ id: 'h4_washer', minX: 4.74, maxX: 5.56, minZ: -7.82, maxZ: -7.08, active: true });

  // NE Pergola Laundry Recessed Utility Wash Basin (5.12, 0, -6.28, facing West)
  const lCabinet = new THREE.Mesh(rBox(0.58, 0.78, 0.68, 0.018, 2), mats.ceramicWhite);
  lCabinet.position.set(5.12, 0.39, -6.28);
  const lSink = createRecessedSink({
    width: 0.46,
    depth: 0.56,
    height: 0.16,
    wallThick: 0.025,
    sinkMat: mats.ceramicWhite,
    drainMat: mats.chrome,
  });
  lSink.group.position.set(5.12, 0.785, -6.28);
  const lTap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.28, 10), mats.chrome);
  lTap.position.set(5.36, 0.94, -6.28);
  const lSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.18, 10), mats.chrome);
  lSpout.rotation.z = Math.PI / 2 - 0.14;
  lSpout.position.set(5.26, 1.06, -6.28);
  const lWater = createRealisticWaterStream({
    nozzleX: 5.16,
    nozzleY: 1.04,
    nozzleZ: -6.28,
    impactY: 0.81,
    topRadius: 0.007,
    botRadius: 0.011,
    foamRadius: 0.048,
    dropletCount: 7,
  });
  group.add(lCabinet, lSink.group, lTap, lSpout, lWater.group);
  colliders.push({ id: 'h4_laundry_sink', minX: 4.78, maxX: 5.52, minZ: -6.66, maxZ: -5.9, active: true });

  let lWaterOn = false;
  animated.push({
    update: (dt, elapsed) => {
      lSink.updateWater(dt, lWaterOn);
      if (lWaterOn) lWater.update(elapsed);
    },
  });
  interactables.push({
    id: 'h4_laundry_faucet',
    name: 'Vòi chậu giặt sân vườn',
    category: 'water',
    hitMeshes: [...lSink.hitMeshes, lTap, lSpout],
    maxDistance: 1.65,
    getPrompt: () => (lWaterOn ? 'Khóa vòi chậu giặt' : 'Mở vòi chậu giặt'),
    interact: () => {
      lWaterOn = !lWaterOn;
      lWater.group.visible = lWaterOn;
      audio.playSwitch(lWaterOn);
      audio.setWaterFlow(lWaterOn ? 1 : -1);
    },
  });

  // =========================================================================
  // 7. CASCADING GOLD GLOBE DINING CHANDELIER, LIVING RING & DOWNLIGHTS (ALL noCastShadow = true!)
  // =========================================================================
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#fff8e8',
    emissive: '#ffd88a',
    emissiveIntensity: 2.3,
    roughness: 0.18,
  });

  // Living Room Champagne-Gold Halo Chandelier (-3.78, 2.74, 5.75)
  const chandelier = new THREE.Group();
  chandelier.position.set(-3.78, 2.74, 5.75);
  const chRod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.46, 10), mats.polishedGold);
  chRod.position.y = 0.23;
  const chRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.018, 10, 32), mats.polishedGold);
  chRing.rotation.x = Math.PI / 2;
  const chGlowRing = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.011, 8, 32), bulbMat);
  chGlowRing.rotation.x = Math.PI / 2;
  chGlowRing.position.y = -0.012;
  chandelier.add(chRod, chRing, chGlowRing);

  const chLight = new THREE.PointLight(0xffe3aa, 2.25, 11.5, 2);
  chLight.position.set(0, -0.24, 0);
  if (!isSoftwareGl) {
    chLight.castShadow = true;
    chLight.shadow.mapSize.set(1024, 1024);
    chLight.shadow.bias = -0.0005;
    chLight.shadow.normalBias = 0.036;
    chLight.shadow.radius = 2.6;
  }
  chandelier.add(chLight);
  chandelier.traverse((o) => {
    o.userData.noCastShadow = true;
    o.castShadow = false;
    o.receiveShadow = false;
  });
  interiorLights.push(chLight);
  group.add(chandelier);

  // Dining Cascading Multi-Globe Gold Pendant Chandelier (1.58, 2.45, 5.55 — centered on shifted dining table!)
  const diningPendant = new THREE.Group();
  diningPendant.position.set(1.58, 2.45, 5.55);
  const dpCanopy = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 18), mats.polishedGold);
  dpCanopy.position.y = 0.72;
  diningPendant.add(dpCanopy);
  [
    [-0.14, 0.08, -0.22],
    [0.14, -0.05, -0.12],
    [0.0, -0.14, 0.02],
    [-0.12, -0.02, 0.16],
    [0.13, 0.12, 0.24],
  ].forEach(([ox, oy, oz]) => {
    const wireLen = 0.72 - oy;
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, wireLen, 6), mats.polishedGold);
    wire.position.set(ox, oy + wireLen / 2, oz);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), bulbMat);
    globe.position.set(ox, oy, oz);
    diningPendant.add(wire, globe);
  });
  const dpLight = new THREE.PointLight(0xffe5b4, 2.2, 11.0, 2);
  dpLight.position.set(0, -0.24, 0);
  if (!isSoftwareGl) {
    dpLight.castShadow = true;
    dpLight.shadow.mapSize.set(1024, 1024);
    dpLight.shadow.bias = -0.0005;
    dpLight.shadow.normalBias = 0.036;
    dpLight.shadow.radius = 2.6;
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
    chLight.intensity = on ? 2.25 : 0;
    dpLight.intensity = on ? 2.2 : 0;
    bulbMat.emissiveIntensity = on ? 2.3 : 0.05;
  };
  lightRegistry.push({ set: setChandelierOn, isOn: () => chandelierOn });

  // White-Bezel Recessed Downlights (all noCastShadow = true!)
  const downlightLensMat = new THREE.MeshStandardMaterial({
    color: '#fff9ea',
    emissive: '#ffdf9e',
    emissiveIntensity: 2.4,
    roughness: 0.15,
  });
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#ffe5b0',
    transparent: true,
    opacity: 0.032,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamMeshes: THREE.Mesh[] = [];

  const downlightSpots: [number, number, boolean][] = [
    [-4.65, 4.4, false],
    [-2.75, 4.4, false],
    [-4.65, 7.6, false],
    [-2.75, 7.6, false],
    [3.58, 4.4, true], // Kitchen Island
    [3.58, 7.2, false],
    [-0.75, 6.2, false], // Widened Hallway
    [-0.75, 1.2, false],
    [-0.75, -2.5, false],
    [-3.75, 0.7, true], // Bed 2
    [-3.75, -2.9, true], // Bathroom
    [-2.85, -6.7, true], // Master Bed
  ];

  downlightSpots.forEach(([dx, dz, addLight]) => {
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.018, 16), mats.ceilingWhite);
    bezel.position.set(dx, WALL_H - 0.01, dz);
    bezel.userData.noCastShadow = true;
    bezel.castShadow = false;
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.022, 14), downlightLensMat);
    lens.position.set(dx, WALL_H - 0.015, dz);
    lens.userData.noCastShadow = true;
    lens.castShadow = false;
    group.add(bezel, lens);

    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.72, 2.3, 14, 1, true), beamMat);
    beam.position.set(dx, WALL_H - 1.18, dz);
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
