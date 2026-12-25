import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { livePlayerTransform } from './characterRefinement';
import { liveCarState } from './carState';
import { useGameStore } from '../store/useGameStore';
import { liveRestroomState } from './restroomState';
import { liveLodCameraState } from './MallLodEngine';
import { liveVillaState } from './villaApartmentState';

interface OcclusionCandidate {
  mesh: THREE.Mesh;
  /** Cached world bounding sphere for static architecture & fixtures */
  sphere: THREE.Sphere;
  /** Cached world bounding box for fast camera-inside-solid checks */
  box: THREE.Box3;
  /** True for moving/articulated objects whose world transform can change */
  isDynamic: boolean;
  /** True for overhead ceilings, Floor 2 slabs, gypsum soffits, and skylight roof */
  isOverheadCeiling: boolean;
  /** True specifically for the high atrium skylight roof */
  isSkylightRoof: boolean;
  /** Shared peer meshes belonging to the same self-contained cabinet/table/prop unit Group */
  unitPeers: THREE.Mesh[];
  /** Attached trims, moldings, baseboards, wall slats/art, and objects sitting on top of this occluder */
  dependents: THREE.Mesh[];
}

const CONTAINER_GROUP_NAME_RE =
  /^(aeonMallWorld|floor4-luxury-residences|villa-apartment-3d-stage|villa-dark-window-void|villa-attached-floor4-corridor|mall-ceiling|winmart-ceiling|floor2-ceiling-slab|atrium-skylight-roof|mall-perimeter)/i;

const EXEMPT_NAME_RE =
  /(player|protagonist-|mobile-streamed-npc-crowd|streamed-npc-|npc-contact-blob-shadow|billiards|mall-shopper-|mall-family-|shop-staff-|tucsonPg|tucsonSuit|vinfastSales|vf-pg-|mirror|droppedKey|droppedVinFast|wc-stall-privacy|wc-divider-wall|wc-toilet|chair|stool|bench|sofa|banquette|throne|ottoman|massage-chair|sculptedMassageChair|sport-treadmill|sport-multi-gym|sport-gym|treadmill|multi-gym|closeUpProductTextureEasel)/i;

const DYNAMIC_ANCESTOR_RE =
  /^(hyundai|tucson|vinfast-scooter|massage-chair|door|sliding-door|shoplift)/i;

const OVERHEAD_CEILING_RE =
  /^(floor2-ceiling-slab|atrium-skylight-roof|winmart-ceiling|mall-ceiling)/i;

function isOcclusionExempt(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur.userData && cur.userData.occlusionExempt === true) {
      return true;
    }
    if (cur.name && EXEMPT_NAME_RE.test(cur.name)) {
      return true;
    }
    cur = cur.parent;
  }
  return false;
}

function hasDynamicAncestor(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur.userData && cur.userData.occlusionDynamic === true) {
      return true;
    }
    if (cur.name && DYNAMIC_ANCESTOR_RE.test(cur.name)) {
      return true;
    }
    cur = cur.parent;
  }
  return false;
}

function getNearestFloorDeckY(y: number): number {
  if (y >= 30.0) return 36.0;
  if (y >= 13.0) return 18.2;
  if (y >= 3.4) return 5.87;
  return 0.0;
}

function isHeldByPlayer(obj: THREE.Object3D): boolean {
  const heldRoot = liveVillaState.heldItem?.mesh ?? null;
  if (!heldRoot) return false;
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur === heldRoot) return true;
    cur = cur.parent;
  }
  return false;
}

function getOverheadCeilingFlags(obj: THREE.Object3D): { isCeiling: boolean; isSkylight: boolean } {
  let cur: THREE.Object3D | null = obj;
  let isCeiling = false;
  let isSkylight = false;
  while (cur) {
    if (cur.name) {
      if (cur.name === 'atrium-skylight-roof') {
        isCeiling = true;
        isSkylight = true;
      } else if (OVERHEAD_CEILING_RE.test(cur.name)) {
        isCeiling = true;
      }
    }
    cur = cur.parent;
  }
  return { isCeiling, isSkylight };
}

/**
 * Real-time Camera-to-Character Line-of-Sight Occlusion Auto-Hide Graphics Controller.
 *
 * Whenever the player zooms or rotates the camera in any mode (walking, 360° inspect,
 * boutique mirror view, massage chair, scooter, or car), any architectural wall, glass
 * partition, column, ceiling fascia, signboard, shelf, rack, counter, or prop that sits
 * between the camera and the character's silhouette automatically hides with zero
 * shader recompilation and zero per-frame allocations — keeping the character layer
 * 100% crisp and unobstructed.
 */
