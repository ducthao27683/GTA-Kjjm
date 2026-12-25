import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  configureRefinedBodySkinMaterial,
  configureRefinedFaceMaterial,
  configureRefinedHairMaterial,
  createBlackLotusTopTexture,
  createRefinedExpressionTexture,
  sculptStudioFaceGeometry,
  sculptStudioHairGeometry,
  type FaceBlendShaderUniforms
} from '../../scene/characterRefinement';
import { fetchDecodedImageWithRetry, preloadSafeGLTF } from '../../scene/safeTextureLoader';
import {
  BILLIARDS_PLAYER_POSTURE_DICTIONARY,
  evaluatePlayerShotPosture,
  type EvaluatedShotGeometry,
  type FingerPhalangeAngles,
  type HandFingerPoseSpec
} from './playerPostureDictionary';
import { BALL_REST_Y, WPA_SPECS } from './types';

const KJJM_GLB_URL = '/models/characters/kjjm/character-studio.glb?v=10';
const KJJM_FALLBACK_URL = '/models/characters/kjjm/character.glb';
const NEUTRAL_EXPR_URL = '/textures/expressions/neutral.png';

interface RigBoneEntry {
  bone: THREE.Bone;
  restLocalQuat: THREE.Quaternion;
  restLocalPos: THREE.Vector3;
  parentCharQuat: THREE.Quaternion;
  parentCharQuatInv: THREE.Quaternion;
  boneLen?: number;
  restDirChar?: THREE.Vector3;
  restPalmChar?: THREE.Vector3;
  curEuler: THREE.Vector3;
}

export interface CharacterShotSyncInput {
  dt: number;
  timeSec: number;
  cueBallX: number;
  cueBallY: number;
  cueBallZ: number;
  aimAngle: number;
  spinX: number;
  spinY: number;
  requestedElevationDeg: number;
  /** Current backward pull distance (m) + negative forward follow-through right at strike! */
  cueTipBackOffsetM: number;
  isPostShotChalking: boolean;
  /** World XZ point that protagonist's head & eyes track while watching the rolling balls */
  lookTargetX: number;
  lookTargetZ: number;
  /** Reference to the protagonist's live 3D cue pivot in BilliardsEngine */
  cuePivot: THREE.Group;
  cueTiltGroup: THREE.Group;
  cueMeshHolder: THREE.Group;
}

export interface CharacterWalkSyncInput {
  dt: number;
  timeSec: number;
  x: number;
  z: number;
  rotY: number;
  walkSpeed: number;
  lookTargetX: number;
  lookTargetZ: number;
  cuePivot: THREE.Group;
  cueTiltGroup: THREE.Group;
  cueMeshHolder: THREE.Group;
  /** If true, protagonist carries her 3D cue stick naturally in her right hand while walking/watching */
  carryCueStick: boolean;
}

function createPorcelainFallbackTex(): THREE.DataTexture {
  const data = new Uint8Array([
    241, 204, 188, 255,
    241, 204, 188, 255,
    241, 204, 188, 255,
    241, 204, 188, 255
  ]);
  const tex = new THREE.DataTexture(data, 2, 2, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRadialContactShadowMesh(radius = 0.34): {
  mesh: THREE.Mesh;
  tex: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(0, 0, 0, 0.54)');
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0.24)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.008;
  return { mesh, tex };
}

/** Builds a detailed 24mm Pro Black-Gold-Blue Billiard Chalk Cube matching reference photo (`media_1798103212496_0012bc7b.jpg`) */
function createBilliardChalkCube3D(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'billiard-pro-chalk-cube';

  // Sleek matte black tournament wrapper collar (24mm x 21mm x 24mm)
  const wrapper = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.021, 0.024),
    new THREE.MeshStandardMaterial({
      color: '#14161b',
      roughness: 0.42,
      metalness: 0.16
    })
  );
  // Crisp gold brand band accent (like Taom / Master pro label in reference photo!)
  const goldBand = new THREE.Mesh(
    new THREE.BoxGeometry(0.0246, 0.0045, 0.0246),
    new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.28,
      metalness: 0.78
    })
  );
  goldBand.position.y = -0.002;

  // Exposed rich royal-blue mineral chalk block top (+Y face rubs against the cue tip!)
  const mineralBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.0226, 0.023, 0.0226),
    new THREE.MeshStandardMaterial({
      color: '#0369a1',
      roughness: 0.92,
      metalness: 0.0
    })
  );
  mineralBlock.position.y = 0.0015;

  // Darker concave chalked dimple center on the +Y rubbing face
  const dimple = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0078, 0.0055, 0.002, 16),
    new THREE.MeshStandardMaterial({
      color: '#075985',
      roughness: 0.96
    })
  );
  dimple.position.y = 0.0125;

  g.add(wrapper, goldBand, mineralBlock, dimple);
  return g;
}

const RELAXED_LEFT_FINGERS: HandFingerPoseSpec = {
  thumb: { p1: [0.18, 0.16, -0.14], p2: [0.14, 0, -0.08], p3: [0.08, 0, 0] },
  index: { p1: [0.22, 0, 0], p2: [0.26, 0, 0], p3: [0.14, 0, 0] },
  middle: { p1: [0.26, 0, 0], p2: [0.30, 0, 0], p3: [0.16, 0, 0] },
  ring: { p1: [0.30, 0, 0], p2: [0.34, 0, 0], p3: [0.18, 0, 0] },
  pinky: { p1: [0.32, 0, 0], p2: [0.36, 0, 0], p3: [0.20, 0, 0] }
};

export class BilliardsCharacterRig3D {
  private parentScene: THREE.Scene;
  private charRoot = new THREE.Group();
  private modelClone: THREE.Object3D | null = null;
  private faceMesh: THREE.Mesh | null = null;
  private rig: Record<string, RigBoneEntry> = {};
  private chalkCube: THREE.Group;
  private contactShadowMesh: THREE.Mesh;
  private contactShadowTex: THREE.CanvasTexture;
  private disposed = false;
  private visibleEnabled = true;

  // Disposable GPU clones
  private fallbackTex: THREE.DataTexture;
  private refinedNeutralTex: THREE.Texture | null = null;
  private lotusTopTex: THREE.CanvasTexture | null = null;
  private clonedGeoms: THREE.BufferGeometry[] = [];
  private clonedMats: THREE.Material[] = [];

