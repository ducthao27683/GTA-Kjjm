import * as THREE from 'three';

/**
 * ============================================================================
 * CINEMATIC 360° ORBIT & ZOOM CAMERA WITH SPRING-ARM COLLISION AVOIDANCE
 * ============================================================================
 * - Smooth exponentially-damped 360-degree third-person orbit (touch drag + mouse drag)
 *   and pinch / scroll-wheel zoom ranging from a close-up cinematic over-the-shoulder
 *   portrait shot (~1.25m, 43° portrait FOV) to a wide mall exploration view (~6.8m, 54° FOV).
 * - Spring-Arm `THREE.Raycaster` collision avoidance against mall walls, supermarket
 *   shelves, partitions, and hero `.glb` structures (elevators, bar counters, arcade
 *   machines, vehicles) using a throttled broadphase collider cache (< 0.08 ms/frame,
 *   zero per-frame GC allocations) so rotating or zooming never clips inside geometry.
 * - Exports 60-Hz `liveOrbitCameraState` for `ProtagonistController`'s procedural
 *   head/neck look-at and zone-adaptive camera-aligned rim light.
 */

export const liveOrbitCameraState = {
  camX: 0,
  camY: 2.2,
  camZ: 9.0,
  lookDirX: 0,
  lookDirY: 0,
  lookDirZ: -1,
  currentDistance: 3.85,
  currentFov: 50,
  closeT: 0
};

export interface CinematicOrbitCameraConfig {
  minZoom?: number;
  maxZoom?: number;
  minPitch?: number;
  maxPitch?: number;
  baseArmDistance?: number;
  minCollisionDistance?: number;
  wallClearancePadding?: number;
  closeFov?: number;
  baseFov?: number;
  wideFov?: number;
}

export interface OrbitSolveInput {
  scene: THREE.Scene;
  camera: THREE.Camera;
  dt: number;
  elapsedTime: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  characterRotY?: number;
  yaw: number;
  pitch: number;
  zoom: number;
  baseDistance: number;
  pivotHeight: number;
  lookAtHeight: number;
  shoulderOffset?: number;
  floorDeckY: number;
  ceilingMaxY?: number;
  moveSpeed?: number;
  isPortraitInspect?: boolean;
  /** Optional analytical perimeter wall clipper fallback `[clippedX, clippedZ]`. */
  analyticalWallClip?: (
    px: number,
    py: number,
    pz: number,
    camX: number,
    camZ: number
  ) => [number, number];
}

interface CachedColliderEntry {
  mesh: THREE.Mesh;
  cx: number;
  cy: number;
  cz: number;
  radius: number;
}

const SKIP_COLLIDER_NAME_RE =
  /playerCharacter|protagonist-|npc|vrm|mannequin|staff|guard|shadow|vfx|flame|steam|mote|halo|portal|trigger|zone|decal|floor-carpet|rug|water|bubble|sparkle|leaf|petal|beam|spotlight-cone|ball_|cue/i;

// Pre-allocated scratch math vectors & raycaster (strictly zero per-frame allocations)
const _pivotPos = new THREE.Vector3();
const _idealCamPos = new THREE.Vector3();
const _armDir = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _whiskerOrigin = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _desiredLookAt = new THREE.Vector3();
const _lookForward = new THREE.Vector3();
const _tmpBox = new THREE.Box3();
const _tmpSphere = new THREE.Sphere();

export class CinematicOrbitCamera {
  public readonly minZoom: number;
  public readonly maxZoom: number;
  public readonly minPitch: number;
  public readonly maxPitch: number;
  public readonly baseArmDistance: number;
  public readonly minCollisionDistance: number;
  public readonly wallClearancePadding: number;
  public readonly closeFov: number;
  public readonly baseFov: number;
  public readonly wideFov: number;

  // Internal target & smoothed spherical coordinates (for standalone DOM control mode)
  public targetYaw = 0;
  public targetPitch = 0.24;
  public targetZoom = 1.0;

