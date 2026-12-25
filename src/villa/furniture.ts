import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ColliderBox, HouseId, Interactable, PostureState } from './types';
import { AnimatedElement } from './architecture';
import { VillaAudio } from './audio';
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
import {
  drawPcFrame,
  drawTvFrame,
  getActiveTvMusicOverlay,
  MaterialLibrary,
} from './textures';
import { liveVillaState } from '../scene/villaApartmentState';
import {
  attachVerticalOvalMirrorToWardrobeDoor,
  createApartmentLiveMirrorSurface,
  createLuxuryLedMakeupVanity,
  createOrnateDarkWoodStandingMirror,
} from './apartmentMirrors';

function rBox(w: number, h: number, d: number, r = 0.024, segs = 3): RoundedBoxGeometry {
  const safeR = Math.min(r, Math.min(w, h, d) * 0.45);
  return new RoundedBoxGeometry(w, h, d, segs, safeR);
}

/**
 * Mounts a sleek brushed-aluminum/brass Under-Cabinet Kitchen LED Light Bar directly underneath
 * wall-hung upper kitchen cabinets ("khu vực bàn bếp, bàn thái, chậu rửa có đèn led gắn dưới gầm kệ tủ bếp treo trên tường để làm sáng"),
 * complete with high-luminance warm-white diffuser, subtle downward light wash, and virtual task PointLights!
 */
export function mountUnderCabinetKitchenLedBar(opts: {
  parent: THREE.Group;
  pos: [number, number, number];
  length: number;
  axis: 'x' | 'z';
  mats: MaterialLibrary;
  lightOffsets?: number[];
  lightIntensity?: number;
  lightRegistry?: { set: (on: boolean) => void; isOn: () => boolean }[];
}): THREE.Group {
  const {
    parent,
    pos,
    length,
    axis,
    mats,
    lightOffsets = [0],
    lightIntensity = 2.65,
    lightRegistry,
  } = opts;

  const barGroup = new THREE.Group();
  barGroup.position.set(pos[0], pos[1], pos[2]);

  const housingW = axis === 'x' ? length : 0.062;
  const housingD = axis === 'z' ? length : 0.062;
  const diffW = axis === 'x' ? Math.max(0.08, length - 0.03) : 0.038;
  const diffD = axis === 'z' ? Math.max(0.08, length - 0.03) : 0.038;

  // Recessed anodized metal LED rail mounted flush against upper cabinet underside
  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(housingW, 0.018, housingD),
    mats.brushedBrass,
  );
  housing.position.y = 0.006;

  // Bright warm-white continuous LED diffuser bar
  const diffuserMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffe29a,
    emissiveIntensity: 4.4,
    roughness: 0.14,
  });
  const diffuser = new THREE.Mesh(
    new THREE.BoxGeometry(diffW, 0.014, diffD),
    diffuserMat,
  );
  diffuser.position.y = -0.004;
  diffuser.userData.noCastShadow = true;

  // Soft downward light apron right beneath the diffuser so the warm LED beam is visibly crisp
  const washMat = new THREE.MeshBasicMaterial({
    color: 0xfff1c4,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const washApron = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.max(0.08, length - 0.04), 0.16),
    washMat,
  );
  washApron.position.y = -0.09;
  if (axis === 'z') {
    washApron.rotation.y = Math.PI / 2;
  }
  washApron.userData.noShadow = true;

  barGroup.add(housing, diffuser, washApron);

  const taskLights: THREE.PointLight[] = [];
  for (let i = 0; i < lightOffsets.length; i++) {
    const off = lightOffsets[i];
    const pt = new THREE.PointLight(0xfff1cc, lightIntensity, 5.2, 1.65);
    pt.position.set(axis === 'x' ? off : 0, -0.24, axis === 'z' ? off : 0);
    barGroup.add(pt);
    taskLights.push(pt);
  }

  if (lightRegistry) {
    let ledOn = true;
    lightRegistry.push({
      set: (val: boolean) => {
        ledOn = val;
        diffuserMat.emissiveIntensity = val ? 4.4 : 0.08;
        washApron.visible = val;
        for (let i = 0; i < taskLights.length; i++) {
          taskLights[i].intensity = val ? lightIntensity : 0;
        }
      },
      isOn: () => ledOn,
    });
  }

  parent.add(barGroup);
  return barGroup;
}

/** Soft blended Gaussian radial ambient-occlusion contact shadow disc grounded beneath furniture */
export function createContactShadow(
  mats: MaterialLibrary,
  w: number,
  d: number,
  y = 0.006,
  opacity = 0.62,
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: mats.contactShadowTex,
    transparent: true,
    opacity: Math.min(0.82, opacity + 0.16),
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.userData.noShadow = true;
  mesh.renderOrder = 1;
  return mesh;
}

/** Sculpted lathe porcelain vase with curved silhouette, gold rim & botanical glaze */
export function createOrnamentalVase(mats: MaterialLibrary, scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.065 * scale, 0.0),
    new THREE.Vector2(0.095 * scale, 0.07 * scale),
    new THREE.Vector2(0.09 * scale, 0.15 * scale),
    new THREE.Vector2(0.046 * scale, 0.22 * scale),
    new THREE.Vector2(0.058 * scale, 0.27 * scale),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), mats.ceramicOrnamental);
  body.castShadow = true;
  body.receiveShadow = true;
  const goldLip = new THREE.Mesh(new THREE.TorusGeometry(0.056 * scale, 0.006 * scale, 8, 20), mats.brushedBrass);
  goldLip.rotation.x = Math.PI / 2;
  goldLip.position.y = 0.27 * scale;
  g.add(body, goldLip);
  return g;
}

export interface FurnitureBuildResult {
  group: THREE.Group;
  colliders: ColliderBox[];
  interactables: Interactable[];
  animated: AnimatedElement[];
  interiorLights: THREE.PointLight[];
  setAllInteriorLights: (on: boolean) => void;
  areInteriorLightsOn: () => boolean;
  toggleLivingTv: () => void;
  isLivingTvOn: () => boolean;
  toggleDiningTv: () => void;
  isDiningTvOn: () => boolean;
  toggleStove: () => void;
  isStoveOn: () => boolean;
  isFridgeOpen: () => boolean;
  toggleChandelier: () => void;
  loadIntoMicrowave: (item: HoldableItem) => boolean;
  loadIntoOven: (item: HoldableItem) => boolean;
}

export interface FurnitureCallbacks {
  onEnterPosture: (posture: PostureState) => void;
  onToast: (msg: string) => void;
  getHeldItem: () => HoldableItem | null;
  onConsumeHeldItem: () => void;
  onGiveItemToHand: (item: HoldableItem) => void;
  onRegisterHoldable?: (item: HoldableItem) => void;
}

/**
 * Crystal-clear translucent water stream originating strictly from a nozzle mouth
 * with animated splash foam rings & bouncing water droplets at the basin/tray impact point.
 */
export function createRealisticWaterStream(opts: {
  nozzleX: number;
  nozzleY: number;
  nozzleZ: number;
  impactY: number;
  topRadius?: number;
  botRadius?: number;
  foamRadius?: number;
  dropletCount?: number;
}): { group: THREE.Group; update: (elapsed: number) => void } {
  const {
    nozzleX,
    nozzleY,
    nozzleZ,
    impactY,
    topRadius = 0.0085,
    botRadius = 0.013,
    foamRadius = 0.055,
    dropletCount = 8,
  } = opts;
  const g = new THREE.Group();
  const len = Math.max(0.05, nozzleY - impactY);

  const clearWaterMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff6ff,
    roughness: 0.05,
    metalness: 0.0,
    transmission: 0.65,
    transparent: true,
    opacity: 0.5,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false,
  });

  const foamMat = new THREE.MeshStandardMaterial({
    color: 0xf7fcff,
    roughness: 0.35,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });

  const streamOuter = new THREE.Mesh(new THREE.CylinderGeometry(topRadius, botRadius, len, 10, 1, false), clearWaterMat);
  streamOuter.position.set(nozzleX, impactY + len / 2, nozzleZ);
  streamOuter.userData.noShadow = true;

  const streamCore = new THREE.Mesh(
    new THREE.CylinderGeometry(topRadius * 0.45, botRadius * 0.55, len, 8, 1, false),
    foamMat,
  );
  streamCore.position.set(nozzleX, impactY + len / 2, nozzleZ);
  streamCore.userData.noShadow = true;
  g.add(streamOuter, streamCore);

  // Expanding white frothy splash foam rings right at the impact point
  const foamRing1 = new THREE.Mesh(new THREE.RingGeometry(foamRadius * 0.25, foamRadius, 18), foamMat);
  foamRing1.rotation.x = -Math.PI / 2;
  foamRing1.position.set(nozzleX, impactY + 0.006, nozzleZ);
  foamRing1.userData.noShadow = true;

  const foamRing2 = new THREE.Mesh(new THREE.RingGeometry(foamRadius * 0.55, foamRadius * 1.25, 18), foamMat);
  foamRing2.rotation.x = -Math.PI / 2;
  foamRing2.position.set(nozzleX, impactY + 0.008, nozzleZ);
  foamRing2.userData.noShadow = true;
  g.add(foamRing1, foamRing2);

  // Bouncing white splash bubbles & water spray droplets (bọt bắn!)
  const droplets: { mesh: THREE.Mesh; angle: number; speed: number; spread: number; phase: number }[] = [];
  const dropGeo = new THREE.SphereGeometry(Math.max(0.0045, foamRadius * 0.13), 7, 6);
  for (let i = 0; i < dropletCount; i++) {
    const drop = new THREE.Mesh(dropGeo, foamMat);
    drop.userData.noShadow = true;
    g.add(drop);
    droplets.push({
      mesh: drop,
      angle: (i / dropletCount) * Math.PI * 2 + (i % 2) * 0.3,
      speed: 3.4 + (i % 3) * 1.1,
      spread: foamRadius * (0.65 + (i % 4) * 0.35),
      phase: i * 0.77,
    });
  }

  g.visible = false;
  return {
    group: g,
    update: (elapsed: number) => {
      if (!g.visible) return;
      streamOuter.scale.x = 0.88 + Math.sin(elapsed * 26) * 0.12;
      streamOuter.scale.z = 0.88 + Math.cos(elapsed * 24) * 0.12;
      streamCore.scale.x = 0.78 + Math.cos(elapsed * 32) * 0.22;
      streamCore.scale.z = 0.78 + Math.sin(elapsed * 30) * 0.22;

      const pulse1 = 0.82 + ((elapsed * 2.4) % 1) * 0.45;
      const pulse2 = 0.75 + ((elapsed * 2.4 + 0.5) % 1) * 0.55;
      foamRing1.scale.set(pulse1, pulse1, 1);
      foamRing2.scale.set(pulse2, pulse2, 1);

      for (let i = 0; i < droplets.length; i++) {
        const d = droplets[i];
        const t = (elapsed * d.speed + d.phase) % 1;
        const r = d.spread * (0.2 + t * 1.15);
        const arcH = Math.sin(t * Math.PI) * Math.max(0.032, foamRadius * 0.85);
        d.mesh.position.set(
          nozzleX + Math.cos(d.angle + elapsed * 1.5) * r,
          impactY + 0.008 + arcH,
          nozzleZ + Math.sin(d.angle + elapsed * 1.5) * r,
        );
        const s = 0.5 + Math.sin(t * Math.PI) * 0.75;
        d.mesh.scale.setScalar(s);
      }
    },
  };
}

/** Sculpted arched 3D lanceolate tropical leaf geometry with natural midrib V-fold and graceful tip droop */
function createBotanicalLeafGeo(length: number, width: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, length, 4, 7);
  // Shift pivot to base of petiole (y = 0 -> length)
  geo.translate(0, length * 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const v = THREE.MathUtils.clamp(y / Math.max(0.001, length), 0, 1);
    const u = x / Math.max(0.001, width * 0.5); // -1..1
    // Gentle outward arch along length + graceful droop at leaf tip
    const archZ = Math.sin(v * Math.PI * 0.85) * length * 0.16 - v * v * length * 0.14;
    // Crisp central midrib V-crease across leaf blade width
    const vFoldZ = Math.abs(u) * width * 0.14 * Math.sin(v * Math.PI);
    pos.setZ(i, archZ + vFoldZ);
  }
  geo.computeVertexNormals();
  return geo;
}

export type PlantSpecies = 'dracaena' | 'monstera' | 'palm' | 'snake' | 'ficus' | 'auto';
let plantAutoCounter = 0;

/** Creates a genuine hollow 3D recessed sink basin that fills visibly with water without ever overflowing */
export function createRecessedSink(opts: {
  width: number;
  depth: number;
  height: number;
  wallThick?: number;
  sinkMat: THREE.Material;
  drainMat: THREE.Material;
  waterMat?: THREE.Material;
}): {
  group: THREE.Group;
  waterMesh: THREE.Mesh;
  hitMeshes: THREE.Object3D[];
  updateWater: (dt: number, filling: boolean) => void;
  getWaterSurfaceY: () => number;
} {
  const { width, depth, height, wallThick = 0.026, sinkMat, drainMat, waterMat } = opts;
  const g = new THREE.Group();
  const floorH = 0.02;
  const innerW = Math.max(0.08, width - wallThick * 2);
  const innerD = Math.max(0.08, depth - wallThick * 2);

  // Sunken bottom floor + drain strainer
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(width, floorH, depth), sinkMat);
  bottom.position.y = floorH / 2;
  bottom.receiveShadow = true;

  const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.008, 12), drainMat);
  drain.position.set(0, floorH + 0.002, 0);

  // 4 outer rim walls forming a true recessed hollow basin cavity
  const frontW = new THREE.Mesh(new THREE.BoxGeometry(width, height, wallThick), sinkMat);
  frontW.position.set(0, height / 2, depth / 2 - wallThick / 2);
  const backW = frontW.clone();
  backW.position.z = -depth / 2 + wallThick / 2;
  const leftW = new THREE.Mesh(new THREE.BoxGeometry(wallThick, height, innerD), sinkMat);
  leftW.position.set(-width / 2 + wallThick / 2, height / 2, 0);
  const rightW = leftW.clone();
  rightW.position.x = width / 2 - wallThick / 2;

  frontW.castShadow = true;
  backW.castShadow = true;
  leftW.castShadow = true;
  rightW.castShadow = true;
  g.add(bottom, drain, frontW, backW, leftW, rightW);

  // Animated rising translucent water plane strictly capped below the rim so it NEVER overflows!
  const resolvedWaterMat =
    waterMat ??
    new THREE.MeshPhysicalMaterial({
      color: '#bfeaff',
      transparent: true,
      opacity: 0.58,
      roughness: 0.08,
      metalness: 0.04,
      clearcoat: 0.9,
      depthWrite: false,
    });
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(innerW - 0.006, innerD - 0.006), resolvedWaterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.visible = false;
  waterMesh.renderOrder = 4;
  g.add(waterMesh);

  let fillLevel = 0; // 0 = empty, 1 = safely full below rim
  const minWaterY = floorH + 0.008;
  const maxWaterY = Math.max(minWaterY + 0.015, height - 0.032);

  return {
    group: g,
    waterMesh,
    hitMeshes: [bottom, frontW, backW, leftW, rightW],
    getWaterSurfaceY: () => minWaterY + fillLevel * (maxWaterY - minWaterY),
    updateWater: (dt: number, filling: boolean) => {
      if (filling) {
        fillLevel = Math.min(1, fillLevel + dt * 0.22); // fills gently over ~4.5 seconds and stops at safe max
      } else {
        fillLevel = Math.max(0, fillLevel - dt * 0.14); // drains slowly when faucet is shut
      }
      waterMesh.visible = fillLevel > 0.01;
      if (waterMesh.visible) {
        waterMesh.position.y = minWaterY + fillLevel * (maxWaterY - minWaterY);
      }
    },
  };
}

/** Deeply recessed 2-basin stainless steel kitchen sink plunging cleanly into the hollow cabinet below */
export function createDoubleKitchenSink(opts: {
  id: string;
  label: string;
  pos: THREE.Vector3; // positioned at counterTopY (y = counter surface!)
  rotY: number; // local +Z faces room/user, -Z faces back wall
  totalWidth?: number;
  depth?: number;
  basinDepth?: number;
  mats: MaterialLibrary;
  audio: VillaAudio;
  interactables: Interactable[];
  animated: AnimatedElement[];
}): THREE.Group {
  const {
    id,
    label,
    pos,
    rotY,
    totalWidth = 0.86,
    depth = 0.46,
    basinDepth = 0.21,
    mats,
    audio,
    interactables,
    animated,
  } = opts;
  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = rotY;

  const rimW = 0.026;
  const wallT = 0.018;
  const dividerT = 0.032;
  const innerD = depth - rimW * 2;
  const singleW = (totalWidth - rimW * 2 - dividerT) / 2;

  // Brushed stainless top flange strips flush on countertop (y = 0..0.008)
  const flangeFront = new THREE.Mesh(new THREE.BoxGeometry(totalWidth, 0.008, rimW), mats.stainlessSteel);
  flangeFront.position.set(0, 0.004, depth / 2 - rimW / 2);
  const flangeBack = flangeFront.clone();
  flangeBack.position.z = -depth / 2 + rimW / 2;
  const flangeLeft = new THREE.Mesh(new THREE.BoxGeometry(rimW, 0.008, innerD), mats.stainlessSteel);
  flangeLeft.position.set(-totalWidth / 2 + rimW / 2, 0.004, 0);
  const flangeRight = flangeLeft.clone();
  flangeRight.position.x = totalWidth / 2 - rimW / 2;
  const dividerBridge = new THREE.Mesh(new THREE.BoxGeometry(dividerT, basinDepth + 0.004, innerD), mats.stainlessSteel);
  dividerBridge.position.set(0, -basinDepth / 2 + 0.002, 0);
  g.add(flangeFront, flangeBack, flangeLeft, flangeRight, dividerBridge);

  // Outer perimeter recessed basin walls plunging DOWN from y = 0 to y = -basinDepth
  const outerFront = new THREE.Mesh(new THREE.BoxGeometry(totalWidth - rimW, basinDepth, wallT), mats.stainlessSteel);
  outerFront.position.set(0, -basinDepth / 2, innerD / 2 + wallT / 2);
  const outerBack = outerFront.clone();
  outerBack.position.z = -innerD / 2 - wallT / 2;
  const outerLeft = new THREE.Mesh(new THREE.BoxGeometry(wallT, basinDepth, innerD + wallT * 2), mats.stainlessSteel);
  outerLeft.position.set(-totalWidth / 2 + rimW - wallT / 2, -basinDepth / 2, 0);
  const outerRight = outerLeft.clone();
  outerRight.position.x = totalWidth / 2 - rimW + wallT / 2;
  const basinFloor = new THREE.Mesh(new THREE.BoxGeometry(totalWidth - rimW, 0.016, innerD + wallT * 2), mats.stainlessSteel);
  basinFloor.position.set(0, -basinDepth, 0);
  basinFloor.receiveShadow = true;
  g.add(outerFront, outerBack, outerLeft, outerRight, basinFloor);

  // Dual stainless steel drain strainers + dual rising translucent water planes (capped well below rim!)
  const basinCentersX = [-(dividerT / 2 + singleW / 2), dividerT / 2 + singleW / 2];
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#bfeaff',
    transparent: true,
    opacity: 0.6,
    roughness: 0.08,
    metalness: 0.04,
    clearcoat: 0.9,
    depthWrite: false,
  });
  const waterPlanes: THREE.Mesh[] = [];
  const hitMeshes: THREE.Object3D[] = [flangeFront, flangeBack, dividerBridge, basinFloor];

  basinCentersX.forEach((bx) => {
    const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.01, 14), mats.chrome);
    drain.position.set(bx, -basinDepth + 0.012, -0.02);
    const drainRing = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.004, 6, 14), mats.matteBlackMetal);
    drainRing.rotation.x = Math.PI / 2;
    drainRing.position.set(bx, -basinDepth + 0.017, -0.02);
    const wp = new THREE.Mesh(new THREE.PlaneGeometry(singleW - 0.01, innerD - 0.01), waterMat);
    wp.rotation.x = -Math.PI / 2;
    wp.position.set(bx, -basinDepth + 0.02, 0);
    wp.visible = false;
    wp.renderOrder = 4;
    g.add(drain, drainRing, wp);
    waterPlanes.push(wp);
    hitMeshes.push(drain);
  });

  // Tall sculptural chrome high-arc gooseneck faucet centered behind divider + secondary rinse tap for right basin
  const faucetBase = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.03, 14), mats.chrome);
  faucetBase.position.set(0, 0.015, -depth / 2 - 0.025);
  const faucetNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.34, 12), mats.chrome);
  faucetNeck.position.set(0, 0.185, -depth / 2 - 0.025);
  const faucetArc = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.013, 8, 18, Math.PI), mats.chrome);
  faucetArc.rotation.y = Math.PI / 2;
  faucetArc.position.set(0, 0.35, -depth / 2 + 0.07);
  const faucetSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.04, 10), mats.chrome);
  faucetSpout.position.set(-0.04, 0.335, -depth / 2 + 0.16);
  const faucetLever = new THREE.Mesh(rBox(0.085, 0.014, 0.018, 0.005, 2), mats.chrome);
  faucetLever.position.set(0.055, 0.08, -depth / 2 - 0.01);

  // Sleek slim secondary water tap over the right basin so both basins fill visibly when water runs
  const secNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.24, 10), mats.chrome);
  secNeck.position.set(basinCentersX[1], 0.12, -depth / 2 - 0.02);
  const secArc = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.0085, 6, 14, Math.PI), mats.chrome);
  secArc.rotation.y = Math.PI / 2;
  secArc.position.set(basinCentersX[1], 0.24, -depth / 2 + 0.045);
  g.add(faucetBase, faucetNeck, faucetArc, faucetSpout, faucetLever, secNeck, secArc);
  hitMeshes.push(faucetNeck, faucetArc, faucetLever, secNeck);

  // Realistic animated streams hitting the recessed bottom of BOTH basins
  const streamL = createRealisticWaterStream({
    nozzleX: basinCentersX[0] * 0.45,
    nozzleY: 0.315,
    nozzleZ: -depth / 2 + 0.16,
    impactY: -basinDepth + 0.02,
    topRadius: 0.008,
    botRadius: 0.012,
    foamRadius: 0.055,
    dropletCount: 7,
  });
  const streamR = createRealisticWaterStream({
    nozzleX: basinCentersX[1],
    nozzleY: 0.23,
    nozzleZ: -depth / 2 + 0.11,
    impactY: -basinDepth + 0.02,
    topRadius: 0.006,
    botRadius: 0.009,
    foamRadius: 0.042,
    dropletCount: 5,
  });
  g.add(streamL.group, streamR.group);

  let waterOn = false;
  let fillLevel = 0;
  const minWY = -basinDepth + 0.022;
  const maxWY = -0.045; // strictly below countertop level -> NEVER overflows!

  // 3D Dishwashing visuals inside the left recessed basin (dirty dish -> 22 frothy white soap bubbles -> clean dish!)
  const sinkDishGroup = new THREE.Group();
  sinkDishGroup.position.set(basinCentersX[0], -basinDepth + 0.022, 0.01);
  sinkDishGroup.visible = false;
  g.add(sinkDishGroup);

  const sinkBowlMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.038, 0.05, 20),
    mats.ceramicOrnamental,
  );
  sinkBowlMesh.position.y = 0.025;
  const sinkPlateMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.075, 0.02, 22),
    mats.ceramicOrnamental,
  );
  sinkPlateMesh.position.y = 0.01;
  const sinkStainMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.048, 0.004, 14),
    new THREE.MeshStandardMaterial({ color: 0x8a4b1c, roughness: 0.3, transparent: true, opacity: 0.78 }),
  );
  sinkStainMesh.position.y = 0.032;
  sinkDishGroup.add(sinkBowlMesh, sinkPlateMesh, sinkStainMesh);

  const soapFoamGroup = new THREE.Group();
  soapFoamGroup.position.set(basinCentersX[0], -basinDepth + 0.055, 0.01);
  soapFoamGroup.visible = false;
  const bubbleMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.14,
    transparent: true,
    opacity: 0.88,
    clearcoat: 1.0,
  });
  const foamBubbles: THREE.Mesh[] = [];
  for (let b = 0; b < 22; b++) {
    const rad = 0.012 + (b % 4) * 0.0055;
    const bub = new THREE.Mesh(new THREE.SphereGeometry(rad, 9, 7), bubbleMat);
    const a = (b / 22) * Math.PI * 2;
    const r = (b % 5) * 0.024;
    bub.position.set(Math.cos(a) * r, (b % 3) * 0.008, Math.sin(a) * r);
    bub.userData.noShadow = true;
    soapFoamGroup.add(bub);
    foamBubbles.push(bub);
  }
  g.add(soapFoamGroup);

  let dishInSink: 'bowl' | 'plate' | null = null;
  let dishSoapy = false;
  let dishRinsedClean = false;
  let autoRinseTimer = 0;

  const sinkCtrl: SinkDishWashController & {
    tryHandleHeldDish?: () => boolean;
    onCleanDishTakenToHand?: (kind: 'bowl' | 'plate') => void;
  } = {
    placeDirtyDish: (kind) => {
      if (dishInSink !== null) return false;
      dishInSink = kind;
      dishSoapy = false;
      dishRinsedClean = false;
      autoRinseTimer = 0;
      sinkDishGroup.visible = true;
      sinkBowlMesh.visible = kind === 'bowl';
      sinkPlateMesh.visible = kind === 'plate';
      sinkStainMesh.visible = true;
      sinkStainMesh.position.y = kind === 'bowl' ? 0.048 : 0.022;
      soapFoamGroup.visible = false;
      return true;
    },
    applyDishSoap: () => {
      if (!dishInSink) return false;
      dishSoapy = true;
      dishRinsedClean = false;
      soapFoamGroup.visible = true;
      // If water is already running, hold foam visibly until user rinses or auto-rinse after 2.4s
      autoRinseTimer = waterOn ? 2.2 : 0;
      return true;
    },
    rinseClean: () => {
      if (!dishInSink || !dishSoapy) return false;
      dishSoapy = false;
      dishRinsedClean = true;
      sinkStainMesh.visible = false;
      soapFoamGroup.visible = false;
      audio.playLiquidPour(0.8);
      return true;
    },
    isWaterOn: () => waterOn,
    hasDirtyDish: () => dishInSink !== null && !dishRinsedClean,
    isSoapy: () => dishSoapy,
    hasCleanDish: () => dishInSink !== null && dishRinsedClean,
    takeCleanDish: () => {
      if (!dishInSink || !dishRinsedClean) return null;
      const k = dishInSink;
      dishInSink = null;
      dishSoapy = false;
      dishRinsedClean = false;
      sinkDishGroup.visible = false;
      soapFoamGroup.visible = false;
      return k;
    },
  };
  g.userData.sinkController = sinkCtrl;

  animated.push({
    update: (dt, elapsed) => {
      if (waterOn) {
        fillLevel = Math.min(1, fillLevel + dt * 0.2);
        streamL.update(elapsed);
        streamR.update(elapsed);
        if (dishInSink && dishSoapy && autoRinseTimer > 0) {
          autoRinseTimer -= dt;
          if (autoRinseTimer <= 0) {
            sinkCtrl.rinseClean();
          }
        }
      } else {
        fillLevel = Math.max(0, fillLevel - dt * 0.14);
      }
      const wy = minWY + fillLevel * (maxWY - minWY);
      for (let i = 0; i < waterPlanes.length; i++) {
        waterPlanes[i].visible = fillLevel > 0.01;
        if (waterPlanes[i].visible) {
          waterPlanes[i].position.y = wy;
        }
      }
      if (soapFoamGroup.visible) {
        soapFoamGroup.position.y = Math.max(-basinDepth + 0.055, wy + 0.012);
        for (let b = 0; b < foamBubbles.length; b++) {
          const s = 0.85 + Math.sin(elapsed * 7 + b * 0.8) * 0.22;
          foamBubbles[b].scale.setScalar(s);
        }
      }
    },
  });

  // Basin interaction (place dirty dish in, rinse soapy foam, or pick up sparkling clean dish)
  interactables.push({
    id: `${id}_basin_dish`,
    name: 'Lòng chậu rửa bát 2 ngăn',
    category: 'water',
    hitMeshes: [flangeFront, dividerBridge, basinFloor, sinkBowlMesh, sinkPlateMesh, soapFoamGroup],
    maxDistance: 1.6,
    getVerb: () => {
      if (dishInSink && dishRinsedClean) return 'Cầm';
      if (dishInSink && dishSoapy) return 'Rửa';
      if (!dishInSink) return waterOn ? 'Tắt' : 'Đặt';
      return waterOn ? 'Tắt' : 'Bật';
    },
    getPrompt: () => {
      if (dishInSink && dishRinsedClean) {
        return `Lấy ${dishInSink === 'bowl' ? 'bát sứ' : 'đĩa sứ'} sạch cho lên giá phơi`;
      }
      if (dishInSink && dishSoapy) {
        return waterOn ? 'Xả nước sạch trôi hết bọt xà phòng' : 'Mở vòi xả nước sạch tráng bát đĩa';
      }
      if (dishInSink && !dishSoapy) {
        return waterOn
          ? 'Đang xả nước — bấm chai nước rửa bát bên cạnh làm sủi bọt!'
          : 'Mở vòi xả nước rửa bát đĩa bẩn';
      }
      return waterOn ? `Khóa ${label}` : `Đặt bát đĩa bẩn vào chậu hoặc Mở ${label}`;
    },
    interact: () => {
      if (sinkCtrl.tryHandleHeldDish?.()) {
        return;
      }
      if (dishInSink && dishRinsedClean) {
        const cleanKind = sinkCtrl.takeCleanDish();
        if (cleanKind) {
          sinkCtrl.onCleanDishTakenToHand?.(cleanKind);
        }
        return;
      }
      if (dishInSink && dishSoapy) {
        if (!waterOn) {
          waterOn = true;
          streamL.group.visible = true;
          streamR.group.visible = true;
          audio.playSwitch(true);
          audio.setWaterFlow(1);
        }
        sinkCtrl.rinseClean();
        return;
      }
      waterOn = !waterOn;
      streamL.group.visible = waterOn;
      streamR.group.visible = waterOn;
      audio.playSwitch(waterOn);
      audio.setWaterFlow(waterOn ? 1 : -1);
    },
  });

  // Faucet tap interaction
  interactables.push({
    id,
    name: label,
    category: 'water',
    hitMeshes: [faucetBase, faucetNeck, faucetArc, faucetSpout, faucetLever, secNeck, secArc],
    maxDistance: 1.65,
    getVerb: () => (waterOn ? 'Tắt' : 'Bật'),
    getPrompt: () => {
      if (!waterOn && dishInSink && dishSoapy) return 'Mở vòi xả nước sạch trôi bọt xà phòng';
      return waterOn ? `Khóa ${label}` : `Mở ${label}`;
    },
    interact: () => {
      if (sinkCtrl.tryHandleHeldDish?.()) {
        return;
      }
      waterOn = !waterOn;
      streamL.group.visible = waterOn;
      streamR.group.visible = waterOn;
      audio.playSwitch(waterOn);
      audio.setWaterFlow(waterOn ? 1 : -1);
      if (waterOn && dishInSink && dishSoapy) {
        autoRinseTimer = 1.1;
      }
    },
  });

  return g;
}

