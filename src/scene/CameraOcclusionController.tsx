import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { livePlayerTransform } from './characterRefinement';
import { liveCarState } from './carState';
import { useGameStore } from '../store/useGameStore';
import { liveRestroomState } from './restroomState';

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
}

const EXEMPT_NAME_RE =
  /(player|mall-shopper-|mall-family-|shop-staff-|tucsonPg|tucsonSuit|vinfastSales|vf-pg-|mirror|droppedKey|droppedVinFast|wc-stall-privacy|wc-divider-wall|wc-toilet|chair|stool|bench|sofa|banquette|throne|ottoman|massage-chair|sculptedMassageChair|sport-treadmill|sport-multi-gym|sport-gym|treadmill|multi-gym|closeUpProductTextureEasel)/i;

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
  const hiddenUntilRef = useRef<Map<THREE.Mesh, number>>(new Map());
  const lastIndexAtRef = useRef<number>(-10);
  const lastSceneChildCountRef = useRef<number>(-1);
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
      const isFlatOverheadDeck =
        tmpBox.min.y >= 3.8 &&
        sizeY <= 1.25 &&
        Math.max(sizeX, sizeZ) >= 3.6;
      const isOverheadCeiling = flags.isCeiling || isFlatOverheadDeck;

      // NEVER hide Ground Floor floors, roads, carpets, rugs, parking markings, or low decks
      if (!isOverheadCeiling && tmpBox.max.y <= 0.24 && sizeY <= 0.28) return;

      // NEVER hide huge skyboxes or outer horizon backdrops (but ALWAYS keep overhead ceiling slabs & skylight roof!)
      const sphere = new THREE.Sphere();
      tmpBox.getBoundingSphere(sphere);
      if (!isOverheadCeiling && sphere.radius > 95) return;

      // Skip ultra-tiny floor/ground decals
      if (!isOverheadCeiling && sizeX < 0.04 && sizeY < 0.04 && sizeZ < 0.04) return;

      list.push({
        mesh,
        sphere,
        box: tmpBox.clone(),
        isDynamic: hasDynamicAncestor(mesh),
        isOverheadCeiling,
        isSkylightRoof: flags.isSkylight,
      });
    });

    candidatesRef.current = list;
  };

  useFrame((state) => {
    const now = state.clock.elapsedTime;
    const sc = scratchRef.current;
    const hiddenMap = hiddenUntilRef.current;

    // Wait 0.7s after startup so Frame 0..30 render smoothly and controls unlock immediately
    if (now < 0.7) return;

    // Lazily build/refresh static architecture index every 6.0s or when root children change (debounced)
    if (
      candidatesRef.current.length === 0 ||
      now - lastIndexAtRef.current > 6.0 ||
      (scene.children.length !== lastSceneChildCountRef.current && now - lastIndexAtRef.current > 0.9)
    ) {
      rebuildIndex();
      lastIndexAtRef.current = now;
      lastSceneChildCountRef.current = scene.children.length;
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

    // Step 3: Hide all currently blocking meshes with 170ms anti-flicker grace window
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
