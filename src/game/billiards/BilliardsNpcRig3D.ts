import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { segmentIntersectsAABB, type AABB } from '../../scene/mallLayout';
import { preloadSafeGLTF } from '../../scene/safeTextureLoader';
import {
  evaluatePlayerShotPosture,
  type EvaluatedShotGeometry
} from './playerPostureDictionary';
import {
  BALL_REST_Y,
  BILLIARDS_MODELS,
  WPA_SPECS,
  type BilliardsChallengerNpcSpec
} from './types';

interface VrmRigBoneEntry {
  bone: THREE.Bone;
  restLocalQuat: THREE.Quaternion;
  restLocalPos: THREE.Vector3;
  parentCharQuat: THREE.Quaternion;
  parentCharQuatInv: THREE.Quaternion;
  boneLen?: number;
  restDirChar?: THREE.Vector3;
  restPalmChar?: THREE.Vector3;
}

const EYE_OVERLAY_KEYWORDS = ['eyeiris', 'eyehighlight', 'facebrow', 'faceeyeline', 'eyelash', 'eyebrow'];

function createNpcChalkCube3D(): THREE.Group {
  const g = new THREE.Group();
  const wrapper = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.021, 0.024),
    new THREE.MeshStandardMaterial({ color: '#14161b', roughness: 0.42, metalness: 0.16 })
  );
  const goldBand = new THREE.Mesh(
    new THREE.BoxGeometry(0.0246, 0.0045, 0.0246),
    new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.28, metalness: 0.78 })
  );
  goldBand.position.y = -0.002;
  const mineralBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.0226, 0.023, 0.0226),
    new THREE.MeshStandardMaterial({ color: '#0369a1', roughness: 0.92 })
  );
  mineralBlock.position.y = 0.0015;
  g.add(wrapper, goldBand, mineralBlock);
  return g;
}

function createNpcShadowDisc(radius = 0.35): { mesh: THREE.Mesh; tex: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(0, 0, 0, 0.52)');
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.008;
  return { mesh, tex };
}

/**
 * 8 Outer Perimeter Ring Waypoints cleanly outside the enlarged Billiards table
 * (`outerApronHalfX = 1.705m`, `outerApronHalfZ = 0.956m`) in cyclic clockwise order!
 */
const WX = WPA_SPECS.outerApronHalfX + 0.54; // 2.245m
const WZ = WPA_SPECS.outerApronHalfZ + 0.54; // 1.496m
const PERIMETER_RING: ReadonlyArray<[number, number]> = [
  [-WX, -WZ],
  [0, -WZ - 0.08],
  [WX, -WZ],
  [WX + 0.08, 0],
  [WX, WZ],
  [0, WZ + 0.08],
  [-WX, WZ],
  [-WX - 0.08, 0]
];

const TABLE_KEEPOUT_BOX: AABB = {
  id: 'billiards-npc-keepout',
  minX: -(WPA_SPECS.outerApronHalfX + 0.34),
  maxX: WPA_SPECS.outerApronHalfX + 0.34,
  minZ: -(WPA_SPECS.outerApronHalfZ + 0.34),
  maxZ: WPA_SPECS.outerApronHalfZ + 0.34
};

export interface NpcCueingSyncInput {
  dt: number;
  timeSec: number;
  cueBallX: number;
  cueBallZ: number;
  aimAngle: number;
  spinX: number;
  spinY: number;
  elevationDeg: number;
  cueTipBackOffsetM: number;
  styleLeanJitter: number;
}

/**
 * Live 3D Opponent NPC Rig for the Focused Billiards Arena:
 * - Loads VRM humanoid `.glb` + dedicated 3D Tournament Pool Cue (`gay_bia_quoc_te.glb?v=2`).
 * - Collision-free perimeter navigation around all 4 corners of the enlarged table (never clips through table or player!).
 * - Biomechanically rigged pro bending cueing posture with analytical 2-bone arm IK (left bridge hand on rail/cloth + 90° right grip driving the cue!).
 */
export class BilliardsNpcRig3D {
  private parentScene: THREE.Scene;
  private npcRoot = new THREE.Group();
  private modelClone: THREE.Object3D | null = null;
  private rig: Record<string, VrmRigBoneEntry> = {};
  private clonedMats: THREE.Material[] = [];
  private shadowMesh: THREE.Mesh;
  private shadowTex: THREE.CanvasTexture;

  // Dedicated 3D Pool Cue & Pro Chalk Cube for Opponent NPC
  private npcCuePivot = new THREE.Group();
  private npcCueTiltGroup = new THREE.Group();
  private npcCueMeshHolder = new THREE.Group();
  private npcChalkCube: THREE.Group;

  private disposed = false;
  private visibleEnabled = true;

  // Locomotion, Perimeter Waypoints & Applause ("Vỗ tay") State
  private posX = WPA_SPECS.outerApronHalfX + 0.56;
  private posZ = -0.35;
  private rotY = -Math.PI * 0.5;
  private walkPhase = 0;
  private smoothWalkBlend = 0;
  private stanceBlend = 0;
  private applauseRemainingSec = 0;
  private applausePhase = 0;
  private curFingerCurlL = 0.25;
  private curFingerCurlR = 0.65;
  private waypoints: Array<[number, number]> = [];

  // Scratch math temporaries
  private _eul = new THREE.Euler();
  private _dq = new THREE.Quaternion();
  private _oq = new THREE.Quaternion();
  private _rootQuat = new THREE.Quaternion();
  private _rootQuatInv = new THREE.Quaternion();
  private _shWorld = new THREE.Vector3();
  private _shChar = new THREE.Vector3();
  private _elWorld = new THREE.Vector3();
  private _elChar = new THREE.Vector3();
  private _wristChar = new THREE.Vector3();
  private _fingChar = new THREE.Vector3();
  private _palmChar = new THREE.Vector3();
  private _bendChar = new THREE.Vector3();
  private _toW = new THREE.Vector3();
  private _wClamped = new THREE.Vector3();
  private _bend = new THREE.Vector3();
  private _uDir = new THREE.Vector3();
  private _lDir = new THREE.Vector3();
  private _fDir = new THREE.Vector3();
  private _pDir = new THREE.Vector3();
  private _curPalm = new THREE.Vector3();
  private _qUpper = new THREE.Quaternion();
  private _qLower = new THREE.Quaternion();
  private _qHand = new THREE.Quaternion();
  private _qTwist = new THREE.Quaternion();
  private _qPartial = new THREE.Quaternion();
  private _qParentW = new THREE.Quaternion();
  private _qParentChar = new THREE.Quaternion();
  private _qTargetLocal = new THREE.Quaternion();

  private _lWristWorld = new THREE.Vector3();
  private _lFingWorld = new THREE.Vector3();
  private _lPalmWorld = new THREE.Vector3();
  private _lBendWorld = new THREE.Vector3();
  private _rWristWorld = new THREE.Vector3();
  private _rFingWorld = new THREE.Vector3();
  private _rPalmWorld = new THREE.Vector3();
  private _rBendWorld = new THREE.Vector3();