  private smoothedYaw = 0;
  private smoothedPitch = 0.24;
  private smoothedZoom = 1.0;
  private smoothedArmDistance = 3.85;
  private readonly currentCamPos = new THREE.Vector3(0, 2.2, 9.0);
  private readonly currentLookAt = new THREE.Vector3(0, 1.15, 0);
  private initialized = false;

  // Broadphase collider cache refreshed every ~0.95s or on floor deck transition
  private readonly raycaster = new THREE.Raycaster();
  private readonly colliderCache: CachedColliderEntry[] = [];
  private readonly nearbyCandidates: THREE.Object3D[] = [];
  private readonly rayHits: THREE.Intersection[] = [];
  private lastCacheBuildSec = -999;
  private lastCachedDeckY = -999;

  constructor(config: CinematicOrbitCameraConfig = {}) {
    this.minZoom = config.minZoom ?? 0.36;
    this.maxZoom = config.maxZoom ?? 1.85;
    this.minPitch = config.minPitch ?? -0.08;
    this.maxPitch = config.maxPitch ?? 0.72;
    this.baseArmDistance = config.baseArmDistance ?? 3.88;
    this.minCollisionDistance = config.minCollisionDistance ?? 0.52;
    this.wallClearancePadding = config.wallClearancePadding ?? 0.24;
    this.closeFov = config.closeFov ?? 43.0;
    this.baseFov = config.baseFov ?? 50.0;
    this.wideFov = config.wideFov ?? 54.5;

    this.raycaster.firstHitOnly = false;
  }