/** Genuine hollow wooden base cabinet with interior horizontal shelves, stocked kitchenware/pipes & openable doors */
export function createHollowKitchenCabinet(opts: {
  id: string;
  label: string;
  pos: THREE.Vector3; // floor position (y = 0), centered on footprint
  rotY: number; // local +Z faces room/user
  width: number;
  height?: number;
  depth?: number;
  carcassMat: THREE.Material;
  doorMat: THREE.Material;
  shelfMat: THREE.Material;
  handleMat: THREE.Material;
  mats: MaterialLibrary;
  audio: VillaAudio;
  interactables: Interactable[];
  animated: AnimatedElement[];
  stock?: 'under_sink' | 'dishes' | 'pantry';
  hasTop?: boolean;
}): THREE.Group {
  const {
    id,
    label,
    pos,
    rotY,
    width,
    height = 0.84,
    depth = 0.62,
    carcassMat,
    doorMat,
    shelfMat,
    handleMat,
    mats,
    audio,
    interactables,
    animated,
    stock = 'dishes',
    hasTop = false,
  } = opts;
  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = rotY;

  const panelT = 0.026;
  const kickH = 0.085;
  const cabH = height - kickH;
  const innerW = Math.max(0.16, width - panelT * 2);
  const innerD = Math.max(0.16, depth - panelT * 2);

  // Recessed dark toe-kick plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width - 0.02, kickH, depth - 0.07), mats.walnutDark);
  plinth.position.set(0, kickH / 2, -0.025);
  plinth.receiveShadow = true;

  // Hollow carcass walls (bottom, back, left, right, optional top)
  const bottomP = new THREE.Mesh(new THREE.BoxGeometry(width, panelT, depth), carcassMat);
  bottomP.position.set(0, kickH + panelT / 2, 0);
  bottomP.receiveShadow = true;
  const backP = new THREE.Mesh(new THREE.BoxGeometry(width, cabH, panelT), carcassMat);
  backP.position.set(0, kickH + cabH / 2, -depth / 2 + panelT / 2);
  const leftP = new THREE.Mesh(new THREE.BoxGeometry(panelT, cabH, depth), carcassMat);
  leftP.position.set(-width / 2 + panelT / 2, kickH + cabH / 2, 0);
  leftP.castShadow = true;
  leftP.receiveShadow = true;
  const rightP = leftP.clone();
  rightP.position.x = width / 2 - panelT / 2;
  g.add(plinth, bottomP, backP, leftP, rightP);

  if (hasTop) {
    const topP = new THREE.Mesh(new THREE.BoxGeometry(width, panelT, depth), carcassMat);
    topP.position.set(0, height - panelT / 2, 0);
    g.add(topP);
  }

  const floorY = kickH + panelT;

  if (stock === 'under_sink') {
    // Chrome twin P-trap plumbing pipes descending from the 2-basin sink bottom into rear drain
    [-Math.min(0.2, innerW * 0.24), Math.min(0.2, innerW * 0.24)].forEach((px) => {
      const dropPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 10), mats.chrome);
      dropPipe.position.set(px, height - 0.31, -0.04);
      const bend = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.018, 8, 12, Math.PI), mats.chrome);
      bend.rotation.x = Math.PI;
      bend.position.set(px, height - 0.44, -0.085);
      const backPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, innerD * 0.42, 8), mats.chrome);
      backPipe.rotation.x = Math.PI / 2;
      backPipe.position.set(px, height - 0.41, -innerD * 0.28);
      g.add(dropPipe, bend, backPipe);
    });
    // Lower half-depth wooden organizer shelf with cleaning bottles & folded kitchen towels
    const lowShelf = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.022, innerD * 0.65), shelfMat);
    lowShelf.position.set(0, floorY + 0.24, 0.04);
    g.add(lowShelf);

    const bottleColors = [mats.leafBladeBright, mats.ceramicWhite, mats.brushedBrass];
    for (let i = 0; i < 3; i++) {
      const bx = -innerW * 0.28 + i * (innerW * 0.22);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.17, 10), bottleColors[i]);
      b.position.set(bx, floorY + 0.085, 0.05);
      g.add(b);
    }
    const towelStack = new THREE.Mesh(rBox(0.22, 0.08, 0.2, 0.015, 2), mats.linenCream);
    towelStack.position.set(innerW * 0.22, floorY + 0.295, 0.04);
    g.add(towelStack);
  } else if (stock === 'dishes') {
    // Mid wooden shelf stocked with ceramic plate stacks, bowls & lower stainless cooking pot
    const midY = floorY + (cabH - panelT) * 0.48;
    const midShelf = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.024, innerD - 0.04), shelfMat);
    midShelf.position.set(0, midY, -0.01);
    g.add(midShelf);

    // Stacked ceramic dinner plates on shelf
    const plateCols = width > 0.72 ? [-innerW * 0.26, innerW * 0.22] : [0];
    plateCols.forEach((px) => {
      for (let p = 0; p < 5; p++) {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.016, 14), mats.ceramicWhite);
        plate.position.set(px, midY + 0.02 + p * 0.019, 0.02);
        g.add(plate);
      }
    });
    // Stainless steel stockpot + lid on lower floor
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.14, 16), mats.stainlessSteel);
    pot.position.set(-innerW * 0.16, floorY + 0.07, 0.02);
    const potLid = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.014, 16), mats.chrome);
    potLid.position.set(-innerW * 0.16, floorY + 0.145, 0.02);
    g.add(pot, potLid);
    if (width > 0.68) {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.06, 0.075, 14), mats.ceramicOrnamental);
      bowl.position.set(innerW * 0.24, floorY + 0.038, 0.02);
      g.add(bowl);
    }
  } else {
    // Pantry storage: 2 interior wooden shelves with glass jars, spice bottles & woven basket
    const s1Y = floorY + (cabH - panelT) * 0.34;
    const s2Y = floorY + (cabH - panelT) * 0.66;
    [s1Y, s2Y].forEach((sy) => {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.022, innerD - 0.04), shelfMat);
      sh.position.set(0, sy, -0.01);
      g.add(sh);
    });
    const basket = new THREE.Mesh(rBox(Math.min(0.32, innerW * 0.65), 0.15, 0.28, 0.018, 2), mats.potWood);
    basket.position.set(0, floorY + 0.078, 0.02);
    g.add(basket);
    const jarCount = width > 0.72 ? 4 : 2;
    for (let j = 0; j < jarCount; j++) {
      const jx = -innerW * 0.32 + (j / Math.max(1, jarCount - 1)) * (innerW * 0.64);
      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.038, 0.14, 10),
        j % 2 === 0 ? mats.ceramicWhite : mats.potTerracotta,
      );
      jar.position.set(jx, s1Y + 0.08, 0.02);
      const spice = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.11, 10), mats.brushedBrass);
      spice.position.set(jx, s2Y + 0.066, 0.02);
      g.add(jar, spice);
    }
  }

  // Hinged front cabinet doors (single door or symmetrical double doors)
  const doorH = cabH - 0.024;
  const doorY = kickH + cabH / 2;
  const doorZ = depth / 2 + 0.012;
  const doorPivots: { pivot: THREE.Group; openAngle: number }[] = [];
  const hitMeshes: THREE.Object3D[] = [];

  if (width > 0.62) {
    const leafW = width / 2 - 0.016;
    // Left door
    const leftPivot = new THREE.Group();
    leftPivot.position.set(-width / 2 + 0.01, doorY, doorZ);
    const leftLeaf = new THREE.Mesh(rBox(leafW, doorH, 0.028, 0.008, 2), doorMat);
    leftLeaf.position.x = leafW / 2;
    leftLeaf.castShadow = true;
    leftLeaf.receiveShadow = true;
    const leftHandle = new THREE.Mesh(rBox(0.018, 0.15, 0.028, 0.006, 2), handleMat);
    leftHandle.position.set(leafW - 0.045, doorH * 0.24, 0.024);
    const leftHandleProxy = addHandleHitProxy(leftPivot, leafW - 0.045, doorH * 0.24, 0.03, 0.16, 0.26, 0.14);
    leftPivot.add(leftLeaf, leftHandle);
    g.add(leftPivot);
    doorPivots.push({ pivot: leftPivot, openAngle: -Math.PI * 0.56 });
    hitMeshes.push(leftHandle, leftHandleProxy);

    // Right door
    const rightPivot = new THREE.Group();
    rightPivot.position.set(width / 2 - 0.01, doorY, doorZ);
    const rightLeaf = new THREE.Mesh(rBox(leafW, doorH, 0.028, 0.008, 2), doorMat);
    rightLeaf.position.x = -leafW / 2;
    rightLeaf.castShadow = true;
    rightLeaf.receiveShadow = true;
    const rightHandle = new THREE.Mesh(rBox(0.018, 0.15, 0.028, 0.006, 2), handleMat);
    rightHandle.position.set(-(leafW - 0.045), doorH * 0.24, 0.024);
    const rightHandleProxy = addHandleHitProxy(rightPivot, -(leafW - 0.045), doorH * 0.24, 0.03, 0.16, 0.26, 0.14);
    rightPivot.add(rightLeaf, rightHandle);
    g.add(rightPivot);
    doorPivots.push({ pivot: rightPivot, openAngle: Math.PI * 0.56 });
    hitMeshes.push(rightHandle, rightHandleProxy);
  } else {
    const leafW = width - 0.02;
    const pivot = new THREE.Group();
    pivot.position.set(-width / 2 + 0.01, doorY, doorZ);
    const leaf = new THREE.Mesh(rBox(leafW, doorH, 0.028, 0.008, 2), doorMat);
    leaf.position.x = leafW / 2;
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    const handle = new THREE.Mesh(rBox(0.018, 0.15, 0.028, 0.006, 2), handleMat);
    handle.position.set(leafW - 0.045, doorH * 0.24, 0.024);
    const handleProxy = addHandleHitProxy(pivot, leafW - 0.045, doorH * 0.24, 0.03, 0.16, 0.26, 0.14);
    pivot.add(leaf, handle);
    g.add(pivot);
    doorPivots.push({ pivot, openAngle: -Math.PI * 0.56 });
    hitMeshes.push(handle, handleProxy);
  }

  let isOpen = false;
  animated.push({
    update: (dt) => {
      for (let i = 0; i < doorPivots.length; i++) {
        const dp = doorPivots[i];
        dp.pivot.rotation.y = THREE.MathUtils.damp(dp.pivot.rotation.y, isOpen ? dp.openAngle : 0, 7.5, dt);
      }
    },
  });

  interactables.push({
    id,
    name: label,
    category: 'cabinet',
    hitMeshes,
    maxDistance: 1.55,
    getPrompt: () => (isOpen ? `Đóng ${label}` : `Mở ${label}`),
    interact: () => {
      isOpen = !isOpen;
      audio.playCabinet(isOpen);
    },
  });

  return g;
}

/** Grounded composite potted indoor plant with diverse botanical species & compact sculpted 3D leaves (wall-safe!) */
export function createPottedPlant(
  mats: MaterialLibrary,
  scale = 1.0,
  potStyle: 'wood' | 'terracotta' | 'ceramic' = 'wood',
  species: PlantSpecies = 'auto',
): THREE.Group {
  const speciesPool: Exclude<PlantSpecies, 'auto'>[] = ['dracaena', 'monstera', 'palm', 'snake', 'ficus'];
  const chosenSpecies = species === 'auto' ? speciesPool[plantAutoCounter++ % speciesPool.length] : species;

  const plant = new THREE.Group();
  const potMat =
    potStyle === 'wood'
      ? mats.potWood
      : potStyle === 'terracotta'
        ? mats.potTerracotta
        : mats.potCeramic;

  // Distinct planter silhouette per species
  const potTopR = chosenSpecies === 'snake' ? 0.19 * scale : chosenSpecies === 'palm' ? 0.23 * scale : 0.22 * scale;
  const potBotR = chosenSpecies === 'snake' ? 0.165 * scale : 0.155 * scale;
  const potH = chosenSpecies === 'snake' ? 0.46 * scale : chosenSpecies === 'monstera' ? 0.38 * scale : 0.41 * scale;
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(potTopR, potBotR, potH, 22), potMat);
  pot.position.y = potH * 0.5;
  pot.castShadow = true;
  pot.receiveShadow = true;
  plant.add(pot);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(potTopR - 0.004 * scale, 0.018 * scale, 10, 24), potMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = potH - 0.01 * scale;
  plant.add(rim);

  const collarMat = potStyle === 'ceramic' ? mats.brushedBrass : potStyle === 'wood' ? mats.walnutDark : potMat;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(potTopR * 0.94, 0.008 * scale, 8, 24), collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = potH * 0.78;
  const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(potBotR * 1.04, potBotR * 1.08, 0.03 * scale, 20), collarMat);
  baseRing.position.y = 0.015 * scale;
  plant.add(collar, baseRing);

  const soilY = potH - 0.025 * scale;
  const soil = new THREE.Mesh(
    new THREE.CylinderGeometry(potTopR * 0.88, potTopR * 0.88, 0.036 * scale, 14),
    mats.barkWood,
  );
  soil.position.y = soilY;
  plant.add(soil);

  // Smooth river pebbles
  for (let p = 0; p < 6; p++) {
    const pa = (p / 6) * Math.PI * 2 + 0.3;
    const pr = potTopR * 0.42 + (p % 2) * 0.022 * scale;
    const pebble = new THREE.Mesh(new THREE.SphereGeometry(0.02 * scale, 8, 6), mats.stonePaver);
    pebble.scale.set(1.25, 0.55, 0.95);
    pebble.position.set(Math.cos(pa) * pr, soilY + 0.02 * scale, Math.sin(pa) * pr);
    plant.add(pebble);
  }

  if (chosenSpecies === 'snake') {
    // Upright architectural Sansevieria sword blades
    const bladeGeoTall = createBotanicalLeafGeo(0.72 * scale, 0.082 * scale);
    const bladeGeoMed = createBotanicalLeafGeo(0.54 * scale, 0.076 * scale);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + (i % 2) * 0.2;
      const r = (0.028 + (i % 3) * 0.032) * scale;
      const blade = new THREE.Mesh(
        i % 2 === 0 ? bladeGeoTall : bladeGeoMed,
        i % 3 === 0 ? mats.leafBladeBright : mats.leafBladeDark,
      );
      blade.position.set(Math.cos(a) * r, soilY + 0.01 * scale, Math.sin(a) * r);
      blade.rotation.y = a;
      blade.rotation.x = 0.04 + (i % 3) * 0.045;
      blade.rotation.z = ((i % 2) * 2 - 1) * 0.07;
      blade.castShadow = true;
      plant.add(blade);
    }
  } else if (chosenSpecies === 'monstera') {
    // Sculptural heart-shaped tropical leaves kept compact within canopy radius <= 0.33m * scale
    const bigLeaf = createBotanicalLeafGeo(0.32 * scale, 0.23 * scale);
    const medLeaf = createBotanicalLeafGeo(0.25 * scale, 0.18 * scale);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.39996;
      const stemH = (0.24 + (i % 3) * 0.11) * scale;
      const holder = new THREE.Group();
      holder.position.set(Math.cos(a) * 0.022 * scale, soilY + 0.01 * scale, Math.sin(a) * 0.022 * scale);
      holder.rotation.y = a;
      const petiole = new THREE.Mesh(new THREE.CylinderGeometry(0.005 * scale, 0.009 * scale, stemH, 6), mats.foliageDeep);
      petiole.position.set(0, stemH * 0.48, stemH * 0.16);
      petiole.rotation.x = 0.36;
      petiole.castShadow = true;
      const blade = new THREE.Mesh(i < 5 ? bigLeaf : medLeaf, i % 3 === 0 ? mats.leafBladeBright : mats.leafBladeDark);
      blade.position.set(0, stemH * 0.9, stemH * 0.32);
      blade.rotation.x = 0.56 + (i % 3) * 0.12;
      blade.castShadow = true;
      holder.add(petiole, blade);
      plant.add(holder);
    }
  } else if (chosenSpecies === 'palm') {
    // Graceful upright-arching Areca feather palm fronds (compact spread <= 0.34m * scale)
    const frondLeaf = createBotanicalLeafGeo(0.46 * scale, 0.095 * scale);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.39996;
      const tilt = 0.2 + (i % 4) * 0.11;
      const holder = new THREE.Group();
      holder.position.set(Math.cos(a) * 0.02 * scale, soilY + 0.01 * scale, Math.sin(a) * 0.02 * scale);
      holder.rotation.y = a;
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.005 * scale, 0.008 * scale, 0.32 * scale, 6), mats.foliageBright);
      stalk.position.set(0, 0.16 * scale, 0.05 * scale);
      stalk.rotation.x = tilt;
      const frond = new THREE.Mesh(frondLeaf, i % 2 === 0 ? mats.leafBladeBright : mats.leafBladeDark);
      frond.position.set(0, 0.3 * scale, 0.1 * scale);
      frond.rotation.x = tilt + 0.32;
      frond.castShadow = true;
      holder.add(stalk, frond);
      plant.add(holder);
    }
  } else if (chosenSpecies === 'ficus') {
    // Slender branched Ficus indoor tree with compact tiered canopy
    const fLeaf = createBotanicalLeafGeo(0.2 * scale, 0.115 * scale);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.014 * scale, 0.023 * scale, 0.76 * scale, 8), mats.barkWood);
    trunk.position.y = soilY + 0.38 * scale;
    trunk.castShadow = true;
    plant.add(trunk);
    const branches = [
      { a: 0.4, y: 0.42, len: 0.2 },
      { a: 2.3, y: 0.56, len: 0.19 },
      { a: 4.1, y: 0.48, len: 0.18 },
      { a: 5.5, y: 0.68, len: 0.16 },
      { a: 1.2, y: 0.76, len: 0.14 },
    ];
    branches.forEach((br, bi) => {
      const bg = new THREE.Group();
      bg.position.set(0, soilY + br.y * scale, 0);
      bg.rotation.y = br.a;
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.006 * scale, 0.009 * scale, br.len * scale, 6), mats.barkWood);
      limb.position.set(0, br.len * 0.42 * scale, br.len * 0.25 * scale);
      limb.rotation.x = 0.55;
      bg.add(limb);
      for (let li = 0; li < 5; li++) {
        const leaf = new THREE.Mesh(fLeaf, (li + bi) % 3 === 0 ? mats.leafBladeBright : mats.leafBladeDark);
        leaf.position.set(
          Math.sin(li * 1.9) * 0.07 * scale,
          (br.len * 0.65 + (li % 2) * 0.05) * scale,
          (br.len * 0.42 + li * 0.022) * scale,
        );
        leaf.rotation.set(0.38 + li * 0.1, li * 1.2, (li % 2 - 0.5) * 0.2);
        leaf.castShadow = true;
        bg.add(leaf);
      }
      plant.add(bg);
    });
  } else {
    // Classic multi-cane Dracaena with compact rosettes of veined blades
    const leafGeoLarge = createBotanicalLeafGeo(0.28 * scale, 0.13 * scale);
    const leafGeoMed = createBotanicalLeafGeo(0.22 * scale, 0.105 * scale);
    const leafGeoSmall = createBotanicalLeafGeo(0.16 * scale, 0.08 * scale);
    const stemSpecs = [
      { angle: 0.2, dist: 0.025 * scale, h: 0.52 * scale, tilt: 0.1 },
      { angle: 2.1, dist: 0.042 * scale, h: 0.42 * scale, tilt: 0.15 },
      { angle: 3.9, dist: 0.04 * scale, h: 0.36 * scale, tilt: 0.16 },
      { angle: 5.3, dist: 0.028 * scale, h: 0.28 * scale, tilt: 0.18 },
    ];
    stemSpecs.forEach((st, sIdx) => {
      const stemGroup = new THREE.Group();
      stemGroup.position.set(Math.cos(st.angle) * st.dist, soilY + 0.01 * scale, Math.sin(st.angle) * st.dist);
      stemGroup.rotation.z = -Math.cos(st.angle) * st.tilt;
      stemGroup.rotation.x = Math.sin(st.angle) * st.tilt;
      const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.01 * scale, 0.017 * scale, st.h, 8), mats.barkWood);
      cane.position.y = st.h * 0.5;
      cane.castShadow = true;
      stemGroup.add(cane);
      const leavesOnStem = sIdx === 0 ? 8 : 6;
      for (let li = 0; li < leavesOnStem; li++) {
        const t = li / Math.max(1, leavesOnStem - 1);
        const goldenAngle = li * 2.39996 + sIdx * 1.45;
        const leafHolder = new THREE.Group();
        leafHolder.position.set(0, st.h * (0.38 + t * 0.62), 0);
        leafHolder.rotation.y = goldenAngle;
        const petioleLen = (0.055 + (1 - t) * 0.04) * scale;
        const petiole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.004 * scale, 0.006 * scale, petioleLen, 5),
          mats.foliageDeep,
        );
        petiole.position.set(0, petioleLen * 0.45, petioleLen * 0.28);
        petiole.rotation.x = 0.54;
        const geo = t < 0.38 ? leafGeoLarge : t < 0.78 ? leafGeoMed : leafGeoSmall;
        const blade = new THREE.Mesh(geo, (li + sIdx) % 3 === 0 ? mats.leafBladeBright : mats.leafBladeDark);
        blade.position.set(0, petioleLen * 0.72, petioleLen * 0.46);
        blade.rotation.x = 0.28 + (1 - t) * 0.48;
        blade.rotation.z = ((li % 2) * 2 - 1) * 0.08;
        blade.castShadow = true;
        blade.receiveShadow = true;
        leafHolder.add(petiole, blade);
        stemGroup.add(leafHolder);
      }
      plant.add(stemGroup);
    });
  }

  plant.add(createContactShadow(mats, 0.62 * scale, 0.62 * scale, 0.005, 0.46));
  return plant;
}

/** Framed modern gallery artwork with beveled brass-trimmed walnut frame & wall-mounted warm golden picture light bar */
export function createFramedArt(
  mats: MaterialLibrary,
  textureIdx: number,
  w = 0.75,
  h = 0.92,
  addRealLight = false,
  houseId: HouseId = 'house_01',
): THREE.Group {
  const frame = new THREE.Group();
  const outerMat =
    houseId === 'house_02'
      ? mats.mahoganyOrnateDoor
      : houseId === 'house_03'
        ? mats.matteBlackMetal
        : houseId === 'house_04'
          ? mats.brushedBrass
          : mats.walnutDark;
  const trimMat =
    houseId === 'house_02' || houseId === 'house_04'
      ? mats.polishedGold
      : houseId === 'house_03'
        ? mats.chrome
        : mats.brushedBrass;
  const outer = new THREE.Mesh(rBox(w + 0.09, h + 0.09, 0.036, 0.01, 2), outerMat);
  const brassInlay = new THREE.Mesh(rBox(w + 0.055, h + 0.055, 0.04, 0.006, 2), trimMat);
  const ivoryMat = new THREE.Mesh(rBox(w + 0.03, h + 0.03, 0.042, 0.004, 2), mats.ceramicWhite);
  const artPool =
    houseId === 'house_02'
      ? mats.artTexturesH2
      : houseId === 'house_03'
        ? mats.artTexturesH3
        : houseId === 'house_04'
          ? mats.artTexturesH4
          : mats.artTextures;
  const canvasMat = new THREE.MeshStandardMaterial({
    map: artPool[textureIdx % artPool.length],
    roughness: 0.62,
  });
  const art = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, h - 0.02), canvasMat);
  art.position.z = 0.022;
  frame.add(outer, brassInlay, ivoryMat, art);

  // Wall-mounted warm golden linear picture light bar above frame (đèn thanh ánh sáng vàng gắn tường chiếu vào tranh!)
  const barY = h / 2 + 0.14;
  const barW = w * 0.72;
  const mountPlate = new THREE.Mesh(rBox(0.16, 0.045, 0.022, 0.006, 2), mats.brushedBrass);
  mountPlate.position.set(0, barY, 0.0);
  [-barW * 0.34, barW * 0.34].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.17, 8), mats.brushedBrass);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(ax, barY, 0.085);
    frame.add(arm);
  });
  const hood = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.02, barW, 12, 1, false, 0, Math.PI * 1.2),
    mats.brushedBrass,
  );
  hood.rotation.z = Math.PI / 2;
  hood.rotation.x = -0.4;
  hood.position.set(0, barY, 0.165);
  const bulbTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, barW - 0.04, 10),
    new THREE.MeshStandardMaterial({
      color: 0xfff0c4,
      emissive: 0xffc654,
      emissiveIntensity: 3.2,
      roughness: 0.15,
    }),
  );
  bulbTube.rotation.z = Math.PI / 2;
  bulbTube.position.set(0, barY - 0.008, 0.162);
  frame.add(mountPlate, hood, bulbTube);

  // Subtle warm golden light wash projected across the painting surface
  const washMat = new THREE.MeshBasicMaterial({
    color: 0xffd278,
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const wash = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.04, h + 0.04), washMat);
  wash.position.set(0, 0.02, 0.026);
  wash.userData.noShadow = true;
  frame.add(wash);

  // Faint Fresnel-feathered volumetric light fan grazing softly down from the picture light bar
  const picBeamH = h * 0.94;
  const picBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(barW * 0.36, w * 0.56, picBeamH, 16, 1, true),
    mats.createVolumetricBeamMat(0xffd782, 0.092),
  );
  picBeam.scale.set(1.0, 1.0, 0.36);
  picBeam.position.set(0, barY - picBeamH * 0.5 - 0.01, 0.125);
  picBeam.rotation.x = 0.11;
  picBeam.userData.noShadow = true;
  frame.add(picBeam);

  const picHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: mats.lightHaloTex,
      color: 0xffd47a,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  picHalo.position.set(0, barY - 0.02, 0.175);
  picHalo.scale.set(barW * 1.15, 0.32, 1);
  picHalo.userData.noShadow = true;
  frame.add(picHalo);

  if (addRealLight) {
    const picLight = new THREE.PointLight(0xffcb6b, 0.85, 2.6, 2);
    picLight.position.set(0, barY - 0.1, 0.24);
    frame.add(picLight);
  }

  return frame;
}

/** Warm glowing dome table lamp (signature glowing orbs seen throughout the attached blueprint!) */
export function createGlowingDomeLamp(opts: {
  id: string;
  label: string;
  mats: MaterialLibrary;
  audio: VillaAudio;
  interactables: Interactable[];
  lightRegistry: { set: (on: boolean) => void; isOn: () => boolean }[];
  pointLightList: THREE.PointLight[];
  addRealLight?: boolean;
  scale?: number;
}): THREE.Group {
  const { id, label, mats, audio, interactables, lightRegistry, pointLightList, addRealLight = true, scale = 1.0 } =
    opts;
  const g = new THREE.Group();

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09 * scale, 0.11 * scale, 0.08 * scale, 14),
    mats.brushedBrass,
  );
  base.position.y = 0.04 * scale;
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018 * scale, 0.018 * scale, 0.18 * scale, 10),
    mats.brushedBrass,
  );
  stem.position.y = 0.16 * scale;

  const shadeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fff5e0'),
    emissive: new THREE.Color('#ffb84d'),
    emissiveIntensity: 1.9,
    roughness: 0.35,
  });
  const shade = new THREE.Mesh(new THREE.SphereGeometry(0.145 * scale, 16, 12), shadeMat);
  shade.scale.set(1.05, 0.88, 1.05);
  shade.position.y = 0.31 * scale;

  // Soft radial atmospheric halo + pooled warm downward light cone around the glowing glass dome
  const domeHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: mats.lightHaloTex,
      color: 0xffce7d,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  domeHalo.position.y = 0.31 * scale;
  domeHalo.scale.set(0.76 * scale, 0.76 * scale, 1);
  domeHalo.userData.noShadow = true;

  const domeBeamH = 0.36 * scale;
  const domeBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11 * scale, 0.38 * scale, domeBeamH, 14, 1, true),
    mats.createVolumetricBeamMat(0xffcf82, 0.085),
  );
  domeBeam.position.y = 0.28 * scale - domeBeamH / 2;
  domeBeam.userData.noShadow = true;

  g.add(base, stem, shade, domeHalo, domeBeam);

  let pt: THREE.PointLight | null = null;
  if (addRealLight) {
    pt = new THREE.PointLight(0xffc97a, 1.05, 5.2, 2);
    pt.position.y = 0.42 * scale;
    g.add(pt);
    pointLightList.push(pt);
  }

  let on = true;
  const setOn = (val: boolean) => {
    on = val;
    shadeMat.emissiveIntensity = on ? 1.65 : 0.05;
    domeHalo.visible = on;
    domeBeam.visible = on;
    if (pt) pt.intensity = on ? 1.05 : 0;
  };
  lightRegistry.push({ set: setOn, isOn: () => on });

  interactables.push({
    id,
    name: label,
    category: 'light',
    hitMeshes: [shade, base],
    maxDistance: 1.65,
    getPrompt: () => (on ? `Tắt ${label}` : `Bật ${label}`),
    interact: () => {
      setOn(!on);
      audio.playSwitch(on);
    },
  });

  return g;
}