  constructor(scene: THREE.Scene, npcSpec: BilliardsChallengerNpcSpec, maxAnisotropy = 4) {
    this.parentScene = scene;
    this.npcRoot.name = 'billiards-arena-opponent-npc-root';
    this.npcRoot.position.set(this.posX, 0, this.posZ);
    this.npcRoot.rotation.y = this.rotY;
    this.parentScene.add(this.npcRoot);

    const sh = createNpcShadowDisc(0.35);
    this.shadowMesh = sh.mesh;
    this.shadowTex = sh.tex;
    this.npcRoot.add(this.shadowMesh);

    this.npcCuePivot.add(this.npcCueTiltGroup);
    this.npcCueTiltGroup.add(this.npcCueMeshHolder);
    this.parentScene.add(this.npcCuePivot);

    this.npcChalkCube = createNpcChalkCube3D();
    this.npcChalkCube.visible = false;
    this.parentScene.add(this.npcChalkCube);

    this.loadNpcAndCue(npcSpec.modelUrl, maxAnisotropy);
  }

  setVisible(vis: boolean): void {
    this.visibleEnabled = vis;
    this.npcRoot.visible = vis;
    if (!vis) {
      this.npcCuePivot.visible = false;
      this.npcChalkCube.visible = false;
    }
  }

  /** Keep NPC's 3D cue visible even in Top-Down view when NPC is actively aiming/striking on the table! */
  setCueVisibleOverride(vis: boolean): void {
    this.npcCuePivot.visible = vis;
  }

  getPosition(): { x: number; z: number } {
    return { x: this.posX, z: this.posZ };
  }

  resetToWaitingCorner(): void {
    this.posX = WPA_SPECS.outerApronHalfX + 0.56;
    this.posZ = -0.35;
    this.rotY = -Math.PI * 0.5;
    this.applauseRemainingSec = 0;
    this.waypoints = [];
    this.npcRoot.position.set(this.posX, 0, this.posZ);
    this.npcRoot.rotation.y = this.rotY;
  }

  /** Triggers an appreciative two-hand clapping animation ("Vỗ tay") when the player pockets a ball! */
  triggerApplause(durationSec = 2.6): void {
    if (this.applauseRemainingSec <= 0.05) {
      this.applausePhase = 0;
    }
    this.applauseRemainingSec = Math.max(this.applauseRemainingSec, durationSec);
  }

  stopApplause(): void {
    this.applauseRemainingSec = 0;
  }

  /** Computes the exact floor standing coordinate outside the table apron for a given cue ball & aim angle */
  computeShootingStandSpot(
    cueX: number,
    cueZ: number,
    aimAngle: number,
    elevationDeg = 4
  ): { x: number; z: number; evalGeo: EvaluatedShotGeometry } {
    const evalGeo = evaluatePlayerShotPosture(cueX, cueZ, aimAngle, elevationDeg, false);
    const posture = evalGeo.posture;
    const aimDx = Math.cos(aimAngle);
    const aimDz = Math.sin(aimAngle);
    const rightDx = -aimDz;
    const rightDz = aimDx;

    const rawApronBack = evalGeo.distToOuterApronM + posture.apronSetbackM;
    const standBackDist = rawApronBack <= 1.38 ? Math.max(1.18, rawApronBack) : 1.24;
    let sx = cueX - aimDx * standBackDist - rightDx * 0.26;
    let sz = cueZ - aimDz * standBackDist - rightDz * 0.26;

    const minOutX = WPA_SPECS.outerApronHalfX + 0.28;
    const minOutZ = WPA_SPECS.outerApronHalfZ + 0.28;
    if (Math.abs(sx) < minOutX && Math.abs(sz) < minOutZ) {
      const penX = minOutX - Math.abs(sx);
      const penZ = minOutZ - Math.abs(sz);
      if (penX < penZ) sx = (sx >= 0 ? 1 : -1) * minOutX;
      else sz = (sz >= 0 ? 1 : -1) * minOutZ;
    }
    return { x: sx, z: sz, evalGeo };
  }

  /** Plans a collision-free perimeter path around the outer corners of the Billiards table to `(goalX, goalZ)` */
  planPerimeterPathTo(goalX: number, goalZ: number, playerX: number, playerZ: number): void {
    // Clamp goal cleanly outside the table keep-out box
    let gx = goalX;
    let gz = goalZ;
    const minOutX = WPA_SPECS.outerApronHalfX + 0.22;
    const minOutZ = WPA_SPECS.outerApronHalfZ + 0.22;
    if (Math.abs(gx) < minOutX && Math.abs(gz) < minOutZ) {
      const penX = minOutX - Math.abs(gx);
      const penZ = minOutZ - Math.abs(gz);
      if (penX < penZ) gx = (gx >= 0 ? 1 : -1) * minOutX;
      else gz = (gz >= 0 ? 1 : -1) * minOutZ;
    }

    if (!segmentIntersectsAABB(this.posX, this.posZ, gx, gz, TABLE_KEEPOUT_BOX, 0.02)) {
      this.waypoints = [[gx, gz]];
      return;
    }

    const n = PERIMETER_RING.length;
    let startIdx = 0;
    let bestStartD = Infinity;
    let endIdx = 0;
    let bestEndD = Infinity;

    for (let i = 0; i < n; i++) {
      const [wx, wz] = PERIMETER_RING[i];
      const ds = Math.hypot(wx - this.posX, wz - this.posZ);
      if (ds < bestStartD) {
        bestStartD = ds;
        startIdx = i;
      }
      const de = Math.hypot(wx - gx, wz - gz);
      if (de < bestEndD) {
        bestEndD = de;
        endIdx = i;
      }
    }

    const buildChain = (step: 1 | -1): { pts: Array<[number, number]>; cost: number } => {
      const pts: Array<[number, number]> = [PERIMETER_RING[startIdx]];
      let cur = startIdx;
      let guard = 0;
      while (cur !== endIdx && guard < n) {
        cur = (cur + step + n) % n;
        pts.push(PERIMETER_RING[cur]);
        guard++;
      }
      pts.push([gx, gz]);
      let cost = Math.hypot(pts[0][0] - this.posX, pts[0][1] - this.posZ);
      for (let i = 0; i < pts.length - 1; i++) {
        cost += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        // Slight penalty if route brushes right past the player character
        const dp = Math.hypot(pts[i][0] - playerX, pts[i][1] - playerZ);
        if (dp < 0.9) cost += 1.4;
      }
      return { pts, cost };
    };

    const cw = buildChain(1);
    const ccw = buildChain(-1);
    this.waypoints = cw.cost <= ccw.cost ? cw.pts : ccw.pts;
  }