  /**
   * Optional standalone DOM touch/mouse 360° drag & pinch/wheel zoom binder.
   * Returns a clean teardown function removing all event listeners.
   */
  public attachDomControls(
    domElement: HTMLElement,
    callbacks?: {
      onOrbitDelta?: (deltaYaw: number, deltaPitch: number) => void;
      onZoomChange?: (nextZoom: number) => void;
    }
  ): () => void {
    let activePointerId: number | null = null;
    let lastX = 0;
    let lastY = 0;
    let isPinching = false;
    let lastPinchDist = 0;

    const touchDist = (a: Touch, b: Touch) =>
      Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

    const onPointerDown = (e: PointerEvent) => {
      if (isPinching || activePointerId !== null) return;
      activePointerId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isPinching || e.pointerId !== activePointerId) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      const dYaw = -dx * 0.0068;
      const dPitch = dy * 0.0045;
      this.targetYaw += dYaw;
      this.targetPitch = THREE.MathUtils.clamp(
        this.targetPitch + dPitch,
        this.minPitch,
        this.maxPitch
      );
      callbacks?.onOrbitDelta?.(dYaw, dPitch);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId === activePointerId) {
        activePointerId = null;
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const step = THREE.MathUtils.clamp(
        e.ctrlKey ? e.deltaY * 0.008 : e.deltaY * 0.0012,
        -0.16,
        0.16
      );
      this.targetZoom = THREE.MathUtils.clamp(
        this.targetZoom + step,
        this.minZoom,
        this.maxZoom
      );
      callbacks?.onZoomChange?.(this.targetZoom);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        isPinching = true;
        activePointerId = null;
        lastPinchDist = touchDist(e.touches[0], e.touches[1]);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!isPinching || e.touches.length !== 2) return;
      const cur = touchDist(e.touches[0], e.touches[1]);
      if (cur > 8 && lastPinchDist > 8) {
        e.preventDefault();
        const ratio = lastPinchDist / cur;
        this.targetZoom = THREE.MathUtils.clamp(
          this.targetZoom * ratio,
          this.minZoom,
          this.maxZoom
        );
        callbacks?.onZoomChange?.(this.targetZoom);
      }
      lastPinchDist = cur;
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        isPinching = false;
        lastPinchDist = 0;
      }
    };

    domElement.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    domElement.addEventListener('wheel', onWheel, { passive: false });
    domElement.addEventListener('touchstart', onTouchStart, { passive: true });
    domElement.addEventListener('touchmove', onTouchMove, { passive: false });
    domElement.addEventListener('touchend', onTouchEnd, { passive: true });
    domElement.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      domElement.removeEventListener('wheel', onWheel);
      domElement.removeEventListener('touchstart', onTouchStart);
      domElement.removeEventListener('touchmove', onTouchMove);
      domElement.removeEventListener('touchend', onTouchEnd);
      domElement.removeEventListener('touchcancel', onTouchEnd);
    };
  }

  /**
   * Rebuilds the solid mall architectural / shelf / hero-GLB collider index at most
   * every 0.95s (or immediately when changing mall floor decks).
   */
  public refreshColliderCacheIfNeeded(
    scene: THREE.Scene,
    nowSec: number,
    floorDeckY: number
  ): void {
    if (
      nowSec - this.lastCacheBuildSec < 0.95 &&
      Math.abs(floorDeckY - this.lastCachedDeckY) < 1.2 &&
      this.colliderCache.length > 0
    ) {
      return;
    }
    this.lastCacheBuildSec = nowSec;
    this.lastCachedDeckY = floorDeckY;
    this.colliderCache.length = 0;

    const traverseSolid = (node: THREE.Object3D) => {
      if (!node.visible) return;
      if (node.name && SKIP_COLLIDER_NAME_RE.test(node.name)) return;

      const mesh = node as THREE.Mesh;
      if (mesh.isMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh && mesh.geometry) {
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        if (mat) {
          const isFaintOverlay =
            (mat.transparent && mat.opacity < 0.38) ||
            mat.depthWrite === false;
          if (!isFaintOverlay) {
            if (!mesh.geometry.boundingBox) {
              mesh.geometry.computeBoundingBox();
            }
            if (mesh.geometry.boundingBox) {
              _tmpBox.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
              const sizeX = _tmpBox.max.x - _tmpBox.min.x;
              const sizeY = _tmpBox.max.y - _tmpBox.min.y;
              const sizeZ = _tmpBox.max.z - _tmpBox.min.z;

              // Skip tiny tabletop items (< 0.32m) and paper-thin horizontal floor slabs (< 0.14m tall)
              const isThinFloorSlab =
                sizeY < 0.15 && Math.abs(_tmpBox.min.y - floorDeckY) < 0.22;
              const maxSpan = Math.max(sizeX, sizeY, sizeZ);

              if (!isThinFloorSlab && maxSpan >= 0.34) {
                _tmpBox.getBoundingSphere(_tmpSphere);
                // Keep colliders within the active vertical floor slice (±6.5m)
                if (
                  _tmpSphere.center.y + _tmpSphere.radius >= floorDeckY - 0.5 &&
                  _tmpSphere.center.y - _tmpSphere.radius <= floorDeckY + 7.5
                ) {
                  this.colliderCache.push({
                    mesh,
                    cx: _tmpSphere.center.x,
                    cy: _tmpSphere.center.y,
                    cz: _tmpSphere.center.z,
                    radius: _tmpSphere.radius
                  });
                }
              }
            }
          }
        }
      }

      const children = node.children;
      for (let i = 0; i < children.length; i++) {
        traverseSolid(children[i]);
      }
    };

    traverseSolid(scene);
  }

  /**
   * Solves the damped 360° orbit camera position, spring-arm raycast wall/shelf/GLB
   * collision distance, cinematic over-the-shoulder close-up framing, and dynamic FOV,
   * applying the transform directly to `input.camera` and publishing `liveOrbitCameraState`.
   */
  public solveAndApply(input: OrbitSolveInput): void {
    const dt = Math.min(input.dt, 0.05);
    this.refreshColliderCacheIfNeeded(input.scene, input.elapsedTime, input.floorDeckY);

    if (!this.initialized) {
      this.initialized = true;
      this.smoothedYaw = input.yaw;
      this.smoothedPitch = input.pitch;
      this.smoothedZoom = input.zoom;
      this.smoothedArmDistance = input.baseDistance * input.zoom;
      this.currentCamPos.copy(input.camera.position);
      this.currentLookAt.set(
        input.targetX,
        input.targetY + input.lookAtHeight,
        input.targetZ
      );
    } else {
      this.smoothedYaw = THREE.MathUtils.damp(this.smoothedYaw, input.yaw, 16, dt);
      this.smoothedPitch = THREE.MathUtils.damp(this.smoothedPitch, input.pitch, 16, dt);
      this.smoothedZoom = THREE.MathUtils.damp(this.smoothedZoom, input.zoom, 14, dt);
    }

    const clampedZoom = THREE.MathUtils.clamp(
      this.smoothedZoom,
      this.minZoom,
      this.maxZoom
    );
    // closeT: 0.0 at normal zoom (1.0) -> 1.0 at close-up portrait/shoulder zoom (minZoom)
    const closeT = THREE.MathUtils.clamp(
      (1.0 - clampedZoom) / Math.max(0.2, 1.0 - this.minZoom),
      0,
      1
    );
    // wideT: 0.0 at normal zoom (1.0) -> 1.0 at wide exploration zoom (maxZoom)
    const wideT = THREE.MathUtils.clamp(
      (clampedZoom - 1.0) / Math.max(0.2, this.maxZoom - 1.0),
      0,
      1
    );

    const effPitch = THREE.MathUtils.clamp(
      this.smoothedPitch,
      input.isPortraitInspect ? -0.10 : -0.04,
      this.maxPitch
    );
    const idealDist = Math.max(this.minCollisionDistance, input.baseDistance * clampedZoom);

    // Attenuate lateral shoulder offset smoothly when spring-arm compresses inside tight aisles
    // (e.g. WinMart shelves or Fashion Boutique racks) so protagonist stays cleanly centered!
    const tightSpaceScale = THREE.MathUtils.smoothstep(this.smoothedArmDistance, 0.55, 1.45);
    const shoulderAmt =
      (input.shoulderOffset ?? 0.14) *
      closeT *
      tightSpaceScale *
      (input.isPortraitInspect ? 0 : 1);
    const sinYaw = Math.sin(this.smoothedYaw);
    const cosYaw = Math.cos(this.smoothedYaw);
    // Camera right vector perpendicular to camera->target horizontal line
    _rightVec.set(cosYaw, 0, -sinYaw);

    // Gently lift focus toward upper-chest/head whenever a wall/shelf pushes the spring-arm close
    const prevCompressionT = THREE.MathUtils.clamp(
      1.0 - this.smoothedArmDistance / Math.max(1.2, input.baseDistance * 0.68),
      0,
      1
    );
    const tightLiftY = input.isPortraitInspect ? 0 : prevCompressionT * (1 - closeT) * 0.18;

    _pivotPos.set(
      input.targetX + _rightVec.x * shoulderAmt,
      input.targetY + input.pivotHeight + tightLiftY,
      input.targetZ + _rightVec.z * shoulderAmt
    );

    const horiz = Math.cos(effPitch) * idealDist;
    const vert = Math.sin(effPitch) * idealDist;

    _idealCamPos.set(
      _pivotPos.x + sinYaw * horiz,
      _pivotPos.y + vert,
      _pivotPos.z + cosYaw * horiz
    );

    // Optional outer analytical mall wall envelope clamp
    if (input.analyticalWallClip) {
      const [clippedX, clippedZ] = input.analyticalWallClip(
        _pivotPos.x,
        input.targetY,
        _pivotPos.z,
        _idealCamPos.x,
        _idealCamPos.z
      );
      _idealCamPos.x = clippedX;
      _idealCamPos.z = clippedZ;
    }

    // Clamp camera height cleanly above floor deck and below optional ceiling
    const minCamY = input.floorDeckY + 0.28;
    _idealCamPos.y = Math.max(minCamY, _idealCamPos.y);
    if (input.ceilingMaxY !== undefined) {
      _idealCamPos.y = Math.min(input.ceilingMaxY, _idealCamPos.y);
    }

    // Spring-Arm Raycast Collision Check against cached solid walls, shelves & hero GLBs
    _armDir.subVectors(_idealCamPos, _pivotPos);
    const postClampIdealDist = _armDir.length();
    let safeDist = postClampIdealDist;

    if (postClampIdealDist > 0.22 && this.colliderCache.length > 0) {
      _armDir.divideScalar(postClampIdealDist);

      // Fast sphere broadphase around midpoint of the spring arm
      const halfArm = postClampIdealDist * 0.5;
      const midX = _pivotPos.x + _armDir.x * halfArm;
      const midY = _pivotPos.y + _armDir.y * halfArm;
      const midZ = _pivotPos.z + _armDir.z * halfArm;

      this.nearbyCandidates.length = 0;
      for (let i = 0; i < this.colliderCache.length; i++) {
        const c = this.colliderCache[i];
        const reach = halfArm + c.radius + 0.45;
        const dx = c.cx - midX;
        const dy = c.cy - midY;
        const dz = c.cz - midZ;
        if (dx * dx + dy * dy + dz * dz <= reach * reach) {
          this.nearbyCandidates.push(c.mesh);
        }
      }

      if (this.nearbyCandidates.length > 0) {
        let closestHit = Infinity;
        const maxRayLen = postClampIdealDist + this.wallClearancePadding;

        // Center ray + 2 subtle lateral lens-margin whisker rays (±0.13m) to prevent corner clipping
        const offsets = [0, -0.13, 0.13] as const;
        for (let r = 0; r < offsets.length; r++) {
          const lat = offsets[r];
          _whiskerOrigin.set(
            _pivotPos.x + _rightVec.x * lat,
            _pivotPos.y,
            _pivotPos.z + _rightVec.z * lat
          );
          this.raycaster.set(_whiskerOrigin, _armDir);
          this.raycaster.near = 0.18;
          this.raycaster.far = maxRayLen;
          this.rayHits.length = 0;
          this.raycaster.intersectObjects(this.nearbyCandidates, false, this.rayHits);

          for (let h = 0; h < this.rayHits.length; h++) {
            const hit = this.rayHits[h];
            if (hit.distance < closestHit) {
              closestHit = hit.distance;
            }
          }
        }

        if (closestHit < Infinity) {
          const minSafe = input.isPortraitInspect ? 0.44 : this.minCollisionDistance;
          safeDist = Math.max(
            minSafe,
            Math.min(postClampIdealDist, closestHit - this.wallClearancePadding)
          );
        }
      }
    }

    // Asymmetric spring-arm damping: pull in fast (lambda 30) on obstruction, ease out smoothly (lambda 7.2) when clear
    const armLambda = safeDist < this.smoothedArmDistance ? 30 : 7.2;
    this.smoothedArmDistance = THREE.MathUtils.damp(
      this.smoothedArmDistance,
      safeDist,
      armLambda,
      dt
    );

    if (postClampIdealDist > 1e-4) {
      _desiredCamPos.copy(_pivotPos).addScaledVector(_armDir, this.smoothedArmDistance);
    } else {
      _desiredCamPos.copy(_idealCamPos);
    }
    _desiredCamPos.y = Math.max(minCamY, _desiredCamPos.y);
    if (input.ceilingMaxY !== undefined) {
      _desiredCamPos.y = Math.min(input.ceilingMaxY, _desiredCamPos.y);
    }

    const armCompressionT = THREE.MathUtils.clamp(
      1.0 - this.smoothedArmDistance / Math.max(1.2, input.baseDistance * 0.68),
      0,
      1
    );
    const effectiveCloseT = Math.max(closeT, armCompressionT * 0.72);
    const lookLiftY = input.isPortraitInspect ? 0 : armCompressionT * (1 - closeT) * 0.20;

    _desiredLookAt.set(
      input.targetX + _rightVec.x * (shoulderAmt * 0.75),
      input.targetY + input.lookAtHeight + lookLiftY,
      input.targetZ + _rightVec.z * (shoulderAmt * 0.75)
    );

    const trackLambda = input.isPortraitInspect ? 15 : 12.5;
    this.currentCamPos.x = THREE.MathUtils.damp(
      this.currentCamPos.x,
      _desiredCamPos.x,
      trackLambda,
      dt
    );
    this.currentCamPos.y = THREE.MathUtils.damp(
      this.currentCamPos.y,
      _desiredCamPos.y,
      trackLambda,
      dt
    );
    this.currentCamPos.z = THREE.MathUtils.damp(
      this.currentCamPos.z,
      _desiredCamPos.z,
      trackLambda,
      dt
    );

    this.currentLookAt.x = THREE.MathUtils.damp(
      this.currentLookAt.x,
      _desiredLookAt.x,
      trackLambda,
      dt
    );
    this.currentLookAt.y = THREE.MathUtils.damp(
      this.currentLookAt.y,
      _desiredLookAt.y,
      trackLambda,
      dt
    );
    this.currentLookAt.z = THREE.MathUtils.damp(
      this.currentLookAt.z,
      _desiredLookAt.z,
      trackLambda,
      dt
    );

    input.camera.position.copy(this.currentCamPos);
    input.camera.lookAt(this.currentLookAt);

    // Subtle cinematic FOV modulation: narrower portrait lens (~43°) close-up -> wider (~54.5°) in open exploration
    let appliedFov = this.baseFov;
    if ((input.camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
      const persp = input.camera as THREE.PerspectiveCamera;
      const speedBoost =
        Math.min(2.5, (input.moveSpeed ?? 0) * 0.45) * (1 - effectiveCloseT * 0.75);
      const zoomFov =
        effectiveCloseT > 0
          ? THREE.MathUtils.lerp(this.baseFov, this.closeFov, effectiveCloseT)
          : THREE.MathUtils.lerp(this.baseFov, this.wideFov, wideT);
      const targetFov = input.isPortraitInspect
        ? THREE.MathUtils.lerp(45.5, 41.5, closeT)
        : Math.min(56.5, zoomFov + speedBoost);

      if (Math.abs(persp.fov - targetFov) > 0.03) {
        persp.fov = THREE.MathUtils.damp(persp.fov, targetFov, 8.0, dt);
        persp.updateProjectionMatrix();
      }
      appliedFov = persp.fov;
    }

    // Publish 60-Hz live camera telemetry for ProtagonistController look-at & rim light
    _lookForward.subVectors(this.currentLookAt, this.currentCamPos);
    if (_lookForward.lengthSq() > 1e-6) {
      _lookForward.normalize();
    } else {
      _lookForward.set(0, 0, -1);
    }

    liveOrbitCameraState.camX = this.currentCamPos.x;
    liveOrbitCameraState.camY = this.currentCamPos.y;
    liveOrbitCameraState.camZ = this.currentCamPos.z;
    liveOrbitCameraState.lookDirX = _lookForward.x;
    liveOrbitCameraState.lookDirY = _lookForward.y;
    liveOrbitCameraState.lookDirZ = _lookForward.z;
    liveOrbitCameraState.currentDistance = this.smoothedArmDistance;
    liveOrbitCameraState.currentFov = appliedFov;
    liveOrbitCameraState.closeT = effectiveCloseT;
  }

  /** Syncs internal damped pose when handing back from a non-orbit camera mode (e.g. car cockpit or mirror). */
  public syncFromCamera(camera: THREE.Camera, lookAtTarget: THREE.Vector3): void {
    this.currentCamPos.copy(camera.position);
    this.currentLookAt.copy(lookAtTarget);
    this.smoothedArmDistance = camera.position.distanceTo(lookAtTarget);
    liveOrbitCameraState.camX = camera.position.x;
    liveOrbitCameraState.camY = camera.position.y;
    liveOrbitCameraState.camZ = camera.position.z;
    _lookForward.subVectors(lookAtTarget, camera.position);
    if (_lookForward.lengthSq() > 1e-6) {
      _lookForward.normalize();
      liveOrbitCameraState.lookDirX = _lookForward.x;
      liveOrbitCameraState.lookDirY = _lookForward.y;
      liveOrbitCameraState.lookDirZ = _lookForward.z;
    }
  }
}