/** Forest-green velvet barrel accent armchair (4 in Living Room) */
export function createBarrelArmchair(opts: {
  id: string;
  label: string;
  pos: THREE.Vector3;
  rotY: number;
  mats: MaterialLibrary;
  colliders: ColliderBox[];
  interactables: Interactable[];
  callbacks: FurnitureCallbacks;
  accentFabric?: THREE.Material;
  style?: 'curved_emerald' | 'modern_block';
}): THREE.Group {
  const { id, label, pos, rotY, mats, colliders, interactables, callbacks, accentFabric, style = 'curved_emerald' } = opts;
  const fabric = accentFabric ?? mats.velvetEmerald;
  const chair = new THREE.Group();
  chair.position.copy(pos);
  chair.rotation.y = rotY;

  let hitSeat: THREE.Mesh;
  let hitBack: THREE.Mesh;

  if (style === 'modern_block') {
    // Architectural modern blocky armchair matching House 02's L-sectional sofa (low walnut plinth, wide block arms, plush squared cushion & pillow)
    const plinth = new THREE.Mesh(rBox(0.92, 0.14, 0.88, 0.02, 2), mats.walnutDark);
    plinth.position.set(0, 0.11, 0);
    plinth.castShadow = true;
    const seat = new THREE.Mesh(rBox(0.68, 0.25, 0.78, 0.055, 3), fabric);
    seat.position.set(0, 0.3, 0.05);
    seat.castShadow = true;
    seat.receiveShadow = true;
    const back = new THREE.Mesh(rBox(0.92, 0.66, 0.24, 0.06, 3), fabric);
    back.position.set(0, 0.56, -0.32);
    back.castShadow = true;
    const armL = new THREE.Mesh(rBox(0.18, 0.44, 0.88, 0.05, 3), fabric);
    armL.position.set(-0.37, 0.46, 0);
    armL.castShadow = true;
    const armR = armL.clone();
    armR.position.x = 0.37;
    const pillow = new THREE.Mesh(rBox(0.36, 0.3, 0.14, 0.045, 3), mats.linenCream);
    pillow.position.set(0, 0.56, -0.14);
    pillow.rotation.x = 0.22;
    pillow.castShadow = true;
    chair.add(plinth, seat, back, armL, armR, pillow, createContactShadow(mats, 1.12, 1.08, 0.024, 0.48));
    hitSeat = seat;
    hitBack = back;
  } else {
    // Curved barrel armchair matching House 01's emerald curved sofa
    [
      [-0.28, -0.26],
      [0.28, -0.26],
      [-0.28, 0.26],
      [0.28, 0.26],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.016, 0.22, 8), mats.walnutDark);
      leg.position.set(lx, 0.11, lz);
      chair.add(leg);
    });

    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.39, 0.24, 18), fabric);
    seat.position.y = 0.33;
    seat.castShadow = true;
    seat.receiveShadow = true;
    chair.add(seat);

    const back = new THREE.Mesh(
      new THREE.CylinderGeometry(0.44, 0.44, 0.46, 20, 1, false, -Math.PI * 0.72, Math.PI * 1.44),
      fabric,
    );
    back.position.y = 0.56;
    back.rotation.y = Math.PI;
    back.castShadow = true;
    chair.add(back);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.41, 0.065, 10, 20, Math.PI * 1.42),
      fabric,
    );
    rim.rotation.x = Math.PI / 2;
    rim.rotation.z = Math.PI * 0.79;
    rim.position.y = 0.78;
    chair.add(rim, createContactShadow(mats, 1.04, 1.04, 0.029, 0.45));
    hitSeat = seat;
    hitBack = back;
  }

  const seat = hitSeat;
  const back = hitBack;

  colliders.push({
    id: `col_${id}`,
    minX: pos.x - 0.45,
    maxX: pos.x + 0.45,
    minZ: pos.z - 0.45,
    maxZ: pos.z + 0.45,
    active: true,
  });

  const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
  interactables.push({
    id,
    name: label,
    category: 'seat',
    hitMeshes: [seat, back],
    maxDistance: 1.75,
    getPrompt: () => `Ngồi lên ${label}`,
    interact: () => {
      callbacks.onEnterPosture({
        kind: 'sitting',
        label: `Đang ngồi trên ${label}`,
        targetPos: new THREE.Vector3(pos.x, 1.08, pos.z),
        lookTarget: new THREE.Vector3(pos.x + forward.x * 2.8, 1.05, pos.z + forward.z * 2.8),
        returnPos: new THREE.Vector3(pos.x + forward.x * 0.95, 1.65, pos.z + forward.z * 0.95),
        returnYaw: rotY,
      });
    },
  });

  return chair;
}

/** Composite Luxury Bed with White Duvet, Velvet Folded Runner & Accent Pillows */
export function createBlueprintBed(opts: {
  id: string;
  label: string;
  pos: THREE.Vector3;
  rotY: number;
  width: number;
  length: number;
  mats: MaterialLibrary;
  colliders: ColliderBox[];
  interactables: Interactable[];
  callbacks: FurnitureCallbacks;
  accentFabric?: THREE.Material;
  headboardStyle?: 'tufted_emerald' | 'channeled_crimson' | 'modern_charcoal' | 'champagne_gold';
}): THREE.Group {
  const { id, label, pos, rotY, width, length, mats, colliders, interactables, callbacks, accentFabric, headboardStyle = 'tufted_emerald' } = opts;
  const fabric = accentFabric ?? mats.velvetEmerald;
  const bed = new THREE.Group();
  bed.position.copy(pos);
  bed.rotation.y = rotY;

  // Beveled bed plinth frame with distinct per-house wood & trim finish
  const frameMat =
    headboardStyle === 'modern_charcoal'
      ? mats.glossyBlackWood
      : headboardStyle === 'channeled_crimson'
        ? mats.walnutDark
        : headboardStyle === 'champagne_gold'
          ? mats.linenSand
          : mats.walnutWood;
  const frame = new THREE.Mesh(rBox(width + 0.14, 0.26, length + 0.14, 0.028, 3), frameMat);
  frame.position.y = 0.15;
  frame.castShadow = true;
  frame.receiveShadow = true;
  bed.add(frame);

  // Softly beveled upholstered headboard with inlaid trim frame & distinct per-house motif
  const hbH =
    headboardStyle === 'channeled_crimson'
      ? 1.28
      : headboardStyle === 'modern_charcoal' || headboardStyle === 'champagne_gold'
        ? 1.24
        : 1.15;
  const hbY = hbH * 0.52 + 0.03;
  const headboard = new THREE.Mesh(
    rBox(width + 0.22, hbH, 0.14, 0.036, 3),
    headboardStyle === 'modern_charcoal'
      ? mats.glossyBlackWood
      : headboardStyle === 'champagne_gold'
        ? mats.linenCream
        : mats.walnutDark,
  );
  headboard.position.set(0, hbY, -length / 2 - 0.04);
  headboard.castShadow = true;
  const hbTrim = new THREE.Mesh(
    rBox(width + 0.08, hbH - 0.16, 0.152, 0.02, 2),
    headboardStyle === 'channeled_crimson' || headboardStyle === 'champagne_gold'
      ? mats.polishedGold
      : headboardStyle === 'modern_charcoal'
        ? mats.chrome
        : mats.brushedBrass,
  );
  hbTrim.position.set(0, hbY + 0.02, -length / 2 - 0.04);
  bed.add(headboard, hbTrim);

  if (headboardStyle === 'modern_charcoal') {
    // House 03 signature horizontal architectural twin upholstered bolster slabs
    [0.48, 0.88].forEach((py, rowIdx) => {
      const slab = new THREE.Mesh(
        rBox(width - 0.04, 0.36, 0.085, 0.035, 3),
        rowIdx === 0 ? fabric : mats.linenSand,
      );
      slab.position.set(0, py, -length / 2 + 0.03);
      slab.castShadow = true;
      bed.add(slab);
    });
  } else if (headboardStyle === 'champagne_gold') {
    // House 04 signature wide soft champagne-linen fluted headboard with vertical gold accent ribs
    const ribs = 7;
    const ribW = (width - 0.04) / ribs;
    for (let r = 0; r < ribs; r++) {
      const cushion = new THREE.Mesh(rBox(ribW - 0.016, 0.98, 0.08, 0.032, 3), mats.linenCream);
      cushion.position.set(-((ribs - 1) / 2) * ribW + r * ribW, 0.68, -length / 2 + 0.032);
      cushion.castShadow = true;
      bed.add(cushion);
      if (r < ribs - 1) {
        const gLine = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.94, 0.025), mats.polishedGold);
        gLine.position.set(-((ribs - 1) / 2) * ribW + (r + 0.5) * ribW, 0.68, -length / 2 + 0.068);
        bed.add(gLine);
      }
    }
  } else {
    const hbPanels = headboardStyle === 'channeled_crimson' ? 9 : 5;
    const panelW = (width - 0.02) / hbPanels;
    for (let p = 0; p < hbPanels; p++) {
      const cushionPanel = new THREE.Mesh(
        rBox(panelW - 0.018, headboardStyle === 'channeled_crimson' ? 1.04 : 0.9, 0.075, 0.03, 3),
        headboardStyle === 'channeled_crimson' ? (p % 2 === 0 ? fabric : mats.linenCream) : mats.linenSand,
      );
      cushionPanel.position.set(
        -((hbPanels - 1) / 2) * panelW + p * panelW,
        headboardStyle === 'channeled_crimson' ? 0.7 : 0.64,
        -length / 2 + 0.03,
      );
      cushionPanel.castShadow = true;
      bed.add(cushionPanel);
    }
  }

  // Soft rounded plush white mattress base
  const duvet = new THREE.Mesh(rBox(width, 0.27, length - 0.06, 0.078, 4), mats.bedDuvet);
  duvet.position.set(0, 0.41, 0.02);
  duvet.castShadow = true;
  duvet.receiveShadow = true;
  bed.add(duvet);

  // =========================================================================
  // DEFORMABLE SLEEPING HEAD PILLOW ("đầu đè làm lõm gối đầu 1 chút")
  // + UPRIGHT EURO SHAMS + ACCENT THROW PILLOWS
  // =========================================================================
  // Two upright backrest Euro-sham cushions leaning against the headboard
  [-width * 0.25, width * 0.25].forEach((px) => {
    const pSham = new THREE.Mesh(rBox(width * 0.38, 0.22, 0.34, 0.062, 3), mats.linenSand);
    pSham.position.set(px, 0.66, -length / 2 + 0.19);
    pSham.rotation.x = 0.36;
    pSham.castShadow = true;
    bed.add(pSham);
  });

  // Central Subdivided Deformable Head Pillow positioned directly beneath Kjjm's head (z = -length / 2 + 0.36)
  const pillowW = Math.min(0.82, Math.max(0.56, width * 0.52));
  const pillowD = 0.44;
  const pillowThick = 0.155;
  const pSegX = 20;
  const pSegZ = 14;
  const pillowGeo = new THREE.BoxGeometry(pillowW, pillowThick, pillowD, pSegX, 2, pSegZ);
  const pPosAttr = pillowGeo.attributes.position as THREE.BufferAttribute;
  const pVertCount = pPosAttr.count;
  const pillowRestPos = new Float32Array(pVertCount * 3);
  const pillowIndentPos = new Float32Array(pVertCount * 3);

  for (let v = 0; v < pVertCount; v++) {
    const vx = pPosAttr.getX(v);
    const vy = pPosAttr.getY(v);
    const vz = pPosAttr.getZ(v);
    const nx = vx / (pillowW * 0.5); // -1..1
    const nz = vz / (pillowD * 0.5); // -1..1
    const ny = vy / (pillowThick * 0.5); // -1..1

    // Sculpt soft plump elliptical pillow silhouette (rounded corners & puffed center dome)
    const edgeFactor = Math.max(0, 1 - 0.55 * (nx * nx * 0.85 + nz * nz * 0.85));
    const domeLift = Math.max(0, 1 - (nx * nx + nz * nz)) * 0.036;
    const rx = vx * (0.94 + 0.06 * (1 - Math.abs(ny) * 0.35));
    const rz = vz * (0.94 + 0.06 * (1 - Math.abs(ny) * 0.35));
    const ry = ny * (pillowThick * 0.5) * edgeFactor + (ny > 0 ? domeLift : -domeLift * 0.25);

    pillowRestPos[v * 3] = rx;
    pillowRestPos[v * 3 + 1] = ry;
    pillowRestPos[v * 3 + 2] = rz;

    // Indented state when Kjjm's head rests on the pillow:
    // Smooth elliptical bowl depression under cranium + soft displaced down-feather rim puff around sides of head!
    let iy = ry;
    if (ny > -0.2) {
      const topWeight = THREE.MathUtils.clamp((ny + 0.2) / 1.2, 0, 1);
      const r2 = (rx / 0.145) * (rx / 0.145) + ((rz - 0.01) / 0.155) * ((rz - 0.01) / 0.155);
      const sink = -0.088 * Math.exp(-r2);
      const rimPuff = 0.026 * r2 * Math.exp(-r2 * 0.62);
      iy += (sink + rimPuff) * topWeight;
    }
    pillowIndentPos[v * 3] = rx;
    pillowIndentPos[v * 3 + 1] = iy;
    pillowIndentPos[v * 3 + 2] = rz;

    pPosAttr.setXYZ(v, rx, ry, rz);
  }
  pillowGeo.computeVertexNormals();

  const sleepingPillow = new THREE.Mesh(pillowGeo, mats.linenCream);
  const pillowBaseY = 0.605;
  const pillowBaseZ = -length / 2 + 0.36;
  sleepingPillow.position.set(0, pillowBaseY, pillowBaseZ);
  sleepingPillow.rotation.x = 0.08;
  sleepingPillow.castShadow = true;
  sleepingPillow.receiveShadow = true;
  bed.add(sleepingPillow);

  // Decorative Tufted Accent Front Pillows (glide neatly aside when someone lies down)
  const accentThrowGroups: { grp: THREE.Group; restX: number; restZ: number }[] = [];
  [-width * 0.24, width * 0.24].forEach((px) => {
    const throwGrp = new THREE.Group();
    const restX = px * 0.96;
    const restZ = -length / 2 + 0.60;
    throwGrp.position.set(restX, 0.615, restZ);
    const pFront = new THREE.Mesh(rBox(width * 0.25, 0.15, 0.25, 0.05, 3), fabric);
    pFront.rotation.x = 0.3;
    pFront.castShadow = true;
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), mats.brushedBrass);
    tuft.position.set(0, 0.035, 0.075);
    throwGrp.add(pFront, tuft);
    bed.add(throwGrp);
    accentThrowGroups.push({ grp: throwGrp, restX, restZ });
  });

  // =========================================================================
  // 3D CONTOURED TOP BLANKET / DUVET COVER ("nửa thân người đắp dưới chăn của mỗi giường")
  // Spans from Kjjm's lower chest / waist (zStart = -length/2 + 0.78) to foot of bed!
  // =========================================================================
  const blanketZStart = -length / 2 + 0.77;
  const blanketZEnd = length / 2 - 0.02;
  const blanketLen = blanketZEnd - blanketZStart;
  const blanketCenterZ = (blanketZStart + blanketZEnd) * 0.5;
  const blanketSpanW = width + 0.08;
  const bSegX = 24;
  const bSegZ = 20;

  const blanketGeo = new THREE.BoxGeometry(blanketSpanW, 0.048, blanketLen, bSegX, 1, bSegZ);
  const bPosAttr = blanketGeo.attributes.position as THREE.BufferAttribute;
  const bVertCount = bPosAttr.count;
  const blanketRestPos = new Float32Array(bVertCount * 3);
  const blanketOccupiedPos = new Float32Array(bVertCount * 3);

  for (let v = 0; v < bVertCount; v++) {
    const vx = bPosAttr.getX(v);
    const vy = bPosAttr.getY(v); // +0.024 top shell, -0.024 underside
    const vz = bPosAttr.getZ(v); // -blanketLen/2 .. +blanketLen/2
    const absNx = Math.abs(vx) / (blanketSpanW * 0.5); // 0 center .. 1 side overhang
    const uZ = (vz + blanketLen * 0.5) / blanketLen; // 0 = chest cuff .. 1 = foot of bed

    // Drape sides & foot smoothly over the mattress edges
    const sideDrop = absNx > 0.78 ? Math.pow((absNx - 0.78) / 0.22, 1.65) * 0.21 : 0;
    const footDrop = uZ > 0.90 ? Math.pow((uZ - 0.90) / 0.10, 1.6) * 0.14 : 0;
    const restBaseY = 0.562 - sideDrop - footDrop + (1 - absNx * absNx) * 0.016;
    const ry = restBaseY + vy;

    blanketRestPos[v * 3] = vx;
    blanketRestPos[v * 3 + 1] = ry;
    blanketRestPos[v * 3 + 2] = vz;

    // Occupied state: blanket arches realistically over Kjjm's lower torso, hips, thighs, calves & feet!
    const acrossBody = Math.exp(-(vx * vx) / (0.31 * 0.31));
    // Smooth longitudinal body profile under the blanket (0..0.82 along blanket length)
    let bodyProfile = 0;
    if (uZ < 0.88) {
      const headEdgeEase = uZ < 0.06 ? 0.65 + (uZ / 0.06) * 0.35 : 1.0;
      const torsoHipMound = 0.215 * Math.exp(-Math.pow((uZ - 0.16) / 0.30, 2));
      const thighLegMound = 0.185 * Math.exp(-Math.pow((uZ - 0.50) / 0.26, 2));
      const feetTentMound = 0.195 * Math.exp(-Math.pow((uZ - 0.74) / 0.11, 2));
      bodyProfile = Math.max(torsoHipMound, thighLegMound, feetTentMound) * headEdgeEase;
    }
    // Gentle natural fabric drape pleats radiating alongside the tucked body
    const softFold =
      absNx > 0.18 && absNx < 0.82 && uZ < 0.84
        ? Math.sin(uZ * Math.PI * 5.0 + absNx * 4.0) * 0.008 * (1 - absNx)
        : 0;

    const occY = ry + bodyProfile * acrossBody + softFold;
    blanketOccupiedPos[v * 3] = vx;
    blanketOccupiedPos[v * 3 + 1] = occY;
    blanketOccupiedPos[v * 3 + 2] = vz;

    bPosAttr.setXYZ(v, vx, ry, vz);
  }
  blanketGeo.computeVertexNormals();

  const topBlanket = new THREE.Mesh(blanketGeo, mats.bedDuvet);
  topBlanket.position.set(0, 0, blanketCenterZ);
  topBlanket.castShadow = true;
  topBlanket.receiveShadow = true;
  bed.add(topBlanket);

  // Folded Cream-Linen Turnover Collar Cuff along the chest edge of the blanket (rises with Kjjm's chest!)
  const cuffLen = 0.15;
  const cuffGeo = new THREE.BoxGeometry(blanketSpanW - 0.01, 0.054, cuffLen, bSegX, 1, 2);
  const cPosAttr = cuffGeo.attributes.position as THREE.BufferAttribute;
  const cVertCount = cPosAttr.count;
  const cuffRestPos = new Float32Array(cVertCount * 3);
  const cuffOccPos = new Float32Array(cVertCount * 3);
  for (let v = 0; v < cVertCount; v++) {
    const vx = cPosAttr.getX(v);
    const vy = cPosAttr.getY(v);
    const vz = cPosAttr.getZ(v);
    const absNx = Math.abs(vx) / (blanketSpanW * 0.5);
    const sideDrop = absNx > 0.78 ? Math.pow((absNx - 0.78) / 0.22, 1.65) * 0.20 : 0;
    const ry = 0.578 - sideDrop + (1 - absNx * absNx) * 0.014 + vy;
    const acrossBody = Math.exp(-(vx * vx) / (0.31 * 0.31));
    const occY = ry + 0.182 * acrossBody;
    cuffRestPos[v * 3] = vx;
    cuffRestPos[v * 3 + 1] = ry;
    cuffRestPos[v * 3 + 2] = vz;
    cuffOccPos[v * 3] = vx;
    cuffOccPos[v * 3 + 1] = occY;
    cuffOccPos[v * 3 + 2] = vz;
    cPosAttr.setXYZ(v, vx, ry, vz);
  }
  cuffGeo.computeVertexNormals();
  const blanketCuff = new THREE.Mesh(cuffGeo, mats.linenCream);
  blanketCuff.position.set(0, 0, blanketZStart + cuffLen * 0.48);
  blanketCuff.castShadow = true;
  bed.add(blanketCuff);

  // Signature Folded Velvet Blanket Runner across the lower third of the blanket (also rises smoothly over legs/feet!)
  const runnerLen = length * 0.34;
  const runnerGeo = new THREE.BoxGeometry(blanketSpanW + 0.02, 0.052, runnerLen, bSegX, 1, 8);
  const rPosAttr = runnerGeo.attributes.position as THREE.BufferAttribute;
  const rVertCount = rPosAttr.count;
  const runnerRestPos = new Float32Array(rVertCount * 3);
  const runnerOccPos = new Float32Array(rVertCount * 3);
  const runnerCenterZ = length / 2 - runnerLen / 2 - 0.04;
  for (let v = 0; v < rVertCount; v++) {
    const vx = rPosAttr.getX(v);
    const vy = rPosAttr.getY(v);
    const vz = rPosAttr.getZ(v);
    const absNx = Math.abs(vx) / ((blanketSpanW + 0.02) * 0.5);
    const worldLocalZ = runnerCenterZ + vz;
    const uZ = THREE.MathUtils.clamp((worldLocalZ - blanketZStart) / blanketLen, 0, 1);
    const sideDrop = absNx > 0.78 ? Math.pow((absNx - 0.78) / 0.22, 1.65) * 0.21 : 0;
    const footDrop = uZ > 0.90 ? Math.pow((uZ - 0.90) / 0.10, 1.6) * 0.14 : 0;
    const ry = 0.576 - sideDrop - footDrop + (1 - absNx * absNx) * 0.015 + vy;
    const acrossBody = Math.exp(-(vx * vx) / (0.32 * 0.32));
    let legFeetMound = 0;
    if (uZ < 0.88) {
      legFeetMound = Math.max(
        0.185 * Math.exp(-Math.pow((uZ - 0.50) / 0.26, 2)),
        0.198 * Math.exp(-Math.pow((uZ - 0.74) / 0.11, 2)),
      );
    }
    runnerRestPos[v * 3] = vx;
    runnerRestPos[v * 3 + 1] = ry;
    runnerRestPos[v * 3 + 2] = vz;
    runnerOccPos[v * 3] = vx;
    runnerOccPos[v * 3 + 1] = ry + legFeetMound * acrossBody;
    runnerOccPos[v * 3 + 2] = vz;
    rPosAttr.setXYZ(v, vx, ry, vz);
  }
  runnerGeo.computeVertexNormals();
  const runner = new THREE.Mesh(runnerGeo, fabric);
  runner.position.set(0, 0, runnerCenterZ);
  runner.castShadow = true;
  runner.receiveShadow = true;
  bed.add(runner);

  bed.add(createContactShadow(mats, width + 0.56, length + 0.54, 0.029, 0.48));

  // Compute world-space AABB collider
  const isRotated = Math.abs(Math.sin(rotY)) > 0.7;
  const halfX = (isRotated ? length : width) / 2 + 0.08;
  const halfZ = (isRotated ? width : length) / 2 + 0.08;
  colliders.push({
    id: `col_${id}`,
    minX: pos.x - halfX,
    maxX: pos.x + halfX,
    minZ: pos.z - halfZ,
    maxZ: pos.z + halfZ,
    active: true,
  });

  // Position pelvis at (-length/2 + 0.96) along bed forward axis so:
  // - Kjjm's head (~0.60m behind pelvis) lands squarely on the central deformable head pillow (-length/2 + 0.36)!
  // - Kjjm's lower torso, hips, thighs, calves & feet (-length/2 + 0.80 .. +1.80) tuck cleanly under topBlanket!
  const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
  const pelvisAlongBed = -length / 2 + 0.96;
  const pelvisOffset = forward.clone().multiplyScalar(pelvisAlongBed);
  const bedLieTargetX = pos.x + pelvisOffset.x;
  const bedLieTargetZ = pos.z + pelvisOffset.z;
  const sideStep = new THREE.Vector3(1, 0, 0)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
    .multiplyScalar(width / 2 + 0.65);

  // Zero-idle-cost reactive vertex morphing whenever Kjjm lies down on THIS bed!
  let occupyT = 0;
  let lastBedTickSec = -1;
  topBlanket.onBeforeRender = () => {
    const nowSec = performance.now() * 0.001;
    const dt = lastBedTickSec < 0 ? 0.016 : Math.min(0.05, Math.max(0.001, nowSec - lastBedTickSec));
    lastBedTickSec = nowSec;

    const p = liveVillaState.posture;
    const isLyingHere =
      p !== null &&
      p.kind === 'lying' &&
      Math.hypot(p.targetPos.x - bedLieTargetX, p.targetPos.z - bedLieTargetZ) < 0.75;

    const targetT = isLyingHere ? 1 : 0;
    if (Math.abs(occupyT - targetT) < 0.002) {
      if (occupyT !== targetT) occupyT = targetT;
      else return;
    } else {
      occupyT = THREE.MathUtils.damp(occupyT, targetT, 8.5, dt);
    }

    const t = occupyT;
    const inv = 1 - t;

    // 1. Indent head pillow under Kjjm's cranium
    const pArr = pPosAttr.array as Float32Array;
    for (let i = 1; i < pArr.length; i += 3) {
      pArr[i] = pillowRestPos[i] * inv + pillowIndentPos[i] * t;
    }
    pPosAttr.needsUpdate = true;
    pillowGeo.computeVertexNormals();

    // 2. Lift & contour top blanket, folded collar cuff, and velvet runner over Kjjm's lower half
    const bArr = bPosAttr.array as Float32Array;
    for (let i = 1; i < bArr.length; i += 3) {
      bArr[i] = blanketRestPos[i] * inv + blanketOccupiedPos[i] * t;
    }
    bPosAttr.needsUpdate = true;
    blanketGeo.computeVertexNormals();

    const cArr = cPosAttr.array as Float32Array;
    for (let i = 1; i < cArr.length; i += 3) {
      cArr[i] = cuffRestPos[i] * inv + cuffOccPos[i] * t;
    }
    cPosAttr.needsUpdate = true;

    const rArr = rPosAttr.array as Float32Array;
    for (let i = 1; i < rArr.length; i += 3) {
      rArr[i] = runnerRestPos[i] * inv + runnerOccPos[i] * t;
    }
    rPosAttr.needsUpdate = true;
    runnerGeo.computeVertexNormals();

    // 3. Glide decorative front throw pillows slightly outward so they frame Kjjm's shoulders cleanly
    for (let k = 0; k < accentThrowGroups.length; k++) {
      const th = accentThrowGroups[k];
      const sign = th.restX >= 0 ? 1 : -1;
      th.grp.position.x = th.restX + sign * t * (width * 0.14);
      th.grp.position.z = th.restZ - t * 0.12;
    }
  };

  interactables.push({
    id,
    name: label,
    category: 'bed',
    hitMeshes: [duvet, topBlanket, runner, headboard, sleepingPillow],
    maxDistance: 1.85,
    getPrompt: () => `Nằm nghỉ trên ${label}`,
    interact: () => {
      callbacks.onEnterPosture({
        kind: 'lying',
        label: `Đang nằm thư giãn trên ${label}`,
        targetPos: new THREE.Vector3(bedLieTargetX, 0.92, bedLieTargetZ),
        lookTarget: new THREE.Vector3(pos.x + forward.x * 3.0, 1.38, pos.z + forward.z * 3.0),
        returnPos: new THREE.Vector3(pos.x + sideStep.x, 1.65, pos.z + sideStep.z),
        returnYaw: rotY,
      });
    },
  });

  return bed;
}

/** Interactive Nightstand with Pull-Out Drawer + Glowing Dome Lamp */
export function createNightstandWithLamp(opts: {
  id: string;
  lampLabel: string;
  pos: THREE.Vector3;
  rotY: number;
  mats: MaterialLibrary;
  audio: VillaAudio;
  interactables: Interactable[];
  animated: AnimatedElement[];
  lightRegistry: { set: (on: boolean) => void; isOn: () => boolean }[];
  pointLightList: THREE.PointLight[];
  addRealLight?: boolean;
}): THREE.Group {
  const { id, lampLabel, pos, rotY, mats, audio, interactables, animated, lightRegistry, pointLightList, addRealLight } =
    opts;
  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = rotY;

  const body = new THREE.Mesh(rBox(0.52, 0.5, 0.44, 0.025, 3), mats.walnutWood);
  body.position.y = 0.25;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body, createContactShadow(mats, 0.76, 0.68, 0.006, 0.42));

  // Pull-out beveled drawer front with brass edge pull
  const drawer = new THREE.Group();
  const front = new THREE.Mesh(rBox(0.46, 0.19, 0.04, 0.014, 2), mats.walnutDark);
  front.position.set(0, 0.34, 0.22);
  const knob = new THREE.Mesh(rBox(0.12, 0.022, 0.03, 0.008, 2), mats.brushedBrass);
  knob.position.set(0, 0.34, 0.255);
  const knobProxy = addHandleHitProxy(drawer, 0, 0.34, 0.255, 0.2, 0.12, 0.12);
  drawer.add(front, knob);
  g.add(drawer);

  let open = false;
  animated.push({
    update: (dt) => {
      drawer.position.z = THREE.MathUtils.damp(drawer.position.z, open ? 0.24 : 0, 7.5, dt);
    },
  });
  interactables.push({
    id: `${id}_drawer`,
    name: 'Ngăn kéo đầu giường',
    category: 'drawer',
    hitMeshes: [knob, knobProxy],
    maxDistance: 1.5,
    getPrompt: () => (open ? 'Đẩy ngăn kéo đầu giường' : 'Kéo mở ngăn kéo đầu giường'),
    interact: () => {
      open = !open;
      audio.playCabinet(open);
    },
  });

  const lamp = createGlowingDomeLamp({
    id: `${id}_lamp`,
    label: lampLabel,
    mats,
    audio,
    interactables,
    lightRegistry,
    pointLightList,
    addRealLight,
    scale: 0.95,
  });
  lamp.position.y = 0.5;
  g.add(lamp);

  return g;
}