  /**
   * Advances the NPC walking along the planned outer-perimeter path (or standing politely watching),
   * strictly enforcing zero penetration with the table apron AND player character!
   * @returns `true` once the NPC has arrived within `0.07m` of the final target waypoint.
   */
  updateWalkingOrWaiting(
    dt: number,
    timeSec: number,
    playerX: number,
    playerZ: number,
    lookAtX: number,
    lookAtZ: number
  ): boolean {
    let moveSpeed = 0;
    let desiredRotY = this.rotY;

    if (this.waypoints.length > 0) {
      const [tx, tz] = this.waypoints[0];
      const dx = tx - this.posX;
      const dz = tz - this.posZ;
      const dist = Math.hypot(dx, dz);

      if (dist <= 0.08) {
        this.waypoints.shift();
      } else {
        const stepSpd = 1.54;
        moveSpeed = stepSpd;
        let vx = (dx / dist) * stepSpd;
        let vz = (dz / dist) * stepSpd;

        // Tangential polite avoidance around playable character so NPC never walks into player!
        const toNpcX = this.posX - playerX;
        const toNpcZ = this.posZ - playerZ;
        const pDist = Math.hypot(toNpcX, toNpcZ);
        if (pDist < 0.92 && pDist > 1e-4) {
          const repulse = ((0.92 - pDist) / 0.92) * 1.65;
          vx += (toNpcX / pDist) * repulse;
          vz += (toNpcZ / pDist) * repulse;
        }

        const stepLen = Math.min(dist, Math.hypot(vx, vz) * dt);
        const vMag = Math.hypot(vx, vz) || 1;
        let nx = this.posX + (vx / vMag) * stepLen;
        let nz = this.posZ + (vz / vMag) * stepLen;

        // Hard table keep-out AABB slide
        const keepX = WPA_SPECS.outerApronHalfX + 0.20;
        const keepZ = WPA_SPECS.outerApronHalfZ + 0.20;
        if (Math.abs(nx) < keepX && Math.abs(nz) < keepZ) {
          const penX = keepX - Math.abs(nx);
          const penZ = keepZ - Math.abs(nz);
          if (penX < penZ) nx = (nx >= 0 ? 1 : -1) * keepX;
          else nz = (nz >= 0 ? 1 : -1) * keepZ;
        }

        // Hard player body circle separation
        const pdx = nx - playerX;
        const pdz = nz - playerZ;
        const pd = Math.hypot(pdx, pdz);
        if (pd < 0.66 && pd > 1e-4) {
          nx = playerX + (pdx / pd) * 0.66;
          nz = playerZ + (pdz / pd) * 0.66;
        }

        // Clamp within focused arena pad
        nx = THREE.MathUtils.clamp(nx, -(WPA_SPECS.outerApronHalfX + 1.68), WPA_SPECS.outerApronHalfX + 1.68);
        nz = THREE.MathUtils.clamp(nz, -(WPA_SPECS.outerApronHalfZ + 1.68), WPA_SPECS.outerApronHalfZ + 1.68);

        const actualDx = nx - this.posX;
        const actualDz = nz - this.posZ;
        if (Math.hypot(actualDx, actualDz) > 0.002) {
          desiredRotY = Math.atan2(actualDx, actualDz);
        }
        this.posX = nx;
        this.posZ = nz;
      }
    } else {
      // Standing idle outside table -> face toward table action
      const lx = lookAtX - this.posX;
      const lz = lookAtZ - this.posZ;
      if (Math.hypot(lx, lz) > 0.1) {
        desiredRotY = Math.atan2(lx, lz);
      }
    }

    this.npcRoot.position.set(this.posX, 0, this.posZ);
    let yDiff = desiredRotY - this.rotY;
    while (yDiff > Math.PI) yDiff -= Math.PI * 2;
    while (yDiff < -Math.PI) yDiff += Math.PI * 2;
    this.rotY += yDiff * Math.min(1, dt * 10);
    this.npcRoot.rotation.y = this.rotY;
    this.npcRoot.updateMatrixWorld(true);

    const targetW = moveSpeed > 0.05 ? 1 : 0;
    this.smoothWalkBlend = THREE.MathUtils.damp(this.smoothWalkBlend, targetW, 10, dt);
    this.stanceBlend = THREE.MathUtils.damp(this.stanceBlend, 0, 10, dt);
    if (this.smoothWalkBlend > 0.02) {
      this.walkPhase += dt * 7.2;
    }

    const w = this.smoothWalkBlend;
    const stride = Math.sin(this.walkPhase) * w;
    const breath = Math.sin(timeSec * 2.0 + 1.1) * 0.012;

    if (this.applauseRemainingSec > 0) {
      this.applauseRemainingSec = Math.max(0, this.applauseRemainingSec - dt);
    }
    const isClapping = this.applauseRemainingSec > 0 && w < 0.25;

    if (this.modelClone) {
      const a = Math.min(1, dt * 14);
      const hips = this.rig['J_Bip_C_Hips'];
      if (hips) {
        const bob =
          Math.abs(Math.sin(this.walkPhase)) * 0.022 * w +
          (isClapping ? Math.abs(Math.sin(timeSec * 7.0)) * 0.012 : 0);
        hips.bone.position.y = THREE.MathUtils.lerp(
          hips.bone.position.y,
          hips.restLocalPos.y + bob,
          a
        );
      }
      const clapNod = isClapping ? Math.sin(timeSec * 6.6) * 0.065 : 0;
      this.setBoneCharRot('J_Bip_C_Hips', 0.02 * w, stride * 0.06, 0, a);
      this.setBoneCharRot('J_Bip_C_Spine', 0.02 + breath + (isClapping ? 0.03 : 0), -stride * 0.05, 0, a);
      this.setBoneCharRot('J_Bip_C_Chest', 0.01 + breath * 0.5 + (isClapping ? 0.02 : 0), -stride * 0.04, 0, a);
      this.setBoneCharRot('J_Bip_C_UpperChest', 0, 0, 0, a);
      this.setBoneCharRot('J_Bip_C_Neck', 0.04 * (1 - w * 0.4) + clapNod * 0.4, 0, 0, a);
      this.setBoneCharRot('J_Bip_C_Head', 0.08 * (1 - w * 0.5) + clapNod, 0, 0.015 * (1 - w), a);

      this.setBoneCharRot('J_Bip_L_UpperLeg', -stride * 0.44 - 0.02 * (1 - w), 0.04, 0.02, a);
      this.setBoneCharRot('J_Bip_L_LowerLeg', Math.max(0, stride) * 0.64 + 0.04, 0, 0, a);
      this.setBoneCharRot('J_Bip_R_UpperLeg', stride * 0.44 + 0.02 * (1 - w), -0.04, -0.02, a);
      this.setBoneCharRot('J_Bip_R_LowerLeg', Math.max(0, -stride) * 0.64 + 0.04, 0, 0, a);
      this.npcRoot.updateMatrixWorld(true);

      const fwdX = Math.sin(this.rotY);
      const fwdZ = Math.cos(this.rotY);
      const rightX = -fwdZ;
      const rightZ = fwdX;

      let shoulderY = 1.32;
      const lUpBone = this.rig['J_Bip_L_UpperArm'];
      if (lUpBone) {
        lUpBone.bone.updateWorldMatrix(true, false);
        lUpBone.bone.getWorldPosition(this._shWorld);
        shoulderY = THREE.MathUtils.clamp(this._shWorld.y, 1.15, 1.56);
      }

      // Smoothly open fingers flat while clapping ("Vỗ tay"), or curl right fingers around the rear cue butt!
      this.updateHandFingerCurl(isClapping ? 0.06 : 0.24, isClapping ? 0.06 : 0.66, Math.min(1, dt * 16));

      // Occasional chalking window for NPC (offset +8.5s from player): ONLY ~2.5s every 19.0s while idle!
      const npcIdleCycleT = (timeSec + 8.5) % 19.0;
      const isNpcChalkWindow = !isClapping && w < 0.14 && npcIdleCycleT >= 13.8 && npcIdleCycleT < 16.3;

      if (isClapping) {
        // ── OPPONENT TWO-HAND APPLAUSE ("VỖ TAY" WHEN PLAYER POCKETS A BALL!) ──
        this.npcChalkCube.visible = false;

        // Rest the cue stick grounded upright on its rubber bumper beside the right foot, leaned against right upper arm!
        const buttX = this.posX + rightX * 0.23 + fwdX * 0.06;
        const buttY = 0.015;
        const buttZ = this.posZ + rightZ * 0.23 + fwdZ * 0.06;
        const uFromTipToButt = new THREE.Vector3(
          rightX * 0.04 - fwdX * 0.08,
          -0.996,
          rightZ * 0.04 - fwdZ * 0.08
        ).normalize();
        const tipX = buttX - uFromTipToButt.x * WPA_SPECS.cueLengthM;
        const tipY = buttY - uFromTipToButt.y * WPA_SPECS.cueLengthM;
        const tipZ = buttZ - uFromTipToButt.z * WPA_SPECS.cueLengthM;

        this.npcCuePivot.visible = this.visibleEnabled;
        this.npcCuePivot.position.set(tipX, tipY, tipZ);
        this.npcCueTiltGroup.rotation.set(0, 0, 0);
        this.npcCueMeshHolder.position.set(0, 0, 0);
        this.npcCuePivot.quaternion.setFromUnitVectors(new THREE.Vector3(-1, 0, 0), uFromTipToButt);

        // Rhythmic 3.6 Hz palm-to-palm clapping motion in front of chest!
        this.applausePhase += dt * Math.PI * 2 * 3.6;
        const sep = Math.pow(Math.abs(Math.sin(this.applausePhase * 0.5)), 0.72);
        const clapCx = this.posX + fwdX * 0.29;
        const clapCy = shoulderY - 0.16 + (1 - sep) * 0.016;
        const clapCz = this.posZ + fwdZ * 0.29;
        const halfGap = 0.016 + sep * 0.095;

        this._lWristWorld.set(
          clapCx - rightX * halfGap - fwdX * 0.015,
          clapCy - 0.008,
          clapCz - rightZ * halfGap - fwdZ * 0.015
        );
        this._lFingWorld.set(fwdX * 0.64 + rightX * 0.08, 0.76, fwdZ * 0.64 + rightZ * 0.08).normalize();
        this._lPalmWorld.set(rightX * 0.96, 0.14, rightZ * 0.96).normalize();
        this._lBendWorld.set(-rightX * 0.55 - fwdX * 0.22, -0.80, -rightZ * 0.55 - fwdZ * 0.22).normalize();
        this.solveArmIkWorld(
          'L',
          this._lWristWorld,
          this._lFingWorld,
          this._lPalmWorld,
          this._lBendWorld,
          Math.min(1, dt * 26)
        );

        this._rWristWorld.set(
          clapCx + rightX * halfGap + fwdX * 0.015,
          clapCy + 0.006,
          clapCz + rightZ * halfGap + fwdZ * 0.015
        );
        this._rFingWorld.set(fwdX * 0.64 - rightX * 0.08, 0.76, fwdZ * 0.64 - rightZ * 0.08).normalize();
        this._rPalmWorld.set(-rightX * 0.96, 0.14, -rightZ * 0.96).normalize();
        this._rBendWorld.set(rightX * 0.55 - fwdX * 0.22, -0.80, rightZ * 0.55 - fwdZ * 0.22).normalize();
        this.solveArmIkWorld(
          'R',
          this._rWristWorld,
          this._rFingWorld,
          this._rPalmWorld,
          this._rBendWorld,
          Math.min(1, dt * 26)
        );
      } else if (isNpcChalkWindow) {
        // Brief (~2.5s) cue-tip chalking with Right Hand STILL gripping the Rear Black Butt (`phần chuôi phía sau`)!
        const rGripX = this.posX + rightX * 0.32 + fwdX * 0.11;
        const rGripY = Math.max(0.95, shoulderY - 0.32);
        const rGripZ = this.posZ + rightZ * 0.32 + fwdZ * 0.11;

        const tipX = this.posX - rightX * 0.34 + fwdX * 0.24;
        const tipY = shoulderY + 0.12;
        const tipZ = this.posZ - rightZ * 0.34 + fwdZ * 0.24;

        const uToButt = new THREE.Vector3(
          rGripX - tipX,
          rGripY - tipY,
          rGripZ - tipZ
        ).normalize();
        const gripDist = Math.hypot(rGripX - tipX, rGripY - tipY, rGripZ - tipZ);

        this.npcCuePivot.visible = this.visibleEnabled;
        this.npcCuePivot.position.set(tipX, tipY, tipZ);
        this.npcCueTiltGroup.rotation.set(0, 0, 0);
        this.npcCueMeshHolder.position.set(0, 0, 0);
        this.npcCuePivot.quaternion.setFromUnitVectors(new THREE.Vector3(-1, 0, 0), uToButt);

        this._rWristWorld.set(
          tipX + uToButt.x * gripDist + rightX * 0.028 - fwdX * 0.016,
          tipY + uToButt.y * gripDist - 0.014,
          tipZ + uToButt.z * gripDist + rightZ * 0.028 - fwdZ * 0.016
        );
        this._rFingWorld
          .set(-rightX * 0.60 + fwdX * 0.68, 0.40, -rightZ * 0.60 + fwdZ * 0.68)
          .normalize();
        this._rPalmWorld
          .set(-fwdX * 0.78 - rightX * 0.40, 0.46, -fwdZ * 0.78 - rightZ * 0.40)
          .normalize();
        this._rBendWorld
          .set(rightX * 0.46 - fwdX * 0.26, -0.85, rightZ * 0.46 - fwdZ * 0.26)
          .normalize();
        this.solveArmIkWorld(
          'R',
          this._rWristWorld,
          this._rFingWorld,
          this._rPalmWorld,
          this._rBendWorld,
          a
        );

        const rubPhase = timeSec * 7.6 + 1.4;
        const strokeEnv = 0.35 + 0.65 * Math.max(0, Math.sin(timeSec * 1.25 + 2.1));
        const orbitA = Math.cos(rubPhase) * 0.004 * strokeEnv;
        const orbitB = Math.sin(rubPhase) * 0.004 * strokeEnv;
        const twistOsc = Math.sin(rubPhase * 0.9) * 0.34 * strokeEnv;

        const chalkX = tipX - uToButt.x * 0.013 + rightX * orbitA;
        const chalkY = tipY - uToButt.y * 0.013 + orbitB;
        const chalkZ = tipZ - uToButt.z * 0.013 + rightZ * orbitA;

        this.npcChalkCube.visible = this.visibleEnabled;
        this.npcChalkCube.position.set(chalkX, chalkY, chalkZ);
        const qAlign = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), uToButt);
        const qSpin = new THREE.Quaternion().setFromAxisAngle(uToButt, twistOsc * 1.4);
        this.npcChalkCube.quaternion.copy(qSpin).multiply(qAlign);

        this._lWristWorld.set(
          chalkX - rightX * 0.042 + fwdX * 0.014,
          chalkY - 0.022,
          chalkZ - rightZ * 0.042 + fwdZ * 0.014
        );
        this._lFingWorld
          .set(rightX * 0.44 - fwdX * 0.38, 0.78 + twistOsc * 0.2, rightZ * 0.44 - fwdZ * 0.38)
          .normalize();
        this._lPalmWorld
          .set(rightX * 0.60 - fwdX * 0.62, 0.50, rightZ * 0.60 - fwdZ * 0.62)
          .normalize();
        this._lBendWorld
          .set(-rightX * 0.42 - fwdX * 0.24, -0.88, -rightZ * 0.42 - fwdZ * 0.24)
          .normalize();
        this.solveArmIkWorld(
          'L',
          this._lWristWorld,
          this._lFingWorld,
          this._lPalmWorld,
          this._lBendWorld,
          a
        );
      } else {
        // Multi-pose natural upright cue carrying (Tip ALWAYS pointing UPWARD, >= 24cm outside right flank, zero clipping!)
        this.npcChalkCube.visible = false;

        const poseBWeight =
          w < 0.18 && npcIdleCycleT >= 6.0 && npcIdleCycleT < 12.6
            ? Math.min(1, Math.min(npcIdleCycleT - 6.0, 12.6 - npcIdleCycleT) * 1.4)
            : 0;

        const pLen = Math.hypot(this.posX, this.posZ) || 1;
        const outTableX = this.posX / pLen;
        const outTableZ = this.posZ / pLen;

        const lSwing = -stride * 0.16;
        const lLat = THREE.MathUtils.lerp(-0.22, -0.15, poseBWeight);
        const lFwd = THREE.MathUtils.lerp(0.05 + lSwing, 0.18, poseBWeight);
        const lY = THREE.MathUtils.lerp(0.80 + Math.abs(lSwing) * 0.07, 0.86, poseBWeight);

        this._lWristWorld.set(
          this.posX + rightX * lLat + fwdX * lFwd,
          lY,
          this.posZ + rightZ * lLat + fwdZ * lFwd
        );
        this._lFingWorld.set(fwdX * 0.22, -0.96, fwdZ * 0.22).normalize();
        this._lPalmWorld.set(rightX * 0.92, -0.15, rightZ * 0.92).normalize();
        this._lBendWorld
          .set(-rightX * 0.50 - fwdX * 0.70, -0.32, -rightZ * 0.50 - fwdZ * 0.70)
          .normalize();
        this.solveArmIkWorld(
          'L',
          this._lWristWorld,
          this._lFingWorld,
          this._lPalmWorld,
          this._lBendWorld,
          a
        );

        const latOff = THREE.MathUtils.lerp(0.23, 0.21, poseBWeight);
        const fwdOff = THREE.MathUtils.lerp(0.14 + stride * 0.025, 0.20, poseBWeight);
        const gripY = THREE.MathUtils.lerp(0.95, 0.98, poseBWeight);
        const gripX = this.posX + rightX * latOff + fwdX * fwdOff;
        const gripZ = this.posZ + rightZ * latOff + fwdZ * fwdOff;

        const uToButt = new THREE.Vector3(
          -fwdX * 0.13 + rightX * 0.04 + outTableX * 0.05,
          -0.986,
          -fwdZ * 0.13 + rightZ * 0.04 + outTableZ * 0.05
        ).normalize();

        // Right Hand grips squarely on the Rear Black Butt Wrap (`1.16m` behind front tip)!
        const gripDistFromTip = 1.16;
        const tipX = gripX - uToButt.x * gripDistFromTip;
        const tipY = gripY - uToButt.y * gripDistFromTip;
        const tipZ = gripZ - uToButt.z * gripDistFromTip;

        this.npcCuePivot.visible = this.visibleEnabled;
        this.npcCuePivot.position.set(tipX, tipY, tipZ);
        this.npcCueTiltGroup.rotation.set(0, 0, 0);
        this.npcCueMeshHolder.position.set(0, 0, 0);
        this.npcCuePivot.quaternion.setFromUnitVectors(new THREE.Vector3(-1, 0, 0), uToButt);

        this._rWristWorld.set(
          gripX + rightX * 0.022 - fwdX * 0.018,
          gripY,
          gripZ + rightZ * 0.022 - fwdZ * 0.018
        );
        this._rFingWorld
          .set(fwdX * 0.82 - rightX * 0.42, -0.25, fwdZ * 0.82 - rightZ * 0.42)
          .normalize();
        this._rPalmWorld
          .set(-rightX * 0.90 - fwdX * 0.35, 0.12, -rightZ * 0.90 - fwdZ * 0.35)
          .normalize();
        this._rBendWorld
          .set(rightX * 0.52 - fwdX * 0.55, -0.65, rightZ * 0.52 - fwdZ * 0.55)
          .normalize();
        this.solveArmIkWorld(
          'R',
          this._rWristWorld,
          this._rFingWorld,
          this._rPalmWorld,
          this._rBendWorld,
          a
        );
      }
    }

    return this.waypoints.length === 0;
  }

  /**
   * Poses the Opponent NPC into an authentic pro rigged cueing posture behind the white cue ball,
   * aligning their 3D cue stick, left bridge hand, and 90° right stroking arm with zero table clipping!
   */
  updateCueingStance(input: NpcCueingSyncInput): EvaluatedShotGeometry {
    const { dt, timeSec } = input;
    const spot = this.computeShootingStandSpot(
      input.cueBallX,
      input.cueBallZ,
      input.aimAngle,
      input.elevationDeg
    );
    const evalGeo = spot.evalGeo;
    const posture = evalGeo.posture;

    const posA = Math.min(1, dt * 12);
    this.posX = THREE.MathUtils.lerp(this.posX, spot.x, posA);
    this.posZ = THREE.MathUtils.lerp(this.posZ, spot.z, posA);
    this.npcRoot.position.set(this.posX, 0, this.posZ);

    const aimDx = Math.cos(input.aimAngle);
    const aimDz = Math.sin(input.aimAngle);
    const rightDx = -aimDz;
    const rightDz = aimDx;

    const targetYaw = Math.atan2(aimDx, aimDz);
    let yDiff = targetYaw - this.rotY;
    while (yDiff > Math.PI) yDiff -= Math.PI * 2;
    while (yDiff < -Math.PI) yDiff += Math.PI * 2;
    this.rotY += yDiff * posA;
    this.npcRoot.rotation.y = this.rotY;
    this.npcRoot.updateMatrixWorld(true);

    this.smoothWalkBlend = THREE.MathUtils.damp(this.smoothWalkBlend, 0, 14, dt);
    this.stanceBlend = THREE.MathUtils.damp(this.stanceBlend, 1, 10, dt);
    this.npcChalkCube.visible = false;

    // Position NPC's 3D Cue Stick on the white cue ball
    const R = WPA_SPECS.ballRadiusM;
    this.npcCuePivot.visible = true;
    this.npcCuePivot.position.set(input.cueBallX, BALL_REST_Y, input.cueBallZ);
    this.npcCuePivot.rotation.set(0, -input.aimAngle, 0);
    this.npcCueTiltGroup.rotation.set(
      0,
      0,
      -THREE.MathUtils.degToRad(evalGeo.effectiveElevationDeg)
    );
    this.npcCueMeshHolder.position.set(
      -input.cueTipBackOffsetM,
      input.spinY * R * 0.68,
      input.spinX * R * 0.68
    );

    if (this.modelClone) {
      const a = Math.min(1, dt * 14);
      const breath = Math.sin(timeSec * 2.1) * 0.006;
      const leanDelta = input.styleLeanJitter;

      const hips = this.rig['J_Bip_C_Hips'];
      if (hips) {
        hips.bone.position.y = THREE.MathUtils.lerp(
          hips.bone.position.y,
          hips.restLocalPos.y + posture.pelvisOffsetY,
          a
        );
      }

      this.setBoneCharRot('J_Bip_C_Hips', posture.pelvisPitch + leanDelta * 0.4, posture.pelvisYaw, 0, a);
      this.setBoneCharRot('J_Bip_C_Spine', posture.spine1Pitch + breath, -posture.pelvisYaw * 0.25, 0, a);
      this.setBoneCharRot('J_Bip_C_Chest', posture.spine2Pitch + leanDelta * 0.4, -posture.pelvisYaw * 0.25, 0, a);
      this.setBoneCharRot('J_Bip_C_UpperChest', posture.spine3Pitch, -posture.pelvisYaw * 0.20, 0, a);
      this.setBoneCharRot('J_Bip_C_Neck', posture.neckPitch, posture.headYaw * 0.35, 0, a);
      this.setBoneCharRot(
        'J_Bip_C_Head',
        posture.headPitch - leanDelta * 0.5,
        posture.headYaw * 0.65,
        posture.headRoll,
        a
      );

      this.setBoneCharRot('J_Bip_L_UpperLeg', posture.thighL[0], posture.thighL[1], posture.thighL[2], a);
      this.setBoneCharRot('J_Bip_L_LowerLeg', posture.calfL[0], posture.calfL[1], posture.calfL[2], a);
      this.setBoneCharRot('J_Bip_R_UpperLeg', posture.thighR[0], posture.thighR[1], posture.thighR[2], a);
      this.setBoneCharRot('J_Bip_R_LowerLeg', posture.calfR[0], posture.calfR[1], posture.calfR[2], a);

      this.npcRoot.updateMatrixWorld(true);

      const elevRad = THREE.MathUtils.degToRad(evalGeo.effectiveElevationDeg);
      const cosE = Math.cos(elevRad);
      const sinE = Math.sin(elevRad);
      const uCueX = cosE * aimDx;
      const uCueY = -sinE;
      const uCueZ = cosE * aimDz;

      const contactX = input.cueBallX - aimDx * R + rightDx * (input.spinX * R * 0.68);
      const contactY = BALL_REST_Y + input.spinY * R * 0.68;
      const contactZ = input.cueBallZ - aimDz * R + rightDz * (input.spinX * R * 0.68);

      // Measure live NPC Left & Right Shoulder axial positions along the cue shaft
      let sShL = posture.bridgeDistFromTipM + 0.24;
      const lUp = this.rig['J_Bip_L_UpperArm'];
      if (lUp) {
        lUp.bone.updateWorldMatrix(true, false);
        lUp.bone.getWorldPosition(this._shWorld);
        sShL =
          (contactX - this._shWorld.x) * uCueX +
          (contactY - this._shWorld.y) * uCueY +
          (contactZ - this._shWorld.z) * uCueZ;
      }

      let sShR = posture.gripDistFromTipM;
      const rUp = this.rig['J_Bip_R_UpperArm'];
      if (rUp) {
        rUp.bone.updateWorldMatrix(true, false);
        rUp.bone.getWorldPosition(this._shWorld);
        sShR =
          (contactX - this._shWorld.x) * uCueX +
          (contactY - this._shWorld.y) * uCueY +
          (contactZ - this._shWorld.z) * uCueZ;
      }

      // Ensure right hand curls snugly around the rear cue butt during cueing stance
      this.updateHandFingerCurl(0.22, 0.66, Math.min(1, dt * 16));

      // Left Bridge Hand supporting the Pale Maple Front Shaft (`phần đầu ngọn`)
      const sBridge = THREE.MathUtils.clamp(
        Math.max(posture.bridgeDistFromTipM, sShL - 0.25),
        0.34,
        0.72
      );
      const shaftAtBridgeX = contactX - uCueX * sBridge;
      const shaftAtBridgeY = contactY - uCueY * sBridge;
      const shaftAtBridgeZ = contactZ - uCueZ * sBridge;

      const onFelt =
        Math.abs(shaftAtBridgeX) <= WPA_SPECS.halfLengthX - 0.03 &&
        Math.abs(shaftAtBridgeZ) <= WPA_SPECS.halfWidthZ - 0.03;
      const onApronOrRail =
        Math.abs(shaftAtBridgeX) <= WPA_SPECS.outerApronHalfX + 0.03 &&
        Math.abs(shaftAtBridgeZ) <= WPA_SPECS.outerApronHalfZ + 0.03;
      const localBridgeSurfY = onFelt
        ? WPA_SPECS.bedTopY
        : onApronOrRail
          ? WPA_SPECS.railTopY
          : shaftAtBridgeY - 0.036;

      this._lFingWorld.set(aimDx * 0.86 + rightDx * 0.50, -0.05, aimDz * 0.86 + rightDz * 0.50).normalize();
      this._lPalmWorld.set(0, -1, 0);
      const wristY = Math.max(localBridgeSurfY + 0.020, shaftAtBridgeY - 0.016);
      this._lWristWorld.set(
        shaftAtBridgeX - aimDx * 0.046 - rightDx * 0.034,
        wristY,
        shaftAtBridgeZ - aimDz * 0.046 - rightDz * 0.034
      );
      this._lBendWorld.set(-rightDx * 0.72 - aimDx * 0.24, -0.36, -rightDz * 0.72 - aimDz * 0.24).normalize();
      this.solveArmIkWorld(
        'L',
        this._lWristWorld,
        this._lFingWorld,
        this._lPalmWorld,
        this._lBendWorld,
        Math.min(1, dt * 20)
      );

      // Right Grip Hand driving the Rear Black Butt Wrap (`phần chuôi phía sau`) with 90° vertical elbow!
      const pullShift = THREE.MathUtils.clamp(input.cueTipBackOffsetM - R, -0.035, 0.20);
      const baseGripS = THREE.MathUtils.clamp(
        Math.max(1.08, sShR + 0.02),
        Math.max(1.04, sBridge + 0.36),
        WPA_SPECS.cueLengthM - 0.17
      );
      const sGrip = THREE.MathUtils.clamp(
        baseGripS + pullShift,
        1.02,
        WPA_SPECS.cueLengthM - 0.06
      );
      const buttAtGripX = contactX - uCueX * sGrip;
      const buttAtGripY = contactY - uCueY * sGrip;
      const buttAtGripZ = contactZ - uCueZ * sGrip;

      this._rWristWorld.set(
        buttAtGripX + rightDx * 0.022,
        buttAtGripY + 0.020,
        buttAtGripZ + rightDz * 0.022
      );
      this._rFingWorld.set(-rightDx * 0.32 + aimDx * 0.14, -0.94, -rightDz * 0.32 + aimDz * 0.14).normalize();
      this._rPalmWorld.set(-rightDx * 0.88, -0.46, -rightDz * 0.88).normalize();
      this._rBendWorld.set(rightDx * 0.34 - aimDx * 0.42, 0.96, rightDz * 0.34 - aimDz * 0.42).normalize();
      this.solveArmIkWorld(
        'R',
        this._rWristWorld,
        this._rFingWorld,
        this._rPalmWorld,
        this._rBendWorld,
        Math.min(1, dt * 32)
      );
    }

    return evalGeo;
  }

  private loadNpcAndCue(modelUrl: string, maxAniso: number): void {
    preloadSafeGLTF(BILLIARDS_MODELS.cueGlb)
      .then((cueGltf) => {
        if (this.disposed || !cueGltf?.scene) return;
        const cueClone = cueGltf.scene.clone(true);
        cueClone.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) {
            m.castShadow = true;
          }
        });
        this.npcCueMeshHolder.add(cueClone);
      })
      .catch(() => {});

    preloadSafeGLTF(modelUrl, '/models/npcs/npc3.glb')
      .then((gltf) => {
        if (this.disposed || !gltf?.scene) return;
        const cloned = SkeletonUtils.clone(gltf.scene);
        cloned.position.set(0, 0, 0);
        cloned.rotation.set(0, 0, 0);
        cloned.scale.set(1, 1, 1);
        cloned.updateMatrixWorld(true);

        const sceneQuatInv = new THREE.Quaternion();
        cloned.getWorldQuaternion(sceneQuatInv).invert();

        cloned.traverse((node) => {
          node.layers.set(0);

          if ((node as THREE.Bone).isBone) {
            const bone = node as THREE.Bone;
            const pWorldQ = new THREE.Quaternion();
            if (bone.parent) {
              bone.parent.getWorldQuaternion(pWorldQ);
              pWorldQ.premultiply(sceneQuatInv);
            }
            this.rig[bone.name] = {
              bone,
              restLocalQuat: bone.quaternion.clone(),
              restLocalPos: bone.position.clone(),
              parentCharQuat: pWorldQ.clone(),
              parentCharQuatInv: pWorldQ.clone().invert()
            };
          }

          if ((node as THREE.Mesh).isMesh) {
            const mesh = node as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;

            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            const nextMats: THREE.Material[] = [];
            for (const mat of mats) {
              if (!mat) continue;
              const src = mat as THREE.MeshStandardMaterial;
              const mName = (src.name || '').toLowerCase();
              const isEyeOverlay = EYE_OVERLAY_KEYWORDS.some((k) => mName.includes(k));
              const isSkin = mName.includes('skin') || mName.includes('face');
              if (src.map) {
                src.map.colorSpace = THREE.SRGBColorSpace;
                src.map.anisotropy = maxAniso;
              }
              const std = new THREE.MeshStandardMaterial({
                name: src.name,
                color: src.color ? src.color.clone() : new THREE.Color(isSkin ? '#f2d4c2' : '#d8dee9'),
                map: src.map ?? null,
                roughness: isSkin ? 0.68 : 0.78,
                metalness: 0.04,
                transparent: isEyeOverlay,
                depthWrite: !isEyeOverlay,
                alphaTest: isEyeOverlay ? 0.02 : 0.45,
                side: src.side ?? THREE.FrontSide
              });
              if (isEyeOverlay) mesh.renderOrder = 6;
              this.clonedMats.push(std);
              nextMats.push(std);
            }
            mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
          }
        });

        // Measure VRM arm segment lengths & rest directions in character space
        const p0 = new THREE.Vector3();
        const p1 = new THREE.Vector3();
        const pairs: Array<[string, string]> = [
          ['J_Bip_L_UpperArm', 'J_Bip_L_LowerArm'],
          ['J_Bip_L_LowerArm', 'J_Bip_L_Hand'],
          ['J_Bip_L_Hand', 'J_Bip_L_Middle1'],
          ['J_Bip_R_UpperArm', 'J_Bip_R_LowerArm'],
          ['J_Bip_R_LowerArm', 'J_Bip_R_Hand'],
          ['J_Bip_R_Hand', 'J_Bip_R_Middle1']
        ];
        for (const [pn, cn] of pairs) {
          const pe = this.rig[pn];
          const ce = this.rig[cn];
          if (pe && ce) {
            pe.bone.getWorldPosition(p0);
            ce.bone.getWorldPosition(p1);
            p1.sub(p0).applyQuaternion(sceneQuatInv);
            const len = p1.length();
            if (len > 1e-4) {
              pe.boneLen = len;
              pe.restDirChar = p1.clone().divideScalar(len);
            }
          }
        }

        const pHand = new THREE.Vector3();
        const pIdx = new THREE.Vector3();
        const pMid = new THREE.Vector3();
        const pPnk = new THREE.Vector3();
        const pTh2 = new THREE.Vector3();
        for (const sfx of ['L', 'R'] as const) {
          const he = this.rig[`J_Bip_${sfx}_Hand`];
          const ie = this.rig[`J_Bip_${sfx}_Index1`];
          const me = this.rig[`J_Bip_${sfx}_Middle1`];
          const pe = this.rig[`J_Bip_${sfx}_Little1`];
          const te = this.rig[`J_Bip_${sfx}_Thumb2`];
          if (he && he.restDirChar && ie && me && pe && te) {
            he.bone.getWorldPosition(pHand);
            ie.bone.getWorldPosition(pIdx);
            me.bone.getWorldPosition(pMid);
            pe.bone.getWorldPosition(pPnk);
            te.bone.getWorldPosition(pTh2);
            const uFwd = pMid.clone().sub(pHand).applyQuaternion(sceneQuatInv).normalize();
            const uAcross = pIdx.clone().sub(pPnk).applyQuaternion(sceneQuatInv).normalize();
            const restPalm = new THREE.Vector3().crossVectors(uAcross, uFwd).normalize();
            const toThumb = pTh2.clone().sub(pMid).applyQuaternion(sceneQuatInv);
            if (restPalm.dot(toThumb) < 0) restPalm.negate();
            restPalm.addScaledVector(he.restDirChar, -restPalm.dot(he.restDirChar)).normalize();
            he.restPalmChar = restPalm;
          } else if (he && he.restDirChar) {
            const restPalm = new THREE.Vector3(0, -1, 0);
            restPalm.addScaledVector(he.restDirChar, -restPalm.dot(he.restDirChar)).normalize();
            he.restPalmChar = restPalm;
          }
        }

        // Gently curl fingers around cue grip
        for (const sfx of ['L', 'R'] as const) {
          const curl = sfx === 'R' ? 0.65 : 0.25;
          for (const fn of ['Index', 'Middle', 'Ring', 'Little']) {
            for (const st of ['1', '2', '3']) {
              const fe = this.rig[`J_Bip_${sfx}_${fn}${st}`];
              if (fe) {
                this._eul.set(0, 0, sfx === 'R' ? -curl : curl);
                this._dq.setFromEuler(this._eul);
                fe.bone.quaternion.copy(fe.restLocalQuat).multiply(this._dq);
              }
            }
          }
        }

        this.modelClone = cloned;
        this.npcRoot.add(cloned);
      })
      .catch(() => {});
  }

  private solveArmIkWorld(
    sfx: 'L' | 'R',
    wristWorld: THREE.Vector3,
    fingerDirWorld: THREE.Vector3,
    palmNormalWorld: THREE.Vector3,
    bendHintWorld: THREE.Vector3,
    slerpAlpha: number
  ): void {
    const up = this.rig[`J_Bip_${sfx}_UpperArm`];
    const lo = this.rig[`J_Bip_${sfx}_LowerArm`];
    const ha = this.rig[`J_Bip_${sfx}_Hand`];
    if (
      !up ||
      !lo ||
      !ha ||
      !up.restDirChar ||
      !lo.restDirChar ||
      !ha.restDirChar ||
      !ha.restPalmChar
    ) {
      return;
    }

    this.npcRoot.getWorldQuaternion(this._rootQuat);
    this._rootQuatInv.copy(this._rootQuat).invert();

    this._wristChar.copy(wristWorld);
    this.npcRoot.worldToLocal(this._wristChar);

    this._fingChar.copy(fingerDirWorld).applyQuaternion(this._rootQuatInv).normalize();
    this._palmChar.copy(palmNormalWorld).applyQuaternion(this._rootQuatInv).normalize();
    this._bendChar.copy(bendHintWorld).applyQuaternion(this._rootQuatInv).normalize();

    up.bone.updateWorldMatrix(true, false);
    up.bone.getWorldPosition(this._shWorld);
    this._shChar.copy(this._shWorld);
    this.npcRoot.worldToLocal(this._shChar);

    const L1 = up.boneLen ?? 0.23;
    const L2 = lo.boneLen ?? 0.21;
    this._toW.subVectors(this._wristChar, this._shChar);
    const rawD = this._toW.length();
    const minD = Math.max(0.07, Math.abs(L1 - L2) + 0.015);
    const maxD = (L1 + L2) * 0.992;
    const D = THREE.MathUtils.clamp(rawD, minD, maxD);
    if (rawD > 1e-5) this._toW.divideScalar(rawD);
    else this._toW.set(0, -0.5, 0.866);

    this._wClamped.copy(this._shChar).addScaledVector(this._toW, D);

    this._bend.copy(this._bendChar).addScaledVector(this._toW, -this._bendChar.dot(this._toW));
    if (this._bend.lengthSq() < 1e-5) this._bend.set(0, 1, 0);
    this._bend.normalize();

    const cosA = THREE.MathUtils.clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    this._uDir.copy(this._toW).multiplyScalar(cosA).addScaledVector(this._bend, sinA).normalize();

    // UpperArm
    this._qUpper.setFromUnitVectors(up.restDirChar, this._uDir);
    this.getParentCharQuat(up.bone, this._qParentChar);
    this._qTargetLocal
      .copy(this._qParentChar)
      .invert()
      .multiply(this._qUpper)
      .multiply(up.parentCharQuat)
      .multiply(up.restLocalQuat);
    up.bone.quaternion.slerp(this._qTargetLocal, slerpAlpha);
    up.bone.updateMatrixWorld(true);

    // LowerArm
    lo.bone.getWorldPosition(this._elWorld);
    this._elChar.copy(this._elWorld);
    this.npcRoot.worldToLocal(this._elChar);
    this._lDir.subVectors(this._wClamped, this._elChar);
    if (this._lDir.lengthSq() > 1e-6) this._lDir.normalize();
    else this._lDir.copy(this._uDir);

    this._qLower.setFromUnitVectors(lo.restDirChar, this._lDir);
    this._fDir.copy(this._fingChar);
    this._pDir.copy(this._palmChar).addScaledVector(this._fDir, -this._palmChar.dot(this._fDir));
    if (this._pDir.lengthSq() < 1e-5) this._pDir.set(0, -1, 0);
    this._pDir.normalize();

    this._curPalm.copy(ha.restPalmChar).applyQuaternion(this._qLower);
    this._curPalm.addScaledVector(this._lDir, -this._curPalm.dot(this._lDir));
    const pProj = this._pDir.clone().addScaledVector(this._lDir, -this._pDir.dot(this._lDir));
    if (this._curPalm.lengthSq() > 1e-5 && pProj.lengthSq() > 1e-5) {
      this._curPalm.normalize();
      pProj.normalize();
      this._qTwist.setFromUnitVectors(this._curPalm, pProj);
      this._qPartial.identity().slerp(this._qTwist, 0.70);
      this._qLower.premultiply(this._qPartial);
    }

    this.getParentCharQuat(lo.bone, this._qParentChar);
    this._qTargetLocal
      .copy(this._qParentChar)
      .invert()
      .multiply(this._qLower)
      .multiply(lo.parentCharQuat)
      .multiply(lo.restLocalQuat);
    lo.bone.quaternion.slerp(this._qTargetLocal, slerpAlpha);
    lo.bone.updateMatrixWorld(true);

    // Hand
    this._qHand.setFromUnitVectors(ha.restDirChar, this._fDir);
    this._curPalm.copy(ha.restPalmChar).applyQuaternion(this._qHand);
    this._curPalm.addScaledVector(this._fDir, -this._curPalm.dot(this._fDir));
    if (this._curPalm.lengthSq() > 1e-5) {
      this._curPalm.normalize();
      this._qTwist.setFromUnitVectors(this._curPalm, this._pDir);
      this._qHand.premultiply(this._qTwist);
    }

    this.getParentCharQuat(ha.bone, this._qParentChar);
    this._qTargetLocal
      .copy(this._qParentChar)
      .invert()
      .multiply(this._qHand)
      .multiply(ha.parentCharQuat)
      .multiply(ha.restLocalQuat);
    ha.bone.quaternion.slerp(this._qTargetLocal, slerpAlpha);
    ha.bone.updateMatrixWorld(true);
  }

  private getParentCharQuat(bone: THREE.Bone, out: THREE.Quaternion): void {
    if (bone.parent) {
      bone.parent.getWorldQuaternion(this._qParentW);
      out.copy(this._rootQuatInv).multiply(this._qParentW);
    } else {
      out.identity();
    }
  }

  private updateHandFingerCurl(targetCurlL: number, targetCurlR: number, alpha: number): void {
    this.curFingerCurlL = THREE.MathUtils.lerp(this.curFingerCurlL, targetCurlL, alpha);
    this.curFingerCurlR = THREE.MathUtils.lerp(this.curFingerCurlR, targetCurlR, alpha);
    for (const sfx of ['L', 'R'] as const) {
      const curl = sfx === 'R' ? this.curFingerCurlR : this.curFingerCurlL;
      for (const fn of ['Index', 'Middle', 'Ring', 'Little']) {
        for (const st of ['1', '2', '3']) {
          const fe = this.rig[`J_Bip_${sfx}_${fn}${st}`];
          if (fe) {
            this._eul.set(0, 0, sfx === 'R' ? -curl : curl);
            this._dq.setFromEuler(this._eul);
            fe.bone.quaternion.copy(fe.restLocalQuat).multiply(this._dq);
          }
        }
      }
    }
  }

  private setBoneCharRot(
    name: string,
    pitchX: number,
    yawY: number,
    rollZ: number,
    alpha: number
  ): void {
    const entry = this.rig[name];
    if (!entry) return;
    this._eul.set(pitchX, yawY, rollZ, 'YXZ');
    this._dq.setFromEuler(this._eul);
    this._oq
      .copy(entry.parentCharQuatInv)
      .multiply(this._dq)
      .multiply(entry.parentCharQuat)
      .multiply(entry.restLocalQuat);
    entry.bone.quaternion.slerp(this._oq, alpha);
  }

  dispose(): void {
    this.disposed = true;
    this.parentScene.remove(this.npcRoot);
    this.parentScene.remove(this.npcCuePivot);
    this.parentScene.remove(this.npcChalkCube);
    this.npcChalkCube.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry?.dispose();
        (m.material as THREE.Material)?.dispose();
      }
    });
    this.shadowMesh.geometry.dispose();
    (this.shadowMesh.material as THREE.Material).dispose();
    this.shadowTex.dispose();
    for (const m of this.clonedMats) m.dispose();
  }
}