  // Locomotion & smooth transition state
  private walkPhase = 0;
  private smoothWalkBlend = 0;
  private blinkTimer = 1.8;
  private blinkProg = -1;
  private initializedPos = false;

  // Scratch math temporaries (zero GC per frame)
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

  constructor(scene: THREE.Scene, _characterName: string, maxAnisotropy = 4) {
    this.parentScene = scene;
    this.charRoot.name = 'billiards-arena-player-character-root';
    this.parentScene.add(this.charRoot);

    const sh = createRadialContactShadowMesh(0.36);
    this.contactShadowMesh = sh.mesh;
    this.contactShadowTex = sh.tex;
    this.charRoot.add(this.contactShadowMesh);

    this.chalkCube = createBilliardChalkCube3D();
    this.chalkCube.visible = false;
    this.parentScene.add(this.chalkCube);

    this.fallbackTex = createPorcelainFallbackTex();
    this.loadCharacterModel(maxAnisotropy);
  }

  setVisible(vis: boolean): void {
    this.visibleEnabled = vis;
    this.charRoot.visible = vis;
    if (!vis) {
      this.chalkCube.visible = false;
    }
  }

  getTransform(): { x: number; z: number; rotY: number } {
    return {
      x: this.charRoot.position.x,
      z: this.charRoot.position.z,
      rotY: this.charRoot.rotation.y
    };
  }

  setTransformImmediate(x: number, z: number, rotY: number): void {
    this.charRoot.position.set(x, 0, z);
    this.charRoot.rotation.set(0, rotY, 0);
    this.initializedPos = true;
  }