/** Built-in Openable Glossy Black Engineered-Wood Wardrobe with Shimmering Gold Trim, Gilded Handles & Hanging Clothes */
export function createWalkInWardrobe(opts: {
  id: string;
  label: string;
  pos: THREE.Vector3;
  rotY: number;
  width: number;
  mats: MaterialLibrary;
  audio: VillaAudio;
  colliders: ColliderBox[];
  interactables: Interactable[];
  animated: AnimatedElement[];
  houseId?: HouseId;
  /** Mounts a vertical oval real-reflection mirror onto the wardrobe door ("cửa buồng quần áo lắp 1 gương đứng bầu dục") */
  ovalDoorMirror?: boolean;
}): THREE.Group {
  const {
    id,
    label,
    pos,
    rotY,
    width,
    mats,
    audio,
    colliders,
    interactables,
    animated,
    houseId = 'house_01',
    ovalDoorMirror = false,
  } = opts;
  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = rotY;

  const h = 2.45;
  const d = 0.48;

  // Glossy black engineered lacquer wood carcass (gỗ công nghiệp màu đen bóng)
  const back = new THREE.Mesh(new THREE.BoxGeometry(width, h, 0.045), mats.glossyBlackWood);
  back.position.set(0, h / 2, -d / 2 + 0.022);
  const top = new THREE.Mesh(new THREE.BoxGeometry(width, 0.055, d), mats.glossyBlackWood);
  top.position.set(0, h - 0.028, 0);
  const bot = top.clone();
  bot.position.y = 0.028;
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.055, h, d), mats.glossyBlackWood);
  sideL.position.set(-width / 2 + 0.028, h / 2, 0);
  const sideR = sideL.clone();
  sideR.position.x = width / 2 - 0.028;
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(width - 0.11, 0.04, d - 0.07), mats.glossyBlackWood);
  shelf.position.set(0, 1.88, -0.02);

  // Shimmering 24K Gold Perimeter Decorative Trim along crown, plinth & side pilasters!
  const goldCrown = new THREE.Mesh(new THREE.BoxGeometry(width + 0.015, 0.024, 0.024), mats.polishedGold);
  goldCrown.position.set(0, h - 0.012, d / 2 + 0.004);
  const goldPlinth = new THREE.Mesh(new THREE.BoxGeometry(width + 0.015, 0.024, 0.024), mats.polishedGold);
  goldPlinth.position.set(0, 0.016, d / 2 + 0.004);
  const goldSideL = new THREE.Mesh(new THREE.BoxGeometry(0.018, h, 0.022), mats.polishedGold);
  goldSideL.position.set(-width / 2 + 0.012, h / 2, d / 2 + 0.003);
  const goldSideR = goldSideL.clone();
  goldSideR.position.x = width / 2 - 0.012;

  g.add(
    back,
    top,
    bot,
    sideL,
    sideR,
    shelf,
    goldCrown,
    goldPlinth,
    goldSideL,
    goldSideR,
    createContactShadow(mats, width + 0.24, d + 0.3, 0.006, 0.46),
  );

  // Mirror-gold hanging rod + sculpted textured garments on wooden hangers + folded stacks & handbags!
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, width - 0.14, 10), mats.polishedGold);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, 1.72, 0);
  g.add(rod);

  // Randomized clothing density, silhouettes, hangers & fabrics unique to EVERY wardrobe instance!
  const randMat = () => mats.garmentMaterials[Math.floor(Math.random() * mats.garmentMaterials.length)];
  const count = Math.max(7, Math.floor(width * (4.2 + Math.random() * 1.4)));
  const hookGeo = new THREE.TorusGeometry(0.018, 0.003, 6, 10, Math.PI * 1.2);
  const hangerGeo = rBox(0.014, 0.026, 0.3, 0.005, 2);
  for (let i = 0; i < count; i++) {
    const gx = -width / 2 + 0.18 + (i / Math.max(1, count - 1)) * (width - 0.36);
    const gMat = randMat();
    const garmentKind = Math.floor(Math.random() * 4); // 0 shirt, 1 blazer, 2 trench coat, 3 long dress
    const garmentH = garmentKind === 0 ? 0.62 + Math.random() * 0.12 : garmentKind === 1 ? 0.78 + Math.random() * 0.1 : garmentKind === 2 ? 1.02 + Math.random() * 0.12 : 1.14 + Math.random() * 0.14;
    const garmentW = garmentKind === 0 ? 0.28 : 0.33;

    const hook = new THREE.Mesh(hookGeo, mats.polishedGold);
    hook.rotation.y = Math.PI / 2;
    hook.position.set(gx, 1.71, 0);
    const hanger = new THREE.Mesh(hangerGeo, mats.oakParquet);
    hanger.position.set(gx, 1.665, 0);

    const torso = new THREE.Mesh(rBox(0.05 + Math.random() * 0.014, garmentH, garmentW, 0.016, 2), gMat);
    torso.position.set(gx, 1.64 - garmentH / 2, (Math.random() - 0.5) * 0.03);
    torso.rotation.y = (Math.random() - 0.5) * 0.08;
    const lapel = new THREE.Mesh(rBox(0.058, 0.18, 0.18, 0.01, 2), garmentKind === 2 ? mats.velvetCrimson : gMat);
    lapel.position.set(gx, 1.56, 0.055);
    g.add(hook, hanger, torso, lapel);
  }

  // Randomized folded knit/linen stacks on upper shelf (y = 1.91)
  const stackCount = Math.max(2, Math.floor(width / 0.72));
  for (let s = 0; s < stackCount; s++) {
    const sx = -width / 2 + 0.42 + s * ((width - 0.84) / Math.max(1, stackCount - 1));
    const layers = 2 + Math.floor(Math.random() * 3); // 2..4 folded garments per stack
    for (let layer = 0; layer < layers; layer++) {
      const folded = new THREE.Mesh(
        rBox(0.31, 0.072, 0.35, 0.018, 2),
        randMat(),
      );
      folded.position.set(sx, 1.94 + layer * 0.075, -0.02);
      folded.rotation.y = (Math.random() - 0.5) * 0.14;
      g.add(folded);
    }
  }

  // Randomized leather handbag & storage boxes along bottom shelf
  const handbag = new THREE.Mesh(
    rBox(0.28, 0.22, 0.14, 0.024, 3),
    Math.random() > 0.5 ? mats.leatherCognac : mats.velvetCrimson,
  );
  const bagSide = Math.random() > 0.5 ? -1 : 1;
  handbag.position.set(bagSide * width * 0.24, 0.17, 0.04);
  const bagHandle = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.01, 6, 12, Math.PI), mats.polishedGold);
  bagHandle.position.set(bagSide * width * 0.24, 0.28, 0.04);
  const shoeBox1 = new THREE.Mesh(rBox(0.34, 0.15, 0.24, 0.012, 2), randMat());
  shoeBox1.position.set(-bagSide * width * 0.2, 0.135, 0.02);
  const shoeBox2 = new THREE.Mesh(rBox(0.32, 0.14, 0.23, 0.012, 2), mats.linenSand);
  shoeBox2.position.set(-bagSide * width * 0.2, 0.28, 0.01);
  g.add(handbag, bagHandle, shoeBox1, shoeBox2);

  // Interior warm LED strip (lights up brightly when doors open)
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0xffe8ba,
    emissive: 0xffc066,
    emissiveIntensity: 0.7,
  });
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(width - 0.16, 0.025, 0.03), ledMat);
  ledStrip.position.set(0, 1.85, 0.15);
  g.add(ledStrip);

  // Twin Glossy Black Engineered-Wood Doors with Shimmering Gold Decorative Borders & Gilded Gold Handles!
  const doorW = (width - 0.14) / 2;
  const pivotL = new THREE.Group();
  pivotL.position.set(-width / 2 + 0.06, 0, d / 2 - 0.02);
  const pivotR = new THREE.Group();
  pivotR.position.set(width / 2 - 0.06, 0, d / 2 - 0.02);
  g.add(pivotL, pivotR);

  const buildDoor = (pivot: THREE.Group, dir: number): THREE.Object3D[] => {
    const cx = dir * (doorW / 2);
    const dw = doorW - 0.018;
    const dh = h - 0.11;

    // Sleek glossy black lacquered door leaf
    const panel = new THREE.Mesh(rBox(dw, dh, 0.036, 0.01, 2), mats.glossyBlackWood);
    panel.position.set(cx, h / 2, 0);
    panel.castShadow = true;
    panel.receiveShadow = true;
    pivot.add(panel);

    // Distinct gold inlay geometry between House 01 (classic single frame) & House 02 (double ornate diamond inlay)
    const trimW = dw - 0.12;
    const trimH = dh - 0.18;
    const tBar = 0.016;
    const tz = 0.021;
    const trimTop = new THREE.Mesh(new THREE.BoxGeometry(trimW, tBar, 0.008), mats.polishedGold);
    trimTop.position.set(cx, h / 2 + trimH / 2, tz);
    const trimBot = trimTop.clone();
    trimBot.position.y = h / 2 - trimH / 2;
    const trimLeft = new THREE.Mesh(new THREE.BoxGeometry(tBar, trimH + tBar, 0.008), mats.polishedGold);
    trimLeft.position.set(cx - trimW / 2, h / 2, tz);
    const trimRight = trimLeft.clone();
    trimRight.position.x = cx + trimW / 2;
    const trimMid = new THREE.Mesh(new THREE.BoxGeometry(trimW, 0.01, 0.008), mats.polishedGold);
    trimMid.position.set(cx, 1.18, tz);
    pivot.add(trimTop, trimBot, trimLeft, trimRight, trimMid);

    if (houseId === 'house_02') {
      // Ornate inner double-border + center diamond medallion motif unique to House 02
      const inW = trimW - 0.1;
      const inH = trimH - 0.14;
      const iTop = new THREE.Mesh(new THREE.BoxGeometry(inW, 0.008, 0.008), mats.polishedGold);
      iTop.position.set(cx, h / 2 + inH / 2, tz);
      const iBot = iTop.clone();
      iBot.position.y = h / 2 - inH / 2;
      const diamond = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.01), mats.polishedGold);
      diamond.rotation.z = Math.PI / 4;
      diamond.position.set(cx, 1.18, tz + 0.002);
      const dCore = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.012), mats.velvetCrimson);
      dCore.rotation.z = Math.PI / 4;
      dCore.position.set(cx, 1.18, tz + 0.003);
      pivot.add(iTop, iBot, diamond, dCore);
    } else if (houseId === 'house_03') {
      // Sleek architectural vertical fluted gold ribs + geometric center bar unique to House 03
      [-0.28, 0, 0.28].forEach((ratio) => {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.008, trimH - 0.06, 0.008), mats.polishedGold);
        rib.position.set(cx + ratio * trimW, h / 2, tz + 0.001);
        pivot.add(rib);
      });
      const badge = new THREE.Mesh(new THREE.BoxGeometry(trimW * 0.45, 0.055, 0.011), mats.polishedGold);
      badge.position.set(cx, 1.18, tz + 0.002);
      pivot.add(badge);
    } else if (houseId === 'house_04') {
      // Champagne-gold double arch medallion & corner filigree unique to House 04
      const archR = Math.min(trimW * 0.36, 0.16);
      const topArch = new THREE.Mesh(new THREE.TorusGeometry(archR, 0.007, 6, 18, Math.PI), mats.polishedGold);
      topArch.position.set(cx, 1.72, tz + 0.002);
      const botArch = new THREE.Mesh(new THREE.TorusGeometry(archR, 0.007, 6, 18, Math.PI), mats.polishedGold);
      botArch.rotation.z = Math.PI;
      botArch.position.set(cx, 0.66, tz + 0.002);
      const centerRing = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.007, 6, 18), mats.polishedGold);
      centerRing.position.set(cx, 1.18, tz + 0.002);
      pivot.add(topArch, botArch, centerRing);
    }

    // Sculpted Gilded Gold Long Bar Handle + Twin Gold Mounting Standoffs + Backplate
    const hx = dir * (doorW - 0.085);
    const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.62, 12), mats.polishedGold);
    handleBar.position.set(hx, 1.18, 0.052);
    const handlePlate = new THREE.Mesh(rBox(0.026, 0.66, 0.008, 0.004, 2), mats.polishedGold);
    handlePlate.position.set(hx, 1.18, 0.022);
    [-0.24, 0.24].forEach((oy) => {
      const standoff = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.032, 8), mats.polishedGold);
      standoff.rotation.x = Math.PI / 2;
      standoff.position.set(hx, 1.18 + oy, 0.036);
      pivot.add(standoff);
    });
    const handleProxy = addHandleHitProxy(pivot, hx, 1.18, 0.045, 0.18, 0.72, 0.16);
    pivot.add(handleBar, handlePlate);

    // Optional Vertical Oval Mirror mounted directly onto the left wardrobe door leaf (secondary bedrooms!)
    if (ovalDoorMirror && dir > 0) {
      const safeOvalRx = Math.min(0.24, Math.max(0.14, (dw - 0.22) * 0.44));
      const safeOvalRy = 0.62;
      const mirrorCenterX = cx - 0.03; // shifted slightly away from center handle bar
      attachVerticalOvalMirrorToWardrobeDoor({
        id: `${id}_oval_door_mirror`,
        doorPivot: pivot,
        centerX: mirrorCenterX,
        centerY: 1.24,
        frontZ: 0.022,
        radiusX: safeOvalRx,
        radiusY: safeOvalRy,
        mats,
      });
    }

    return [handleBar, handlePlate, handleProxy];
  };
  const dL = buildDoor(pivotL, 1);
  const dR = buildDoor(pivotR, -1);

  const isRot = Math.abs(Math.sin(rotY)) > 0.7;
  const hx = (isRot ? d : width) / 2 + 0.04;
  const hz = (isRot ? width : d) / 2 + 0.04;
  colliders.push({
    id: `col_${id}`,
    minX: pos.x - hx,
    maxX: pos.x + hx,
    minZ: pos.z - hz,
    maxZ: pos.z + hz,
    active: true,
  });

  let open = false;
  let angle = 0;
  animated.push({
    update: (dt) => {
      angle = THREE.MathUtils.damp(angle, open ? Math.PI * 0.45 : 0, 6.0, dt);
      pivotL.rotation.y = -angle;
      pivotR.rotation.y = angle;
    },
  });

  interactables.push({
    id,
    name: label,
    category: 'cabinet',
    hitMeshes: [...dL, ...dR],
    maxDistance: 1.6,
    getPrompt: () => (open ? `Đóng ${label}` : `Mở ${label}`),
    interact: () => {
      open = !open;
      ledMat.emissiveIntensity = open ? 2.2 : 0.7;
      audio.playCabinet(open);
    },
  });

  return g;
}

/** Animated Bathroom Vanity Sink with Hollow Shelved Cabinet, Recessed Basin & Non-Reflecting Backlit Mirror */
export function createBathroomVanity(opts: {
  id: string;
  label: string;
  pos: THREE.Vector3;
  rotY: number;
  width: number;
  mats: MaterialLibrary;
  audio: VillaAudio;
  colliders: ColliderBox[];
  interactables: Interactable[];
  animated: AnimatedElement[];
  lightRegistry: { set: (on: boolean) => void; isOn: () => boolean }[];
  mirrorShape?: 'round' | 'rect';
  isSoftwareGl?: boolean;
}): THREE.Group {
  const {
    id,
    label,
    pos,
    rotY,
    width,
    mats,
    audio,
    colliders,
    interactables,
    animated,
    lightRegistry,
    mirrorShape = 'round',
  } = opts;
  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = rotY;

  const cabD = 0.52;
  const panelT = 0.025;
  const kickH = 0.1;
  const cabH = 0.69;
  const innerW = Math.max(0.24, width - panelT * 2);
  const innerD = cabD - panelT * 2;

  // Hollow wooden vanity cabinet with recessed legs, interior shelf, towels, toiletries & chrome under-sink P-trap
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, kickH, cabD - 0.08), mats.walnutDark);
  plinth.position.set(0, kickH / 2, -0.02);
  const vBottom = new THREE.Mesh(new THREE.BoxGeometry(width, panelT, cabD), mats.walnutWood);
  vBottom.position.set(0, kickH + panelT / 2, 0);
  const vBack = new THREE.Mesh(new THREE.BoxGeometry(width, cabH, panelT), mats.walnutWood);
  vBack.position.set(0, kickH + cabH / 2, -cabD / 2 + panelT / 2);
  const vLeft = new THREE.Mesh(new THREE.BoxGeometry(panelT, cabH, cabD), mats.walnutWood);
  vLeft.position.set(-width / 2 + panelT / 2, kickH + cabH / 2, 0);
  vLeft.castShadow = true;
  vLeft.receiveShadow = true;
  const vRight = vLeft.clone();
  vRight.position.x = width / 2 - panelT / 2;

  // Interior horizontal storage shelf + rolled towels + toiletry bottles + chrome drain trap
  const vShelfY = kickH + panelT + 0.28;
  const vShelf = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.022, innerD * 0.72), mats.oakParquet);
  vShelf.position.set(0, vShelfY, 0.04);
  const pTrapVert = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 10), mats.chrome);
  pTrapVert.position.set(0, 0.62, 0.0);
  const pTrapBend = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.016, 8, 12, Math.PI), mats.chrome);
  pTrapBend.rotation.x = Math.PI;
  pTrapBend.position.set(0, 0.5, -0.042);
  const pTrapBack = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.18, 8), mats.chrome);
  pTrapBack.rotation.x = Math.PI / 2;
  pTrapBack.position.set(0, 0.53, -0.14);

  const towel1 = new THREE.Mesh(rBox(0.2, 0.075, 0.22, 0.016, 2), mats.linenCream);
  towel1.position.set(-innerW * 0.24, kickH + panelT + 0.042, 0.04);
  const towel2 = new THREE.Mesh(rBox(0.19, 0.07, 0.21, 0.016, 2), mats.velvetEmerald);
  towel2.position.set(-innerW * 0.24, kickH + panelT + 0.115, 0.04);
  const soapBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.032, 0.16, 10), mats.ceramicWhite);
  soapBottle.position.set(innerW * 0.24, vShelfY + 0.09, 0.05);
  const lotionBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.13, 10), mats.brushedBrass);
  lotionBottle.position.set(innerW * 0.12, vShelfY + 0.075, 0.06);

  g.add(
    plinth,
    vBottom,
    vBack,
    vLeft,
    vRight,
    vShelf,
    pTrapVert,
    pTrapBend,
    pTrapBack,
    towel1,
    towel2,
    soapBottle,
    lotionBottle,
    createContactShadow(mats, width + 0.26, 0.8, 0.006, 0.44),
  );

  // Stone vanity countertop built cleanly around the recessed sink cutout (zero slab blocking the basin!)
  const sinkW = Math.min(0.56, width * 0.52);
  const sinkD = 0.38;
  const sinkZ = 0.02;
  const topW = width + 0.04;
  const topD = 0.56;
  const topY = 0.815;
  const topH = 0.048;
  const sideW = Math.max(0.06, (topW - sinkW) / 2);
  const topLeft = new THREE.Mesh(new THREE.BoxGeometry(sideW, topH, topD), mats.marbleFloor);
  topLeft.position.set(-topW / 2 + sideW / 2, topY, 0);
  const topRight = topLeft.clone();
  topRight.position.x = topW / 2 - sideW / 2;
  const frontStripD = Math.max(0.05, topD / 2 - (sinkZ + sinkD / 2));
  const topFront = new THREE.Mesh(new THREE.BoxGeometry(sinkW, topH, frontStripD), mats.marbleFloor);
  topFront.position.set(0, topY, topD / 2 - frontStripD / 2);
  const backStripD = Math.max(0.07, topD / 2 + (sinkZ - sinkD / 2));
  const topBack = new THREE.Mesh(new THREE.BoxGeometry(sinkW, topH, backStripD), mats.marbleFloor);
  topBack.position.set(0, topY, -topD / 2 + backStripD / 2);
  g.add(topLeft, topRight, topFront, topBack);

  // Openable beveled cabinet door(s) revealing the hollow interior shelves
  const doorPivots: { pivot: THREE.Group; openAngle: number }[] = [];
  const doorHitMeshes: THREE.Object3D[] = [];
  const doorH = cabH - 0.03;
  const doorY = kickH + cabH / 2;
  if (width > 0.88) {
    const leafW = width / 2 - 0.02;
    const pL = new THREE.Group();
    pL.position.set(-width / 2 + 0.012, doorY, cabD / 2 + 0.012);
    const mL = new THREE.Mesh(rBox(leafW, doorH, 0.032, 0.01, 2), mats.walnutDark);
    mL.position.x = leafW / 2;
    const hL = new THREE.Mesh(rBox(0.02, 0.14, 0.028, 0.006, 2), mats.brushedBrass);
    hL.position.set(leafW - 0.045, 0.14, 0.024);
    const hLProxy = addHandleHitProxy(pL, leafW - 0.045, 0.14, 0.03, 0.16, 0.25, 0.14);
    pL.add(mL, hL);
    const pR = new THREE.Group();
    pR.position.set(width / 2 - 0.012, doorY, cabD / 2 + 0.012);
    const mR = new THREE.Mesh(rBox(leafW, doorH, 0.032, 0.01, 2), mats.walnutDark);
    mR.position.x = -leafW / 2;
    const hR = new THREE.Mesh(rBox(0.02, 0.14, 0.028, 0.006, 2), mats.brushedBrass);
    hR.position.set(-(leafW - 0.045), 0.14, 0.024);
    const hRProxy = addHandleHitProxy(pR, -(leafW - 0.045), 0.14, 0.03, 0.16, 0.25, 0.14);
    pR.add(mR, hR);
    g.add(pL, pR);
    doorPivots.push({ pivot: pL, openAngle: -Math.PI * 0.54 }, { pivot: pR, openAngle: Math.PI * 0.54 });
    doorHitMeshes.push(hL, hLProxy, hR, hRProxy);
  } else {
    const leafW = width - 0.028;
    const p = new THREE.Group();
    p.position.set(-width / 2 + 0.014, doorY, cabD / 2 + 0.012);
    const m = new THREE.Mesh(rBox(leafW, doorH, 0.032, 0.01, 2), mats.walnutDark);
    m.position.x = leafW / 2;
    const h = new THREE.Mesh(rBox(0.02, 0.14, 0.028, 0.006, 2), mats.brushedBrass);
    h.position.set(leafW - 0.045, 0.14, 0.024);
    const hProxy = addHandleHitProxy(p, leafW - 0.045, 0.14, 0.03, 0.16, 0.25, 0.14);
    p.add(m, h);
    g.add(p);
    doorPivots.push({ pivot: p, openAngle: -Math.PI * 0.54 });
    doorHitMeshes.push(h, hProxy);
  }

  let cabOpen = false;
  animated.push({
    update: (dt) => {
      for (let i = 0; i < doorPivots.length; i++) {
        doorPivots[i].pivot.rotation.y = THREE.MathUtils.damp(
          doorPivots[i].pivot.rotation.y,
          cabOpen ? doorPivots[i].openAngle : 0,
          7,
          dt,
        );
      }
    },
  });
  interactables.push({
    id: `${id}_cab`,
    name: `Tủ ${label}`,
    category: 'cabinet',
    hitMeshes: doorHitMeshes,
    maxDistance: 1.55,
    getPrompt: () => (cabOpen ? `Đóng tủ ${label}` : `Mở tủ ${label}`),
    interact: () => {
      cabOpen = !cabOpen;
      audio.playCabinet(cabOpen);
    },
  });

  // Deeply Recessed Ceramic Sink Basin plunging below countertop (fills gently without overflowing!)
  const recessedBasin = createRecessedSink({
    width: sinkW,
    depth: sinkD,
    height: 0.165,
    wallThick: 0.024,
    sinkMat: mats.ceramicWhite,
    drainMat: mats.chrome,
  });
  recessedBasin.group.position.set(0, 0.68, sinkZ);
  const faucetNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.26, 12), mats.chrome);
  faucetNeck.position.set(0, 0.965, -0.2);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.2, 10), mats.chrome);
  spout.rotation.x = Math.PI / 2 + 0.16;
  spout.position.set(0, 1.075, -0.105);
  const aerator = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.032, 10), mats.chrome);
  aerator.position.set(0, 1.045, -0.01);
  g.add(recessedBasin.group, faucetNeck, spout, aerator);

  const vanityWater = createRealisticWaterStream({
    nozzleX: 0,
    nozzleY: 1.03,
    nozzleZ: -0.01,
    impactY: 0.705,
    topRadius: 0.0075,
    botRadius: 0.011,
    foamRadius: 0.048,
    dropletCount: 8,
  });
  g.add(vanityWater.group);

  let waterOn = false;
  animated.push({
    update: (dt, elapsed) => {
      recessedBasin.updateWater(dt, waterOn);
      if (waterOn) {
        vanityWater.update(elapsed);
      }
    },
  });
  interactables.push({
    id: `${id}_faucet`,
    name: `Vòi nước ${label}`,
    category: 'water',
    hitMeshes: [...recessedBasin.hitMeshes, faucetNeck, spout, aerator],
    maxDistance: 1.65,
    getPrompt: () => (waterOn ? `Khóa vòi nước ${label}` : `Mở vòi nước ${label}`),
    interact: () => {
      waterOn = !waterOn;
      vanityWater.group.visible = waterOn;
      audio.playSwitch(waterOn);
      audio.setWaterFlow(waterOn ? 1 : -1);
    },
  });

  // Backlit Live-Reflection Bathroom Vanity Mirror ("Khi soi gương trong các phòng thì cần nhìn rõ hình ảnh Kjjm trong gương")
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xfff5e0,
    emissive: 0xffd79b,
    emissiveIntensity: 1.85,
  });

  const mirrorY = 1.62;
  let halo: THREE.Mesh;
  let mirrorFrame: THREE.Mesh;
  let mirrorGeo: THREE.BufferGeometry;
  let mirrorZ = -0.223;

  if (mirrorShape === 'rect') {
    const mw = Math.min(0.94, Math.max(0.72, width * 0.84));
    const mh = 0.76;
    halo = new THREE.Mesh(rBox(mw + 0.08, mh + 0.08, 0.018, 0.016, 2), glowMat);
    halo.position.set(0, mirrorY, -0.252);
    mirrorFrame = new THREE.Mesh(rBox(mw + 0.035, mh + 0.035, 0.026, 0.012, 2), mats.brushedBrass);
    mirrorFrame.position.set(0, mirrorY, -0.238);
    mirrorGeo = new THREE.PlaneGeometry(mw, mh);
    mirrorZ = -0.222;
  } else {
    halo = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.018, 28), glowMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, mirrorY, -0.252);
    mirrorFrame = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.016, 10, 32), mats.brushedBrass);
    mirrorFrame.position.set(0, mirrorY, -0.23);
    mirrorGeo = new THREE.CircleGeometry(0.39, 32);
    mirrorZ = -0.224;
  }
  let mirrorOn = true;
  const liveVanityMirror = createApartmentLiveMirrorSurface(`${id}_live_mirror`, mirrorGeo, mats, {
    resolution: 768,
    getLedBoost: () => (mirrorOn ? 0.85 : 0),
  });
  liveVanityMirror.group.position.set(0, mirrorY, mirrorZ);

  halo.userData.noCastShadow = true;
  mirrorFrame.userData.noCastShadow = true;
  g.add(halo, mirrorFrame, liveVanityMirror.group);

  const setMirror = (val: boolean) => {
    mirrorOn = val;
    glowMat.emissiveIntensity = mirrorOn ? 1.85 : 0.05;
  };
  lightRegistry.push({ set: setMirror, isOn: () => mirrorOn });
  interactables.push({
    id: `${id}_mirror`,
    name: `Đèn gương ${label}`,
    category: 'light',
    hitMeshes: [mirrorFrame, halo, liveVanityMirror.fallbackMesh, liveVanityMirror.reflector],
    maxDistance: 1.85,
    getPrompt: () => (mirrorOn ? `Tắt đèn gương ${label}` : `Bật đèn gương ${label}`),
    interact: () => {
      setMirror(!mirrorOn);
      audio.playSwitch(mirrorOn);
    },
  });

  const isRot = Math.abs(Math.sin(rotY)) > 0.7;
  const hx = (isRot ? 0.56 : width) / 2;
  const hz = (isRot ? width : 0.56) / 2;
  colliders.push({
    id: `col_${id}`,
    minX: pos.x - hx,
    maxX: pos.x + hx,
    minZ: pos.z - hz,
    maxZ: pos.z + hz,
    active: true,
  });

  return g;
}