export function CameraOcclusionController() {
  const { scene, camera } = useThree();

  const candidatesRef = useRef<OcclusionCandidate[]>([]);
  const meshToCandidateRef = useRef<Map<THREE.Mesh, OcclusionCandidate>>(new Map());
  const hiddenUntilRef = useRef<Map<THREE.Mesh, number>>(new Map());
  const lastIndexAtRef = useRef<number>(-10);
  const lastSceneChildCountRef = useRef<number>(-1);
  const lastFloorSigRef = useRef<string>('');
  const frameCounterRef = useRef<number>(0);

  // Pre-allocated math scratchpads (zero GC in useFrame)
  const scratchRef = useRef({
    raycaster: new THREE.Raycaster(),
    camPos: new THREE.Vector3(),
    lastCamPos: new THREE.Vector3(9999, 9999, 9999),
    lastPlayerPos: new THREE.Vector3(9999, 9999, 9999),
    playerCenter: new THREE.Vector3(),
    segVec: new THREE.Vector3(),
    toSphere: new THREE.Vector3(),
    rightVec: new THREE.Vector3(),
    upVec: new THREE.Vector3(0, 1, 0),
    rayDir: new THREE.Vector3(),
    targetPts: [
      new THREE.Vector3(), // 0: head
      new THREE.Vector3(), // 1: chest center
      new THREE.Vector3(), // 2: waist center
      new THREE.Vector3(), // 3: knees
      new THREE.Vector3(), // 4: left shoulder
      new THREE.Vector3(), // 5: right shoulder
      new THREE.Vector3(), // 6: left hip
      new THREE.Vector3(), // 7: right hip
    ],
    tmpBox: new THREE.Box3(),
    tmpSphere: new THREE.Sphere(),
    nearMeshes: [] as THREE.Mesh[],
    hits: [] as THREE.Intersection[],
    hitSet: new Set<THREE.Mesh>(),
    expandQueue: [] as THREE.Mesh[],
  });

  // Guarantee every hidden mesh is restored if controller unmounts
  useEffect(() => {
    const hiddenMap = hiddenUntilRef.current;
    return () => {
      for (const mesh of hiddenMap.keys()) {
        mesh.visible = true;
      }
      hiddenMap.clear();
    };
  }, []);

  const rebuildIndex = () => {
    const list: OcclusionCandidate[] = [];
    const meshMap = new Map<THREE.Mesh, OcclusionCandidate>();
    const tmpBox = scratchRef.current.tmpBox;

    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      // Never hide skinned character/NPC meshes
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) return;
      if (isOcclusionExempt(mesh)) return;
      if (!mesh.geometry) return;

      // Skip Troika text/invisible helper geometries with zero bounding box
      if (!mesh.geometry.boundingBox) {
        mesh.geometry.computeBoundingBox();
      }
      if (!mesh.geometry.boundingBox || mesh.geometry.boundingBox.isEmpty()) return;

      mesh.updateWorldMatrix(true, false);
      tmpBox.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
      const sizeX = tmpBox.max.x - tmpBox.min.x;
      const sizeY = tmpBox.max.y - tmpBox.min.y;
      const sizeZ = tmpBox.max.z - tmpBox.min.z;

      const flags = getOverheadCeilingFlags(mesh);

      // NEVER hide horizontal floors, roads, carpets, rugs, or floor slabs on Floor 1 (Y=0), Floor 2 (Y=5.87), Floor 4 (Y=18.2), or Villa Apartment (Y=36.0)!
      const isAnyDeckFloor =
        sizeY <= 0.34 &&
        (tmpBox.max.y <= 0.28 ||
          Math.abs(tmpBox.max.y - 5.87) <= 0.36 ||
          Math.abs(tmpBox.max.y - 18.2) <= 0.36 ||
          Math.abs(tmpBox.max.y - 36.0) <= 0.36);
      if (!flags.isCeiling && isAnyDeckFloor) return;

      const isFlatOverheadDeck =
        tmpBox.min.y >= 3.8 &&
        tmpBox.max.y <= 17.5 &&
        sizeY <= 1.25 &&
        Math.max(sizeX, sizeZ) >= 3.6;
      const isOverheadCeiling = flags.isCeiling || isFlatOverheadDeck;

      // NEVER hide huge skyboxes or outer horizon backdrops (but ALWAYS keep overhead ceiling slabs & skylight roof!)
      const sphere = new THREE.Sphere();
      tmpBox.getBoundingSphere(sphere);
      if (!isOverheadCeiling && sphere.radius > 95) return;

      // Include fine trims, moldings, knobs & tabletop props (>= 6mm in at least one dimension)
      if (!isOverheadCeiling && sizeX < 0.006 && sizeY < 0.006 && sizeZ < 0.006) return;

      const cand: OcclusionCandidate = {
        mesh,
        sphere,
        box: tmpBox.clone(),
        isDynamic: hasDynamicAncestor(mesh),
        isOverheadCeiling,
        isSkylightRoof: flags.isSkylight,
        unitPeers: [],
        dependents: [],
      };
      list.push(cand);
      meshMap.set(mesh, cand);
    });

    // 1. Group atomic furniture/cabinet/table/prop Unit Groups so all handles, doors, legs & trims of a unit hide together
    const groupStats = new Map<
      THREE.Object3D,
      { box: THREE.Box3; meshes: THREE.Mesh[] }
    >();
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c.isOverheadCeiling) continue;
      let cur: THREE.Object3D | null = c.mesh.parent;
      while (cur && cur !== scene) {
        if (cur.name && CONTAINER_GROUP_NAME_RE.test(cur.name)) break;
        let st = groupStats.get(cur);
        if (!st) {
          st = { box: c.box.clone(), meshes: [c.mesh] };
          groupStats.set(cur, st);
        } else {
          st.box.union(c.box);
          st.meshes.push(c.mesh);
        }
        cur = cur.parent;
      }
    }

    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c.isOverheadCeiling) continue;
      let bestPeers: THREE.Mesh[] | null = null;
      let cur: THREE.Object3D | null = c.mesh.parent;
      while (cur && cur !== scene) {
        if (cur.name && CONTAINER_GROUP_NAME_RE.test(cur.name)) break;
        const st = groupStats.get(cur);
        if (!st) break;
        const gx = st.box.max.x - st.box.min.x;
        const gy = st.box.max.y - st.box.min.y;
        const gz = st.box.max.z - st.box.min.z;
        // Self-contained furniture/prop unit (cabinet, wardrobe, table, vanity, island, planter, dish, lamp, etc.)
        if (st.meshes.length <= 64 && Math.max(gx, gz) <= 3.55 && gy <= 3.15) {
          bestPeers = st.meshes;
        } else {
          break;
        }
        cur = cur.parent;
      }
      if (bestPeers && bestPeers.length > 1) {
        c.unitPeers = bestPeers;
      }
    }

    // 2. Build Spatial Attachment & Tabletop Support Dependency Graph:
    //    - Wall hides -> attached baseboards ("phào kẻ"), crown moldings, fluted slats ("họa tiết"), wall art, sconces, switches & wall-hung cabinets hide!
    //    - Table / Cabinet / Counter hides -> attached trims AND all objects sitting on top of it ("những đồ vật để trên nó") hide!
    const n = list.length;
    const deckYs = new Float32Array(n);
    const spansX = new Float32Array(n);
    const spansY = new Float32Array(n);
    const spansZ = new Float32Array(n);
    const isWallArr = new Uint8Array(n);

    for (let i = 0; i < n; i++) {
      const b = list[i].box;
      const sx = b.max.x - b.min.x;
      const sy = b.max.y - b.min.y;
      const sz = b.max.z - b.min.z;
      spansX[i] = sx;
      spansY[i] = sy;
      spansZ[i] = sz;
      deckYs[i] = getNearestFloorDeckY(b.min.y);
      if (
        !list[i].isOverheadCeiling &&
        sy >= 0.62 &&
        Math.max(sx, sz) >= 0.36 &&
        Math.min(sx, sz) <= 0.62
      ) {
        isWallArr[i] = 1;
      }
    }

    for (let i = 0; i < n; i++) {
      const a = list[i];
      if (a.isOverheadCeiling) continue;
      const boxA = a.box;
      const sxA = spansX[i];
      const syA = spansY[i];
      const szA = spansZ[i];
      const maxSpanA = Math.max(sxA, szA);
      const minSpanA = Math.min(sxA, szA);
      const deckA = deckYs[i];
      const wallA = isWallArr[i] === 1;
      const surfaceA =
        !wallA &&
        boxA.max.y - deckA >= 0.22 &&
        boxA.max.y - deckA <= 2.48 &&
        maxSpanA <= 6.8 &&
        minSpanA >= 0.16 &&
        syA >= 0.04;

      if (!wallA && !surfaceA) continue;

      const xAlignedA = sxA > szA * 1.6;
      const zAlignedA = szA > sxA * 1.6;

      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const b = list[j];
        if (b.isOverheadCeiling) continue;
        if (Math.abs(deckYs[j] - deckA) > 1.5) continue;
        if (a.unitPeers.length > 0 && a.unitPeers === b.unitPeers) continue;

        const boxB = b.box;
        const sxB = spansX[j];
        const szB = spansZ[j];
        const maxSpanB = Math.max(sxB, szB);

        if (wallA) {
          // Do not cascade into perpendicular structural walls or walls longer than this segment
          if (isWallArr[j] === 1) {
            const xAlignedB = sxB > szB * 1.6;
            const zAlignedB = szB > sxB * 1.6;
            if ((xAlignedA && zAlignedB) || (zAlignedA && xAlignedB)) continue;
            if (maxSpanB > maxSpanA + 0.55) continue;
          }
          if (maxSpanB > maxSpanA + 1.05) continue;

          // Allow slightly wider flush margin for upper wall-hung cabinets/TVs/ACs mounted high on the wall
          const isHighWallFixture = boxB.min.y >= deckA + 1.02 && Math.min(sxB, szB) <= 0.68;
          const padFlush = isHighWallFixture ? 0.46 : 0.23;
          const padAlong = 0.14;
          const padX = zAlignedA ? padFlush : padAlong;
          const padZ = xAlignedA ? padFlush : padAlong;

          if (
            boxB.max.y >= boxA.min.y - 0.16 &&
            boxB.min.y <= boxA.max.y + 0.28 &&
            boxB.max.x >= boxA.min.x - padX &&
            boxB.min.x <= boxA.max.x + padX &&
            boxB.max.z >= boxA.min.z - padZ &&
            boxB.min.z <= boxA.max.z + padZ &&
            boxB.min.x >= boxA.min.x - padX - 0.18 &&
            boxB.max.x <= boxA.max.x + padX + 0.18 &&
            boxB.min.z >= boxA.min.z - padZ - 0.18 &&
            boxB.max.z <= boxA.max.z + padZ + 0.18
          ) {
            a.dependents.push(b.mesh);
          }
        } else if (surfaceA) {
          // Never pull a structural wall down when hiding a table/cabinet
          if (isWallArr[j] === 1 && spansY[j] > syA + 0.55) continue;

          const cxB = (boxB.min.x + boxB.max.x) * 0.5;
          const czB = (boxB.min.z + boxB.max.z) * 0.5;

          // (a) Attached trim / molding / handle / panel directly framing this cabinet or table
          const isAttachedTrim =
            boxB.min.x >= boxA.min.x - 0.13 &&
            boxB.max.x <= boxA.max.x + 0.13 &&
            boxB.min.z >= boxA.min.z - 0.13 &&
            boxB.max.z <= boxA.max.z + 0.13 &&
            boxB.min.y >= boxA.min.y - 0.12 &&
            boxB.max.y <= boxA.max.y + 0.14;

          // (b) Objects placed ON TOP OF (or on shelves inside) this cabinet, table, counter, desk, or nightstand
          const isRestingOnTop =
            cxB >= boxA.min.x - 0.14 &&
            cxB <= boxA.max.x + 0.14 &&
            czB >= boxA.min.z - 0.14 &&
            czB <= boxA.max.z + 0.14 &&
            sxB <= sxA + 0.44 &&
            szB <= szA + 0.44 &&
            boxB.min.y >= boxA.min.y + 0.06 &&
            boxB.min.y <= boxA.max.y + 0.38 &&
            boxB.max.y <= boxA.max.y + 1.48;

          if (isAttachedTrim || isRestingOnTop) {
            a.dependents.push(b.mesh);
          }
        }
      }
    }

    candidatesRef.current = list;
    meshToCandidateRef.current = meshMap;
  };

  useFrame((state) => {
    const now = state.clock.elapsedTime;
    const sc = scratchRef.current;
    const hiddenMap = hiddenUntilRef.current;

    // Wait 0.7s after startup so Frame 0..30 render smoothly and controls unlock immediately
    if (now < 0.7) return;

    // Rebuild static architecture index ONLY when floor, apartment stage, held/placed item, or root scene hierarchy changes
    const floorSig = `${liveLodCameraState.committedFloor}_${liveVillaState.activeApartmentCode ?? 'none'}_${liveVillaState.roomStreamStage}_${liveVillaState.heldItem?.id ?? 'none'}`;
    if (
      candidatesRef.current.length === 0 ||
      floorSig !== lastFloorSigRef.current ||
      (scene.children.length !== lastSceneChildCountRef.current && now - lastIndexAtRef.current > 0.9) ||
      (!liveVillaState.activeApartmentCode && now - lastIndexAtRef.current > 18.0)
    ) {
      rebuildIndex();
      lastIndexAtRef.current = now;
      lastSceneChildCountRef.current = scene.children.length;
      lastFloorSigRef.current = floorSig;
    }

    const gameState = useGameStore.getState();
    const isDrivingCar = gameState.carBoardingState === 'seated';
    const isRiding = gameState.isRidingScooter;
    const isSeated =
      gameState.seatedMassageChairId !== null ||
      gameState.seatedCafeSeatId !== null ||
      gameState.seatedBakerySeatId !== null ||
      gameState.seatedFountainSeatId !== null ||
      gameState.seatedBbqSeatId !== null ||
      gameState.seatedSalonStationId !== null ||
      gameState.activeSportGymActivity !== 'none' ||
      liveRestroomState.toiletSession.active;

    const px = isDrivingCar ? liveCarState.x : livePlayerTransform.x;
    const py = isDrivingCar ? liveCarState.y : livePlayerTransform.y;
    const pz = isDrivingCar ? liveCarState.z : livePlayerTransform.z;

    camera.getWorldPosition(sc.camPos);

    // Run immediately whenever camera zooms/orbits or player/car moves noticeably; otherwise throttle to 30Hz
    const camMovedSq = sc.camPos.distanceToSquared(sc.lastCamPos);
    const playerMovedSq =
      (px - sc.lastPlayerPos.x) * (px - sc.lastPlayerPos.x) +
      (py - sc.lastPlayerPos.y) * (py - sc.lastPlayerPos.y) +
      (pz - sc.lastPlayerPos.z) * (pz - sc.lastPlayerPos.z);

    frameCounterRef.current += 1;
    if (camMovedSq < 0.0004 && playerMovedSq < 0.0004 && frameCounterRef.current % 2 !== 0) {
      if (hiddenMap.size > 0) {
        for (const [mesh, restoreAt] of hiddenMap.entries()) {
          if (now >= restoreAt) {
            mesh.visible = true;
            hiddenMap.delete(mesh);
          }
        }
      }
      return;
    }

    sc.lastCamPos.copy(sc.camPos);
    sc.lastPlayerPos.set(px, py, pz);

    const playerOnFloor2 = !isDrivingCar && py > 3.6;

    // Determine target center & 8 silhouette ray points (expanded for full car/scooter visibility!)
    const headY = isDrivingCar ? py + 1.55 : isSeated ? py + 1.12 : py + 1.56;
    const chestY = isDrivingCar ? py + 1.10 : isSeated ? py + 0.86 : py + 1.24;
    const waistY = isDrivingCar ? py + 0.74 : isSeated ? py + 0.62 : py + 0.92;
    const kneeY = isDrivingCar ? py + 0.48 : isSeated ? py + 0.42 : py + 0.48;

    sc.playerCenter.set(px, chestY, pz);
    sc.segVec.subVectors(sc.playerCenter, sc.camPos);
    const segLen = sc.segVec.length();

    if (segLen < 0.25) {
      for (const mesh of hiddenMap.keys()) {
        mesh.visible = true;
      }
      hiddenMap.clear();
      return;
    }

    const segLenSq = segLen * segLen;

    sc.rightVec.crossVectors(sc.segVec, sc.upVec);
    if (sc.rightVec.lengthSq() < 1e-5) {
      sc.rightVec.set(1, 0, 0);
    } else {
      sc.rightVec.normalize();
    }

    const shoulderSpread = isDrivingCar ? 0.95 : isRiding ? 0.45 : 0.32;
    const hipSpread = isDrivingCar ? 1.15 : isRiding ? 0.55 : 0.28;

    sc.targetPts[0].set(px, headY, pz);
    sc.targetPts[1].set(px, chestY, pz);
    sc.targetPts[2].set(px, waistY, pz);
    sc.targetPts[3].set(px, kneeY, pz);
    sc.targetPts[4].set(
      px + sc.rightVec.x * shoulderSpread,
      chestY + 0.06,
      pz + sc.rightVec.z * shoulderSpread
    );
    sc.targetPts[5].set(
      px - sc.rightVec.x * shoulderSpread,
      chestY + 0.06,
      pz - sc.rightVec.z * shoulderSpread
    );
    sc.targetPts[6].set(
      px + sc.rightVec.x * hipSpread,
      waistY,
      pz + sc.rightVec.z * hipSpread
    );
    sc.targetPts[7].set(
      px - sc.rightVec.x * hipSpread,
      waistY,
      pz - sc.rightVec.z * hipSpread
    );

    const nearMeshes = sc.nearMeshes;
    nearMeshes.length = 0;
    const hitSet = sc.hitSet;
    hitSet.clear();

    const candidates = candidatesRef.current;
    const capsulePad = isDrivingCar ? 1.35 : 0.72;
    const midX = (px + sc.camPos.x) * 0.5;
    const midZ = (pz + sc.camPos.z) * 0.5;
    const lookingDownAtCar = isDrivingCar && sc.camPos.y > 3.15;

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const mesh = c.mesh;

      if (mesh.parent && !mesh.parent.visible) continue;

      let sphere = c.sphere;
      let box = c.box;
      if (c.isDynamic) {
        if (!mesh.geometry.boundingBox) continue;
        sc.tmpBox.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
        sc.tmpBox.getBoundingSphere(sc.tmpSphere);
        sphere = sc.tmpSphere;
        box = sc.tmpBox;
      }

      // When player is standing ON Floor 2, NEVER hide the Floor 2 floor deck underneath them!
      if (playerOnFloor2 && box.max.y <= py + 0.25) continue;

      // When seated on any chair/sofa/bench across all shops, NEVER hide the chair backrest,
      // sofa, armrests, or immediate tabletop right around the seated player!
      if (
        isSeated &&
        !c.isOverheadCeiling &&
        box.max.y <= py + 1.65 &&
        px >= box.min.x - 1.55 &&
        px <= box.max.x + 1.55 &&
        pz >= box.min.z - 1.55 &&
        pz <= box.max.z + 1.55
      ) {
        continue;
      }

      // Avoid hiding the scooter or car chassis the player is actively riding/driving
      if ((isRiding || isDrivingCar) && c.isDynamic) continue;

      // Overhead ceiling & Floor 2 / skylight auto-hide when looking down from above at the Tucson or player
      if (c.isOverheadCeiling && !playerOnFloor2) {
        const camAboveOrNearSlab =
          sc.camPos.y > box.min.y - (isDrivingCar ? 1.45 : 0.25) ||
          (lookingDownAtCar && box.min.y >= 4.0 && sc.camPos.y > 4.2);

        if (camAboveOrNearSlab) {
          if (c.isSkylightRoof) {
            if (sc.camPos.y > 7.5 || (isDrivingCar && sc.camPos.y > 5.8)) {
              hitSet.add(mesh);
              continue;
            }
          } else {
            const targetPad = isDrivingCar ? 5.2 : 1.8;
            const camPad = isDrivingCar ? 2.8 : 1.2;
            const overlapsTarget =
              px >= box.min.x - targetPad &&
              px <= box.max.x + targetPad &&
              pz >= box.min.z - targetPad &&
              pz <= box.max.z + targetPad;
            const overlapsCam =
              sc.camPos.x >= box.min.x - camPad &&
              sc.camPos.x <= box.max.x + camPad &&
              sc.camPos.z >= box.min.z - camPad &&
              sc.camPos.z <= box.max.z + camPad;
            const overlapsMid =
              midX >= box.min.x - 3.0 &&
              midX <= box.max.x + 3.0 &&
              midZ >= box.min.z - 3.0 &&
              midZ <= box.max.z + 3.0;

            if (overlapsTarget || overlapsCam || overlapsMid) {
              hitSet.add(mesh);
              continue;
            }
          }
        }
      }

      sc.toSphere.subVectors(sphere.center, sc.camPos);
      const t = THREE.MathUtils.clamp(sc.toSphere.dot(sc.segVec) / segLenSq, 0, 1);

      const closestX = sc.camPos.x + sc.segVec.x * t;
      const closestY = sc.camPos.y + sc.segVec.y * t;
      const closestZ = sc.camPos.z + sc.segVec.z * t;

      const dx = sphere.center.x - closestX;
      const dy = sphere.center.y - closestY;
      const dz = sphere.center.z - closestZ;
      const maxDist = sphere.radius + capsulePad;

      if (dx * dx + dy * dy + dz * dz > maxDist * maxDist) continue;

      // If camera is inside or scraping this solid (wall/cabinet/pillar/ceiling), hide it immediately
      if (
        sc.camPos.x >= box.min.x - 0.16 &&
        sc.camPos.x <= box.max.x + 0.16 &&
        sc.camPos.y >= box.min.y - 0.16 &&
        sc.camPos.y <= box.max.y + 0.16 &&
        sc.camPos.z >= box.min.z - 0.16 &&
        sc.camPos.z <= box.max.z + 0.16
      ) {
        hitSet.add(mesh);
        continue;
      }

      nearMeshes.push(mesh);
    }

    // Step 2: Precise raycast from camera to all 8 silhouette points on the character/vehicle
    if (nearMeshes.length > 0) {
      const raycaster = sc.raycaster;
      const hits = sc.hits;
      const stopBeforeChar = isDrivingCar ? 0.65 : isRiding ? 0.36 : 0.24;

      for (let p = 0; p < sc.targetPts.length; p++) {
        const pt = sc.targetPts[p];
        sc.rayDir.subVectors(pt, sc.camPos);
        const dist = sc.rayDir.length();
        if (dist <= stopBeforeChar + 0.08) continue;

        sc.rayDir.divideScalar(dist);
        raycaster.set(sc.camPos, sc.rayDir);
        raycaster.near = 0.03;
        raycaster.far = dist - stopBeforeChar;

        hits.length = 0;
        raycaster.intersectObjects(nearMeshes, false, hits);

        for (let h = 0; h < hits.length; h++) {
          const hitMesh = hits[h].object as THREE.Mesh;
          if (hitMesh && hitMesh.isMesh) {
            hitSet.add(hitMesh);
          }
        }
      }
    }

    // Step 2B: Expand hitSet to include all Unit-Group peers, attached trims/moldings ("họa tiết, phào kẻ"),
    // and objects resting on top ("những đồ vật để trên nó") across 2 transitive hops!
    if (hitSet.size > 0) {
      const meshMap = meshToCandidateRef.current;
      const queue = sc.expandQueue;
      queue.length = 0;
      for (const m of hitSet) {
        queue.push(m);
      }
      // First pass: unit peers + direct dependents; Second pass: unit peers + stacked dependents of newly added meshes
      let startIdx = 0;
      for (let hop = 0; hop < 2; hop++) {
        const endIdx = queue.length;
        for (let q = startIdx; q < endIdx; q++) {
          const cand = meshMap.get(queue[q]);
          if (!cand) continue;
          const peers = cand.unitPeers;
          for (let k = 0; k < peers.length; k++) {
            const pm = peers[k];
            if (!hitSet.has(pm) && !isHeldByPlayer(pm)) {
              hitSet.add(pm);
              queue.push(pm);
            }
          }
          const deps = cand.dependents;
          for (let k = 0; k < deps.length; k++) {
            const dm = deps[k];
            if (!hitSet.has(dm) && !isHeldByPlayer(dm)) {
              hitSet.add(dm);
              queue.push(dm);
            }
          }
        }
        startIdx = endIdx;
        if (startIdx >= queue.length) break;
      }
    }

    // Step 3: Hide all currently blocking meshes (and their attached trims/tabletop props) with 170ms anti-flicker grace window
    const holdUntil = now + 0.17;
    for (const mesh of hitSet) {
      if (mesh.visible) {
        mesh.visible = false;
      }
      hiddenMap.set(mesh, holdUntil);
    }

    // Step 4: Restore meshes whose occlusion grace window has expired
    if (hiddenMap.size > 0) {
      for (const [mesh, restoreAt] of hiddenMap.entries()) {
        if (!hitSet.has(mesh) && now >= restoreAt) {
          mesh.visible = true;
          hiddenMap.delete(mesh);
        }
      }
    }
  });

  return null;
}