  private loadCharacterModel(maxAniso: number): void {
    const primaryUrl = KJJM_GLB_URL;
    const fallbackUrl = KJJM_FALLBACK_URL;

    const faceUniformsRef: { current: FaceBlendShaderUniforms } = {
      current: {
        uTexNext: { value: this.fallbackTex },
        uTexCurrent: { value: this.fallbackTex },
        uTexNeutral: { value: this.fallbackTex },
        uMix: { value: 0 },
        uBlinkL: { value: 0 },
        uBlinkR: { value: 0 },
        uMouthOpen: { value: 0 },
        uSmile: { value: 0.05 },
        uGaze: { value: new THREE.Vector2(0, 0) }
      }
    };

    fetchDecodedImageWithRetry(NEUTRAL_EXPR_URL, 2)
      .then((decoded) => {
        if (this.disposed) return;
        const c = document.createElement('canvas');
        c.width = decoded.width || 512;
        c.height = decoded.height || 512;
        const ctx = c.getContext('2d');
        if (ctx) ctx.drawImage(decoded as CanvasImageSource, 0, 0, c.width, c.height);
        if ('close' in decoded && typeof decoded.close === 'function') decoded.close();
        const raw = new THREE.CanvasTexture(c);
        raw.flipY = false;
        raw.colorSpace = THREE.SRGBColorSpace;
        const ref = createRefinedExpressionTexture(raw, 'neutral', maxAniso);
        if (ref !== raw) raw.dispose();
        this.refinedNeutralTex = ref;
        faceUniformsRef.current.uTexCurrent.value = ref;
        faceUniformsRef.current.uTexNeutral.value = ref;
        faceUniformsRef.current.uTexNext.value = ref;
      })
      .catch(() => {});

    preloadSafeGLTF(primaryUrl, fallbackUrl)
      .then((gltf) => {
        if (this.disposed || !gltf?.scene) return;
        const cloned = SkeletonUtils.clone(gltf.scene);
        cloned.position.set(0, 0, 0);
        cloned.rotation.set(0, 0, 0);
        cloned.scale.set(1, 1, 1);
        cloned.updateMatrixWorld(true);

        const sceneQuatInv = new THREE.Quaternion();
        cloned.getWorldQuaternion(sceneQuatInv).invert();

        this.lotusTopTex = createBlackLotusTopTexture(maxAniso);
        const isPreBaked = true;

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
              parentCharQuatInv: pWorldQ.clone().invert(),
              curEuler: new THREE.Vector3()
            };
          }

          if ((node as THREE.Mesh).isMesh) {
            const mesh = node as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;

            if (mesh.geometry) {
              mesh.geometry = mesh.geometry.clone();
              this.clonedGeoms.push(mesh.geometry);
            }
            if (Array.isArray(mesh.material)) {
              mesh.material = mesh.material.map((m) => {
                const cm = m.clone();
                this.clonedMats.push(cm);
                return cm;
              });
            } else if (mesh.material) {
              const cm = mesh.material.clone();
              this.clonedMats.push(cm);
              mesh.material = cm;
            }

            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            if (true) {
              const isFineHair =
                mesh.name.includes('Fine strands') ||
                mesh.name.includes('Fine_strands') ||
                mesh.name === 'Mesh_Hair_Strands' ||
                mats.some((m) =>
                  (m as THREE.MeshStandardMaterial)?.name?.startsWith('Hair strands')
                );
              if (isFineHair) {
                mesh.visible = false;
              }

              for (const m of mats) {
                const mat = m as THREE.MeshStandardMaterial;
                if (!mat) continue;
                if (mat.map) mat.map.anisotropy = maxAniso;
                if (mat.name === 'Mat_Hair_Studio') {
                  if (!isPreBaked) sculptStudioHairGeometry(mesh);
                  configureRefinedHairMaterial(mat, maxAniso);
                } else if (mesh.name === 'Mesh_Top_Default' && this.lotusTopTex) {
                  mat.map = this.lotusTopTex;
                  mat.color.set('#ffffff');
                  mat.roughness = 0.88;
                  mat.metalness = 0.0;
                  mat.needsUpdate = true;
                } else if (mesh.name === 'Mesh_Top_Default_Collar') {
                  mat.map = null;
                  mat.color.set('#14151a');
                  mat.roughness = 0.88;
                  mat.needsUpdate = true;
                } else if (mat.name === 'Mat_Body_Kjjm') {
                  mat.userData.__aeonBodySkinRefined = false;
                  configureRefinedBodySkinMaterial(mat, mesh, faceUniformsRef);
                } else if (mat.name === 'Mat_Face_Studio') {
                  if (!isPreBaked) sculptStudioFaceGeometry(mesh);
                  configureRefinedFaceMaterial(mat, mesh, faceUniformsRef, maxAniso);
                  this.faceMesh = mesh;
                } else if (
                  mesh.name === 'Mesh_WatchStrap' ||
                  /watch.*strap/i.test(mat.name || '')
                ) {
                  mat.color.set('#e8451c');
                  mat.metalness = 0.08;
                  mat.roughness = 0.42;
                }
              }
            }
          }
        });

        // Measure exact arm segment lengths & palm normals in rest character space
        const p0 = new THREE.Vector3();
        const p1 = new THREE.Vector3();
        const pairs: Array<[string, string]> = [
          ['upperarm_l', 'lowerarm_l'],
          ['lowerarm_l', 'hand_l'],
          ['hand_l', 'middle_01_l'],
          ['upperarm_r', 'lowerarm_r'],
          ['lowerarm_r', 'hand_r'],
          ['hand_r', 'middle_01_r']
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
        for (const sfx of ['l', 'r'] as const) {
          const he = this.rig[`hand_${sfx}`];
          const ie = this.rig[`index_01_${sfx}`];
          const me = this.rig[`middle_01_${sfx}`];
          const pe = this.rig[`pinky_01_${sfx}`];
          const te = this.rig[`thumb_02_${sfx}`];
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
            const sideSign = sfx === 'l' ? 1 : -1;
            const restPalm = new THREE.Vector3(-sideSign * 0.9084, -0.4165, -0.037);
            restPalm.addScaledVector(he.restDirChar, -restPalm.dot(he.restDirChar)).normalize();
            he.restPalmChar = restPalm;
          }
        }

        this.modelClone = cloned;
        this.charRoot.add(cloned);
      })
      .catch(() => {});
  }

  /**
   * Animates the protagonist walking around the Billiards table or standing watching the NPC shoot,
   * naturally holding her 3D cue stick at her right side without clipping the floor or table.
   */
  updateWalkingMode(input: CharacterWalkSyncInput): void {
    const { dt, timeSec, x, z, rotY, walkSpeed } = input;
    this.chalkCube.visible = false;

    const posAlpha = this.initializedPos ? Math.min(1, dt * 16) : 1;
    this.initializedPos = true;
    this.charRoot.position.x = THREE.MathUtils.lerp(this.charRoot.position.x, x, posAlpha);
    this.charRoot.position.y = 0;
    this.charRoot.position.z = THREE.MathUtils.lerp(this.charRoot.position.z, z, posAlpha);

    let yawDiff = rotY - this.charRoot.rotation.y;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.charRoot.rotation.y += yawDiff * Math.min(1, dt * 12);
    this.charRoot.updateMatrixWorld(true);

    const targetWalk = walkSpeed > 0.05 ? Math.min(1, walkSpeed / 1.55) : 0;
    this.smoothWalkBlend = THREE.MathUtils.damp(this.smoothWalkBlend, targetWalk, 10, dt);
    if (this.smoothWalkBlend > 0.02) {
      this.walkPhase += dt * (4.8 + walkSpeed * 3.1);
    }

    const w = this.smoothWalkBlend;
    const stride = Math.sin(this.walkPhase) * w;
    const breath = Math.sin(timeSec * 2.1) * 0.012;

    if (this.modelClone) {
      const boneAlpha = Math.min(1, dt * 14);
      const pelvisEntry = this.rig['pelvis'];
      if (pelvisEntry) {
        const bob = Math.abs(Math.sin(this.walkPhase)) * 0.022 * w;
        pelvisEntry.bone.position.y = THREE.MathUtils.lerp(
          pelvisEntry.bone.position.y,
          pelvisEntry.restLocalPos.y + bob,
          boneAlpha
        );
      }

      this.setBoneCharRot('pelvis', 0.02 * w, stride * 0.06, stride * 0.025, boneAlpha);
      this.setBoneCharRot('spine_01', 0.02 + breath, -stride * 0.05, 0, boneAlpha);
      this.setBoneCharRot('spine_02', 0.01 + breath * 0.5, -stride * 0.04, 0, boneAlpha);
      this.setBoneCharRot('spine_03', 0, 0, 0, boneAlpha);

      // Gentle forward-cone head look toward white cue ball / table action (clamped strictly to +-26 deg!)
      const dxL = input.lookTargetX - this.charRoot.position.x;
      const dzL = input.lookTargetZ - this.charRoot.position.z;
      const fwdX = Math.sin(this.charRoot.rotation.y);
      const fwdZ = Math.cos(this.charRoot.rotation.y);
      const dLen = Math.hypot(dxL, dzL);
      let headYaw = 0;
      if (dLen > 0.2) {
        const dotFwd = (dxL / dLen) * fwdX + (dzL / dLen) * fwdZ;
        if (dotFwd > 0.35) {
          let ang = Math.atan2(dxL, dzL) - this.charRoot.rotation.y;
          while (ang > Math.PI) ang -= Math.PI * 2;
          while (ang < -Math.PI) ang += Math.PI * 2;
          headYaw = THREE.MathUtils.clamp(ang * 0.48, -0.45, 0.45);
        }
      }

      this.setBoneCharRot('neck_01', 0.04 * (1 - w * 0.4), headYaw * 0.35, 0, boneAlpha);
      this.setBoneCharRot('head', 0.07 * (1 - w * 0.5), headYaw * 0.65, 0.012 * (1 - w), boneAlpha);
      this.setBoneCharRot('clavicle_l', 0, 0, 0, boneAlpha);
      this.setBoneCharRot('clavicle_r', 0, 0, 0, boneAlpha);

      // Smooth human walking leg stride (swings forward on -X in char space, knee bends on +X!)
      const lHip = -stride * 0.46 - 0.03 * (1 - w);
      const rHip = stride * 0.46 + 0.02 * (1 - w);
      const lKnee = Math.max(0, stride) * 0.68 + 0.05;
      const rKnee = Math.max(0, -stride) * 0.68 + 0.04;

      this.setBoneCharRot('thigh_l', lHip, 0.05, 0.03, boneAlpha);
      this.setBoneCharRot('calf_l', lKnee, 0, 0, boneAlpha);
      this.setBoneCharRot('thigh_r', rHip, -0.05, -0.03, boneAlpha);
      this.setBoneCharRot('calf_r', rKnee, 0, 0, boneAlpha);

      this.charRoot.updateMatrixWorld(true);

      const chalkPosture = BILLIARDS_PLAYER_POSTURE_DICTIONARY.post_shot_chalking;
      const rightX = -fwdZ;
      const rightZ = fwdX;

      // Occasional chalking window: ONLY ~2.6s out of every 18.0s while standing completely still!
      const idleCycleT = timeSec % 18.0;
      const isOccasionalChalkWindow = w < 0.14 && idleCycleT >= 13.0 && idleCycleT < 15.6;

      if (!input.carryCueStick) {
        this.chalkCube.visible = false;
        input.cuePivot.visible = false;
      } else if (isOccasionalChalkWindow) {
        // Brief (~2.6s) cue-tip chalking with cue held well forward in front of torso & tip pointing UPWARD!
        this.solveDiagonalStandingChalkingIK(
          input.cuePivot,
          input.cueTiltGroup,
          input.cueMeshHolder,
          timeSec,
          dt
        );
        this.applyFingerSpec('l', chalkPosture.leftHandFingers, Math.min(1, dt * 14));
        this.applyFingerSpec('r', chalkPosture.rightHandFingers, Math.min(1, dt * 14));
        this.updateFacialExpressions(dt, timeSec, chalkPosture.browFocus, chalkPosture.smile);
      } else {
        // Natural multi-pose upright cue carrying (Cue Tip ALWAYS pointing UPWARD, >= 24cm outside right flank, zero clipping!)
        this.chalkCube.visible = false;

        // Alternate smoothly between Pose A (Classic Upright Side Carry) & Pose B (Poised Front-Right Observation Rest)
        const poseBWeight =
          w < 0.18 && idleCycleT >= 5.8 && idleCycleT < 12.2
            ? Math.min(1, Math.min(idleCycleT - 5.8, 12.2 - idleCycleT) * 1.4)
            : 0;

        // Outward normal away from table center (0,0) so the lower cue butt never leans into the table apron!
        const pLen = Math.hypot(this.charRoot.position.x, this.charRoot.position.z) || 1;
        const outTableX = this.charRoot.position.x / pLen;
        const outTableZ = this.charRoot.position.z / pLen;

        const rBob = stride * 0.025;
        const latOff = THREE.MathUtils.lerp(0.225, 0.205, poseBWeight);
        const fwdOff = THREE.MathUtils.lerp(0.135 + rBob, 0.20, poseBWeight);
        const gripY = THREE.MathUtils.lerp(0.94, 0.97, poseBWeight) + Math.abs(stride) * 0.014;

        const gripX = this.charRoot.position.x + rightX * latOff + fwdX * fwdOff;
        const gripZ = this.charRoot.position.z + rightZ * latOff + fwdZ * fwdOff;

        // Shaft axis from Front Tip -> Rear Butt: strongly downward (-Y ≈ -0.985) so Front Maple Shaft & Tip ALWAYS point UPWARD!
        const uButt = new THREE.Vector3(
          -fwdX * 0.13 + rightX * 0.04 + outTableX * 0.05,
          -0.986,
          -fwdZ * 0.13 + rightZ * 0.04 + outTableZ * 0.05
        ).normalize();

        // Right Hand grips squarely on the Rear Black Butt Wrap (`gripDistFromTip = 1.16m`, u = 0.79 of 1.473m cue!):
        // -> Rear bumper hangs safely at Y ≈ 0.63m; Silver Joint + Pale Maple Front Shaft + Blue Tip rise cleanly UPWARD!
        const gripDistFromTip = 1.16;
        const tipX = gripX - uButt.x * gripDistFromTip;
        const tipY = gripY - uButt.y * gripDistFromTip;
        const tipZ = gripZ - uButt.z * gripDistFromTip;

        if (this.visibleEnabled) {
          input.cuePivot.visible = true;
          input.cuePivot.position.set(tipX, tipY, tipZ);
          input.cueTiltGroup.rotation.set(0, 0, 0);
          input.cueMeshHolder.position.set(0, 0, 0);
          input.cuePivot.quaternion.setFromUnitVectors(new THREE.Vector3(-1, 0, 0), uButt);
        }

        // Right Hand grips the upright cue shaft cleanly outside right waist/hip
        this._rWristWorld.set(
          gripX + rightX * 0.020 - fwdX * 0.018,
          gripY,
          gripZ + rightZ * 0.020 - fwdZ * 0.018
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
          'right',
          this._rWristWorld,
          this._rFingWorld,
          this._rPalmWorld,
          this._rBendWorld,
          Math.min(1, dt * 15)
        );

        // Left Arm: natural stride swing while walking, or relaxed hip/waist rest in Pose A/B
        const lSwing = -stride * 0.16;
        const lLat = THREE.MathUtils.lerp(-0.21, -0.14, poseBWeight);
        const lFwd = THREE.MathUtils.lerp(0.05 + lSwing, 0.19, poseBWeight);
        const lY = THREE.MathUtils.lerp(0.80 + Math.abs(lSwing) * 0.06, 0.86, poseBWeight);

        this._lWristWorld.set(
          this.charRoot.position.x + rightX * lLat + fwdX * lFwd,
          lY,
          this.charRoot.position.z + rightZ * lLat + fwdZ * lFwd
        );
        this._lFingWorld
          .set(
            fwdX * THREE.MathUtils.lerp(0.20, 0.72, poseBWeight) + rightX * (0.28 * poseBWeight),
            THREE.MathUtils.lerp(-0.96, -0.58, poseBWeight),
            fwdZ * THREE.MathUtils.lerp(0.20, 0.72, poseBWeight) + rightZ * (0.28 * poseBWeight)
          )
          .normalize();
        this._lPalmWorld.set(rightX * 0.92, -0.15, rightZ * 0.92).normalize();
        this._lBendWorld
          .set(-rightX * 0.52 - fwdX * 0.68, -0.35, -rightZ * 0.52 - fwdZ * 0.68)
          .normalize();
        this.solveArmIkWorld(
          'left',
          this._lWristWorld,
          this._lFingWorld,
          this._lPalmWorld,
          this._lBendWorld,
          Math.min(1, dt * 14)
        );

        this.applyFingerSpec('l', RELAXED_LEFT_FINGERS, Math.min(1, dt * 14));
        this.applyFingerSpec(
          'r',
          BILLIARDS_PLAYER_POSTURE_DICTIONARY.standard_pro_bridge.rightHandFingers,
          Math.min(1, dt * 14)
        );
        this.updateFacialExpressions(dt, timeSec, 0.08, 0.16);
      }
    }
  }

  /**
   * Updates the character's full-body cueing posture from `BILLIARDS_PLAYER_POSTURE_DICTIONARY`,
   * solves 2-bone arm IK + 30 finger phalanges, and animates the forward cue strike OR
   * post-shot upright chalk rubbing!
   */
  updateCueStance(input: CharacterShotSyncInput): EvaluatedShotGeometry {
    const evalGeo = evaluatePlayerShotPosture(
      input.cueBallX,
      input.cueBallZ,
      input.aimAngle,
      input.requestedElevationDeg,
      input.isPostShotChalking
    );

    const { dt, timeSec } = input;
    const posture = evalGeo.posture;
    this.smoothWalkBlend = THREE.MathUtils.damp(this.smoothWalkBlend, 0, 12, dt);

    const aimDx = Math.cos(input.aimAngle);
    const aimDz = Math.sin(input.aimAngle);
    const rightDx = -aimDz;
    const rightDz = aimDx;

    // 1. Place Character Root cleanly OUTSIDE the outer table apron at ~1.18m..1.34m behind the cue ball
    //    so her Right Hand ALWAYS grips the Rear Black Butt (`phần chuôi phía sau`, ~1.14m..1.28m from tip)
    //    while her Left Bridge Hand supports the Pale Maple Front Shaft (`phần đầu ngọn`), shifted -26.5cm LEFT of cue!
    const rawApronBack = evalGeo.distToOuterApronM + posture.apronSetbackM;
    const standBackDist = input.isPostShotChalking
      ? Math.min(1.42, Math.max(0.92, evalGeo.distToOuterApronM + 0.36))
      : rawApronBack <= 1.38
        ? Math.max(1.18, rawApronBack)
        : 1.24;

    const lateralBodyShift = input.isPostShotChalking ? -0.18 : -0.265;
    let rootX = input.cueBallX - aimDx * standBackDist + rightDx * lateralBodyShift;
    let rootZ = input.cueBallZ - aimDz * standBackDist + rightDz * lateralBodyShift;

    const minOutX = WPA_SPECS.outerApronHalfX + 0.28;
    const minOutZ = WPA_SPECS.outerApronHalfZ + 0.28;
    if (Math.abs(rootX) < minOutX && Math.abs(rootZ) < minOutZ) {
      const penX = minOutX - Math.abs(rootX);
      const penZ = minOutZ - Math.abs(rootZ);
      if (penX < penZ) {
        rootX = (rootX >= 0 ? 1 : -1) * minOutX;
      } else {
        rootZ = (rootZ >= 0 ? 1 : -1) * minOutZ;
      }
    }

    const bodyPosAlpha = this.initializedPos ? Math.min(1, dt * 12) : 1;
    this.initializedPos = true;
    this.charRoot.position.x = THREE.MathUtils.lerp(this.charRoot.position.x, rootX, bodyPosAlpha);
    this.charRoot.position.y = 0;
    this.charRoot.position.z = THREE.MathUtils.lerp(this.charRoot.position.z, rootZ, bodyPosAlpha);

    let faceDirX = aimDx;
    let faceDirZ = aimDz;
    if (input.isPostShotChalking) {
      const toBallX = input.lookTargetX - this.charRoot.position.x;
      const toBallZ = input.lookTargetZ - this.charRoot.position.z;
      const len = Math.hypot(toBallX, toBallZ);
      if (len > 0.05) {
        faceDirX = toBallX / len;
        faceDirZ = toBallZ / len;
      }
    }
    const targetYaw = Math.atan2(faceDirX, faceDirZ);
    let yawDiff = targetYaw - this.charRoot.rotation.y;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.charRoot.rotation.y += yawDiff * bodyPosAlpha;
    this.charRoot.updateMatrixWorld(true);

    // 2. Apply Core Torso, Spine, Neck, Head & Leg Posture from Dictionary
    if (this.modelClone) {
      const boneAlpha = Math.min(1, dt * 14);
      const breath = Math.sin(timeSec * 2.0) * 0.008;

      const pelvisEntry = this.rig['pelvis'];
      if (pelvisEntry) {
        pelvisEntry.bone.position.y = THREE.MathUtils.lerp(
          pelvisEntry.bone.position.y,
          pelvisEntry.restLocalPos.y + posture.pelvisOffsetY,
          boneAlpha
        );
      }

      this.setBoneCharRot('pelvis', posture.pelvisPitch, posture.pelvisYaw, 0, boneAlpha);
      this.setBoneCharRot('spine_01', posture.spine1Pitch + breath, -posture.pelvisYaw * 0.25, 0, boneAlpha);
      this.setBoneCharRot('spine_02', posture.spine2Pitch + breath * 0.5, -posture.pelvisYaw * 0.25, 0, boneAlpha);
      this.setBoneCharRot('spine_03', posture.spine3Pitch, -posture.pelvisYaw * 0.20, 0, boneAlpha);

      let extraHeadYaw = 0;
      if (input.isPostShotChalking) {
        const dxB = input.lookTargetX - this.charRoot.position.x;
        const dzB = input.lookTargetZ - this.charRoot.position.z;
        const ballYaw = Math.atan2(dxB, dzB);
        let hd = ballYaw - this.charRoot.rotation.y;
        while (hd > Math.PI) hd -= Math.PI * 2;
        while (hd < -Math.PI) hd += Math.PI * 2;
        extraHeadYaw = THREE.MathUtils.clamp(hd * 0.55, -0.45, 0.45);
      }

      this.setBoneCharRot('neck_01', posture.neckPitch, posture.headYaw * 0.35 + extraHeadYaw * 0.4, 0, boneAlpha);
      this.setBoneCharRot(
        'head',
        posture.headPitch,
        posture.headYaw * 0.65 + extraHeadYaw * 0.6,
        posture.headRoll,
        boneAlpha
      );
      // Keep clavicles relaxed at 0 so the t-shirt collar & shoulder skin never pull apart!
      this.setBoneCharRot('clavicle_l', 0, 0, 0, boneAlpha);
      this.setBoneCharRot('clavicle_r', 0, 0, 0, boneAlpha);

      this.setBoneCharRot('thigh_l', posture.thighL[0], posture.thighL[1], posture.thighL[2], boneAlpha);
      this.setBoneCharRot('calf_l', posture.calfL[0], posture.calfL[1], posture.calfL[2], boneAlpha);
      this.setBoneCharRot('thigh_r', posture.thighR[0], posture.thighR[1], posture.thighR[2], boneAlpha);
      this.setBoneCharRot('calf_r', posture.calfR[0], posture.calfR[1], posture.calfR[2], boneAlpha);

      this.charRoot.updateMatrixWorld(true);

      // 3. Solve Exact Arm IK & 30 Finger Phalanges (Zero Skin/Cue/Table Penetration!)
      if (!input.isPostShotChalking) {
        this.chalkCube.visible = false;
        this.solveShootingBridgeAndStrokeIK(input, evalGeo, dt);
      } else {
        this.solveDiagonalStandingChalkingIK(
          input.cuePivot,
          input.cueTiltGroup,
          input.cueMeshHolder,
          timeSec,
          dt
        );
      }

      this.applyFingerSpec('l', posture.leftHandFingers, Math.min(1, dt * 18));
      this.applyFingerSpec('r', posture.rightHandFingers, Math.min(1, dt * 18));
      this.updateFacialExpressions(dt, timeSec, posture.browFocus, posture.smile);
    }

    return evalGeo;
  }

  private solveShootingBridgeAndStrokeIK(
    input: CharacterShotSyncInput,
    evalGeo: EvaluatedShotGeometry,
    dt: number
  ): void {
    const R = WPA_SPECS.ballRadiusM;
    const posture = evalGeo.posture;
    const elevRad = THREE.MathUtils.degToRad(evalGeo.effectiveElevationDeg);
    const cosE = Math.cos(elevRad);
    const sinE = Math.sin(elevRad);

    const aimDx = Math.cos(input.aimAngle);
    const aimDz = Math.sin(input.aimAngle);
    const rightDx = -aimDz;
    const rightDz = aimDx;

    const uCueX = cosE * aimDx;
    const uCueY = -sinE;
    const uCueZ = cosE * aimDz;

    const contactX = input.cueBallX - aimDx * R + rightDx * (input.spinX * R * 0.68);
    const contactY = BALL_REST_Y + input.spinY * R * 0.68;
    const contactZ = input.cueBallZ - aimDz * R + rightDz * (input.spinX * R * 0.68);

    // Measure live Left & Right Shoulder axial positions along the cue shaft so BOTH hands
    // stay 100% within comfortable anatomical reach (zero shoulder/collar stretching & zero rear-buttock arm flip!)
    let sShL = posture.bridgeDistFromTipM + 0.24;
    const lUp = this.rig['upperarm_l'];
    if (lUp) {
      lUp.bone.updateWorldMatrix(true, false);
      lUp.bone.getWorldPosition(this._shWorld);
      sShL =
        (contactX - this._shWorld.x) * uCueX +
        (contactY - this._shWorld.y) * uCueY +
        (contactZ - this._shWorld.z) * uCueZ;
    }

    let sShR = posture.gripDistFromTipM;
    const rUp = this.rig['upperarm_r'];
    if (rUp) {
      rUp.bone.updateWorldMatrix(true, false);
      rUp.bone.getWorldPosition(this._shWorld);
      sShR =
        (contactX - this._shWorld.x) * uCueX +
        (contactY - this._shWorld.y) * uCueY +
        (contactZ - this._shWorld.z) * uCueZ;
    }

    // A. LEFT BRIDGE HAND (`hand_l`): Supports the Pale Maple Front Shaft (`phần đầu ngọn`, ahead of 0.73m joint!)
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

    const fLx = aimDx * 0.86 + rightDx * 0.50;
    const fLz = aimDz * 0.86 + rightDz * 0.50;
    this._lFingWorld.set(fLx, -0.05, fLz).normalize();
    this._lPalmWorld.set(0, -1, 0);

    const wristY = Math.max(localBridgeSurfY + 0.020, shaftAtBridgeY - 0.016);
    this._lWristWorld.set(
      shaftAtBridgeX - aimDx * 0.046 - rightDx * 0.034,
      wristY,
      shaftAtBridgeZ - aimDz * 0.046 - rightDz * 0.034
    );
    this._lBendWorld
      .set(-rightDx * 0.72 - aimDx * 0.24, -0.36, -rightDz * 0.72 - aimDz * 0.24)
      .normalize();

    this.solveArmIkWorld(
      'left',
      this._lWristWorld,
      this._lFingWorld,
      this._lPalmWorld,
      this._lBendWorld,
      Math.min(1, dt * 22)
    );

    // B. RIGHT GRIP HAND (`hand_r`): Always Grips the Rear Black Butt Wrap (`phần chuôi phía sau`, 1.06m..1.35m from tip!)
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
    this._rFingWorld
      .set(-rightDx * 0.32 + aimDx * 0.14, -0.94, -rightDz * 0.32 + aimDz * 0.14)
      .normalize();
    this._rPalmWorld.set(-rightDx * 0.88, -0.46, -rightDz * 0.88).normalize();
    // Elbow raises UP and slightly right/back so forearm hangs at a clean 90° outside the right hip!
    this._rBendWorld
      .set(rightDx * 0.34 - aimDx * 0.42, 0.96, rightDz * 0.34 - aimDz * 0.42)
      .normalize();

    this.solveArmIkWorld(
      'right',
      this._rWristWorld,
      this._rFingWorld,
      this._rPalmWorld,
      this._rBendWorld,
      Math.min(1, dt * 36)
    );
  }

  /**
   * Exact Standing Cue-Tip Chalking Posture matched 1:1 to reference photo (`media_1798103212496_0012bc7b.jpg`):
   * - Cue tip held in front of LEFT shoulder / upper-left chest; cue shaft runs DIAGONALLY
   *   downward across the front of the shirt toward the outer right thigh/knee (~6.5cm above floor).
   * - RIGHT hand reaches across mid-chest (~95° bent right elbow beside ribs) to grip the maple shaft,
   *   thumb pointing up along the shaft toward the cue tip.
   * - LEFT hand rises in front of the left shoulder (~85° bent left elbow) pinching the black-gold-blue
   *   chalk cube and rhythmically twisting/brushing it onto the leather cue tip!
   */
  private solveDiagonalStandingChalkingIK(
    cuePivot: THREE.Group,
    cueTiltGroup: THREE.Group,
    cueMeshHolder: THREE.Group,
    timeSec: number,
    dt: number
  ): void {
    const fwdX = Math.sin(this.charRoot.rotation.y);
    const fwdZ = Math.cos(this.charRoot.rotation.y);
    // Anatomical RIGHT unit vector: fwd x Y_up = (-fwdZ, 0, +fwdX)
    const rightX = -fwdZ;
    const rightZ = fwdX;

    // Anchor cue tip directly relative to live Left Shoulder height so any character stature fits 1:1!
    let shoulderY = 1.29;
    const lUp = this.rig['upperarm_l'];
    if (lUp) {
      lUp.bone.updateWorldMatrix(true, false);
      lUp.bone.getWorldPosition(this._shWorld);
      shoulderY = THREE.MathUtils.clamp(this._shWorld.y, 1.15, 1.52);
    }

    // Occasional Chalking with Right Hand STILL gripping the Rear Black Butt (`phần chuôi phía sau`, ~0.92m from tip!)
    // out beside the lower-right hip while tilting the Front Tip diagonally up-left in front of the Left Hand!
    const rGripX = this.charRoot.position.x + rightX * 0.32 + fwdX * 0.11;
    const rGripY = Math.max(0.95, shoulderY - 0.32);
    const rGripZ = this.charRoot.position.z + rightZ * 0.32 + fwdZ * 0.11;

    const tipX = this.charRoot.position.x - rightX * 0.34 + fwdX * 0.24;
    const tipY = shoulderY + 0.12;
    const tipZ = this.charRoot.position.z - rightZ * 0.34 + fwdZ * 0.24;

    const uToButt = new THREE.Vector3(
      rGripX - tipX,
      rGripY - tipY,
      rGripZ - tipZ
    ).normalize();

    // Exact grip distance ~0.82m..0.90m lands right on the Rear Butt Grip Wrap (`phần chuôi phía sau`), never near the front tip!
    const gripDist = Math.hypot(rGripX - tipX, rGripY - tipY, rGripZ - tipZ);

    if (this.visibleEnabled) {
      cuePivot.visible = true;
      cuePivot.position.set(tipX, tipY, tipZ);
      cueTiltGroup.rotation.set(0, 0, 0);
      cueMeshHolder.position.set(0, 0, 0);
      cuePivot.quaternion.setFromUnitVectors(new THREE.Vector3(-1, 0, 0), uToButt);
    }

    // 1. RIGHT HAND (`hand_r`): Grips the Rear Butt Wrap out beside right hip (comfortable bent right elbow!)
    const shaftGripX = tipX + uToButt.x * gripDist;
    const shaftGripY = tipY + uToButt.y * gripDist;
    const shaftGripZ = tipZ + uToButt.z * gripDist;

    this._rWristWorld.set(
      shaftGripX + rightX * 0.028 - fwdX * 0.016,
      shaftGripY - 0.014,
      shaftGripZ + rightZ * 0.028 - fwdZ * 0.016
    );
    // Fingers wrap across front of shaft; thumb points up along -uToButt toward cue tip
    this._rFingWorld
      .set(-rightX * 0.60 + fwdX * 0.68, 0.40, -rightZ * 0.60 + fwdZ * 0.68)
      .normalize();
    this._rPalmWorld
      .set(-fwdX * 0.78 - rightX * 0.40, 0.46, -fwdZ * 0.78 - rightZ * 0.40)
      .normalize();
    // Right elbow hangs naturally down beside right ribs (exact photo elbow silhouette!)
    this._rBendWorld
      .set(rightX * 0.46 - fwdX * 0.26, -0.85, rightZ * 0.46 - fwdZ * 0.26)
      .normalize();

    this.solveArmIkWorld(
      'right',
      this._rWristWorld,
      this._rFingWorld,
      this._rPalmWorld,
      this._rBendWorld,
      Math.min(1, dt * 18)
    );

    // 2. LEFT HAND (`hand_l`) + PRO CHALK CUBE: Raised in front of left shoulder, twisting chalk onto cue tip!
    const rubPhase = timeSec * 8.2;
    // Brief natural pause every ~4 strokes so chalking feels human rather than robotic
    const strokeEnv = 0.35 + 0.65 * Math.max(0, Math.sin(timeSec * 1.35 + 0.6));
    const orbitA = Math.cos(rubPhase) * 0.0042 * strokeEnv;
    const orbitB = Math.sin(rubPhase) * 0.0042 * strokeEnv;
    const twistOsc = Math.sin(rubPhase * 0.9) * 0.36 * strokeEnv;

    const chalkX = tipX - uToButt.x * 0.013 + rightX * orbitA;
    const chalkY = tipY - uToButt.y * 0.013 + orbitB;
    const chalkZ = tipZ - uToButt.z * 0.013 + rightZ * orbitA;

    this.chalkCube.visible = this.visibleEnabled;
    this.chalkCube.position.set(chalkX, chalkY, chalkZ);
    // Align chalk +Y concave dimple face directly onto the cue tip (along +uToButt) & twist!
    const qAlign = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), uToButt);
    const qSpin = new THREE.Quaternion().setFromAxisAngle(uToButt, twistOsc * 1.45);
    this.chalkCube.quaternion.copy(qSpin).multiply(qAlign);

    // Left wrist approaches from left & slightly below/front of the chalk cube (exact gloved left hand pose!)
    this._lWristWorld.set(
      chalkX - rightX * 0.040 + fwdX * 0.014,
      chalkY - 0.022,
      chalkZ - rightZ * 0.040 + fwdZ * 0.014
    );
    this._lFingWorld
      .set(
        rightX * 0.44 - fwdX * 0.38,
        0.78 + twistOsc * 0.22,
        rightZ * 0.44 - fwdZ * 0.38
      )
      .normalize();
    this._lPalmWorld
      .set(rightX * 0.60 - fwdX * 0.62, 0.50, rightZ * 0.60 - fwdZ * 0.62)
      .normalize();
    // Left elbow drops naturally downward below left shoulder
    this._lBendWorld
      .set(-rightX * 0.42 - fwdX * 0.24, -0.88, -rightZ * 0.42 - fwdZ * 0.24)
      .normalize();

    this.solveArmIkWorld(
      'left',
      this._lWristWorld,
      this._lFingWorld,
      this._lPalmWorld,
      this._lBendWorld,
      Math.min(1, dt * 20)
    );
  }

  private solveArmIkWorld(
    side: 'left' | 'right',
    wristWorld: THREE.Vector3,
    fingerDirWorld: THREE.Vector3,
    palmNormalWorld: THREE.Vector3,
    bendHintWorld: THREE.Vector3,
    slerpAlpha: number
  ): void {
    const sfx = side === 'left' ? 'l' : 'r';
    const up = this.rig[`upperarm_${sfx}`];
    const lo = this.rig[`lowerarm_${sfx}`];
    const ha = this.rig[`hand_${sfx}`];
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

    this.charRoot.getWorldQuaternion(this._rootQuat);
    this._rootQuatInv.copy(this._rootQuat).invert();

    this._wristChar.copy(wristWorld);
    this.charRoot.worldToLocal(this._wristChar);

    this._fingChar.copy(fingerDirWorld).applyQuaternion(this._rootQuatInv).normalize();
    this._palmChar.copy(palmNormalWorld).applyQuaternion(this._rootQuatInv).normalize();
    this._bendChar.copy(bendHintWorld).applyQuaternion(this._rootQuatInv).normalize();

    up.bone.updateWorldMatrix(true, false);
    up.bone.getWorldPosition(this._shWorld);
    this._shChar.copy(this._shWorld);
    this.charRoot.worldToLocal(this._shChar);

    const L1 = up.boneLen ?? 0.1942;
    const L2 = lo.boneLen ?? 0.1701;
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

    // 1. Upperarm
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

    // 2. Lowerarm + 70% distributed forearm twist
    lo.bone.getWorldPosition(this._elWorld);
    this._elChar.copy(this._elWorld);
    this.charRoot.worldToLocal(this._elChar);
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

    // 3. Hand frame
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

  private applyFingerSpec(sfx: 'l' | 'r', spec: HandFingerPoseSpec, alpha: number): void {
    const map: Array<[string, FingerPhalangeAngles]> = [
      ['thumb', spec.thumb],
      ['index', spec.index],
      ['middle', spec.middle],
      ['ring', spec.ring],
      ['pinky', spec.pinky]
    ];
    for (const [fName, angles] of map) {
      this.setFingerLocal(`${fName}_01_${sfx}`, angles.p1, alpha);
      this.setFingerLocal(`${fName}_02_${sfx}`, angles.p2, alpha);
      this.setFingerLocal(`${fName}_03_${sfx}`, angles.p3, alpha);
    }
  }

  private setFingerLocal(
    boneName: string,
    [lx, ly, lz]: [number, number, number],
    alpha: number
  ): void {
    const entry = this.rig[boneName];
    if (!entry) return;
    entry.curEuler.x = THREE.MathUtils.lerp(entry.curEuler.x, lx, alpha);
    entry.curEuler.y = THREE.MathUtils.lerp(entry.curEuler.y, ly, alpha);
    entry.curEuler.z = THREE.MathUtils.lerp(entry.curEuler.z, lz, alpha);
    this._eul.set(entry.curEuler.x, entry.curEuler.y, entry.curEuler.z, 'XYZ');
    this._dq.setFromEuler(this._eul);
    this._dq.premultiply(entry.restLocalQuat);
    entry.bone.quaternion.slerp(this._dq, Math.min(1, alpha * 1.3));
  }

  private updateFacialExpressions(
    dt: number,
    timeSec: number,
    browFocus: number,
    smile: number
  ): void {
    const dict = this.faceMesh?.morphTargetDictionary;
    const inf = this.faceMesh?.morphTargetInfluences;
    if (!dict || !inf) return;

    if (this.blinkProg < 0 && timeSec >= this.blinkTimer) {
      this.blinkProg = 0;
      this.blinkTimer = timeSec + 2.6 + Math.random() * 2.2;
    }
    let blinkVal = 0;
    if (this.blinkProg >= 0) {
      this.blinkProg += dt / 0.16;
      if (this.blinkProg >= 1) this.blinkProg = -1;
      else blinkVal = Math.sin(this.blinkProg * Math.PI);
    }

    const setM = (k: string, v: number) => {
      const idx = dict[k];
      if (idx !== undefined) {
        inf[idx] = THREE.MathUtils.damp(inf[idx] ?? 0, v, 10, dt);
      }
    };
    setM('eyeBlinkLeft', blinkVal);
    setM('eyeBlinkRight', blinkVal);
    setM('mouthSmile', smile);
    setM('eyeSquintSmile', browFocus * 0.45);
  }

  dispose(): void {
    this.disposed = true;
    this.parentScene.remove(this.charRoot);
    this.parentScene.remove(this.chalkCube);
    this.contactShadowMesh.geometry.dispose();
    (this.contactShadowMesh.material as THREE.Material).dispose();
    this.contactShadowTex.dispose();
    this.chalkCube.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry?.dispose();
        (m.material as THREE.Material)?.dispose();
      }
    });
    this.fallbackTex.dispose();
    this.refinedNeutralTex?.dispose();
    this.lotusTopTex?.dispose();
    for (const g of this.clonedGeoms) g.dispose();
    for (const m of this.clonedMats) m.dispose();
  }
}