/** Ceramic Toilet with Hinged Lid (opens to reveal hollow recessed bowl -> then enables Sit button!) & Cistern Flush */
export function createToilet(opts: {
  id: string;
  label: string;
  pos: THREE.Vector3;
  rotY: number;
  mats: MaterialLibrary;
  audio: VillaAudio;
  interactables: Interactable[];
  animated: AnimatedElement[];
  callbacks?: FurnitureCallbacks;
}): THREE.Group {
  const { id, label, pos, rotY, mats, audio, interactables, animated, callbacks } = opts;
  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = rotY;

  // Sculpted Porcelain Flush Cistern Tank (bệ đựng nước xả) mounted behind the bowl
  const tank = new THREE.Mesh(rBox(0.42, 0.45, 0.21, 0.036, 3), mats.ceramicWhite);
  tank.position.set(0, 0.635, -0.22);
  tank.castShadow = true;
  tank.receiveShadow = true;
  const tankLid = new THREE.Mesh(rBox(0.44, 0.036, 0.23, 0.015, 2), mats.ceramicWhite);
  tankLid.position.set(0, 0.875, -0.22);
  const flushBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.012, 16), mats.chrome);
  flushBezel.position.set(0, 0.896, -0.22);
  const flushBtnHalf = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.018, 12), mats.chrome);
  flushBtnHalf.position.set(-0.011, 0.903, -0.22);
  const flushBtnFull = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.018, 12), mats.chrome);
  flushBtnFull.position.set(0.011, 0.903, -0.22);

  // Chrome side flush lever + vertical chrome supply pipe
  const leverPivot = new THREE.Group();
  leverPivot.position.set(0.21, 0.78, -0.17);
  const leverArm = new THREE.Mesh(rBox(0.022, 0.018, 0.09, 0.006, 2), mats.chrome);
  leverArm.position.set(0.014, 0, 0.038);
  leverPivot.add(leverArm);

  const supplyPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.44, 8), mats.chrome);
  supplyPipe.position.set(-0.17, 0.22, -0.25);
  const supplyValve = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 10), mats.chrome);
  supplyValve.rotation.z = Math.PI / 2;
  supplyValve.position.set(-0.17, 0.14, -0.25);

  // Contoured pedestal + genuinely HOLLOW recessed porcelain bowl (lỗ hõm sâu xuống) + calm water pool inside!
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.148, 0.27, 18), mats.ceramicWhite);
  base.position.set(0, 0.135, 0.02);
  base.castShadow = true;

  // Outer hollow shell of the oval bowl (open-ended cylinder so interior cavity is genuinely visible!)
  const bowlOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.165, 0.21, 22, 1, true), mats.ceramicWhite);
  bowlOuter.scale.set(0.95, 1, 1.24);
  bowlOuter.position.set(0, 0.36, 0.06);
  bowlOuter.castShadow = true;

  // Inner funnel cavity wall plunging deep inside the bowl (BackSide rendered as interior porcelain)
  const innerPorcelainMat = new THREE.MeshStandardMaterial({
    color: 0xe6e4de,
    roughness: 0.24,
    metalness: 0.02,
    side: THREE.BackSide,
  });
  const bowlInner = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.088, 0.2, 20, 1, true), innerPorcelainMat);
  bowlInner.scale.set(0.94, 1, 1.22);
  bowlInner.position.set(0, 0.358, 0.065);

  // Deep recessed drain trapway hole at bottom of hollow bowl
  const drainHole = new THREE.Mesh(
    new THREE.CircleGeometry(0.086, 16),
    new THREE.MeshStandardMaterial({ color: 0x3b4852, roughness: 0.4 }),
  );
  drainHole.rotation.x = -Math.PI / 2;
  drainHole.scale.set(0.95, 1.2, 1);
  drainHole.position.set(0, 0.26, 0.065);

  // Clear translucent water surface deep inside the recessed bowl
  const bowlWater = new THREE.Mesh(
    new THREE.CircleGeometry(0.118, 18),
    new THREE.MeshPhysicalMaterial({
      color: '#bfe8ff',
      transparent: true,
      opacity: 0.62,
      roughness: 0.08,
      clearcoat: 0.9,
      depthWrite: false,
    }),
  );
  bowlWater.rotation.x = -Math.PI / 2;
  bowlWater.scale.set(0.94, 1.18, 1);
  bowlWater.position.set(0, 0.315, 0.068);
  bowlWater.renderOrder = 3;

  // Ceramic top rim connecting outer shell to inner funnel
  const bowlRim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 10, 24), mats.ceramicWhite);
  bowlRim.rotation.x = Math.PI / 2;
  bowlRim.scale.set(0.95, 1.24, 0.55);
  bowlRim.position.set(0, 0.462, 0.062);

  // Contoured white toilet seat ring resting on the rim (hole in center shows hollow bowl!)
  const seatRing = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.028, 10, 24), mats.ceramicWhite);
  seatRing.rotation.x = Math.PI / 2;
  seatRing.scale.set(0.95, 1.22, 0.62);
  seatRing.position.set(0, 0.482, 0.065);

  // Hinged Toilet Lid starting CLOSED; pivots upright against cistern tank when opened!
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.495, -0.095);
  const lidMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.024, 20), mats.ceramicWhite);
  lidMesh.scale.set(0.95, 1, 1.22);
  lidMesh.position.set(0, 0.012, 0.16);
  lidMesh.castShadow = true;
  const lidHingeBar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.18, 8), mats.chrome);
  lidHingeBar.rotation.z = Math.PI / 2;
  lidPivot.add(lidMesh, lidHingeBar);

  // Swirling flush foam ring deep inside the hollow bowl during flush
  const swirlFoam = new THREE.Mesh(
    new THREE.RingGeometry(0.025, 0.115, 16),
    new THREE.MeshBasicMaterial({ color: 0xe8f9ff, transparent: true, opacity: 0.78, depthWrite: false }),
  );
  swirlFoam.rotation.x = -Math.PI / 2;
  swirlFoam.position.set(0, 0.322, 0.068);
  swirlFoam.visible = false;
  swirlFoam.userData.noShadow = true;

  g.add(
    tank,
    tankLid,
    flushBezel,
    flushBtnHalf,
    flushBtnFull,
    leverPivot,
    supplyPipe,
    supplyValve,
    base,
    bowlOuter,
    bowlInner,
    drainHole,
    bowlWater,
    bowlRim,
    seatRing,
    lidPivot,
    swirlFoam,
    createContactShadow(mats, 0.68, 0.92, 0.006, 0.44),
  );

  let lidOpen = false;
  let flushTimer = 0;

  animated.push({
    update: (dt, elapsed) => {
      lidPivot.rotation.x = THREE.MathUtils.damp(lidPivot.rotation.x, lidOpen ? -Math.PI * 0.48 : 0, 9.5, dt);
      if (flushTimer > 0) {
        flushTimer = Math.max(0, flushTimer - dt);
        leverPivot.rotation.x = THREE.MathUtils.damp(leverPivot.rotation.x, flushTimer > 1.8 ? 0.48 : 0, 12, dt);
        swirlFoam.visible = flushTimer > 0.2;
        swirlFoam.rotation.z = elapsed * 14;
        const s = 0.7 + Math.sin(flushTimer * 5) * 0.25;
        swirlFoam.scale.set(s, s, 1);
      } else {
        leverPivot.rotation.x = THREE.MathUtils.damp(leverPivot.rotation.x, 0, 10, dt);
        swirlFoam.visible = false;
      }
    },
  });

  // 1. Lid interactable — open lid to reveal hollow bowl, or close lid when open
  interactables.push({
    id: `${id}_lid`,
    name: `Nắp ${label}`,
    category: 'cabinet',
    hitMeshes: [lidMesh],
    maxDistance: 1.55,
    getVerb: () => (lidOpen ? 'Đóng' : 'Mở'),
    getPrompt: () => (lidOpen ? `Đóng nắp ${label}` : `Mở nắp ${label}`),
    interact: () => {
      lidOpen = !lidOpen;
      audio.playCabinet(lidOpen);
    },
  });

  // 2. Seat / Hollow Bowl interactable — ONLY offers "Ngồi" once lid is open and hollow bowl is exposed!
  interactables.push({
    id: `${id}_seat`,
    name: label,
    category: 'seat',
    hitMeshes: [seatRing, bowlRim, bowlOuter, bowlInner, bowlWater],
    maxDistance: 1.55,
    getVerb: () => (lidOpen ? 'Ngồi' : 'Mở'),
    getPrompt: () => (lidOpen ? `Ngồi ${label}` : `Mở nắp ${label}`),
    interact: () => {
      if (!lidOpen) {
        lidOpen = true;
        audio.playCabinet(true);
        return;
      }
      if (!callbacks) return;
      const fwd = new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY));
      const seatWorld = new THREE.Vector3(pos.x + fwd.x * 0.06, 1.06, pos.z + fwd.z * 0.06);
      callbacks.onEnterPosture({
        kind: 'sitting',
        label: `Đang ngồi ${label}`,
        targetPos: seatWorld,
        lookTarget: new THREE.Vector3(pos.x + fwd.x * 2.4, 1.02, pos.z + fwd.z * 2.4),
        returnPos: new THREE.Vector3(pos.x + fwd.x * 0.72, 1.65, pos.z + fwd.z * 0.72),
        returnYaw: rotY,
      });
    },
  });

  // 3. Cistern Tank Flush interactable
  interactables.push({
    id,
    name: `Nút xả ${label}`,
    category: 'water',
    hitMeshes: [tank, tankLid, flushBezel, flushBtnHalf, flushBtnFull, leverArm],
    maxDistance: 1.65,
    getVerb: () => 'Dùng',
    getPrompt: () => `Xả nước ${label}`,
    interact: () => {
      flushTimer = 2.4;
      audio.playToiletFlush();
    },
  });

  return g;
}

/** Wall-to-Wall Framed Glass Walk-In Rain Shower Enclosure with Interactive Sliding Glass Door ("Mở kính") */
export function createShowerBooth(opts: {
  id: string;
  label: string;
  pos: THREE.Vector3;
  rotY?: number;
  widthX: number;
  depthZ: number;
  glassSide: 'north' | 'east';
  mats: MaterialLibrary;
  audio: VillaAudio;
  colliders: ColliderBox[];
  interactables: Interactable[];
  animated: AnimatedElement[];
}): THREE.Group {
  const { id, label, pos, rotY = 0, widthX, depthZ, glassSide, mats, audio, colliders, interactables, animated } = opts;
  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = rotY;

  // Helper to push an accurately rotated world-space AABB collider from local coordinates
  const pushLocalCollider = (cid: string, lx1: number, lx2: number, lz1: number, lz2: number): ColliderBox => {
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const pts = [
      [lx1, lz1],
      [lx1, lz2],
      [lx2, lz1],
      [lx2, lz2],
    ].map(([lx, lz]) => [pos.x + lx * c + lz * s, pos.z - lx * s + lz * c]);
    const xs = pts.map((p) => p[0]);
    const zs = pts.map((p) => p[1]);
    const box: ColliderBox = {
      id: cid,
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
      active: true,
    };
    colliders.push(box);
    return box;
  };

  // Full wall-to-wall ceramic shower base tray + sleek chrome drain grate
  const tray = new THREE.Mesh(new THREE.BoxGeometry(widthX, 0.08, depthZ), mats.ceramicWhite);
  tray.position.y = 0.04;
  tray.receiveShadow = true;
  const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.012, 16), mats.chrome);
  drain.position.set(-widthX * 0.22, 0.082, 0);
  g.add(tray, drain);

  const glassH = 2.24;
  const glassCenterY = 0.08 + glassH / 2;
  let doorOpen = false;
  let doorCollider: ColliderBox;
  const doorHitMeshes: THREE.Object3D[] = [];
  const slidingDoorGroup = new THREE.Group();
  let slideAxis: 'x' | 'z' = 'x';
  let closedOffset = 0;
  let openOffset = 0;

  if (glassSide === 'north') {
    // North glass partition split into fixed West half + interactive sliding East glass door!
    const gz = -depthZ / 2 + 0.025;
    const splitX = widthX * 0.06;
    const fixedW = widthX / 2 + splitX;
    const doorW = widthX / 2 - splitX;

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(widthX, 0.038, 0.058), mats.chrome);
    topRail.position.set(0, 0.08 + glassH, gz);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(widthX, 0.032, 0.056), mats.chrome);
    botRail.position.set(0, 0.095, gz);
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.036, glassH, 0.052), mats.chrome);
    postL.position.set(-widthX / 2 + 0.018, glassCenterY, gz);
    const postR = postL.clone();
    postR.position.x = widthX / 2 - 0.018;

    const fixedGlass = new THREE.Mesh(new THREE.BoxGeometry(fixedW, glassH - 0.04, 0.028), mats.architecturalGlass);
    fixedGlass.position.set(-widthX / 2 + fixedW / 2, glassCenterY, gz + 0.014);
    fixedGlass.renderOrder = 3;
    g.add(topRail, botRail, postL, postR, fixedGlass);

    // Interactive sliding tempered glass door panel
    const doorPane = new THREE.Mesh(new THREE.BoxGeometry(doorW, glassH - 0.05, 0.026), mats.architecturalGlass);
    doorPane.renderOrder = 3;
    const doorTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.022, glassH - 0.04, 0.038), mats.chrome);
    doorTrimL.position.x = -doorW / 2 + 0.011;
    const doorTrimR = doorTrimL.clone();
    doorTrimR.position.x = doorW / 2 - 0.011;
    const handleOut = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.44, 10), mats.chrome);
    handleOut.position.set(-doorW * 0.34, -0.05, -0.044);
    const handleIn = handleOut.clone();
    handleIn.position.z = 0.044;
    const handleProxy = addHandleHitProxy(slidingDoorGroup, -doorW * 0.34, -0.05, 0, 0.22, 0.56, 0.22);
    slidingDoorGroup.add(doorPane, doorTrimL, doorTrimR, handleOut, handleIn);
    closedOffset = splitX + doorW / 2;
    openOffset = closedOffset - Math.min(doorW * 0.84, fixedW * 0.86);
    slideAxis = 'x';
    slidingDoorGroup.position.set(closedOffset, glassCenterY, gz - 0.014);
    g.add(slidingDoorGroup);
    doorHitMeshes.push(handleOut, handleIn, handleProxy);

    // Fixed panel collider + dynamic sliding door collider (blocks entry until opened!)
    pushLocalCollider(`col_${id}_fixed`, -widthX / 2, splitX, gz - 0.07, gz + 0.07);
    doorCollider = pushLocalCollider(`col_${id}_door`, splitX, widthX / 2, gz - 0.07, gz + 0.07);
  } else {
    // East glass partition split into fixed South half + interactive sliding North glass door!
    const gx = widthX / 2 - 0.025;
    const splitZ = 0.02;
    const fixedD = depthZ / 2 - splitZ;
    const doorD = depthZ / 2 + splitZ;

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.038, depthZ), mats.chrome);
    topRail.position.set(gx, 0.08 + glassH, 0);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.032, depthZ), mats.chrome);
    botRail.position.set(gx, 0.095, 0);
    const postN = new THREE.Mesh(new THREE.BoxGeometry(0.052, glassH, 0.036), mats.chrome);
    postN.position.set(gx, glassCenterY, -depthZ / 2 + 0.018);
    const postS = postN.clone();
    postS.position.z = depthZ / 2 - 0.018;

    const fixedGlass = new THREE.Mesh(new THREE.BoxGeometry(0.028, glassH - 0.04, fixedD), mats.architecturalGlass);
    fixedGlass.position.set(gx - 0.014, glassCenterY, splitZ + fixedD / 2);
    fixedGlass.renderOrder = 3;
    g.add(topRail, botRail, postN, postS, fixedGlass);

    // Interactive sliding tempered glass door panel
    const doorPane = new THREE.Mesh(new THREE.BoxGeometry(0.026, glassH - 0.05, doorD), mats.architecturalGlass);
    doorPane.renderOrder = 3;
    const doorTrimN = new THREE.Mesh(new THREE.BoxGeometry(0.038, glassH - 0.04, 0.022), mats.chrome);
    doorTrimN.position.z = -doorD / 2 + 0.011;
    const doorTrimS = doorTrimN.clone();
    doorTrimS.position.z = doorD / 2 - 0.011;
    const handleOut = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.44, 10), mats.chrome);
    handleOut.position.set(0.044, -0.05, doorD * 0.3);
    const handleIn = handleOut.clone();
    handleIn.position.x = -0.044;
    const handleProxy = addHandleHitProxy(slidingDoorGroup, 0, -0.05, doorD * 0.3, 0.22, 0.56, 0.22);
    slidingDoorGroup.add(doorPane, doorTrimN, doorTrimS, handleOut, handleIn);
    closedOffset = -depthZ / 2 + doorD / 2;
    openOffset = closedOffset + Math.min(doorD * 0.84, fixedD * 0.86);
    slideAxis = 'z';
    slidingDoorGroup.position.set(gx + 0.014, glassCenterY, closedOffset);
    g.add(slidingDoorGroup);
    doorHitMeshes.push(handleOut, handleIn, handleProxy);

    pushLocalCollider(`col_${id}_fixed`, gx - 0.07, gx + 0.07, splitZ, depthZ / 2);
    doorCollider = pushLocalCollider(`col_${id}_door`, gx - 0.07, gx + 0.07, -depthZ / 2, splitZ);
  }

  animated.push({
    update: (dt) => {
      const target = doorOpen ? openOffset : closedOffset;
      if (slideAxis === 'x') {
        slidingDoorGroup.position.x = THREE.MathUtils.damp(slidingDoorGroup.position.x, target, 8, dt);
      } else {
        slidingDoorGroup.position.z = THREE.MathUtils.damp(slidingDoorGroup.position.z, target, 8, dt);
      }
    },
  });

  interactables.push({
    id: `${id}_glass_door`,
    name: `Cửa kính ${label}`,
    category: 'door',
    hitMeshes: doorHitMeshes,
    maxDistance: 1.6,
    getVerb: () => (doorOpen ? 'Đóng' : 'Mở'),
    getPrompt: () => (doorOpen ? 'Đóng cửa kính phòng tắm' : 'Mở cửa kính phòng tắm'),
    interact: () => {
      doorOpen = !doorOpen;
      doorCollider.active = !doorOpen;
      audio.playDoor(doorOpen);
    },
  });

  // Chrome wall-mounted rainfall shower column on West wall of the enclosure
  const westWallX = -widthX / 2 + 0.06;
  const headX = westWallX + 0.34;
  const headY = 2.12;
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.92, 10), mats.chrome);
  riser.position.set(westWallX, 1.18, 0);
  const showerArm = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.36, 10), mats.chrome);
  showerArm.rotation.z = Math.PI / 2;
  showerArm.position.set(westWallX + 0.18, headY + 0.03, 0);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.14, 0.028, 20), mats.chrome);
  head.position.set(headX, headY, 0);
  const nozzleFace = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.008, 18), mats.stainlessSteel);
  nozzleFace.position.set(headX, headY - 0.015, 0);
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.065, 14), mats.chrome);
  valve.rotation.z = Math.PI / 2;
  valve.position.set(westWallX + 0.02, 1.14, 0);
  g.add(riser, showerArm, head, nozzleFace, valve);

  // 9 Translucent Rainfall Water Jets originating strictly from the showerhead bottom nozzle face (y = headY - 0.018)
  // + animated white frothy splash foam & spray droplets on the ceramic tray floor (y = 0.085)!
  const sprayGroup = new THREE.Group();
  const clearJetMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff6ff,
    roughness: 0.06,
    transmission: 0.62,
    transparent: true,
    opacity: 0.42,
    clearcoat: 1.0,
    depthWrite: false,
  });
  const splashFoamMat = new THREE.MeshStandardMaterial({
    color: 0xf7fcff,
    roughness: 0.35,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });

  const jetLen = headY - 0.018 - 0.085;
  const jetMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const ringR = i === 0 ? 0 : 0.075 + (i % 2) * 0.032;
    const a = (i / 8) * Math.PI * 2;
    const ox = Math.cos(a) * ringR;
    const oz = Math.sin(a) * ringR;
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.008, jetLen, 6), clearJetMat);
    jet.position.set(headX + ox, 0.085 + jetLen / 2, oz);
    jet.userData.noShadow = true;
    sprayGroup.add(jet);
    jetMeshes.push(jet);
  }

  // Animated splash foam rings + 12 bouncing mist droplets on shower tray
  const trayFoam1 = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.22, 20), splashFoamMat);
  trayFoam1.rotation.x = -Math.PI / 2;
  trayFoam1.position.set(headX, 0.088, 0);
  trayFoam1.userData.noShadow = true;
  const trayFoam2 = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.34, 20), splashFoamMat);
  trayFoam2.rotation.x = -Math.PI / 2;
  trayFoam2.position.set(headX, 0.09, 0);
  trayFoam2.userData.noShadow = true;
  sprayGroup.add(trayFoam1, trayFoam2);

  const showerDrops: { mesh: THREE.Mesh; a: number; sp: number; rad: number; ph: number }[] = [];
  const sDropGeo = new THREE.SphereGeometry(0.01, 6, 6);
  for (let i = 0; i < 12; i++) {
    const dm = new THREE.Mesh(sDropGeo, splashFoamMat);
    dm.userData.noShadow = true;
    sprayGroup.add(dm);
    showerDrops.push({
      mesh: dm,
      a: (i / 12) * Math.PI * 2,
      sp: 3.2 + (i % 4) * 0.85,
      rad: 0.14 + (i % 3) * 0.1,
      ph: i * 0.53,
    });
  }

  sprayGroup.visible = false;
  g.add(sprayGroup);

  let showerOn = false;
  animated.push({
    update: (_dt, elapsed) => {
      if (!showerOn) return;
      for (let i = 0; i < jetMeshes.length; i++) {
        const s = 0.82 + Math.sin(elapsed * 24 + i * 1.4) * 0.22;
        jetMeshes[i].scale.x = s;
        jetMeshes[i].scale.z = s;
      }
      const p1 = 0.85 + ((elapsed * 2.2) % 1) * 0.38;
      const p2 = 0.78 + ((elapsed * 2.2 + 0.5) % 1) * 0.44;
      trayFoam1.scale.set(p1, p1, 1);
      trayFoam2.scale.set(p2, p2, 1);
      for (let i = 0; i < showerDrops.length; i++) {
        const d = showerDrops[i];
        const t = (elapsed * d.sp + d.ph) % 1;
        const r = d.rad * (0.3 + t * 1.1);
        d.mesh.position.set(
          headX + Math.cos(d.a + elapsed) * r,
          0.092 + Math.sin(t * Math.PI) * 0.11,
          Math.sin(d.a + elapsed) * r,
        );
      }
    },
  });

  interactables.push({
    id,
    name: label,
    category: 'water',
    hitMeshes: [valve, head, riser],
    maxDistance: 3.2,
    getPrompt: () => (showerOn ? `Tắt ${label}` : `Mở ${label}`),
    interact: () => {
      showerOn = !showerOn;
      sprayGroup.visible = showerOn;
      audio.playSwitch(showerOn);
      audio.setWaterFlow(showerOn ? 1 : -1);
    },
  });

  return g;
}

export function buildVillaFurniture(
  mats: MaterialLibrary,
  audio: VillaAudio,
  callbacks: FurnitureCallbacks,
  isSoftwareGl = false,
  houseId: HouseId = 'house_01',
): FurnitureBuildResult {
  const isHouse02 = houseId === 'house_02';
  const group = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const interactables: Interactable[] = [];
  const animated: AnimatedElement[] = [];
  const interiorLights: THREE.PointLight[] = [];
  const lightRegistry: { set: (on: boolean) => void; isOn: () => boolean }[] = [];

  // =========================================================================
  // 1. FRONT DECK (16'0" x 8'0") — Outdoor Forest-Green Sofas & Potted Palms
  // =========================================================================
  const createOutdoorSofa = (id: string, label: string, pos: THREE.Vector3, rotY: number) => {
    const sofa = new THREE.Group();
    sofa.position.copy(pos);
    sofa.rotation.y = rotY;

    const frame = new THREE.Mesh(rBox(1.95, 0.16, 0.84, 0.025, 3), mats.walnutWood);
    frame.position.y = 0.22;
    frame.castShadow = true;
    const legs = [
      [-0.88, -0.34],
      [0.88, -0.34],
      [-0.88, 0.34],
      [0.88, 0.34],
    ];
    legs.forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.18, 8), mats.walnutDark);
      leg.position.set(lx, 0.09, lz);
      sofa.add(leg);
    });
    const seat = new THREE.Mesh(rBox(1.86, 0.22, 0.78, 0.068, 4), mats.velvetEmerald);
    seat.position.set(0, 0.38, 0.02);
    seat.castShadow = true;
    const back = new THREE.Mesh(rBox(1.92, 0.48, 0.18, 0.062, 4), mats.velvetEmerald);
    back.position.set(0, 0.64, -0.34);
    back.castShadow = true;
    const armL = new THREE.Mesh(rBox(0.14, 0.38, 0.82, 0.03, 3), mats.walnutWood);
    armL.position.set(-0.92, 0.48, 0);
    const armR = armL.clone();
    armR.position.x = 0.92;
    sofa.add(frame, seat, back, armL, armR, createContactShadow(mats, 2.28, 1.18, 0.006, 0.46));

    // 2 Plump Rounded Cream Accent Pillows with brass tuft center
    [-0.64, 0.64].forEach((px) => {
      const p = new THREE.Mesh(rBox(0.32, 0.3, 0.14, 0.052, 3), mats.linenCream);
      p.position.set(px, 0.6, -0.18);
      p.rotation.y = px < 0 ? 0.32 : -0.32;
      p.rotation.x = -0.18;
      sofa.add(p);
    });

    const isRot = Math.abs(Math.sin(rotY)) > 0.7;
    colliders.push({
      id: `col_${id}`,
      minX: pos.x - (isRot ? 0.48 : 1.0),
      maxX: pos.x + (isRot ? 0.48 : 1.0),
      minZ: pos.z - (isRot ? 1.0 : 0.48),
      maxZ: pos.z + (isRot ? 1.0 : 0.48),
      active: true,
    });

    const fwd = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    interactables.push({
      id,
      name: label,
      category: 'seat',
      hitMeshes: [seat, back],
      maxDistance: 3.0,
      getPrompt: () => `Ngồi thư giãn trên ${label}`,
      interact: () => {
        callbacks.onEnterPosture({
          kind: 'sitting',
          label: `Đang ngồi trên ${label}`,
          targetPos: new THREE.Vector3(pos.x, 1.08, pos.z),
          lookTarget: new THREE.Vector3(pos.x + fwd.x * 3.2, 1.1, pos.z + fwd.z * 3.2),
          returnPos: new THREE.Vector3(pos.x + fwd.x * 1.05, 1.65, pos.z + fwd.z * 1.05),
          returnYaw: rotY,
        });
      },
    });
    group.add(sofa);
  };

  // Per new floorplan diagram: keep ONLY East outdoor sofa & 2 side plants (North sofa & left plant removed!)
  createOutdoorSofa('deck_sofa_east', 'ghế sofa góc hiên', new THREE.Vector3(7.4, 0, 7.2), -Math.PI / 2);

  [
    [1.28, 7.68, 0.85],
    [7.28, 5.82, 1.1],
  ].forEach(([px, pz, sc]) => {
    const p = createPottedPlant(mats, sc, 'wood');
    p.position.set(px, 0, pz);
    group.add(p);
  });

  // =========================================================================
  // 2. LIVING ROOM (20'0" x 16'0") — Curved Emerald Sofa, 4 Armchairs, Nesting Tables & TV
  // =========================================================================
  // Large Cream Woven Area Rug
  const livingRug = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.025, 4.7), mats.rugWoven);
  livingRug.position.set(4.55, 0.012, 1.4);
  livingRug.receiveShadow = true;
  livingRug.userData.noCastShadow = true;
  group.add(livingRug);

  // Signature Curved Forest-Green Velvet Sectional Sofa (7 curved segments along West of rug!)
  const curvedSofaGroup = new THREE.Group();
  const sofaCenter = new THREE.Vector3(4.15, 0, 1.45);
  const sofaRadius = 2.05;
  const sofaHitMeshes: THREE.Object3D[] = [];
  const segCount = 7;
  for (let i = 0; i < segCount; i++) {
    const t = (i / (segCount - 1)) - 0.5; // -0.5 to +0.5
    const ang = Math.PI + t * 1.62; // arcs smoothly on West (-X) side facing East (+X)
    const sx = sofaCenter.x + Math.cos(ang) * sofaRadius;
    const sz = sofaCenter.z + Math.sin(ang) * sofaRadius;

    const seg = new THREE.Group();
    seg.position.set(sx, 0, sz);
    // Point local +Z (seat cushion & front) INWARD EAST toward coffee tables & 75" Smart TV; backrest wraps outer West curve!
    seg.rotation.y = -ang - Math.PI / 2;

    const plinth = new THREE.Mesh(rBox(0.7, 0.14, 0.84, 0.025, 3), mats.walnutDark);
    plinth.position.y = 0.07;
    const cushion = new THREE.Mesh(rBox(0.7, 0.29, 0.84, 0.085, 4), mats.velvetEmerald);
    cushion.position.set(0, 0.28, 0.04);
    cushion.castShadow = true;
    cushion.receiveShadow = true;
    const backrest = new THREE.Mesh(rBox(0.7, 0.48, 0.25, 0.08, 4), mats.velvetEmerald);
    backrest.position.set(0, 0.58, -0.3);
    backrest.castShadow = true;
    seg.add(plinth, cushion, backrest);

    // Plump rounded cream & terracotta throw pillows with tufted brass button
    if (i === 1 || i === 2 || i === 5) {
      const pillow = new THREE.Mesh(
        rBox(0.34, 0.32, 0.14, 0.056, 3),
        i === 2 ? mats.velvetTerracotta : mats.linenCream,
      );
      pillow.position.set(0, 0.55, -0.14);
      pillow.rotation.set(-0.22, i === 2 ? 0.2 : -0.18, 0.1);
      seg.add(pillow);
    }

    sofaHitMeshes.push(cushion, backrest);
    if (i % 2 === 0) {
      const segShadow = createContactShadow(mats, 1.15, 1.18, 0.029, 0.38);
      seg.add(segShadow);
    }
    curvedSofaGroup.add(seg);
  }
  group.add(curvedSofaGroup);

  colliders.push({
    id: 'col_curved_sofa',
    minX: 1.65,
    maxX: 2.75,
    minZ: -0.25,
    maxZ: 3.15,
    active: true,
  });

  interactables.push({
    id: 'living_curved_sofa',
    name: 'ghế sofa cong phòng khách',
    category: 'seat',
    hitMeshes: sofaHitMeshes,
    maxDistance: 3.2,
    getPrompt: () => 'Ngồi lên ghế sofa phòng khách',
    interact: () => {
      callbacks.onEnterPosture({
        kind: 'sitting',
        label: 'Đang ngồi trên ghế sofa phòng khách',
        targetPos: new THREE.Vector3(2.3, 1.08, 1.45),
        lookTarget: new THREE.Vector3(7.5, 1.25, 1.45),
        returnPos: new THREE.Vector3(3.15, 1.65, 1.45),
        returnYaw: -Math.PI / 2,
      });
    },
  });

  // 2 Forest-Green Velvet Barrel Armchairs (North Pair ONLY — South pair & South lamp removed per new diagram!)
  group.add(
    createBarrelArmchair({
      id: 'living_chair_nw',
      label: 'ghế bành phòng khách',
      pos: new THREE.Vector3(3.45, 0, -0.55),
      rotY: 0.25,
      mats,
      colliders,
      interactables,
      callbacks,
    }),
  );
  group.add(
    createBarrelArmchair({
      id: 'living_chair_ne',
      label: 'ghế bành phòng khách',
      pos: new THREE.Vector3(5.25, 0, -0.55),
      rotY: -0.25,
      mats,
      colliders,
      interactables,
      callbacks,
    }),
  );

  // 1 Round Walnut Side Table with Glowing Dome Lamp between the North armchair pair
  {
    const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.52, 16), mats.walnutWood);
    tbl.position.set(4.35, 0.26, -0.62);
    tbl.castShadow = true;
    const tblShadow = createContactShadow(mats, 0.68, 0.68, 0.029, 0.42);
    tblShadow.position.set(4.35, 0.029, -0.62);
    group.add(tbl, tblShadow);

    const lamp = createGlowingDomeLamp({
      id: 'living_side_n',
      label: 'đèn bàn phòng khách',
      mats,
      audio,
      interactables,
      lightRegistry,
      pointLightList: interiorLights,
      addRealLight: true,
      scale: 0.9,
    });
    lamp.position.set(4.35, 0.52, -0.62);
    group.add(lamp);
  }

  // --- STYLIZED CRYSTAL CHANDELIER CENTERPIECE IN LIVING ROOM (Đèn chùm pha lê cách điệu giữa phòng khách!) ---
  const chandelier = new THREE.Group();
  chandelier.position.set(4.55, 3.18, 1.45);

  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.06, 20), mats.chrome);
  canopy.position.y = -0.03;
  chandelier.add(canopy);

  // 4 slender shiny chrome suspension cables
  for (let c = 0; c < 4; c++) {
    const a = (c / 4) * Math.PI * 2 + Math.PI / 4;
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.68, 6), mats.chrome);
    wire.position.set(Math.cos(a) * 0.22, -0.36, Math.sin(a) * 0.22);
    chandelier.add(wire);
  }

  const chanEmissiveMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e2,
    emissive: 0xffd584,
    emissiveIntensity: 2.8,
    roughness: 0.12,
  });

  // Sculptural Outer Halo Ring + Inner Tilted Asymmetric Ring (modern stylized chandelier silhouette!)
  const chanSpinGroup = new THREE.Group();
  chandelier.add(chanSpinGroup);

  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.022, 12, 36), mats.brushedBrass);
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = -0.62;
  const outerLedRing = new THREE.Mesh(new THREE.TorusGeometry(0.655, 0.011, 8, 36), chanEmissiveMat);
  outerLedRing.rotation.x = Math.PI / 2;
  outerLedRing.position.y = -0.635;

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.018, 10, 32), mats.chrome);
  innerRing.rotation.set(Math.PI / 2 + 0.18, 0, 0.14);
  innerRing.position.y = -0.84;
  const innerLedRing = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.009, 8, 32), chanEmissiveMat);
  innerLedRing.rotation.set(Math.PI / 2 + 0.18, 0, 0.14);
  innerLedRing.position.y = -0.852;
  chanSpinGroup.add(outerRing, outerLedRing, innerRing, innerLedRing);

  // 28 Faceted Cascading Crystal Prisms & Teardrop Pendants hanging in a graceful spiral wave!
  const prismGeo = new THREE.OctahedronGeometry(0.036, 0);
  const dropGeo = new THREE.ConeGeometry(0.024, 0.11, 6);
  const chanHitMeshes: THREE.Object3D[] = [outerRing, innerRing];
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * Math.PI * 2;
    const waveDrop = 0.16 + Math.sin(a * 3) * 0.07;
    const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, waveDrop, 4), mats.chrome);
    strand.position.set(Math.cos(a) * 0.66, -0.63 - waveDrop / 2, Math.sin(a) * 0.66);
    const prism = new THREE.Mesh(prismGeo, mats.crystalPrism);
    prism.scale.set(0.75, 1.55, 0.75);
    prism.position.set(Math.cos(a) * 0.66, -0.63 - waveDrop, Math.sin(a) * 0.66);
    chanSpinGroup.add(strand, prism);
    if (k % 4 === 0) chanHitMeshes.push(prism);
  }
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const drop = new THREE.Mesh(dropGeo, mats.crystalPrism);
    drop.rotation.x = Math.PI;
    drop.position.set(Math.cos(a) * 0.4, -0.94 - (k % 2) * 0.06, Math.sin(a) * 0.4);
    chanSpinGroup.add(drop);
  }
  // Central faceted crystal cluster finial
  const centerGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 1), mats.crystalPrism);
  centerGem.scale.set(0.85, 1.45, 0.85);
  centerGem.position.y = -0.92;
  chanSpinGroup.add(centerGem);

  const chandelierLight = new THREE.PointLight(0xffe7b8, 2.5, 14.0, 2);
  chandelierLight.position.set(0, -1.04, 0);
  chandelierLight.castShadow = !isSoftwareGl;
  chandelierLight.shadow.mapSize.set(1024, 1024);
  chandelierLight.shadow.bias = -0.0008;
  chandelierLight.shadow.normalBias = 0.02;
  chandelierLight.shadow.radius = 2.4;
  chandelier.add(chandelierLight);
  interiorLights.push(chandelierLight);

  // Ethereal Fresnel-feathered downward volumetric shaft (kept above eye height) + warm crystal core halo
  const chanBeamH = 1.42;
  const chanBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.44, 1.32, chanBeamH, 24, 1, true),
    mats.createVolumetricBeamMat(0xffe8b8, 0.045),
  );
  chanBeam.position.set(0, -0.68 - chanBeamH / 2, 0);
  chanBeam.userData.noShadow = true;

  const chanHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: mats.lightHaloTex,
      color: 0xffe4aa,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  chanHalo.position.set(0, -0.76, 0);
  chanHalo.scale.set(1.35, 1.35, 1);
  chanHalo.userData.noShadow = true;
  chandelier.add(chanBeam, chanHalo);
  chandelier.traverse((o) => {
    o.userData.noCastShadow = true;
    o.castShadow = false;
    o.receiveShadow = false;
  });
  group.add(chandelier);

  let chandelierOn = true;
  const setChandelierOn = (val: boolean) => {
    chandelierOn = val;
    chandelierLight.intensity = val ? 2.05 : 0;
    chanEmissiveMat.emissiveIntensity = val ? 2.4 : 0.05;
    mats.crystalPrism.emissiveIntensity = val ? 0.42 : 0.02;
    chanBeam.visible = val;
    chanHalo.visible = val;
  };
  lightRegistry.push({ set: setChandelierOn, isOn: () => chandelierOn });

  animated.push({
    update: (_dt, elapsed) => {
      chanSpinGroup.rotation.y = Math.sin(elapsed * 0.25) * 0.08;
    },
  });

  interactables.push({
    id: 'living_crystal_chandelier',
    name: 'đèn chùm pha lê phòng khách',
    category: 'light',
    hitMeshes: chanHitMeshes,
    maxDistance: 5.5,
    getPrompt: () => (chandelierOn ? 'Tắt đèn chùm pha lê' : 'Bật đèn chùm pha lê'),
    interact: () => {
      setChandelierOn(!chandelierOn);
      audio.playSwitch(chandelierOn);
    },
  });

  // Prominent Wall-Lit Gallery Painting facing Living Room on Bedroom 2 East Wall!
  const livingWallArt = createFramedArt(mats, isHouse02 ? 0 : 6, 1.05, 1.25, true);
  livingWallArt.rotation.y = Math.PI / 2;
  livingWallArt.position.set(-1.28, 1.7, 0.35);
  group.add(livingWallArt);

  // Triple Nesting Coffee Tables (House 01: Matte-Black Ebony Wood; House 02: Warm Natural Oak matching blueprint!)
  const coffeeTableMat = isHouse02 ? mats.oakParquet : mats.ebonyBlackWood;
  const coffeeGroup = new THREE.Group();
  coffeeGroup.position.set(4.55, 0, 1.45);
  [
    { x: 0.0, z: -0.1, r: 0.56, h: 0.42 },
    { x: 0.44, z: 0.34, r: 0.42, h: 0.35 },
    { x: -0.18, z: 0.42, r: 0.38, h: 0.29 },
  ].forEach((t) => {
    const top = new THREE.Mesh(new THREE.CylinderGeometry(t.r, t.r, 0.045, 24), coffeeTableMat);
    top.position.set(t.x, t.h, t.z);
    top.castShadow = true;
    top.receiveShadow = true;
    const brassEdge = new THREE.Mesh(new THREE.TorusGeometry(t.r, 0.0045, 6, 28), mats.brushedBrass);
    brassEdge.rotation.x = Math.PI / 2;
    brassEdge.position.set(t.x, t.h - 0.02, t.z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(t.r * 0.24, t.r * 0.34, t.h, 14), mats.matteBlackMetal);
    base.position.set(t.x, t.h / 2, t.z);
    const tShadow = createContactShadow(mats, t.r * 2.35, t.r * 2.35, 0.029, 0.42);
    tShadow.position.set(t.x, 0.029, t.z);
    coffeeGroup.add(top, brassEdge, base, tShadow);
  });
  // Ornamental hand-painted porcelain vase on secondary side nesting table, freeing main coffee table for Blended Tea Service
  const vase = createOrnamentalVase(mats, 0.72);
  vase.position.set(0.44, 0.373, 0.34);
  coffeeGroup.add(vase);
  group.add(coffeeGroup);

  colliders.push({
    id: 'col_coffee_tables',
    minX: 3.9,
    maxX: 5.45,
    minZ: 0.8,
    maxZ: 2.25,
    active: true,
  });

  // Living Room East Media Console + 75" Smart OLED TV + Disc Music Player + 2 Random Upright Speakers
  const tvConsole = new THREE.Group();
  tvConsole.position.set(7.65, 0, 1.45);
  const consoleBody = new THREE.Mesh(rBox(0.54, 0.5, 2.5, 0.026, 3), mats.walnutWood);
  consoleBody.position.y = 0.28;
  consoleBody.castShadow = true;
  consoleBody.receiveShadow = true;
  const consoleBrassTrim = new THREE.Mesh(rBox(0.56, 0.022, 2.52, 0.008, 2), mats.brushedBrass);
  consoleBrassTrim.position.y = 0.535;
  tvConsole.add(consoleBody, consoleBrassTrim, createContactShadow(mats, 0.94, 2.86, 0.006, 0.46));

  // Openable Beveled Console Cabinet Doors (facing West -X) — handle-only hit proxies!
  const tvDoorL = new THREE.Group();
  tvDoorL.position.set(-0.28, 0.28, -0.9);
  const tvDoorLMesh = new THREE.Mesh(rBox(0.035, 0.42, 0.88, 0.012, 2), mats.walnutDark);
  tvDoorLMesh.position.z = 0.44;
  const tvPullL = new THREE.Mesh(rBox(0.025, 0.14, 0.02, 0.006, 2), mats.brushedBrass);
  tvPullL.position.set(-0.022, 0.04, 0.78);
  const tvPullLProxy = addHandleHitProxy(tvDoorL, -0.025, 0.04, 0.78, 0.14, 0.24, 0.16);
  tvDoorL.add(tvDoorLMesh, tvPullL);

  const tvDoorR = new THREE.Group();
  tvDoorR.position.set(-0.28, 0.28, 0.9);
  const tvDoorRMesh = new THREE.Mesh(rBox(0.035, 0.42, 0.88, 0.012, 2), mats.walnutDark);
  tvDoorRMesh.position.z = -0.44;
  const tvPullR = new THREE.Mesh(rBox(0.025, 0.14, 0.02, 0.006, 2), mats.brushedBrass);
  tvPullR.position.set(-0.022, 0.04, -0.78);
  const tvPullRProxy = addHandleHitProxy(tvDoorR, -0.025, 0.04, -0.78, 0.14, 0.24, 0.16);
  tvDoorR.add(tvDoorRMesh, tvPullR);
  tvConsole.add(tvDoorL, tvDoorR);

  let tvCabOpen = false;
  animated.push({
    update: (dt) => {
      const a = tvCabOpen ? Math.PI * 0.46 : 0;
      tvDoorL.rotation.y = THREE.MathUtils.damp(tvDoorL.rotation.y, a, 7, dt);
      tvDoorR.rotation.y = THREE.MathUtils.damp(tvDoorR.rotation.y, -a, 7, dt);
    },
  });
  interactables.push({
    id: 'living_media_cabinet',
    name: 'tủ kệ TV phòng khách',
    category: 'cabinet',
    hitMeshes: [tvPullL, tvPullLProxy, tvPullR, tvPullRProxy],
    maxDistance: 1.55,
    getPrompt: () => (tvCabOpen ? 'Đóng tủ kệ TV phòng khách' : 'Mở tủ kệ TV phòng khách'),
    interact: () => {
      tvCabOpen = !tvCabOpen;
      audio.playCabinet(tvCabOpen);
    },
  });

  // 2 Warm Console Accent Lamps at outer ends of console
  [-1.12, 1.12].forEach((lz, i) => {
    const l = createGlowingDomeLamp({
      id: `living_tv_lamp_${i}`,
      label: 'đèn kệ TV phòng khách',
      mats,
      audio,
      interactables,
      lightRegistry,
      pointLightList: interiorLights,
      addRealLight: i === 0,
      scale: 0.68,
    });
    l.position.set(0, 0.546, lz);
    tvConsole.add(l);
  });

  // Hi-Fi Disc Music Player (blinking LEDs) + 2 Upright Rectangular Speakers (random size & color per House)
  createTvMusicSystem({
    idPrefix: 'h1_tv_music',
    houseId: isHouse02 ? 'house_02' : 'house_01',
    parent: tvConsole,
    playerPos: [-0.04, 0.546, 0],
    speakerLeftPos: [-0.02, 0.546, -0.78],
    speakerRightPos: [-0.02, 0.546, 0.78],
    rotY: -Math.PI / 2,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });

  // 75" Smart OLED TV mounted on the East Fluted Wood Wall
  const tvBezel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.12, 1.96), mats.matteBlackMetal);
  tvBezel.position.set(0.28, 1.48, 0);
  const tvScreenMat = new THREE.MeshStandardMaterial({
    map: mats.tvTexture,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: mats.tvTexture,
    emissiveIntensity: 0.9,
    roughness: 0.16,
  });
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 1.04), tvScreenMat);
  tvScreen.rotation.y = -Math.PI / 2;
  tvScreen.position.set(0.24, 1.48, 0);
  tvConsole.add(tvBezel, tvScreen);
  group.add(tvConsole);

  colliders.push({
    id: 'col_living_tv_console',
    minX: 7.3,
    maxX: 8.15,
    minZ: 0.15,
    maxZ: 2.75,
    active: true,
  });

  let livingTvOn = true;
  let tvChannel = 0;
  let tvLastDraw = -1;
  const toggleLivingTv = () => {
    if (!livingTvOn) {
      livingTvOn = true;
      tvChannel = 0;
      audio.playApplianceChime(true);
      callbacks.onToast('Đã bật Smart TV phòng khách');
    } else if (tvChannel < 2) {
      tvChannel++;
      audio.playSwitch(true);
      const chNames = ['Hoàng hôn biển', 'Lò sưởi ấm áp', 'Bản vẽ kiến trúc Villa'];
      callbacks.onToast(`Chuyển kênh TV: ${chNames[tvChannel]}`);
    } else {
      livingTvOn = false;
      audio.playApplianceChime(false);
      callbacks.onToast('Đã tắt Smart TV phòng khách');
    }
    const showScreen = livingTvOn || getActiveTvMusicOverlay() !== null;
    tvScreenMat.emissiveIntensity = showScreen ? 0.95 : 0.0;
    drawTvFrame(mats.tvCanvas, mats.tvTexture, livingTvOn, tvChannel, performance.now() / 1000);
  };

  animated.push({
    update: (_dt, elapsed) => {
      const musicActive = getActiveTvMusicOverlay() !== null;
      if ((livingTvOn || musicActive) && elapsed - tvLastDraw > 0.12) {
        tvLastDraw = elapsed;
        tvScreenMat.emissiveIntensity = 0.95;
        drawTvFrame(mats.tvCanvas, mats.tvTexture, livingTvOn, tvChannel, elapsed);
      } else if (!livingTvOn && !musicActive && tvScreenMat.emissiveIntensity > 0) {
        tvScreenMat.emissiveIntensity = 0;
        drawTvFrame(mats.tvCanvas, mats.tvTexture, false, tvChannel, elapsed);
      }
    },
  });
  drawTvFrame(mats.tvCanvas, mats.tvTexture, true, 0, 0);

  interactables.push({
    id: 'living_smart_tv',
    name: 'Smart TV 75" phòng khách',
    category: 'appliance',
    hitMeshes: [tvBezel, tvScreen],
    maxDistance: 1.9,
    getPrompt: () =>
      !livingTvOn
        ? 'Bật Smart TV phòng khách'
        : tvChannel < 2
          ? 'Đổi kênh Smart TV (Hoàng hôn / Lò sưởi / Bản vẽ)'
          : 'Tắt Smart TV phòng khách',
    interact: toggleLivingTv,
  });

  // Living Room South-East Corner Potted Plant (safely clear of walls)
  const livingPlant = createPottedPlant(mats, 1.15, 'wood');
  livingPlant.position.set(7.2, 0, 4.35);
  group.add(livingPlant);

  // =========================================================================
  // 3. DINING ROOM (14'0" x 12'0") — 6-Seater Walnut Table, Green Chairs & TV Alcove
  // =========================================================================
  const diningTable = new THREE.Group();
  diningTable.position.set(5.45, 0, -4.95);
  const dTop = new THREE.Mesh(
    rBox(1.22, 0.075, 2.5, 0.026, 3),
    isHouse02 ? mats.oakParquet : mats.diningSwirlWood,
  );
  dTop.position.y = 0.76;
  dTop.castShadow = true;
  dTop.receiveShadow = true;
  diningTable.add(dTop, createContactShadow(mats, 1.85, 3.05, 0.006, 0.44));

  [
    [-0.48, -1.06],
    [0.48, -1.06],
    [-0.48, 1.06],
    [0.48, 1.06],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.025, 0.74, 10), mats.walnutDark);
    leg.position.set(lx, 0.37, lz);
    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.025, 0.08, 10), mats.brushedBrass);
    ferrule.position.set(lx, 0.04, lz);
    diningTable.add(leg, ferrule);
  });

  // 6 Ceramic Place Settings (Ornamental Porcelain Plates!) + Sculpted Floral Centerpiece Vase
  [-0.75, 0, 0.75].forEach((pz) => {
    [-0.36, 0.36].forEach((px) => {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.12, 0.02, 18), mats.ceramicOrnamental);
      plate.position.set(px, 0.805, pz);
      const innerPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.026, 16), mats.ceramicWhite);
      innerPlate.position.set(px, 0.812, pz);
      diningTable.add(plate, innerPlate);
    });
  });

  // Sculpted Ornamental Floral Centerpiece Vase
  const dVase = createOrnamentalVase(mats, 1.05);
  dVase.position.set(0, 0.8, 0);
  diningTable.add(dVase);
  for (let b = 0; b < 7; b++) {
    const a = (b / 7) * Math.PI * 2;
    const bloom = new THREE.Mesh(
      new THREE.SphereGeometry(0.072, 10, 8),
      b % 2 === 0 ? mats.ceramicWhite : mats.foliageBright,
    );
    bloom.position.set(Math.cos(a) * 0.085, 1.11 + (b % 2) * 0.04, Math.sin(a) * 0.085);
    diningTable.add(bloom);
  }
  group.add(diningTable);

  colliders.push({
    id: 'col_dining_table',
    minX: 4.78,
    maxX: 6.12,
    minZ: -6.25,
    maxZ: -3.65,
    active: true,
  });

  // 6 Rounded Forest-Green Velvet Dining Chairs (3 West + 3 East) — Interactive Sit!
  [-0.75, 0, 0.75].forEach((czOffset, row) => {
    [-1, 1].forEach((side) => {
      const cx = 5.45 + side * 0.88;
      const cz = -4.95 + czOffset;
      const rotY = side < 0 ? Math.PI / 2 : -Math.PI / 2;

      const dc = new THREE.Group();
      dc.position.set(cx, 0, cz);
      dc.rotation.y = rotY;

      const dSeat = new THREE.Mesh(rBox(0.47, 0.1, 0.47, 0.038, 3), mats.velvetEmerald);
      dSeat.position.y = 0.46;
      dSeat.castShadow = true;
      const dBack = new THREE.Mesh(rBox(0.47, 0.44, 0.095, 0.038, 3), mats.velvetEmerald);
      dBack.position.set(0, 0.71, -0.2);
      dBack.castShadow = true;
      [
        [-0.18, -0.18],
        [0.18, -0.18],
        [-0.18, 0.18],
        [0.18, 0.18],
      ].forEach(([lx, lz]) => {
        const l = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.45, 8), mats.walnutDark);
        l.position.set(lx, 0.225, lz);
        dc.add(l);
      });
      dc.add(dSeat, dBack, createContactShadow(mats, 0.72, 0.72, 0.007, 0.4));
      group.add(dc);

      interactables.push({
        id: `dining_chair_${row}_${side > 0 ? 'e' : 'w'}`,
        name: 'ghế bàn ăn',
        category: 'seat',
        hitMeshes: [dSeat, dBack],
        maxDistance: 1.7,
        getPrompt: () => 'Ngồi vào bàn ăn',
        interact: () => {
          callbacks.onEnterPosture({
            kind: 'sitting',
            label: 'Đang ngồi tại bàn ăn',
            targetPos: new THREE.Vector3(cx, 1.12, cz),
            lookTarget: new THREE.Vector3(5.45, 1.05, cz),
            returnPos: new THREE.Vector3(cx + side * 0.7, 1.65, cz),
            returnYaw: rotY,
          });
        },
      });
    });
  });

  // Dining Room North Feature Alcove: Low Beveled Oak Console + Mounted Dining TV + 2 Flanking Potted Plants
  const dConsole = new THREE.Group();
  dConsole.position.set(5.4, 0, -7.65);
  const dcBody = new THREE.Mesh(rBox(2.3, 0.42, 0.48, 0.025, 3), mats.oakParquet);
  dcBody.position.y = 0.26;
  dcBody.castShadow = true;
  const dcGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffebbf,
    emissive: 0xffb84d,
    emissiveIntensity: 1.8,
  });
  const dcGlow = new THREE.Mesh(rBox(2.1, 0.03, 0.04, 0.008, 2), dcGlowMat);
  dcGlow.position.set(0, 0.05, 0.22);

  // Dining TV (powered by PC/CAD architectural showcase canvas!)
  const dTvFrame = new THREE.Mesh(rBox(1.56, 0.9, 0.06, 0.014, 2), mats.matteBlackMetal);
  dTvFrame.position.set(0, 1.44, -0.22);
  const dTvMat = new THREE.MeshStandardMaterial({
    map: mats.pcTexture,
    emissive: 0xffffff,
    emissiveMap: mats.pcTexture,
    emissiveIntensity: 0.85,
    roughness: 0.16,
  });
  const dTvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.82), dTvMat);
  dTvScreen.position.set(0, 1.44, -0.185);
  dConsole.add(dcBody, dcGlow, dTvFrame, dTvScreen, createContactShadow(mats, 2.65, 0.84, 0.006, 0.44));
  group.add(dConsole);

  let diningTvOn = true;
  let pcLastDraw = -1;
  const toggleDiningTv = () => {
    diningTvOn = !diningTvOn;
    dTvMat.emissiveIntensity = diningTvOn ? 0.85 : 0.0;
    audio.playApplianceChime(diningTvOn);
    drawPcFrame(mats.pcCanvas, mats.pcTexture, diningTvOn, performance.now() / 1000);
    callbacks.onToast(diningTvOn ? 'Đã bật màn hình phòng ăn' : 'Đã tắt màn hình phòng ăn');
  };
  animated.push({
    update: (_dt, elapsed) => {
      if (diningTvOn && elapsed - pcLastDraw > 0.14) {
        pcLastDraw = elapsed;
        drawPcFrame(mats.pcCanvas, mats.pcTexture, diningTvOn, elapsed);
      }
    },
  });
  drawPcFrame(mats.pcCanvas, mats.pcTexture, true, 0);

  interactables.push({
    id: 'dining_smart_tv',
    name: 'Màn hình TV phòng ăn',
    category: 'appliance',
    hitMeshes: [dTvFrame, dTvScreen],
    maxDistance: 1.9,
    getPrompt: () => (diningTvOn ? 'Tắt TV phòng ăn' : 'Bật TV phòng ăn'),
    interact: toggleDiningTv,
  });

  // 2 Symmetrical Potted Palms flanking Dining TV (pulled clear of walls!)
  [
    [3.42, -7.32, 1.08],
    [7.28, -7.32, 1.08],
  ].forEach(([px, pz, sc]) => {
    const p = createPottedPlant(mats, sc, 'terracotta');
    p.position.set(px, 0, pz);
    group.add(p);
  });

  // Illuminated Framed Gallery Painting on the Dining/Kitchen Feature Column facing Dining Table!
  const diningWallArt = createFramedArt(mats, 1, 0.85, 1.05, true);
  diningWallArt.rotation.y = Math.PI / 2;
  diningWallArt.position.set(2.81, 1.68, -6.2);
  group.add(diningWallArt);

  // Framed Gallery Artworks (House 01: dark moody tones; House 02: sunlit botanical tones, omitting pier art occupied by Wine Cabinet!)
  const livingEntryArt = createFramedArt(mats, isHouse02 ? 1 : 7, 0.88, 1.12, true);
  livingEntryArt.rotation.y = Math.PI / 2;
  livingEntryArt.position.set(0.73, 1.68, 3.8);
  group.add(livingEntryArt);

  const hallwayNorthArt = createFramedArt(mats, isHouse02 ? 2 : 6, 0.82, 1.02, false);
  hallwayNorthArt.rotation.y = Math.PI / 2;
  hallwayNorthArt.position.set(-1.28, 1.68, -1.18);
  group.add(hallwayNorthArt);

  if (!isHouse02) {
    const diningEastPierArt = createFramedArt(mats, 5, 0.72, 1.04, false);
    diningEastPierArt.rotation.y = -Math.PI / 2;
    diningEastPierArt.position.set(8.05, 1.68, -2.2);
    group.add(diningEastPierArt);
  }

  // =========================================================================
  // 4. KITCHEN (12'0" x 10'0") — Hollow Shelved Base Cabinets, 2-Basin Deep Recessed Sink, Stove & Fridge
  // =========================================================================
  // North Hollow Base Cabinets (X: -1.40..+2.15, Z = -7.65): Corner pantry + Under-sink double cab + Right dish cab
  group.add(
    createHollowKitchenCabinet({
      id: 'kitchen_north_cab_l',
      label: 'tủ bếp dưới góc trái',
      pos: new THREE.Vector3(-0.62, 0, -7.65),
      rotY: 0,
      width: 0.92,
      height: 0.84,
      depth: 0.64,
      carcassMat: mats.walnutDark,
      doorMat: mats.ceramicMatteDark,
      shelfMat: mats.oakParquet,
      handleMat: mats.brushedBrass,
      mats,
      audio,
      interactables,
      animated,
      stock: 'pantry',
    }),
    createHollowKitchenCabinet({
      id: 'kitchen_lower_cab',
      label: 'tủ dưới chậu rửa bếp',
      pos: new THREE.Vector3(0.6, 0, -7.65),
      rotY: 0,
      width: 1.04,
      height: 0.84,
      depth: 0.64,
      carcassMat: mats.walnutDark,
      doorMat: mats.ceramicMatteDark,
      shelfMat: mats.oakParquet,
      handleMat: mats.brushedBrass,
      mats,
      audio,
      interactables,
      animated,
      stock: 'under_sink',
    }),
    createHollowKitchenCabinet({
      id: 'kitchen_north_cab_r',
      label: 'tủ chén bếp dưới',
      pos: new THREE.Vector3(1.64, 0, -7.65),
      rotY: 0,
      width: 1.0,
      height: 0.84,
      depth: 0.64,
      carcassMat: mats.walnutDark,
      doorMat: mats.ceramicMatteDark,
      shelfMat: mats.oakParquet,
      handleMat: mats.brushedBrass,
      mats,
      audio,
      interactables,
      animated,
      stock: 'dishes',
    }),
  );

  // North Countertop built cleanly AROUND the 2-basin recessed sink cutout (X = 0.60, W = 0.86, D = 0.46)
  const kTopY = 0.86;
  const kTopH = 0.04;
  const kTopLeft = new THREE.Mesh(new THREE.BoxGeometry(1.56, kTopH, 0.68), mats.matteBlackMetal);
  kTopLeft.position.set(-0.61, kTopY, -7.65);
  const kTopRight = new THREE.Mesh(new THREE.BoxGeometry(1.13, kTopH, 0.68), mats.matteBlackMetal);
  kTopRight.position.set(1.595, kTopY, -7.65);
  const kTopFrontStrip = new THREE.Mesh(new THREE.BoxGeometry(0.86, kTopH, 0.11), mats.matteBlackMetal);
  kTopFrontStrip.position.set(0.6, kTopY, -7.365);
  const kTopBackStrip = new THREE.Mesh(new THREE.BoxGeometry(0.86, kTopH, 0.11), mats.matteBlackMetal);
  kTopBackStrip.position.set(0.6, kTopY, -7.935);
  [kTopLeft, kTopRight, kTopFrontStrip, kTopBackStrip].forEach((m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  });

  // West Hollow Base Cabinets (X = -1.12, Z: -7.3..-4.5) + solid countertop slab
  group.add(
    createHollowKitchenCabinet({
      id: 'kitchen_west_cab_n',
      label: 'tủ bếp dưới bên trái (Bắc)',
      pos: new THREE.Vector3(-1.12, 0, -6.58),
      rotY: Math.PI / 2,
      width: 1.38,
      height: 0.84,
      depth: 0.64,
      carcassMat: mats.walnutDark,
      doorMat: mats.ceramicMatteDark,
      shelfMat: mats.oakParquet,
      handleMat: mats.brushedBrass,
      mats,
      audio,
      interactables,
      animated,
      stock: 'dishes',
    }),
    createHollowKitchenCabinet({
      id: 'kitchen_west_cab_s',
      label: 'tủ bếp dưới bên trái (Nam)',
      pos: new THREE.Vector3(-1.12, 0, -5.2),
      rotY: Math.PI / 2,
      width: 1.34,
      height: 0.84,
      depth: 0.64,
      carcassMat: mats.walnutDark,
      doorMat: mats.ceramicMatteDark,
      shelfMat: mats.oakParquet,
      handleMat: mats.brushedBrass,
      mats,
      audio,
      interactables,
      animated,
      stock: 'pantry',
    }),
  );
  const kWestTop = new THREE.Mesh(rBox(0.68, 0.045, 2.85, 0.012, 2), mats.matteBlackMetal);
  kWestTop.position.set(-1.12, 0.86, -5.9);
  kWestTop.castShadow = true;
  kWestTop.receiveShadow = true;
  group.add(kWestTop);

  // =========================================================================
  // MATCHING UPPER WALL-HUNG KITCHEN CABINETS (Cùng kiểu trang trí matte-charcoal & tay nắm đồng với tủ bếp dưới!)
  // =========================================================================
  const underCabLedMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d4,
    emissive: 0xffd082,
    emissiveIntensity: 2.3,
    roughness: 0.2,
  });

  // 1. West Wall Upper Hanging Cabinet Suite (above cooktop & espresso bar: X = -1.27, Y = 2.30, Z: -7.28..-4.55)
  const kWestUpperCarcass = new THREE.Mesh(rBox(0.4, 0.88, 2.74, 0.02, 3), mats.matteBlackMetal);
  kWestUpperCarcass.position.set(-1.27, 2.3, -5.92);
  kWestUpperCarcass.castShadow = true;
  kWestUpperCarcass.receiveShadow = true;
  group.add(kWestUpperCarcass);

  const upperDoorW = 0.65;
  let kUpperOpen = false;
  const kUpperPivot = new THREE.Group();
  kUpperPivot.position.set(-1.05, 2.3, -5.9);
  const kUpperHitMeshes: THREE.Object3D[] = [];
  for (let i = 0; i < 4; i++) {
    const dz = -6.93 + i * 0.675;
    if (i === 2) {
      const doorM = new THREE.Mesh(rBox(0.035, 0.8, upperDoorW, 0.012, 2), mats.ceramicMatteDark);
      doorM.position.z = upperDoorW / 2;
      const pullM = new THREE.Mesh(rBox(0.028, 0.16, 0.02, 0.007, 2), mats.brushedBrass);
      pullM.position.set(0.03, -0.24, upperDoorW - 0.08);
      const pullProxy = addHandleHitProxy(kUpperPivot, 0.03, -0.24, upperDoorW - 0.08, 0.14, 0.24, 0.16);
      kUpperPivot.add(doorM, pullM);
      kUpperHitMeshes.push(pullM, pullProxy);
      group.add(kUpperPivot);
    } else {
      const doorM = new THREE.Mesh(rBox(0.035, 0.8, upperDoorW, 0.012, 2), mats.ceramicMatteDark);
      doorM.position.set(-1.05, 2.3, dz);
      const pullM = new THREE.Mesh(rBox(0.028, 0.16, 0.02, 0.007, 2), mats.brushedBrass);
      pullM.position.set(-1.02, 2.06, dz + (i % 2 === 0 ? 0.24 : -0.24));
      group.add(doorM, pullM);
    }
  }
  mountUnderCabinetKitchenLedBar({
    parent: group,
    pos: [-1.12, 1.848, -5.92],
    length: 2.62,
    axis: 'z',
    mats,
    lightOffsets: [-0.82, 0.58],
    lightIntensity: 2.75,
    lightRegistry,
  });

  animated.push({
    update: (dt) => {
      kUpperPivot.rotation.y = THREE.MathUtils.damp(kUpperPivot.rotation.y, kUpperOpen ? -Math.PI * 0.44 : 0, 7, dt);
    },
  });
  interactables.push({
    id: 'kitchen_upper_cab',
    name: 'tủ bếp treo phía trên',
    category: 'cabinet',
    hitMeshes: kUpperHitMeshes,
    maxDistance: 1.65,
    getPrompt: () => (kUpperOpen ? 'Đóng tủ bếp treo trên' : 'Mở tủ bếp treo trên'),
    interact: () => {
      kUpperOpen = !kUpperOpen;
      audio.playCabinet(kUpperOpen);
    },
  });

  // 2. North Wall Upper Hanging Cabinets + Upper Bridge Cabinet Valance over 2-Basin Kitchen Sink (with full Under-Cabinet LED illumination!)
  [
    { x: -0.89, w: 1.04 },
    { x: 1.94, w: 0.78 },
  ].forEach((uc) => {
    const carcass = new THREE.Mesh(rBox(uc.w, 0.88, 0.4, 0.02, 3), mats.matteBlackMetal);
    carcass.position.set(uc.x, 2.3, -7.8);
    carcass.castShadow = true;
    const door = new THREE.Mesh(rBox(uc.w - 0.08, 0.8, 0.035, 0.012, 2), mats.ceramicMatteDark);
    door.position.set(uc.x, 2.3, -7.58);
    const pull = new THREE.Mesh(rBox(0.16, 0.022, 0.028, 0.007, 2), mats.brushedBrass);
    pull.position.set(uc.x, 1.98, -7.55);
    group.add(carcass, door, pull);
    mountUnderCabinetKitchenLedBar({
      parent: group,
      pos: [uc.x, 1.848, -7.66],
      length: uc.w - 0.1,
      axis: 'x',
      mats,
      lightOffsets: [],
      lightRegistry,
    });
  });

  // Bridging Upper Wall Cabinet Header directly above the 2-Basin Kitchen Sink & Dish Rack (Y = 2.61, cleanly above window head!)
  const sinkBridgeCarcass = new THREE.Mesh(rBox(2.04, 0.26, 0.4, 0.016, 2), mats.matteBlackMetal);
  sinkBridgeCarcass.position.set(0.58, 2.61, -7.8);
  const sinkBridgeTrim = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.022, 0.03), mats.brushedBrass);
  sinkBridgeTrim.position.set(0.58, 2.49, -7.59);
  group.add(sinkBridgeCarcass, sinkBridgeTrim);
  mountUnderCabinetKitchenLedBar({
    parent: group,
    pos: [0.58, 2.475, -7.66],
    length: 1.92,
    axis: 'x',
    mats,
    lightOffsets: [0.05],
    lightIntensity: 2.85,
    lightRegistry,
  });

  colliders.push(
    { id: 'col_k_north', minX: -1.48, maxX: 2.25, minZ: -8.05, maxZ: -7.25, active: true },
    { id: 'col_k_west', minX: -1.52, maxX: -0.72, minZ: -7.35, maxZ: -4.45, active: true },
  );

  // 2-Basin Deep Recessed Stainless Steel Kitchen Sink plunging cleanly into the hollow under-sink cabinet!
  const h1KitchenSink = createDoubleKitchenSink({
    id: 'kitchen_sink_faucet',
    label: 'vòi nước bồn rửa 2 ngăn bếp',
    pos: new THREE.Vector3(0.6, 0.88, -7.65),
    rotY: 0,
    totalWidth: 0.86,
    depth: 0.46,
    basinDepth: 0.21,
    mats,
    audio,
    interactables,
    animated,
  });
  group.add(h1KitchenSink);

  // Small Artisanal Potted Herb Plant safely clear of the 2-basin sink, dish drying rack & walls
  [-1.08, 2.08].forEach((hx) => {
    const herb = createPottedPlant(mats, 0.34, 'ceramic', 'snake');
    herb.position.set(hx, 0.88, -7.56);
    group.add(herb);
  });

  // =========================================================================
  // DETACHABLE ELECTRIC KETTLE (Kitchen) + BLENDED PORCELAIN TEA SERVICE (Living Coffee Table)
  // =========================================================================
  createPortableKettleAndTeaService({
    idPrefix: 'h1_tea',
    kitchenParent: group,
    kettlePos: [-1.08, 0.883, -6.96],
    kettleRotY: Math.PI / 2,
    teaParent: coffeeGroup,
    teaPos: [-0.04, 0.443, -0.14],
    teaRotY: -Math.PI / 2,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });

  // =========================================================================
  // INTERACTIVE MICROWAVE / ROTISSERIE OVEN (Lò vi sóng / Lò quay: sáng đèn + đĩa xoay + quay gà 5 giây!)
  // =========================================================================
  const microwaveGroup = new THREE.Group();
  microwaveGroup.position.set(-0.36, 0.88, -7.62);

  // TRUE hollow outer shell so interior turntable & chicken are clearly visible through front viewing glass!
  const mwShellMat = mats.matteBlackMetal;
  const mwTop = new THREE.Mesh(rBox(0.52, 0.032, 0.36, 0.01, 2), mwShellMat);
  mwTop.position.set(0, 0.295, 0);
  mwTop.castShadow = true;
  const mwBot = new THREE.Mesh(rBox(0.52, 0.032, 0.36, 0.01, 2), mwShellMat);
  mwBot.position.set(0, 0.016, 0);
  const mwLeft = new THREE.Mesh(rBox(0.032, 0.31, 0.36, 0.01, 2), mwShellMat);
  mwLeft.position.set(-0.244, 0.155, 0);
  const mwBack = new THREE.Mesh(rBox(0.52, 0.31, 0.03, 0.01, 2), mwShellMat);
  mwBack.position.set(0, 0.155, -0.165);
  const mwPanelBox = new THREE.Mesh(rBox(0.13, 0.31, 0.36, 0.012, 2), mwShellMat);
  mwPanelBox.position.set(0.195, 0.155, 0);
  const mwTrim = new THREE.Mesh(rBox(0.53, 0.022, 0.37, 0.008, 2), mats.stainlessSteel);
  mwTrim.position.y = 0.312;

  // Bright warm-lit interior cavity back liner + real warm interior point light!
  const mwInteriorMat = new THREE.MeshStandardMaterial({
    color: 0xd8dce0,
    emissive: 0xffc668,
    emissiveIntensity: 0.04,
    roughness: 0.35,
  });
  const mwInnerBack = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.24), mwInteriorMat);
  mwInnerBack.position.set(-0.055, 0.155, -0.146);
  const mwInnerTop = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.3), mwInteriorMat);
  mwInnerTop.rotation.x = Math.PI / 2;
  mwInnerTop.position.set(-0.055, 0.276, 0);
  const mwInnerLight = new THREE.PointLight(0xffcb6e, 0, 2.4, 2);
  mwInnerLight.position.set(-0.055, 0.24, 0.02);

  // Rotating glass turntable platter inside the cavity!
  const mwTurntable = new THREE.Group();
  mwTurntable.position.set(-0.055, 0.04, -0.01);
  const mwPlateGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.132, 0.125, 0.012, 22),
    new THREE.MeshPhysicalMaterial({ color: 0xe6f4ff, roughness: 0.1, transparent: true, opacity: 0.65 }),
  );
  mwTurntable.add(mwPlateGlass);

  // Default ceramic heating bowl (visible on turntable whenever no chicken is loaded)
  const mwDefaultBowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.048, 0.052, 16),
    mats.ceramicOrnamental,
  );
  mwDefaultBowl.position.y = 0.032;
  mwTurntable.add(mwDefaultBowl);

  // Crystal-clear front glass viewing door + metallic frame + handle
  const mwDoorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x20262e,
    roughness: 0.08,
    metalness: 0.08,
    transparent: true,
    opacity: 0.34,
    clearcoat: 1.0,
  });
  const mwGlass = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.24, 0.01), mwDoorGlassMat);
  mwGlass.position.set(-0.055, 0.155, 0.178);
  const mwHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.22, 10), mats.chrome);
  mwHandle.position.set(0.118, 0.155, 0.2);

  // Digital timer LED + chrome dial on right panel
  const mwLedMat = new THREE.MeshStandardMaterial({
    color: 0x162428,
    emissive: 0x38e2b8,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const mwDisplay = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.042, 0.012), mwLedMat);
  mwDisplay.position.set(0.195, 0.225, 0.182);
  const mwDial = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.024, 14), mats.chrome);
  mwDial.rotation.x = Math.PI / 2;
  mwDial.position.set(0.195, 0.11, 0.186);

  microwaveGroup.add(
    mwTop,
    mwBot,
    mwLeft,
    mwBack,
    mwPanelBox,
    mwTrim,
    mwInnerBack,
    mwInnerTop,
    mwInnerLight,
    mwTurntable,
    mwGlass,
    mwHandle,
    mwDisplay,
    mwDial,
  );
  group.add(microwaveGroup);

  let microwaveOn = false;
  let mwLoadedItem: HoldableItem | null = null;
  let mwCookElapsed = 0;
  const MW_COOK_DURATION = 5.0;

  const setMicrowaveRunning = (on: boolean) => {
    if (microwaveOn === on) return;
    microwaveOn = on;
    mwInteriorMat.emissiveIntensity = on ? 1.8 : 0.04;
    mwInnerLight.intensity = on ? 2.4 : 0;
    mwLedMat.emissive.setHex(on ? 0xff9e3d : 0x38e2b8);
    audio.setCookingHum(on ? 1 : -1);
  };

  const loadIntoMicrowave = (item: HoldableItem): boolean => {
    if (mwLoadedItem) {
      callbacks.onToast('Lò quay đang có đồ bên trong, hãy lấy ra trước!');
      return false;
    }
    callbacks.onConsumeHeldItem();
    mwLoadedItem = item;
    mwCookElapsed = item.isCooked?.() ? MW_COOK_DURATION : 0;
    mwDefaultBowl.visible = false;
    mwTurntable.add(item.mesh);
    item.mesh.position.set(0, 0.008, 0);
    item.mesh.rotation.set(0, 0, 0);
    audio.playPlaceOnTable();
    callbacks.onToast('Đã cho gà vào lò quay — bấm bật lò 5 giây để quay chín vàng!');
    return true;
  };

  animated.push({
    update: (dt, elapsed) => {
      if (!microwaveOn) return;
      mwTurntable.rotation.y += dt * 1.55;
      mwInteriorMat.emissiveIntensity = 1.75 + Math.sin(elapsed * 9) * 0.16;

      if (mwLoadedItem && mwCookElapsed < MW_COOK_DURATION) {
        mwCookElapsed = Math.min(MW_COOK_DURATION, mwCookElapsed + dt);
        const progress = mwCookElapsed / MW_COOK_DURATION;
        mwLoadedItem.setCookProgress?.(progress);
        if (mwCookElapsed >= MW_COOK_DURATION) {
          setMicrowaveRunning(false);
          audio.playCookingDoneDing();
          callbacks.onToast('Gà quay đã chín vàng thơm phức! Bấm vào lò để lấy gà ra.');
        }
      }
    },
  });

  interactables.push({
    id: 'kitchen_microwave',
    name: 'lò vi sóng / lò quay',
    category: 'appliance',
    hitMeshes: [mwTop, mwPanelBox, mwGlass, mwHandle, mwDial],
    maxDistance: 1.65,
    getPrompt: () => {
      const held = callbacks.getHeldItem();
      if (!mwLoadedItem && held && held.id === 'fridge_whole_chicken' && !held.isCooked?.()) {
        return 'Cho con gà sống vào lò quay';
      }
      if (mwLoadedItem) {
        if (microwaveOn) return `Đang quay gà (${Math.ceil(MW_COOK_DURATION - mwCookElapsed)}s)...`;
        if (mwLoadedItem.isCooked?.()) return 'Lấy gà quay chín vàng ra khỏi lò';
        return 'Bật lò quay gà (5 giây)';
      }
      return microwaveOn ? 'Tắt lò vi sóng' : 'Bật lò vi sóng (sáng đèn & quay đĩa)';
    },
    interact: () => {
      const held = callbacks.getHeldItem();
      if (!mwLoadedItem && held && held.id === 'fridge_whole_chicken' && !held.isCooked?.()) {
        loadIntoMicrowave(held);
        return;
      }
      if (mwLoadedItem) {
        if (microwaveOn) {
          setMicrowaveRunning(false);
          audio.playApplianceChime(false);
          callbacks.onToast('Đã tạm dừng lò quay');
          return;
        }
        if (mwLoadedItem.isCooked?.()) {
          const done = mwLoadedItem;
          mwLoadedItem = null;
          mwDefaultBowl.visible = true;
          callbacks.onGiveItemToHand(done);
          callbacks.onToast('Đã lấy gà quay chín vàng ra khỏi lò!');
          return;
        }
        // Start 5-second roasting!
        mwCookElapsed = 0;
        setMicrowaveRunning(true);
        audio.playApplianceChime(true);
        callbacks.onToast('Đang quay gà trong lò (5 giây)...');
        return;
      }

      setMicrowaveRunning(!microwaveOn);
      audio.playApplianceChime(microwaveOn);
      callbacks.onToast(microwaveOn ? 'Đã bật lò vi sóng — sáng đèn & đang quay' : 'Đã tắt lò vi sóng');
    },
  });

  // =========================================================================
  // INTERACTIVE GLASS-WINDOW ROASTING OVEN / AIR FRYER (Lò nướng / Nồi chiên không dầu: nướng đùi gà 5 giây!)
  // =========================================================================
  const airFryerGroup = new THREE.Group();
  airFryerGroup.position.set(1.74, 0.88, -7.6);

  // Sleek countertop glass-window convection air-fryer oven so you watch the drumsticks brown inside!
  const ovTop = new THREE.Mesh(rBox(0.42, 0.032, 0.34, 0.014, 2), mats.matteBlackMetal);
  ovTop.position.set(0, 0.285, 0);
  ovTop.castShadow = true;
  const ovBot = new THREE.Mesh(rBox(0.42, 0.03, 0.34, 0.012, 2), mats.matteBlackMetal);
  ovBot.position.set(0, 0.015, 0);
  const ovSideL = new THREE.Mesh(rBox(0.03, 0.29, 0.34, 0.01, 2), mats.matteBlackMetal);
  ovSideL.position.set(-0.195, 0.15, 0);
  const ovSideR = ovSideL.clone();
  ovSideR.position.x = 0.195;
  const ovBack = new THREE.Mesh(rBox(0.42, 0.29, 0.03, 0.01, 2), mats.matteBlackMetal);
  ovBack.position.set(0, 0.15, -0.155);
  const ovChromeTrim = new THREE.Mesh(rBox(0.43, 0.02, 0.35, 0.008, 2), mats.stainlessSteel);
  ovChromeTrim.position.y = 0.302;

  // Glowing infrared top heating coil + warm interior oven light + wire baking rack
  const ovCoilMat = new THREE.MeshStandardMaterial({
    color: 0x3b241c,
    emissive: 0xff4d12,
    emissiveIntensity: 0.0,
    roughness: 0.35,
  });
  const ovCoil1 = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.31, 8), ovCoilMat);
  ovCoil1.rotation.z = Math.PI / 2;
  ovCoil1.position.set(0, 0.245, -0.04);
  const ovCoil2 = ovCoil1.clone();
  ovCoil2.position.z = 0.05;

  const ovInnerLight = new THREE.PointLight(0xff7d2c, 0, 2.2, 2);
  ovInnerLight.position.set(0, 0.22, 0.02);

  const ovRack = new THREE.Group();
  ovRack.position.set(0, 0.085, 0);
  const ovRackFrame = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.01, 0.24), mats.stainlessSteel);
  ovRack.add(ovRackFrame);

  // Clear tempered front door glass + horizontal chrome oven handle + slanted digital LED touch strip
  const ovGlass = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.21, 0.01), mwDoorGlassMat);
  ovGlass.position.set(0, 0.145, 0.168);
  const ovHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.26, 10), mats.chrome);
  ovHandle.rotation.z = Math.PI / 2;
  ovHandle.position.set(0, 0.238, 0.195);

  const afLedMat = new THREE.MeshStandardMaterial({
    color: 0x121820,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.75,
    roughness: 0.18,
  });
  const afPanel = new THREE.Mesh(rBox(0.18, 0.036, 0.016, 0.006, 2), afLedMat);
  afPanel.position.set(0, 0.285, 0.172);

  airFryerGroup.add(
    ovTop,
    ovBot,
    ovSideL,
    ovSideR,
    ovBack,
    ovChromeTrim,
    ovCoil1,
    ovCoil2,
    ovInnerLight,
    ovRack,
    ovGlass,
    ovHandle,
    afPanel,
  );
  group.add(airFryerGroup);

  let airFryerOn = false;
  let ovLoadedItem: HoldableItem | null = null;
  let ovCookElapsed = 0;
  const OV_COOK_DURATION = 5.0;

  const setOvenRunning = (on: boolean) => {
    if (airFryerOn === on) return;
    airFryerOn = on;
    ovCoilMat.emissiveIntensity = on ? 2.8 : 0.0;
    ovInnerLight.intensity = on ? 2.2 : 0.0;
    afLedMat.emissive.setHex(on ? 0xff7b2e : 0x38bdf8);
    afLedMat.emissiveIntensity = on ? 1.85 : 0.75;
    audio.setCookingHum(on ? 1 : -1);
  };

  const loadIntoOven = (item: HoldableItem): boolean => {
    if (ovLoadedItem) {
      callbacks.onToast('Lò nướng đang có đồ bên trong, hãy lấy ra trước!');
      return false;
    }
    callbacks.onConsumeHeldItem();
    ovLoadedItem = item;
    ovCookElapsed = item.isCooked?.() ? OV_COOK_DURATION : 0;
    ovRack.add(item.mesh);
    item.mesh.position.set(0, 0.006, 0);
    item.mesh.rotation.set(0, 0, 0);
    audio.playPlaceOnTable();
    callbacks.onToast('Đã cho đĩa đùi gà vào lò nướng — bấm bật lò 5 giây để nướng chín vàng!');
    return true;
  };

  animated.push({
    update: (dt, elapsed) => {
      if (!airFryerOn) return;
      afLedMat.emissiveIntensity = 1.65 + Math.sin(elapsed * 5.5) * 0.3;
      ovCoilMat.emissiveIntensity = 2.6 + Math.sin(elapsed * 7) * 0.35;

      if (ovLoadedItem && ovCookElapsed < OV_COOK_DURATION) {
        ovCookElapsed = Math.min(OV_COOK_DURATION, ovCookElapsed + dt);
        const progress = ovCookElapsed / OV_COOK_DURATION;
        ovLoadedItem.setCookProgress?.(progress);
        if (ovCookElapsed >= OV_COOK_DURATION) {
          setOvenRunning(false);
          audio.playCookingDoneDing();
          callbacks.onToast('Đĩa đùi gà nướng đã chín vàng giòn rụm! Bấm vào lò để lấy ra.');
        }
      }
    },
  });

  interactables.push({
    id: 'kitchen_air_fryer',
    name: 'lò nướng / nồi chiên không dầu',
    category: 'appliance',
    hitMeshes: [ovTop, ovSideL, ovSideR, ovGlass, ovHandle, afPanel],
    maxDistance: 1.65,
    getPrompt: () => {
      const held = callbacks.getHeldItem();
      if (!ovLoadedItem && held && held.id === 'fridge_chicken_drumsticks' && !held.isCooked?.()) {
        return 'Cho đĩa đùi gà vào lò nướng';
      }
      if (ovLoadedItem) {
        if (airFryerOn) return `Đang nướng đùi gà (${Math.ceil(OV_COOK_DURATION - ovCookElapsed)}s)...`;
        if (ovLoadedItem.isCooked?.()) return 'Lấy đĩa đùi gà nướng chín vàng ra';
        return 'Bật lò nướng đùi gà (5 giây)';
      }
      return airFryerOn ? 'Tắt lò nướng / nồi chiên không dầu' : 'Bật lò nướng / nồi chiên không dầu (180°C)';
    },
    interact: () => {
      const held = callbacks.getHeldItem();
      if (!ovLoadedItem && held && held.id === 'fridge_chicken_drumsticks' && !held.isCooked?.()) {
        loadIntoOven(held);
        return;
      }
      if (ovLoadedItem) {
        if (airFryerOn) {
          setOvenRunning(false);
          audio.playApplianceChime(false);
          callbacks.onToast('Đã tạm dừng lò nướng');
          return;
        }
        if (ovLoadedItem.isCooked?.()) {
          const done = ovLoadedItem;
          ovLoadedItem = null;
          callbacks.onGiveItemToHand(done);
          callbacks.onToast('Đã lấy đĩa đùi gà nướng chín vàng ra khỏi lò!');
          return;
        }
        ovCookElapsed = 0;
        setOvenRunning(true);
        audio.playApplianceChime(true);
        callbacks.onToast('Đang nướng đùi gà trong lò (5 giây)...');
        return;
      }

      setOvenRunning(!airFryerOn);
      audio.playApplianceChime(airFryerOn);
      callbacks.onToast(airFryerOn ? 'Đã bật lò nướng / nồi chiên — 180°C' : 'Đã tắt lò nướng / nồi chiên');
    },
  });

  // =========================================================================
  // FLUSH 2-CIRCLE INDUCTION COOKTOP + HOLLOW PAN & POT + PREP/TABLEWARE + DISH SOAP & DRYING RACK
  // =========================================================================
  const stoveOn = false;
  const toggleStove = () => {};
  createCulinaryAndDishStation({
    idPrefix: 'h1_kitchen',
    cooktopParent: group,
    cooktopPos: [-1.08, 0.883, -6.18],
    cooktopRotY: Math.PI / 2,
    prepParent: group,
    prepPos: [-1.06, 0.883, -5.38],
    prepRotY: Math.PI / 2,
    dishWashParent: group,
    dishWashPos: [1.26, 0.88, -7.6],
    dishWashRotY: 0,
    trashParent: group,
    trashPos: [-1.05, 0, -4.18],
    sinkController: h1KitchenSink.userData.sinkController as SinkDishWashController,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });

  // Interactive Coffee Grinder/Brewer + Bean Bag + Portable Cup on South-West Kitchen Counter
  createCoffeeStation({
    idPrefix: 'h1_coffee',
    parent: group,
    x: -1.08,
    y: 0.883,
    z: -4.72,
    rotY: Math.PI / 2,
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });

  // =========================================================================
  // HOLLOW DETAILED STAINLESS-STEEL DOUBLE-DOOR REFRIGERATOR (Bên trong chi tiết, có đồ nhấc ra/đặt vào!)
  // =========================================================================
  const fridgeGroup = new THREE.Group();
  fridgeGroup.position.set(2.02, 0, -5.75);

  // Exterior gleaming stainless-steel shell built as a TRUE hollow open-front cabinet!
  const fBack = new THREE.Mesh(rBox(0.08, 2.05, 1.02, 0.015, 2), mats.stainlessSteel);
  fBack.position.set(0.33, 1.025, 0);
  fBack.castShadow = true;
  const fSideN = new THREE.Mesh(rBox(0.74, 2.05, 0.07, 0.015, 2), mats.stainlessSteel);
  fSideN.position.set(0, 1.025, -0.475);
  fSideN.castShadow = true;
  const fSideS = new THREE.Mesh(rBox(0.74, 2.05, 0.07, 0.015, 2), mats.stainlessSteel);
  fSideS.position.set(0, 1.025, 0.475);
  fSideS.castShadow = true;
  const fTop = new THREE.Mesh(rBox(0.74, 0.08, 1.02, 0.015, 2), mats.stainlessSteel);
  fTop.position.set(0, 2.01, 0);
  const fBot = new THREE.Mesh(rBox(0.74, 0.14, 1.02, 0.015, 2), mats.stainlessSteel);
  fBot.position.set(0, 0.07, 0);
  fridgeGroup.add(fBack, fSideN, fSideS, fTop, fBot, createContactShadow(mats, 1.12, 1.36, 0.006, 0.48));

  // Crisp glossy white interior insulated liner + back vertical LED panel
  const fLinerMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8fc,
    roughness: 0.25,
    metalness: 0.02,
  });
  const fBackLiner = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.84, 0.88), fLinerMat);
  fBackLiner.position.set(0.28, 1.05, 0);
  const fInnerLedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xdff4ff,
    emissiveIntensity: 0.25,
    roughness: 0.15,
  });
  const fLedBar = new THREE.Mesh(new THREE.BoxGeometry(0.025, 1.48, 0.08), fInnerLedMat);
  fLedBar.position.set(0.26, 1.18, 0);
  const fLight = new THREE.PointLight(0xe4f5ff, 0.0, 2.8, 2);
  fLight.position.set(-0.08, 1.55, 0);
  fridgeGroup.add(fBackLiner, fLedBar, fLight);

  // 3 Tempered Glass Interior Shelves with gleaming chrome front trim lips!
  const shelfHeights = [0.68, 1.12, 1.54];
  shelfHeights.forEach((sy) => {
    const glassShelf = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.022, 0.86), mats.architecturalGlass);
    glassShelf.position.set(0.0, sy, 0);
    const chromeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 0.86), mats.chrome);
    chromeTrim.position.set(-0.275, sy, 0);
    fridgeGroup.add(glassShelf, chromeTrim);
  });

  // 2 Translucent Vegetable Crisper Drawers at bottom (Y: 0.16..0.52) filled with colorful produce!
  const crisperMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8eef8,
    roughness: 0.22,
    transparent: true,
    opacity: 0.55,
  });
  [-0.22, 0.22].forEach((cz, idx) => {
    const bin = new THREE.Mesh(rBox(0.52, 0.3, 0.4, 0.02, 2), crisperMat);
    bin.position.set(0.0, 0.33, cz);
    fridgeGroup.add(bin);
    // Fresh tomatoes, lettuce & lemons nestled inside the crisper drawers
    const vegColor = idx === 0 ? 0xd1362c : 0x5c9c3c;
    const vegMat = new THREE.MeshStandardMaterial({ color: vegColor, roughness: 0.45 });
    for (let v = 0; v < 4; v++) {
      const veg = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), vegMat);
      veg.position.set(-0.08 + (v % 2) * 0.14, 0.26, cz - 0.08 + Math.floor(v / 2) * 0.16);
      fridgeGroup.add(veg);
    }
  });

  // Swinging Mirror-Shiny Stainless Steel Left & Right Doors WITH Interior Door Condiment Racks!
  const fDoorL = new THREE.Group();
  fDoorL.position.set(-0.37, 1.025, 0.5);
  const fDoorLMesh = new THREE.Mesh(rBox(0.06, 2.0, 0.49, 0.018, 2), mats.stainlessSteel);
  fDoorLMesh.position.z = -0.245;
  const fHandleL = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.88, 12), mats.chrome);
  fHandleL.position.set(-0.058, 0.06, -0.42);
  // Interior door bin + condiment jars on Left Door
  [0.12, -0.32].forEach((ry) => {
    const rack = new THREE.Mesh(rBox(0.09, 0.08, 0.38, 0.01, 2), crisperMat);
    rack.position.set(0.07, ry, -0.24);
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.12, 10),
      new THREE.MeshStandardMaterial({ color: ry > 0 ? 0xd99b26 : 0xb8382e, roughness: 0.3 }),
    );
    jar.position.set(0.075, ry + 0.08, -0.18);
    fDoorL.add(rack, jar);
  });
  fDoorL.add(fDoorLMesh, fHandleL);

  const fDoorR = new THREE.Group();
  fDoorR.position.set(-0.37, 1.025, -0.5);
  const fDoorRMesh = new THREE.Mesh(rBox(0.06, 2.0, 0.49, 0.018, 2), mats.stainlessSteel);
  fDoorRMesh.position.z = 0.245;
  const fHandleR = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.88, 12), mats.chrome);
  fHandleR.position.set(-0.058, 0.06, 0.42);
  // Interior door bin + sparkling soda cans on Right Door
  [0.12, -0.32].forEach((ry) => {
    const rack = new THREE.Mesh(rBox(0.09, 0.08, 0.38, 0.01, 2), crisperMat);
    rack.position.set(0.07, ry, 0.24);
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.11, 10), mats.chrome);
    can.position.set(0.075, ry + 0.075, 0.22);
    fDoorR.add(rack, can);
  });
  const fHandleLProxy = addHandleHitProxy(fDoorL, -0.058, 0.06, -0.42, 0.18, 0.94, 0.18);
  const fHandleRProxy = addHandleHitProxy(fDoorR, -0.058, 0.06, 0.42, 0.18, 0.94, 0.18);
  fDoorR.add(fDoorRMesh, fHandleR);
  fridgeGroup.add(fDoorL, fDoorR);
  group.add(fridgeGroup);

  colliders.push({ id: 'col_fridge', minX: 1.64, maxX: 2.45, minZ: -6.32, maxZ: -5.18, active: true });

  let fridgeOpen = false;
  animated.push({
    update: (dt) => {
      const a = fridgeOpen ? Math.PI * 0.54 : 0;
      fDoorL.rotation.y = THREE.MathUtils.damp(fDoorL.rotation.y, -a, 6.5, dt);
      fDoorR.rotation.y = THREE.MathUtils.damp(fDoorR.rotation.y, a, 6.5, dt);
    },
  });
  interactables.push({
    id: 'kitchen_fridge',
    name: 'tủ lạnh 2 cánh Inox',
    category: 'cabinet',
    hitMeshes: [fHandleL, fHandleLProxy, fHandleR, fHandleRProxy],
    maxDistance: 1.6,
    getPrompt: () => (fridgeOpen ? 'Đóng tủ lạnh' : 'Mở tủ lạnh xem đồ bên trong'),
    interact: () => {
      fridgeOpen = !fridgeOpen;
      fInnerLedMat.emissiveIntensity = fridgeOpen ? 2.6 : 0.25;
      fLight.intensity = fridgeOpen ? 2.0 : 0.0;
      audio.playCabinet(fridgeOpen);
    },
  });

  // =========================================================================
  // 5. MASTER BEDROOM (15'0" x 14'0") & MASTER ATTACHED BATH (8'0" x 5'0")
  // =========================================================================
  const masterRug = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.024, 3.6), mats.rugWoven);
  masterRug.position.set(-2.25, 0.012, 6.2);
  masterRug.receiveShadow = true;
  masterRug.userData.noCastShadow = true;
  group.add(masterRug);

  group.add(
    createBlueprintBed({
      id: 'master_bed',
      label: 'giường King phòng Master',
      pos: new THREE.Vector3(-2.25, 0, 6.85),
      rotY: Math.PI, // headboard against South window wall (+Z), facing North (-Z)!
      width: 2.05,
      length: 2.25,
      mats,
      colliders,
      interactables,
      callbacks,
    }),
  );

  group.add(
    createNightstandWithLamp({
      id: 'master_ns_l',
      lampLabel: 'đèn ngủ Master (Trái)',
      pos: new THREE.Vector3(-3.75, 0, 7.82),
      rotY: Math.PI,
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
      id: 'master_ns_r',
      lampLabel: 'đèn ngủ Master (Phải)',
      pos: new THREE.Vector3(-0.78, 0, 7.82),
      rotY: Math.PI,
      mats,
      audio,
      interactables,
      animated,
      lightRegistry,
      pointLightList: interiorLights,
      addRealLight: false,
    }),
  );

  // Compact Built-In Walnut Wardrobe along East Wall of Master Bedroom (clear of widened doorway!)
  group.add(
    createWalkInWardrobe({
      id: 'master_wardrobe',
      label: 'tủ quần áo phòng Master',
      pos: new THREE.Vector3(0.28, 0, 5.75),
      rotY: -Math.PI / 2,
      width: 2.75,
      mats,
      audio,
      colliders,
      interactables,
      animated,
    }),
  );

  // Master Bedroom Stylized Makeup Vanity with Large Rounded LED Mirror & Interactive LED Switch Button
  // + Ornate Dark-Wood Carved Standing Mirror with Floor Stand!
  if (!isHouse02) {
    group.add(
      createLuxuryLedMakeupVanity({
        id: 'h1_master_makeup_vanity',
        pos: new THREE.Vector3(-2.68, 0, 2.74),
        rotY: 0, // against North wall facing South into Master Bedroom
        mats,
        audio,
        colliders,
        interactables,
        animated,
        callbacks,
        lightRegistry,
        stoolAccentMat: mats.velvetEmerald,
      }),
      createOrnateDarkWoodStandingMirror({
        id: 'h1_master_standing_mirror',
        pos: new THREE.Vector3(-4.26, 0, 5.25),
        rotY: Math.PI * 0.42, // angled along West wall facing into Master Bedroom
        mats,
        colliders,
        interactables,
        callbacks,
      }),
    );

    const masterWestArt = createFramedArt(mats, 5, 0.84, 1.06, false);
    masterWestArt.rotation.y = Math.PI / 2;
    masterWestArt.position.set(-4.68, 1.66, 6.55);
    group.add(masterWestArt);
  }

  // Master Attached Bathroom (X: -8.4..-4.8, Z: +2.4..+8.4) — No bathroom plants, wall-to-wall glass shower, toilet flush tank right beside glass!
  group.add(
    createBathroomVanity({
      id: 'master_bath_vanity',
      label: 'lavabo phòng tắm Master',
      pos: new THREE.Vector3(-6.55, 0, 2.86),
      rotY: 0,
      width: 1.45,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      lightRegistry,
    }),
  );

  // Wall-mounted towel shelf raised above the interactive washing machine on Master Bath West wall
  const mbTowelShelf = new THREE.Mesh(rBox(0.32, 0.045, 0.82, 0.012, 2), mats.walnutWood);
  mbTowelShelf.position.set(-8.12, 1.48, 4.45);
  group.add(mbTowelShelf);

  createInteractiveWasher({
    idPrefix: 'h1_washer',
    parent: group,
    x: -7.96,
    y: 0,
    z: 4.45,
    rotY: Math.PI / 2,
    basketOffset: [0.46, 0, 0.02],
    mats,
    audio,
    interactables,
    animated,
    callbacks,
  });
  colliders.push({
    id: 'col_h1_washer',
    minX: -8.32,
    maxX: -7.62,
    minZ: 4.1,
    maxZ: 4.8,
    active: true,
  });

  // Toilet with hinged lid & hollow recessed bowl right next to the Master Bath glass shower wall
  group.add(
    createToilet({
      id: 'master_bath_toilet',
      label: 'bồn cầu phòng tắm Master',
      pos: new THREE.Vector3(-7.82, 0, 5.95),
      rotY: Math.PI / 2,
      mats,
      audio,
      interactables,
      animated,
      callbacks,
    }),
  );

  // Wide Wall-to-Wall Framed Glass Walk-In Rain Shower (X: -8.28..-4.92, Z: +6.45..+8.28)
  group.add(
    createShowerBooth({
      id: 'master_bath_shower',
      label: 'vòi sen phòng tắm Master',
      pos: new THREE.Vector3(-6.6, 0, 7.365),
      widthX: 3.36,
      depthZ: 1.83,
      glassSide: 'north',
      mats,
      audio,
      colliders,
      interactables,
      animated,
    }),
  );

  // =========================================================================
  // 6. BEDROOM 2 (14'0" x 12'0") — Mid-Left
  // =========================================================================
  const bed2Rug = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.024, 2.9), mats.rugWoven);
  bed2Rug.position.set(-5.7, 0.012, 0.35);
  bed2Rug.receiveShadow = true;
  bed2Rug.userData.noCastShadow = true;
  group.add(bed2Rug);

  group.add(
    createBlueprintBed({
      id: 'bedroom_2_bed',
      label: 'giường phòng ngủ 2',
      pos: new THREE.Vector3(-6.45, 0, 0.35),
      rotY: Math.PI / 2, // headboard against West wall (-X), facing East (+X)!
      width: 1.88,
      length: 2.15,
      mats,
      colliders,
      interactables,
      callbacks,
    }),
  );

  group.add(
    createNightstandWithLamp({
      id: 'bed2_ns_n',
      lampLabel: 'đèn ngủ phòng 2',
      pos: new THREE.Vector3(-7.62, 0, -1.05),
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
      id: 'bed2_ns_s',
      lampLabel: 'đèn ngủ phòng 2',
      pos: new THREE.Vector3(-7.62, 0, 1.72),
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
      id: 'bed2_wardrobe',
      label: 'tủ quần áo phòng ngủ 2',
      pos: new THREE.Vector3(-1.7, 0, 1.05),
      rotY: -Math.PI / 2,
      width: 2.15,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      ovalDoorMirror: true,
    }),
  );

  // 2 Framed Botanical Art Prints on North wall of Bedroom 2 (exact match to image!)
  [-6.2, -5.05].forEach((ax, i) => {
    const art = createFramedArt(mats, i, 0.72, 0.85);
    art.position.set(ax, 1.65, -1.96);
    group.add(art);
  });

  // =========================================================================
  // 7. BEDROOM 3 (14'0" x 12'0") & ATTACHED BATH 3 (8'0" x 5'0") — Top-Left
  // =========================================================================
  const bed3Rug = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.024, 2.8), mats.rugWoven);
  bed3Rug.position.set(-5.7, 0.012, -6.15);
  bed3Rug.receiveShadow = true;
  bed3Rug.userData.noCastShadow = true;
  group.add(bed3Rug);

  group.add(
    createBlueprintBed({
      id: 'bedroom_3_bed',
      label: 'giường phòng ngủ 3',
      pos: new THREE.Vector3(-6.45, 0, -6.15),
      rotY: Math.PI / 2,
      width: 1.88,
      length: 2.15,
      mats,
      colliders,
      interactables,
      callbacks,
    }),
  );

  group.add(
    createNightstandWithLamp({
      id: 'bed3_ns_n',
      lampLabel: 'đèn ngủ phòng 3',
      pos: new THREE.Vector3(-7.62, 0, -7.52),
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
      id: 'bed3_ns_s',
      lampLabel: 'đèn ngủ phòng 3',
      pos: new THREE.Vector3(-7.62, 0, -4.75),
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
      id: 'bed3_wardrobe',
      label: 'tủ quần áo phòng ngủ 3',
      pos: new THREE.Vector3(-1.9, 0, -6.75),
      rotY: -Math.PI / 2,
      width: 2.15,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      ovalDoorMirror: true,
    }),
  );

  // Framed Art Prints in Bedroom 3 (North Wall & South Wall)
  const b3Art = createFramedArt(mats, 2, 0.72, 0.85);
  b3Art.position.set(-3.35, 1.65, -8.04);
  group.add(b3Art);

  const b3SouthArt = createFramedArt(mats, 4, 0.78, 0.94);
  b3SouthArt.rotation.y = Math.PI;
  b3SouthArt.position.set(-5.65, 1.66, -4.12);
  group.add(b3SouthArt);

  // Attached Bathroom 3 (X: -8.2..-3.6, Z: -4.0..-2.1) — Wall-to-wall glass shower, toilet flush tank right beside glass, NO plants!
  group.add(
    createShowerBooth({
      id: 'bath3_shower',
      label: 'vòi sen phòng tắm 3',
      pos: new THREE.Vector3(-7.29, 0, -3.05),
      widthX: 1.58,
      depthZ: 1.72,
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
      id: 'bath3_toilet',
      label: 'bồn cầu phòng tắm 3',
      pos: new THREE.Vector3(-6.05, 0, -2.56),
      rotY: Math.PI,
      mats,
      audio,
      interactables,
      animated,
      callbacks,
    }),
  );
  group.add(
    createBathroomVanity({
      id: 'bath3_vanity',
      label: 'lavabo phòng tắm 3',
      pos: new THREE.Vector3(-4.65, 0, -3.55),
      rotY: 0,
      width: 1.05,
      mats,
      audio,
      colliders,
      interactables,
      animated,
      lightRegistry,
    }),
  );

  // =========================================================================
  // 7B. CĂN SỐ 02 — COMPLETE LIVING-SPACE UPGRADES (Sunlit Calacatta Suite)
  // =========================================================================
  if (isHouse02) {
    // 1. Living Room Recessed Panoramic Electric Fireplace integrated into the TV Console
    const hearthGroup = new THREE.Group();
    hearthGroup.position.set(7.35, 0.28, 1.45);
    const hearthFrame = new THREE.Mesh(rBox(0.06, 0.34, 1.16, 0.01, 2), mats.matteBlackMetal);
    const hearthGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.26), mats.architecturalGlass);
    hearthGlass.rotation.y = -Math.PI / 2;
    hearthGlass.position.x = -0.035;
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xff8a30,
      emissive: 0xff6218,
      emissiveIntensity: 2.2,
      roughness: 0.4,
    });
    const emberBed = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.055, 1.02), emberMat);
    emberBed.position.set(-0.01, -0.095, 0);
    hearthGroup.add(hearthFrame, hearthGlass, emberBed);

    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const flames: THREE.Mesh[] = [];
    for (let fi = 0; fi < 7; fi++) {
      const fMesh = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 6), flameMat);
      fMesh.position.set(-0.018, -0.01, -0.39 + fi * 0.13);
      fMesh.userData.noShadow = true;
      hearthGroup.add(fMesh);
      flames.push(fMesh);
    }
    const hearthLight = new THREE.PointLight(0xff8c38, 1.25, 4.5, 2);
    hearthLight.position.set(-0.28, 0.04, 0);
    hearthGroup.add(hearthLight);
    group.add(hearthGroup);

    let fireplaceOn = true;
    animated.push({
      update: (_dt, elapsed) => {
        if (!fireplaceOn) return;
        flames.forEach((fm, idx) => {
          fm.scale.y = 0.72 + Math.sin(elapsed * 11 + idx * 1.7) * 0.34;
          fm.scale.x = 0.85 + Math.cos(elapsed * 8.5 + idx) * 0.18;
        });
        hearthLight.intensity = 1.15 + Math.sin(elapsed * 9.5) * 0.18;
      },
    });
    interactables.push({
      id: 'house02_fireplace',
      name: 'lò sưởi điện phòng khách',
      category: 'appliance',
      hitMeshes: [hearthFrame, emberBed],
      maxDistance: 3.6,
      getPrompt: () => (fireplaceOn ? 'Tắt lò sưởi phòng khách' : 'Bật lò sưởi phòng khách'),
      interact: () => {
        fireplaceOn = !fireplaceOn;
        flames.forEach((fm) => {
          fm.visible = fireplaceOn;
        });
        emberMat.emissiveIntensity = fireplaceOn ? 2.2 : 0.05;
        hearthLight.intensity = fireplaceOn ? 1.25 : 0;
        audio.playSwitch(fireplaceOn);
      },
    });

    // 2. Dining Room Linear Brass & Crystal Pendant Chandelier over Dining Table
    const diningPendant = new THREE.Group();
    diningPendant.position.set(5.45, 3.16, -4.95);
    const barMount = new THREE.Mesh(rBox(0.14, 0.04, 1.55, 0.01, 2), mats.brushedBrass);
    const linearRod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.72, 12), mats.brushedBrass);
    linearRod.rotation.x = Math.PI / 2;
    linearRod.position.y = -0.76;
    diningPendant.add(barMount, linearRod);
    [-0.62, 0.62].forEach((rz) => {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.76, 8), mats.brushedBrass);
      cable.position.set(0, -0.38, rz);
      diningPendant.add(cable);
    });
    const globeEmissive = new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      emissive: 0xffd78a,
      emissiveIntensity: 2.0,
      roughness: 0.18,
    });
    [-0.72, -0.36, 0, 0.36, 0.72].forEach((gz) => {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 10), mats.brushedBrass);
      collar.position.set(0, -0.78, gz);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 12), globeEmissive);
      globe.position.set(0, -0.87, gz);
      diningPendant.add(collar, globe);
    });
    group.add(diningPendant);

    // 3. Dining Room Illuminated Glass-Front Wine & Stemware Cabinet along East Wall (solid wall Z: -2.8..-1.6)
    const wineCab = new THREE.Group();
    wineCab.position.set(7.74, 0, -2.2);
    const wineBody = new THREE.Mesh(rBox(0.56, 2.08, 1.04, 0.02, 2), mats.walnutDark);
    wineBody.position.y = 1.04;
    const wineGlassDoor = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.88, 0.92), mats.architecturalGlass);
    wineGlassDoor.position.set(-0.275, 1.06, 0);
    const wineFrameTrim = new THREE.Mesh(rBox(0.04, 1.92, 0.04, 0.006, 2), mats.brushedBrass);
    wineFrameTrim.position.set(-0.285, 1.06, 0);
    const wineLedStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.02, 0.88),
      new THREE.MeshStandardMaterial({ color: 0xfff0cc, emissive: 0xffce7a, emissiveIntensity: 2.2 }),
    );
    wineLedStrip.position.set(-0.1, 1.98, 0);
    wineCab.add(wineBody, wineGlassDoor, wineFrameTrim, wineLedStrip);

    // Shelves + Bordeaux wine bottles + crystal stemware inside cabinet
    [0.52, 0.98, 1.44].forEach((sy, sIdx) => {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.026, 0.94), mats.walnutWood);
      shelf.position.set(-0.02, sy, 0);
      wineCab.add(shelf);
      for (let bi = 0; bi < 4; bi++) {
        const bz = -0.32 + bi * 0.21;
        if (sIdx < 2) {
          const bMat = new THREE.MeshPhysicalMaterial({
            color: bi % 2 === 0 ? 0x1d4726 : 0x4f181f,
            roughness: 0.14,
            clearcoat: 0.9,
          });
          const btl = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.22, 10), bMat);
          btl.position.set(-0.04, sy + 0.125, bz);
          const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.08, 8), bMat);
          neck.position.set(-0.04, sy + 0.27, bz);
          wineCab.add(btl, neck);
        } else {
          const glassCup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.02, 0.09, 10), mats.crystalPrism);
          glassCup.position.set(-0.04, sy + 0.11, bz);
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.07, 6), mats.crystalPrism);
          stem.position.set(-0.04, sy + 0.045, bz);
          wineCab.add(glassCup, stem);
        }
      }
    });
    group.add(wineCab);
    colliders.push({
      id: 'col_house02_wine_cab',
      minX: 7.42,
      maxX: 8.1,
      minZ: -2.75,
      maxZ: -1.65,
      active: true,
    });

    // 4. Kitchen Calacatta Marble Backsplash & Tall Warm-Oak Pantry Trim (faithful to open 12'0" x 10'0" floorplan!)
    const kBackNorth = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.96, 0.03), mats.calacattaMarbleFloor);
    kBackNorth.position.set(0.38, 1.36, -8.04);
    const kBackWest = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.96, 2.82), mats.calacattaMarbleFloor);
    kBackWest.position.set(-1.46, 1.36, -5.9);
    const kOakColumnTrim = new THREE.Mesh(rBox(0.36, 2.95, 0.14, 0.015, 2), mats.oakParquet);
    kOakColumnTrim.position.set(-1.32, 1.48, -4.42);
    const kTaskStripN = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.018, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xfff3d4, emissive: 0xffd286, emissiveIntensity: 2.2 }),
    );
    kTaskStripN.position.set(0.38, 1.84, -7.96);
    group.add(kBackNorth, kBackWest, kOakColumnTrim, kTaskStripN);

    // 4B. Fluted Warm-Oak Architectural Feature Walls with Warm Backlit LEDs (exact match to uploaded floorplan!)
    const coveWarmMat = new THREE.MeshStandardMaterial({
      color: 0xfff2d2,
      emissive: 0xffc975,
      emissiveIntensity: 2.1,
    });
    // Living Room East TV Fluted Oak Wall (X = 8.04, Z: 0.1..2.8)
    for (let z = 0.2; z <= 2.7; z += 0.14) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.035, 2.78, 0.075), mats.oakParquet);
      slat.position.set(8.04, 1.48, z);
      group.add(slat);
    }
    const livingBackLedL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 2.6, 0.025), coveWarmMat);
    livingBackLedL.position.set(8.02, 1.48, 0.12);
    const livingBackLedR = livingBackLedL.clone();
    livingBackLedR.position.z = 2.78;
    group.add(livingBackLedL, livingBackLedR);

    // Dining Room North TV Alcove Fluted Oak Surround (Z = -8.04, X: 3.7..7.1)
    for (let x = 3.8; x <= 7.0; x += 0.15) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.78, 0.035), mats.oakParquet);
      slat.position.set(x, 1.48, -8.04);
      group.add(slat);
    }
    const diningBackLedL = new THREE.Mesh(new THREE.BoxGeometry(0.025, 2.55, 0.02), coveWarmMat);
    diningBackLedL.position.set(3.72, 1.48, -8.02);
    const diningBackLedR = diningBackLedL.clone();
    diningBackLedR.position.x = 7.08;
    group.add(diningBackLedL, diningBackLedR);

    // Master Bath North Vanity Wood Panel & Bedroom 3 West Headboard Wood Wall
    for (let x = -7.35; x <= -5.75; x += 0.14) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.075, 2.65, 0.03), mats.oakParquet);
      slat.position.set(x, 1.42, 2.54);
      group.add(slat);
    }
    for (let z = -7.75; z <= -4.35; z += 0.15) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.7, 0.08), mats.oakParquet);
      slat.position.set(-8.04, 1.45, z);
      group.add(slat);
    }
    const bed3LedTop = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, 3.2), coveWarmMat);
    bed3LedTop.position.set(-8.01, 2.72, -6.05);
    group.add(bed3LedTop);

    // 5. Master Bedroom Compact Walnut Vanity Desk + Backlit Round Mirror & Stool (West wall X = -4.28, Z = 6.2)
    const masterVanity = new THREE.Group();
    masterVanity.position.set(-4.36, 0, 6.2);
    masterVanity.rotation.y = Math.PI / 2;
    const vTop = new THREE.Mesh(rBox(1.12, 0.05, 0.48, 0.015, 2), mats.walnutWood);
    vTop.position.y = 0.74;
    const vDrawer = new THREE.Mesh(rBox(1.06, 0.12, 0.44, 0.012, 2), mats.walnutDark);
    vDrawer.position.y = 0.65;
    [-0.5, 0.5].forEach((lx) => {
      [-0.2, 0.2].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.72, 8), mats.brushedBrass);
        leg.position.set(lx, 0.36, lz);
        masterVanity.add(leg);
      });
    });
    const vMirrorRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.022, 10, 28), mats.brushedBrass);
    vMirrorRing.position.set(0, 1.32, -0.2);
    const vMirrorGlass = new THREE.Mesh(new THREE.CircleGeometry(0.31, 28), mats.mirrorSurface);
    vMirrorGlass.position.set(0, 1.32, -0.19);
    const vStool = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.18, 0.44, 16), mats.velvetEmerald);
    vStool.position.set(0, 0.22, 0.38);
    const vLamp = createGlowingDomeLamp({
      id: 'house02_master_vanity_lamp',
      label: 'đèn bàn trang điểm Master',
      mats,
      audio,
      interactables,
      lightRegistry,
      pointLightList: interiorLights,
      addRealLight: false,
      scale: 0.65,
    });
    vLamp.position.set(0.38, 0.765, -0.05);
    masterVanity.add(vTop, vDrawer, vMirrorRing, vMirrorGlass, vStool, vLamp);
    group.add(masterVanity);
    colliders.push({
      id: 'col_house02_master_vanity',
      minX: -4.7,
      maxX: -3.95,
      minZ: 5.58,
      maxZ: 6.82,
      active: true,
    });

    // 6. Bedroom 2 Compact Study Desk & Desk Lamp (South wall Z = 1.92, X = -4.1)
    const bed2Desk = new THREE.Group();
    bed2Desk.position.set(-4.1, 0, 1.98);
    bed2Desk.rotation.y = Math.PI;
    const d2Top = new THREE.Mesh(rBox(1.18, 0.05, 0.52, 0.015, 2), mats.oakParquet);
    d2Top.position.y = 0.74;
    [-0.52, 0.52].forEach((lx) => {
      [-0.21, 0.21].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.72, 8), mats.matteBlackMetal);
        leg.position.set(lx, 0.36, lz);
        bed2Desk.add(leg);
      });
    });
    const d2Chair = new THREE.Mesh(rBox(0.42, 0.08, 0.42, 0.025, 2), mats.velvetEmerald);
    d2Chair.position.set(0, 0.44, 0.36);
    const d2ChairBack = new THREE.Mesh(rBox(0.42, 0.38, 0.07, 0.02, 2), mats.velvetEmerald);
    d2ChairBack.position.set(0, 0.66, 0.54);
    const d2Lamp = createGlowingDomeLamp({
      id: 'house02_bed2_desk_lamp',
      label: 'đèn bàn học phòng ngủ 2',
      mats,
      audio,
      interactables,
      lightRegistry,
      pointLightList: interiorLights,
      addRealLight: false,
      scale: 0.65,
    });
    d2Lamp.position.set(-0.4, 0.765, -0.08);
    bed2Desk.add(d2Top, d2Chair, d2ChairBack, d2Lamp);
    group.add(bed2Desk);
    colliders.push({
      id: 'col_house02_bed2_desk',
      minX: -4.75,
      maxX: -3.45,
      minZ: 1.48,
      maxZ: 2.3,
      active: true,
    });

    // 7. Front Deck Round Teak Coffee Table + Warm Glowing Glass Lantern beside Outdoor Sofa
    const deckTbl = new THREE.Group();
    deckTbl.position.set(6.28, 0, 7.2);
    const dtTop = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.4, 0.045, 20), mats.teakDeck);
    dtTop.position.y = 0.42;
    const dtBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 0.4, 12), mats.walnutDark);
    dtBase.position.y = 0.2;
    const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.22, 12), mats.architecturalGlass);
    lanternGlass.position.y = 0.56;
    const lanternCap = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.025, 12), mats.matteBlackMetal);
    lanternCap.position.y = 0.68;
    const lanternCandleMat = new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffb84d,
      emissiveIntensity: 2.4,
    });
    const lanternCandle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.11, 10), lanternCandleMat);
    lanternCandle.position.y = 0.51;
    const lanternLight = new THREE.PointLight(0xffc26b, 0.9, 4.2, 2);
    lanternLight.position.set(0, 0.66, 0);
    deckTbl.add(dtTop, dtBase, lanternGlass, lanternCap, lanternCandle, lanternLight, createContactShadow(mats, 1.0, 1.0, 0.008, 0.4));
    group.add(deckTbl);

    let lanternOn = true;
    interactables.push({
      id: 'house02_deck_lantern',
      name: 'đèn lồng bàn hiên trước',
      category: 'light',
      hitMeshes: [lanternGlass, lanternCap, lanternCandle],
      maxDistance: 2.9,
      getPrompt: () => (lanternOn ? 'Tắt đèn lồng hiên nhà' : 'Bật đèn lồng hiên nhà'),
      interact: () => {
        lanternOn = !lanternOn;
        lanternCandleMat.emissiveIntensity = lanternOn ? 2.4 : 0.05;
        lanternLight.intensity = lanternOn ? 0.9 : 0;
        audio.playSwitch(lanternOn);
      },
    });
  }

  // =========================================================================
  // 8. ARCHITECTURAL INTERIOR AMBIENT POINT LIGHTS (Clean Budget for 60fps!)
  // =========================================================================
  const addRoomCeilingLight = (x: number, z: number, intensity: number, dist: number, castShadow = false) => {
    const l = new THREE.PointLight(0xffe6c2, intensity, dist, 2);
    l.position.set(x, 2.95, z);
    if (castShadow && !isSoftwareGl) {
      l.castShadow = true;
      l.shadow.mapSize.set(1024, 1024);
      l.shadow.bias = -0.0008;
      l.shadow.normalBias = 0.02;
      l.shadow.radius = 2.4;
    }
    group.add(l);
    interiorLights.push(l);
    lightRegistry.push({
      set: (on: boolean) => {
        l.intensity = on ? intensity : 0;
      },
      isOn: () => l.intensity > 0.05,
    });
  };
  addRoomCeilingLight(4.4, 1.4, 0.85, 10); // Living Room subtle bounce (Chandelier is main key)
  addRoomCeilingLight(5.2, -5.0, 1.85, 11.5, true); // Dining & Kitchen real-time soft shadow caster
  addRoomCeilingLight(0.3, -5.8, 1.35, 8.5); // Kitchen
  addRoomCeilingLight(-0.4, 0.6, 0.95, 8.5); // Central Marble Hallway

  let allLightsOn = true;
  const setAllInteriorLights = (on: boolean) => {
    allLightsOn = on;
    lightRegistry.forEach((entry) => entry.set(on));
  };

  return {
    group,
    colliders,
    interactables,
    animated,
    interiorLights,
    setAllInteriorLights,
    areInteriorLightsOn: () => allLightsOn,
    toggleLivingTv,
    isLivingTvOn: () => livingTvOn,
    toggleDiningTv,
    isDiningTvOn: () => diningTvOn,
    toggleStove,
    isStoveOn: () => stoveOn,
    isFridgeOpen: () => fridgeOpen,
    toggleChandelier: () => {
      setChandelierOn(!chandelierOn);
      audio.playSwitch(chandelierOn);
      callbacks.onToast(chandelierOn ? 'Đã bật đèn chùm pha lê phòng khách' : 'Đã tắt đèn chùm pha lê');
    },
    loadIntoMicrowave,
    loadIntoOven,
  };
}
