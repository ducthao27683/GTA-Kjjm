import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  configureRefinedBodySkinMaterial,
  createBlackLotusTopTexture,
  createRefinedExpressionTexture,
  type FaceBlendShaderUniforms
} from '../scene/characterRefinement';
import {
  fetchDecodedImageWithRetry,
  preloadSafeGLTF
} from '../scene/safeTextureLoader';
import { getSharedRoundedBoxGeo } from '../scene/roundedCushionGeo';

export type ArcadePovVariant =
  | 'joystick_console'
  | 'gun_pink_pistol'
  | 'gun_turret_chrome'
  | 'gun_ar_sniper';

export interface ArcadePovArms3DProps {
  variant: ArcadePovVariant;
  /** Accent neon hex for joystick ball & console LED trim */
  accentColor?: string;
  /** Normalized [-1..1] horizontal & vertical input (joystick tilt or gun aim) */
  joyX?: number;
  joyY?: number;
  /** Increment whenever player presses fire / drop / release action button */
  pressSeq?: number;
  /** Increment whenever player inserts a Xèng into the coin slot */
  coinSeq?: number;
  /** Increment whenever player claims/scoops won bonus Xèng from the coin return tray */
  winTokenSeq?: number;
  /** Increment + pass color whenever player pulls a won plushie out of the Prize Out bay */
  winPlushieSeq?: number;
  winPlushieColor?: string;
}

const CHARACTER_STUDIO_GLB = '/models/characters/kjjm/character-studio.glb?v=11';
const CHARACTER_FALLBACK_GLB = '/models/characters/kjjm/character.glb';
const NEUTRAL_FACE_SKIN_URL = '/textures/expressions/neutral.png';

const ARM_BONE_PATTERN = /^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)_/i;
const FINGER_NAMES = ['index', 'middle', 'ring', 'pinky'] as const;

interface PovBoneEntry {
  bone: THREE.Bone;
  restLocalQuat: THREE.Quaternion;
  parentCharQuat: THREE.Quaternion;
  parentCharQuatInv: THREE.Quaternion;
  boneLen?: number;
  restDirChar?: THREE.Vector3;
  restPalmChar?: THREE.Vector3;
  curAngles: THREE.Vector3;
}

function createWarmPorcelainFallbackTex(): THREE.DataTexture {
  // Exact warm porcelain-peach sRGB skin pixel matching neutral.png cheek/chin sample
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

/**
 * Strips torso/head/hip/leg triangles from a cloned SkinnedMesh geometry in <1ms so ONLY
 * Kjjm's sculpted shoulders, sleeves, forearms, wrists, palms, knuckles & 10 fingers render,
 * guaranteeing zero torso/chest clipping into the first-person POV camera at any aspect ratio.
 */
function isolateArmTrianglesOnSkinnedMesh(sm: THREE.SkinnedMesh): void {
  const skel = sm.skeleton;
  const geom = sm.geometry;
  if (!skel || !geom) return;

  const skinIdx = geom.attributes.skinIndex as THREE.BufferAttribute | undefined;
  const skinWgt = geom.attributes.skinWeight as THREE.BufferAttribute | undefined;
  const posAttr = geom.attributes.position as THREE.BufferAttribute | undefined;
  if (!skinIdx || !skinWgt || !posAttr) return;

  const allowedBones = new Set<number>();
  skel.bones.forEach((b, idx) => {
    if (ARM_BONE_PATTERN.test(b.name)) {
      allowedBones.add(idx);
    }
  });
  if (allowedBones.size === 0) return;

  const clonedGeom = geom.clone();
  // Require strict arm-bone dominance (>= 0.82 total weight on upperarm/lowerarm/hand/fingers)
  // AND lateral offset |x| > 0.145 so ZERO clavicle/chest/collarbone/neck triangles ever clip
  // in front of the first-person POV camera.
  const isArmVertex = (vi: number): boolean => {
    if (Math.abs(posAttr.getX(vi)) < 0.145) return false;
    let armWeightSum = 0;
    if (allowedBones.has(Math.round(skinIdx.getX(vi)))) armWeightSum += skinWgt.getX(vi);
    if (allowedBones.has(Math.round(skinIdx.getY(vi)))) armWeightSum += skinWgt.getY(vi);
    if (allowedBones.has(Math.round(skinIdx.getZ(vi)))) armWeightSum += skinWgt.getZ(vi);
    if (allowedBones.has(Math.round(skinIdx.getW(vi)))) armWeightSum += skinWgt.getW(vi);
    return armWeightSum >= 0.82;
  };

  const srcIndex = clonedGeom.index;
  if (srcIndex) {
    const srcArr = srcIndex.array;
    const kept: number[] = [];
    for (let i = 0; i + 2 < srcArr.length; i += 3) {
      const a = srcArr[i];
      const b = srcArr[i + 1];
      const c = srcArr[i + 2];
      if (isArmVertex(a) && isArmVertex(b) && isArmVertex(c)) {
        kept.push(a, b, c);
      }
    }
    clonedGeom.setIndex(kept);
  }
  sm.geometry = clonedGeom;
}

/**
 * First-Person 3D Arms, Hands & Arcade Control Table powered directly by Kjjm's `.glb` model:
 * - Uses Kjjm's actual rigged SkinnedMesh, skeleton, `Mat_Body_Kjjm` UV texture,
 *   `configureRefinedBodySkinMaterial` porcelain-peach SSS shader, `createBlackLotusTopTexture`
 *   cotton sleeves, metallic silver wristwatch, and ACES Filmic studio lighting.
 * - Left hand (`hand_l` + 15 phalanges) wraps fingers & thumb naturally around the tilting 3D
 *   ball-top joystick shaft to steer the cannon.
 * - Right hand (`hand_r` + 15 phalanges) hovers pronated over the illuminated round arcade
 *   push-button mounted flush on the table and slaps down onto the dome on every shot.
 */
export function ArcadePovArms3D({
  variant,
  accentColor = '#38bdf8',
  joyX = 0,
  joyY = 0,
  pressSeq = 0,
  coinSeq = 0,
  winTokenSeq = 0,
  winPlushieSeq = 0,
  winPlushieColor = '#ec4899'
}: ArcadePovArms3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const liveRef = useRef({
    joyX,
    joyY,
    accentColor,
    pressPulse: 0,
    coinAnim: 0,
    winTokenAnim: 0,
    winPlushieAnim: 0,
    plushieColor: winPlushieColor
  });

  const prevSeqRef = useRef({
    press: pressSeq,
    coin: coinSeq,
    winToken: winTokenSeq,
    winPlushie: winPlushieSeq
  });

  useEffect(() => {
    liveRef.current.joyX = joyX;
    liveRef.current.joyY = joyY;
    liveRef.current.accentColor = accentColor;
    liveRef.current.plushieColor = winPlushieColor;
  }, [joyX, joyY, accentColor, winPlushieColor]);

  useEffect(() => {
    if (pressSeq !== prevSeqRef.current.press) {
      prevSeqRef.current.press = pressSeq;
      liveRef.current.pressPulse = 1.0;
    }
  }, [pressSeq]);

  useEffect(() => {
    if (coinSeq !== prevSeqRef.current.coin) {
      prevSeqRef.current.coin = coinSeq;
      liveRef.current.coinAnim = 0.01;
    }
  }, [coinSeq]);

  useEffect(() => {
    if (winTokenSeq !== prevSeqRef.current.winToken) {
      prevSeqRef.current.winToken = winTokenSeq;
      liveRef.current.winTokenAnim = 0.01;
    }
  }, [winTokenSeq]);

  useEffect(() => {
    if (winPlushieSeq !== prevSeqRef.current.winPlushie) {
      prevSeqRef.current.winPlushie = winPlushieSeq;
      liveRef.current.winPlushieAnim = 0.01;
    }
  }, [winPlushieSeq]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth || window.innerWidth, host.clientHeight || 220);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initW = host.clientWidth || window.innerWidth;
    const initH = Math.max(1, host.clientHeight || 220);
    const initAspect = initW / initH;

    // Character space in character-studio.glb:
    // Kjjm faces +Z; shoulders at (±0.155, 1.243, 0.006); +X is LEFT arm (screen-left), -X is RIGHT arm (screen-right)!
    const camera = new THREE.PerspectiveCamera(46, initAspect, 0.04, 6);
    const isGunVariant = variant !== 'joystick_console';
    const syncCameraAndControlsLayout = (aspect: number): { joyPosX: number; btnPosX: number } => {
      const narrow = aspect < 2.35;
      camera.fov = isGunVariant ? (narrow ? 53 : 44) : narrow ? 50 : 42;
      camera.aspect = aspect;
      if (isGunVariant) {
        camera.position.set(0, narrow ? 1.246 : 1.236, narrow ? 0.032 : 0.042);
        camera.lookAt(0, 1.118, 0.355);
      } else {
        camera.position.set(0, narrow ? 1.242 : 1.232, narrow ? 0.092 : 0.106);
        camera.lookAt(0, 1.008, 0.292);
      }
      camera.updateProjectionMatrix();
      return {
        joyPosX: narrow ? 0.108 : 0.130,
        btnPosX: narrow ? 0.108 : 0.130
      };
    };
    let layout = syncCameraAndControlsLayout(initAspect);

    // Balanced 3-Point Cinema Studio Lighting matching Kjjm's warm porcelain-peach skin shading
    // (prevents overexposed flat-white hands and gives crisp knuckle & finger separation)
    const hemiLight = new THREE.HemisphereLight('#fff4ea', '#273449', 0.62);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff1e4', 0.88);
    keyLight.position.set(0.55, 1.85, 0.12);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#dbeafe', 0.34);
    fillLight.position.set(-0.75, 1.45, 0.45);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#fde68a', 0.28);
    rimLight.position.set(0.0, 1.35, 0.95);
    scene.add(rimLight);

    const tableGlowLight = new THREE.PointLight(accentColor, 0.34, 0.95);
    tableGlowLight.position.set(0, 1.06, 0.32);
    scene.add(tableGlowLight);

    // Shared PBR materials for the 3D Arcade Control Deck, Chrome Shaft, Round Button & Gold Xèng
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      metalness: 0.95,
      roughness: 0.12
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#111827',
      metalness: 0.68,
      roughness: 0.28
    });
    const consoleDeckMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      metalness: 0.42,
      roughness: 0.26
    });
    const goldCoinMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#d97706',
      emissiveIntensity: 0.48,
      metalness: 0.92,
      roughness: 0.15
    });
    const accentGlowMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 1.35,
      roughness: 0.16,
      metalness: 0.12
    });
    const fireButtonDomeMat = new THREE.MeshStandardMaterial({
      color: '#fb923c',
      emissive: '#ef4444',
      emissiveIntensity: 1.25,
      roughness: 0.15,
      metalness: 0.08
    });

    // Right-Side Chrome Coin Acceptor Slot (screen far-right = -X side in character space)
    const coinSlotBox = new THREE.Group();
    coinSlotBox.position.set(-(layout.btnPosX + 0.118), 1.008, 0.275);
    const slotPlate = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.068, 0.036), chromeMat);
    coinSlotBox.add(slotPlate);
    const slotSlit = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.030, 0.040), darkMetalMat);
    slotSlit.position.y = 0.008;
    coinSlotBox.add(slotSlit);
    const slotLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.010, 0.039),
      new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#facc15',
        emissiveIntensity: 1.6
      })
    );
    slotLed.position.y = -0.020;
    coinSlotBox.add(slotLed);
    scene.add(coinSlotBox);

    const activeCoinMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.019, 0.019, 0.004, 20),
      goldCoinMat
    );
    activeCoinMesh.rotation.z = Math.PI / 2;
    activeCoinMesh.visible = false;
    scene.add(activeCoinMesh);

    const wonTokensCluster = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.004, 18), goldCoinMat);
      c.position.set((k - 1) * 0.015, k * 0.005, (k % 2) * 0.009);
      c.rotation.set(0.4 + k * 0.2, k * 0.5, 0.3);
      wonTokensCluster.add(c);
    }
    wonTokensCluster.visible = false;
    scene.add(wonTokensCluster);

    const wonPlushieGroup = new THREE.Group();
    const plushMat = new THREE.MeshStandardMaterial({ color: winPlushieColor, roughness: 0.85 });
    const pBody = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 14), plushMat);
    const pHead = new THREE.Mesh(new THREE.SphereGeometry(0.040, 18, 14), plushMat);
    pHead.position.y = 0.056;
    const pEarL = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), plushMat);
    pEarL.position.set(-0.028, 0.088, 0);
    const pEarR = pEarL.clone();
    pEarR.position.x = 0.028;
    wonPlushieGroup.add(pBody, pHead, pEarL, pEarR);
    wonPlushieGroup.visible = false;
    scene.add(wonPlushieGroup);

    let joystickBaseGroup: THREE.Group | null = null;
    let joystickPivot: THREE.Group | null = null;
    let fireButtonGroup: THREE.Group | null = null;
    let actionBtnDome: THREE.Mesh | null = null;
    let gunPivot: THREE.Group | null = null;
    let muzzleFlashStar: THREE.Mesh | null = null;
    let pistolSlideGroup: THREE.Group | null = null;
    let gunTriggerMesh: THREE.Mesh | null = null;

    // Multi-pointed spiky red-yellow muzzle starburst texture
    const createMuzzleStarTex = (): THREE.CanvasTexture => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      const cx = 64;
      const cy = 64;
      const spikes = 14;
      for (let i = 0; i < spikes; i++) {
        const a0 = ((i - 0.45) / spikes) * Math.PI * 2;
        const aM = (i / spikes) * Math.PI * 2;
        const a1 = ((i + 0.45) / spikes) * Math.PI * 2;
        const rOut = i % 2 === 0 ? 60 : 42;
        const isRed = i % 2 === 0;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a0) * 14, cy + Math.sin(a0) * 14);
        ctx.lineTo(cx + Math.cos(aM) * rOut, cy + Math.sin(aM) * rOut);
        ctx.lineTo(cx + Math.cos(a1) * 14, cy + Math.sin(a1) * 14);
        ctx.closePath();
        ctx.fillStyle = isRed ? 'rgba(239, 68, 68, 0.85)' : 'rgba(253, 224, 71, 0.92)';
        ctx.fill();
        ctx.strokeStyle = isRed ? '#ff2626' : '#fde047';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      const core = ctx.createRadialGradient(cx, cy, 2, cx, cy, 18);
      core.addColorStop(0, '#ffffff');
      core.addColorStop(0.6, 'rgba(254, 240, 138, 0.9)');
      core.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fill();
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const muzzleStarTex = createMuzzleStarTex();

    const pinkBodyMat = new THREE.MeshPhysicalMaterial({
      color: '#ec4899',
      roughness: 0.22,
      metalness: 0.14,
      clearcoat: 0.85
    });
    const pinkSlideMat = new THREE.MeshPhysicalMaterial({
      color: '#fbcfe8',
      roughness: 0.18,
      metalness: 0.35,
      clearcoat: 0.9
    });
    const pinkGripInlayMat = new THREE.MeshStandardMaterial({
      color: '#9d174d',
      roughness: 0.65,
      metalness: 0.08
    });
    const blueAnodizedMat = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      metalness: 0.72,
      roughness: 0.22
    });
    const extraDisposables: Array<{ dispose: () => void }> = [
      muzzleStarTex,
      pinkBodyMat,
      pinkSlideMat,
      pinkGripInlayMat,
      blueAnodizedMat
    ];

    if (variant === 'joystick_console') {
      // Sleek Rounded-Bevel Arcade Table Control Deck at y = 0.962..0.986, z = 0.275
      const deck = new THREE.Mesh(
        getSharedRoundedBoxGeo(0.68, 0.042, 0.19, 0.016, 0.008),
        consoleDeckMat
      );
      deck.position.set(0, 0.965, 0.275);
      scene.add(deck);

      const rearNeonStrip = new THREE.Mesh(
        getSharedRoundedBoxGeo(0.64, 0.008, 0.010, 0.003, 0.002),
        accentGlowMat
      );
      rearNeonStrip.position.set(0, 0.988, 0.362);
      scene.add(rearNeonStrip);

      // Left (Screen-Left = +X): 3D Chrome Shaft + Glowing Ball-Top Arcade Joystick
      joystickBaseGroup = new THREE.Group();
      joystickBaseGroup.position.set(layout.joyPosX, 0.987, 0.275);
      const joyCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.040, 0.008, 24), chromeMat);
      const joyWasher = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.030, 0.010, 22), darkMetalMat);
      joyWasher.position.y = 0.002;
      joystickBaseGroup.add(joyCollar, joyWasher);

      joystickPivot = new THREE.Group();
      joystickPivot.position.set(0, 0.005, 0);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0075, 0.064, 16), chromeMat);
      shaft.position.y = 0.032;
      const ballTop = new THREE.Mesh(new THREE.SphereGeometry(0.024, 24, 20), accentGlowMat);
      ballTop.position.y = 0.066;
      joystickPivot.add(shaft, ballTop);
      joystickBaseGroup.add(joystickPivot);
      scene.add(joystickBaseGroup);

      // Right (Screen-Right = -X): Large Round Illuminated Arcade Fire Push-Button Mounted on Table
      fireButtonGroup = new THREE.Group();
      fireButtonGroup.position.set(-layout.btnPosX, 0.987, 0.275);

      const outerChromeRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.057, 0.011, 32),
        chromeMat
      );
      outerChromeRing.position.y = 0.004;
      fireButtonGroup.add(outerChromeRing);

      const innerGuardRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.046, 0.048, 0.013, 32),
        darkMetalMat
      );
      innerGuardRing.position.y = 0.005;
      fireButtonGroup.add(innerGuardRing);

      // Round convex arcade plunger dome that depresses when Kjjm's right palm slaps down!
      actionBtnDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.043, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
        fireButtonDomeMat
      );
      actionBtnDome.scale.set(1, 0.42, 1);
      actionBtnDome.position.y = 0.009;
      fireButtonGroup.add(actionBtnDome);
      scene.add(fireButtonGroup);
    } else if (variant === 'gun_pink_pistol') {
      // =========================================================================
      // HIGH-DETAIL 3D PINK ARCADE LIGHT-GUN PISTOL ("Súng lục hồng X-SHOT")
      // Local axes: +Z = forward barrel toward screen, +Y = up, +X = screen-left
      // =========================================================================
      gunPivot = new THREE.Group();
      gunPivot.position.set(0.0, 1.124, 0.245);

      // Ergonomic Angled Hot-Pink Polymer Pistol Grip (tilted back toward -Z at bottom)
      const gripCore = new THREE.Mesh(new THREE.BoxGeometry(0.029, 0.102, 0.043), pinkBodyMat);
      gripCore.position.set(0, -0.056, -0.026);
      gripCore.rotation.x = 0.26;
      gunPivot.add(gripCore);
      extraDisposables.push(gripCore.geometry);

      // Textured dark-rose side grip panels + finger grooves
      const gripPanel = new THREE.Mesh(new THREE.BoxGeometry(0.0315, 0.070, 0.028), pinkGripInlayMat);
      gripPanel.position.set(0, -0.056, -0.026);
      gripPanel.rotation.x = 0.26;
      gunPivot.add(gripPanel);
      extraDisposables.push(gripPanel.geometry);

      // Flared chrome magazine floorplate + coiled pink arcade tether cord
      const magBase = new THREE.Mesh(new THREE.BoxGeometry(0.033, 0.011, 0.048), chromeMat);
      magBase.position.set(0, -0.106, -0.040);
      magBase.rotation.x = 0.26;
      gunPivot.add(magBase);
      extraDisposables.push(magBase.geometry);

      const cordCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.112, -0.044),
        new THREE.Vector3(-0.015, -0.155, -0.030),
        new THREE.Vector3(-0.025, -0.210, 0.015),
        new THREE.Vector3(-0.035, -0.265, 0.085)
      ]);
      const cordGeom = new THREE.TubeGeometry(cordCurve, 18, 0.0055, 10, false);
      const cordMesh = new THREE.Mesh(cordGeom, pinkBodyMat);
      gunPivot.add(cordMesh);
      extraDisposables.push(cordGeom);

      // Lower Polymer Frame + Picatinny Dust Cover + Under-barrel Laser Module
      const lowerFrame = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.022, 0.175), pinkBodyMat);
      lowerFrame.position.set(0, 0.002, 0.042);
      gunPivot.add(lowerFrame);
      extraDisposables.push(lowerFrame.geometry);

      const laserBox = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.016, 0.052), darkMetalMat);
      laserBox.position.set(0, -0.014, 0.102);
      gunPivot.add(laserBox);
      extraDisposables.push(laserBox.geometry);

      const laserDot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 12),
        accentGlowMat
      );
      laserDot.rotation.x = Math.PI / 2;
      laserDot.position.set(0, -0.014, 0.129);
      gunPivot.add(laserDot);
      extraDisposables.push(laserDot.geometry);

      // Rounded Trigger Guard & Articulating Curved Chrome Trigger
      const trigGuardBottom = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, 0.046), pinkBodyMat);
      trigGuardBottom.position.set(0, -0.035, 0.022);
      const trigGuardFront = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.030, 0.006), pinkBodyMat);
      trigGuardFront.position.set(0, -0.021, 0.044);
      gunPivot.add(trigGuardBottom, trigGuardFront);
      extraDisposables.push(trigGuardBottom.geometry, trigGuardFront.geometry);

      gunTriggerMesh = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.022, 0.008), chromeMat);
      gunTriggerMesh.position.set(0, -0.020, 0.024);
      gunTriggerMesh.rotation.x = -0.32;
      gunPivot.add(gunTriggerMesh);
      extraDisposables.push(gunTriggerMesh.geometry);

      // Chrome Inner Barrel Muzzle (stays stationary while slide kicks back!)
      const barrelMuzzle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0078, 0.0082, 0.165, 16),
        chromeMat
      );
      barrelMuzzle.rotation.x = Math.PI / 2;
      barrelMuzzle.position.set(0, 0.025, 0.068);
      gunPivot.add(barrelMuzzle);
      extraDisposables.push(barrelMuzzle.geometry);

      // Articulating Two-Tone Pearl-Pink & Satin-Chrome Blowback Slide
      pistolSlideGroup = new THREE.Group();
      const slideBox = new THREE.Mesh(new THREE.BoxGeometry(0.031, 0.024, 0.184), pinkSlideMat);
      slideBox.position.set(0, 0.024, 0.040);
      const slideTopRound = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.182, 16),
        pinkBodyMat
      );
      slideTopRound.rotation.x = Math.PI / 2;
      slideTopRound.position.set(0, 0.036, 0.040);
      // Glowing 3-Dot Fiber-Optic Sights (2 rear dots facing player + 1 front blade!)
      const sightMat = new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#facc15',
        emissiveIntensity: 2.2
      });
      const rearSightBase = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.009, 0.012), darkMetalMat);
      rearSightBase.position.set(0, 0.052, -0.042);
      const dotL = new THREE.Mesh(new THREE.SphereGeometry(0.0026, 8, 8), sightMat);
      dotL.position.set(0.0065, 0.053, -0.048);
      const dotR = dotL.clone();
      dotR.position.x = -0.0065;
      const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.010, 0.012), accentGlowMat);
      frontSight.position.set(0, 0.053, 0.122);
      pistolSlideGroup.add(slideBox, slideTopRound, rearSightBase, dotL, dotR, frontSight);
      extraDisposables.push(
        slideBox.geometry,
        slideTopRound.geometry,
        rearSightBase.geometry,
        dotL.geometry,
        frontSight.geometry,
        sightMat
      );
      gunPivot.add(pistolSlideGroup);

      // Spiky Red-Yellow Starburst Muzzle Flash Plane
      const flashMat = new THREE.MeshBasicMaterial({
        map: muzzleStarTex,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      });
      muzzleFlashStar = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.11), flashMat);
      muzzleFlashStar.position.set(0, 0.026, 0.158);
      muzzleFlashStar.visible = false;
      extraDisposables.push(muzzleFlashStar.geometry, flashMat);
      gunPivot.add(muzzleFlashStar);
      scene.add(gunPivot);
    } else if (variant === 'gun_turret_chrome') {
      // =========================================================================
      // SMOOTH MIRROR-CHROME DUAL-SPADE-GRIP HEAVY TURRET GUN ("Gun Strike" Photos 7 & 9)
      // =========================================================================
      gunPivot = new THREE.Group();
      gunPivot.position.set(0.0, 1.078, 0.272);

      const receiverCyl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.058, 0.24, 22),
        chromeMat
      );
      receiverCyl.rotation.x = Math.PI / 2;
      gunPivot.add(receiverCyl);
      extraDisposables.push(receiverCyl.geometry);

      const coreGlow = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.026, 0.16), accentGlowMat);
      coreGlow.position.y = 0.012;
      gunPivot.add(coreGlow);
      extraDisposables.push(coreGlow.geometry);

      for (const bx of [-0.028, 0.028]) {
        const brl = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.28, 16), chromeMat);
        brl.rotation.x = Math.PI / 2;
        brl.position.set(bx, 0.012, 0.22);
        gunPivot.add(brl);
        extraDisposables.push(brl.geometry);
      }
      for (const rz of [0.15, 0.23, 0.31]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.006, 8, 20), chromeMat);
        ring.position.set(0, 0.012, rz);
        gunPivot.add(ring);
        extraDisposables.push(ring.geometry);
      }

      // Curved Chrome Dual Spade Handles + Glowing End Caps
      for (const hx of [-0.084, 0.084]) {
        const bow = new THREE.Mesh(
          new THREE.TorusGeometry(0.036, 0.011, 10, 16, Math.PI),
          chromeMat
        );
        bow.rotation.x = Math.PI / 2;
        bow.position.set(hx, -0.042, -0.068);
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.013, 0.108, 16), chromeMat);
        grip.rotation.x = -0.22;
        grip.position.set(hx, -0.006, -0.086);
        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0155, 0.0155, 0.010, 16),
          hx > 0 ? pinkBodyMat : accentGlowMat
        );
        cap.rotation.x = -0.22;
        cap.position.set(hx, 0.048, -0.098);
        gunPivot.add(bow, grip, cap);
        extraDisposables.push(bow.geometry, grip.geometry, cap.geometry);
      }

      const flashMat = new THREE.MeshBasicMaterial({
        map: muzzleStarTex,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      });
      muzzleFlashStar = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.14), flashMat);
      muzzleFlashStar.position.set(0, 0.015, 0.375);
      muzzleFlashStar.visible = false;
      extraDisposables.push(muzzleFlashStar.geometry, flashMat);
      gunPivot.add(muzzleFlashStar);
      scene.add(gunPivot);
    } else {
      // =========================================================================
      // HIGH-DETAIL 3D SCOPED TACTICAL AR SNIPER RIFLE ("Súng trường ngắm" Photo 8)
      // Right-shoulder marksman alignment: buttstock at -Z, pistol grip at z=-0.036,
      // M-LOK forend at z=+0.09..+0.26, optical scope at y=+0.072, gimbal & armored hose below!
      // =========================================================================
      gunPivot = new THREE.Group();
      gunPivot.position.set(-0.042, 1.132, 0.212);

      // Shoulder Buttstock & Cheek Weld Pad
      const buttstock = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.076, 0.13), darkMetalMat);
      buttstock.position.set(0, -0.012, -0.115);
      const cheekPad = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.018, 0.095), consoleDeckMat);
      cheekPad.position.set(0, 0.032, -0.110);
      gunPivot.add(buttstock, cheekPad);
      extraDisposables.push(buttstock.geometry, cheekPad.geometry);

      // Sculpted Upper/Lower Receiver + Glowing Electric-Blue Side Accent Rail + Top Picatinny Rail
      const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.072, 0.18), darkMetalMat);
      receiver.position.set(0, 0.004, 0.015);
      const railAccent = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.010, 0.24), accentGlowMat);
      railAccent.position.set(0, 0.018, 0.085);
      const picatinny = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.011, 0.28), consoleDeckMat);
      picatinny.position.set(0, 0.044, 0.065);
      gunPivot.add(receiver, railAccent, picatinny);
      extraDisposables.push(receiver.geometry, railAccent.geometry, picatinny.geometry);

      // Angled Ergonomic Pistol Grip + Trigger Guard + Articulating Trigger + Box Magazine
      const sniperGrip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.096, 0.040), darkMetalMat);
      sniperGrip.rotation.x = 0.28;
      sniperGrip.position.set(0, -0.058, -0.036);
      const magBox = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.082, 0.058), consoleDeckMat);
      magBox.rotation.x = -0.10;
      magBox.position.set(0, -0.064, 0.055);
      gunTriggerMesh = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.020, 0.008), chromeMat);
      gunTriggerMesh.position.set(0, -0.026, 0.008);
      gunTriggerMesh.rotation.x = -0.30;
      gunPivot.add(sniperGrip, magBox, gunTriggerMesh);
      extraDisposables.push(sniperGrip.geometry, magBox.geometry, gunTriggerMesh.geometry);

      // Ventilated M-LOK Tactical Forend Handguard (cradled by Kjjm's left support hand!)
      const forend = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.050, 0.18), darkMetalMat);
      forend.position.set(0, 0.006, 0.175);
      gunPivot.add(forend);
      extraDisposables.push(forend.geometry);

      // Fluted Heavy Sniper Barrel + Multi-Port Muzzle Brake
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.26, 16), darkMetalMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.012, 0.375);
      const muzzleBrake = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.015, 0.048, 16),
        chromeMat
      );
      muzzleBrake.rotation.x = Math.PI / 2;
      muzzleBrake.position.set(0, 0.012, 0.512);
      gunPivot.add(barrel, muzzleBrake);
      extraDisposables.push(barrel.geometry, muzzleBrake.geometry);

      // Dual Mount Rings + High-Magnification Optical Sniper Scope + Coated Cyan Reticle Lens
      for (const mz of [-0.01, 0.08]) {
        const ringMount = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.018), darkMetalMat);
        ringMount.position.set(0, 0.060, mz);
        gunPivot.add(ringMount);
        extraDisposables.push(ringMount.geometry);
      }
      const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.19, 18), darkMetalMat);
      scopeTube.rotation.x = Math.PI / 2;
      scopeTube.position.set(0, 0.076, 0.040);
      const scopeBellFront = new THREE.Mesh(
        new THREE.CylinderGeometry(0.026, 0.019, 0.052, 18),
        darkMetalMat
      );
      scopeBellFront.rotation.x = Math.PI / 2;
      scopeBellFront.position.set(0, 0.076, 0.152);
      const scopeBellRear = new THREE.Mesh(
        new THREE.CylinderGeometry(0.020, 0.022, 0.036, 18),
        darkMetalMat
      );
      scopeBellRear.rotation.x = Math.PI / 2;
      scopeBellRear.position.set(0, 0.076, -0.062);

      const scopeLensMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
      const scopeLens = new THREE.Mesh(new THREE.CircleGeometry(0.0185, 20), scopeLensMat);
      scopeLens.rotation.y = Math.PI;
      scopeLens.position.set(0, 0.076, -0.081);
      gunPivot.add(scopeTube, scopeBellFront, scopeBellRear, scopeLens);
      extraDisposables.push(
        scopeTube.geometry,
        scopeBellFront.geometry,
        scopeBellRear.geometry,
        scopeLens.geometry,
        scopeLensMat
      );

      // Pedestal Gimbal Collar (Anodized Blue) + Chrome Rods + Coiled Chrome Armored Hose (Photo 8!)
      const gimbalCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.035, 0.032, 16),
        blueAnodizedMat
      );
      gimbalCollar.position.set(0, -0.048, 0.095);
      const gimbalPost = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.22, 14), chromeMat);
      gimbalPost.position.set(0, -0.165, 0.095);
      const hoseCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.018, -0.055, 0.085),
        new THREE.Vector3(-0.058, -0.135, 0.045),
        new THREE.Vector3(-0.064, -0.225, 0.065),
        new THREE.Vector3(-0.020, -0.285, 0.110)
      ]);
      const hoseGeom = new THREE.TubeGeometry(hoseCurve, 18, 0.0095, 10, false);
      const hoseMesh = new THREE.Mesh(hoseGeom, chromeMat);
      gunPivot.add(gimbalCollar, gimbalPost, hoseMesh);
      extraDisposables.push(gimbalCollar.geometry, gimbalPost.geometry, hoseGeom);

      const flashMat = new THREE.MeshBasicMaterial({
        map: muzzleStarTex,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      });
      muzzleFlashStar = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), flashMat);
      muzzleFlashStar.position.set(0, 0.012, 0.545);
      muzzleFlashStar.visible = false;
      extraDisposables.push(muzzleFlashStar.geometry, flashMat);
      gunPivot.add(muzzleFlashStar);
      scene.add(gunPivot);
    }

    // Load & mount Kjjm's REAL .glb character arms, hands, 30 finger bones, textures & skin shader!
    const fallbackSkinTex = createWarmPorcelainFallbackTex();
    let refinedNeutralSkinTex: THREE.Texture | null = null;
    let lotusTopTex: THREE.CanvasTexture | null = null;
    const clonedGeomsToDispose: THREE.BufferGeometry[] = [];
    const clonedMatsToDispose: THREE.Material[] = [];

    const faceUniformsRef: { current: FaceBlendShaderUniforms } = {
      current: {
        uTexNext: { value: fallbackSkinTex },
        uTexCurrent: { value: fallbackSkinTex },
        uTexNeutral: { value: fallbackSkinTex },
        uMix: { value: 0 },
        uBlinkL: { value: 0 },
        uBlinkR: { value: 0 },
        uMouthOpen: { value: 0 },
        uSmile: { value: 0 },
        uGaze: { value: new THREE.Vector2(0, 0) }
      }
    };

    let charSceneRoot: THREE.Object3D | null = null;
    const rig: Record<string, PovBoneEntry> = {};

    // Upgrade uTexCurrent with Kjjm's exact refined neutral portrait texture for 1:1 skin tone match
    fetchDecodedImageWithRetry(NEUTRAL_FACE_SKIN_URL, 2)
      .then((decoded) => {
        if (cancelled) return;
        const canvas = document.createElement('canvas');
        canvas.width = decoded.width || 512;
        canvas.height = decoded.height || 512;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(decoded as CanvasImageSource, 0, 0, canvas.width, canvas.height);
        }
        if ('close' in decoded && typeof decoded.close === 'function') {
          decoded.close();
        }
        const rawTex = new THREE.CanvasTexture(canvas);
        rawTex.flipY = false;
        rawTex.colorSpace = THREE.SRGBColorSpace;
        const refined = createRefinedExpressionTexture(rawTex, 'neutral', 8);
        if (refined !== rawTex) rawTex.dispose();
        refinedNeutralSkinTex = refined;
        faceUniformsRef.current.uTexCurrent.value = refined;
        faceUniformsRef.current.uTexNeutral.value = refined;
      })
      .catch(() => {
        // Warm porcelain fallback DataTexture remains active cleanly
      });

    preloadSafeGLTF(CHARACTER_STUDIO_GLB, CHARACTER_FALLBACK_GLB).then((gltf) => {
      if (cancelled || !gltf) return;

      const cloned = SkeletonUtils.clone(gltf.scene);
      cloned.position.set(0, 0, 0);
      cloned.rotation.set(0, 0, 0);
      cloned.scale.set(1, 1, 1);
      cloned.updateMatrixWorld(true);

      const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);
      lotusTopTex = createBlackLotusTopTexture(maxAniso);

      const sceneQuatInv = new THREE.Quaternion();
      cloned.getWorldQuaternion(sceneQuatInv).invert();

      cloned.traverse((node) => {
        if ((node as THREE.Bone).isBone) {
          const bone = node as THREE.Bone;
          const parentWorldQ = new THREE.Quaternion();
          if (bone.parent) {
            bone.parent.getWorldQuaternion(parentWorldQ);
            parentWorldQ.premultiply(sceneQuatInv);
          }
          rig[bone.name] = {
            bone,
            restLocalQuat: bone.quaternion.clone(),
            parentCharQuat: parentWorldQ.clone(),
            parentCharQuatInv: parentWorldQ.clone().invert(),
            curAngles: new THREE.Vector3(0, 0, 0)
          };
        }

        if ((node as THREE.Mesh).isMesh) {
          const mesh = node as THREE.Mesh;
          mesh.frustumCulled = false;

          const nm = mesh.name || '';
          const isArmOrWatchOrTop =
            nm === 'Mesh_Body' ||
            nm === 'Mesh_Top_Default' ||
            nm === 'Mesh_Top' ||
            nm.startsWith('Mesh_Watch') ||
            nm === 'White watch face' ||
            nm === 'Cylinder' ||
            nm === 'Torus';

          if (!isArmOrWatchOrTop) {
            mesh.visible = false;
            return;
          }

          if ((mesh as THREE.SkinnedMesh).isSkinnedMesh && (nm === 'Mesh_Body' || nm.startsWith('Mesh_Top'))) {
            isolateArmTrianglesOnSkinnedMesh(mesh as THREE.SkinnedMesh);
            clonedGeomsToDispose.push(mesh.geometry);
          }

          // Clone materials so POV shader uniforms never mutate the world character instance
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((m) => {
              const cm = m.clone();
              clonedMatsToDispose.push(cm);
              return cm;
            });
          } else if (mesh.material) {
            const cm = mesh.material.clone();
            clonedMatsToDispose.push(cm);
            mesh.material = cm;
          }

          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            const mat = m as THREE.MeshStandardMaterial;
            if (!mat) continue;
            if (mat.map) mat.map.anisotropy = maxAniso;

            if (nm === 'Mesh_Body' || mat.name === 'Mat_Body_Kjjm') {
              mat.userData.__aeonBodySkinRefined = false;
              configureRefinedBodySkinMaterial(mat, mesh, faceUniformsRef);
              // Tune POV close-up skin shading so hands keep rich warm porcelain-peach tone & sculpted finger shadows
              mat.color.set('#f4d2c2');
              mat.emissiveIntensity = 0.04;
              mat.roughness = 0.50;
              mat.metalness = 0.0;
              mat.needsUpdate = true;
            } else if (nm === 'Mesh_Top_Default' || nm === 'Mesh_Top') {
              mat.map = lotusTopTex;
              mat.color.set('#ffffff');
              mat.roughness = 0.90;
              mat.metalness = 0.0;
              mat.envMapIntensity = 0.08;
              mat.emissive.set('#ffffff');
              mat.emissiveMap = lotusTopTex;
              mat.emissiveIntensity = 0.16;
              mat.needsUpdate = true;
            } else if (nm === 'Mesh_WatchDial' || nm === 'Mesh_WatchStrap') {
              mat.color.set(nm === 'Mesh_WatchDial' ? '#e8ecf2' : '#dce2ea');
              mat.metalness = nm === 'Mesh_WatchDial' ? 0.95 : 0.92;
              mat.roughness = nm === 'Mesh_WatchDial' ? 0.18 : 0.24;
              mat.needsUpdate = true;
            }
          }
        }
      });

      // Measure exact rest bone directions, lengths & inner-palm normal vectors directly on the .glb skeleton
      const p0 = new THREE.Vector3();
      const p1 = new THREE.Vector3();
      const measurePairs: Array<[string, string]> = [
        ['upperarm_l', 'lowerarm_l'],
        ['lowerarm_l', 'hand_l'],
        ['hand_l', 'middle_01_l'],
        ['upperarm_r', 'lowerarm_r'],
        ['lowerarm_r', 'hand_r'],
        ['hand_r', 'middle_01_r']
      ];
      for (const [pName, cName] of measurePairs) {
        const pe = rig[pName];
        const ce = rig[cName];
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
        const he = rig[`hand_${sfx}`];
        const ie = rig[`index_01_${sfx}`];
        const me = rig[`middle_01_${sfx}`];
        const pe = rig[`pinky_01_${sfx}`];
        const te = rig[`thumb_02_${sfx}`];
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

      charSceneRoot = cloned;
      scene.add(cloned);
    });

    // Zero-GC scratch objects for 60/120Hz 2-bone analytical IK + 3D palm-frame alignment
    const _shPos = new THREE.Vector3();
    const _elPos = new THREE.Vector3();
    const _toW = new THREE.Vector3();
    const _wClamped = new THREE.Vector3();
    const _bend = new THREE.Vector3();
    const _uDir = new THREE.Vector3();
    const _lDir = new THREE.Vector3();
    const _fDir = new THREE.Vector3();
    const _pDir = new THREE.Vector3();
    const _curPalm = new THREE.Vector3();
    const _qUpper = new THREE.Quaternion();
    const _qLower = new THREE.Quaternion();
    const _qHand = new THREE.Quaternion();
    const _qTwist = new THREE.Quaternion();
    const _qParentW = new THREE.Quaternion();
    const _qTargetLocal = new THREE.Quaternion();
    const _eulLocal = new THREE.Euler();
    const _joyBallWorld = new THREE.Vector3();
    const _lPalm = new THREE.Vector3();
    const _lFing = new THREE.Vector3();
    const _lWrist = new THREE.Vector3();
    const _rPalm = new THREE.Vector3();
    const _rFing = new THREE.Vector3();
    const _rWrist = new THREE.Vector3();
    const _bendL = new THREE.Vector3(0.56, -0.80, -0.22);
    const _bendR = new THREE.Vector3(-0.56, -0.80, -0.22);

    const solveGlbArmIkAndPalm = (
      side: 'left' | 'right',
      wristPos: THREE.Vector3,
      fingerDir: THREE.Vector3,
      palmNormal: THREE.Vector3,
      bendHint: THREE.Vector3,
      slerpAlpha: number
    ) => {
      if (!charSceneRoot) return;
      const sfx = side === 'left' ? 'l' : 'r';
      const up = rig[`upperarm_${sfx}`];
      const lo = rig[`lowerarm_${sfx}`];
      const ha = rig[`hand_${sfx}`];
      if (!up || !lo || !ha || !up.restDirChar || !lo.restDirChar || !ha.restDirChar || !ha.restPalmChar) {
        return;
      }

      up.bone.updateWorldMatrix(true, false);
      up.bone.getWorldPosition(_shPos);

      const L1 = up.boneLen ?? 0.1942;
      const L2 = lo.boneLen ?? 0.1701;
      _toW.subVectors(wristPos, _shPos);
      const rawD = _toW.length();
      const minD = Math.max(0.07, Math.abs(L1 - L2) + 0.015);
      const maxD = (L1 + L2) * 0.992;
      const D = THREE.MathUtils.clamp(rawD, minD, maxD);
      if (rawD > 1e-5) _toW.divideScalar(rawD);
      else _toW.set(0, -0.5, 0.866);

      _wClamped.copy(_shPos).addScaledVector(_toW, D);

      _bend.copy(bendHint).addScaledVector(_toW, -bendHint.dot(_toW));
      if (_bend.lengthSq() < 1e-5) _bend.set(0, -1, 0);
      _bend.normalize();

      const cosA = THREE.MathUtils.clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1);
      const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
      _uDir.copy(_toW).multiplyScalar(cosA).addScaledVector(_bend, sinA).normalize();
      _lDir.copy(_wClamped).sub(_shPos).addScaledVector(_uDir, -L1);
      if (_lDir.lengthSq() > 1e-6) _lDir.normalize();
      else _lDir.copy(_uDir);

      // 1. Upperarm rotation
      _qUpper.setFromUnitVectors(up.restDirChar, _uDir);
      if (up.bone.parent) up.bone.parent.getWorldQuaternion(_qParentW);
      else _qParentW.identity();
      _qTargetLocal
        .copy(_qParentW)
        .invert()
        .multiply(_qUpper)
        .multiply(up.parentCharQuat)
        .multiply(up.restLocalQuat);
      up.bone.quaternion.slerp(_qTargetLocal, slerpAlpha);
      up.bone.updateMatrixWorld(true);

      // 2. Lowerarm rotation from ACTUAL live elbow world position straight to _wClamped,
      //    PLUS 70% of the forearm pronation/supination twist distributed onto lowerarm so Linear Blend Skinning
      //    NEVER pinches/collapses the wrist ("candy-wrapper" effect) and wrist width matches the hand naturally!
      lo.bone.getWorldPosition(_elPos);
      _lDir.subVectors(_wClamped, _elPos);
      if (_lDir.lengthSq() > 1e-6) _lDir.normalize();
      else _lDir.copy(_uDir);
      _qLower.setFromUnitVectors(lo.restDirChar, _lDir);

      // Compute target palm normal orthogonal to fingerDir for forearm pronation sharing
      _fDir.copy(fingerDir).normalize();
      _pDir.copy(palmNormal).addScaledVector(_fDir, -palmNormal.dot(_fDir));
      if (_pDir.lengthSq() < 1e-5) _pDir.set(0, -1, 0);
      _pDir.normalize();

      // Distribute 70% of the twist around _lDir onto lowerarm so the wrist only twists ~30% (zero pinching!)
      _curPalm.copy(ha.restPalmChar).applyQuaternion(_qLower);
      _curPalm.addScaledVector(_lDir, -_curPalm.dot(_lDir));
      const _pProjForearm = _pDir.clone().addScaledVector(_lDir, -_pDir.dot(_lDir));
      if (_curPalm.lengthSq() > 1e-5 && _pProjForearm.lengthSq() > 1e-5) {
        _curPalm.normalize();
        _pProjForearm.normalize();
        _qTwist.setFromUnitVectors(_curPalm, _pProjForearm);
        const _qPartialTwist = new THREE.Quaternion().slerp(_qTwist, 0.70);
        _qLower.premultiply(_qPartialTwist);
      }

      if (lo.bone.parent) lo.bone.parent.getWorldQuaternion(_qParentW);
      else _qParentW.identity();
      _qTargetLocal
        .copy(_qParentW)
        .invert()
        .multiply(_qLower)
        .multiply(lo.parentCharQuat)
        .multiply(lo.restLocalQuat);
      lo.bone.quaternion.slerp(_qTargetLocal, slerpAlpha);
      lo.bone.updateMatrixWorld(true);

      // 3. Hand 3D orthonormal frame (exact finger extension direction + remaining ~30% wrist twist!)
      _qHand.setFromUnitVectors(ha.restDirChar, _fDir);
      _curPalm.copy(ha.restPalmChar).applyQuaternion(_qHand);
      _curPalm.addScaledVector(_fDir, -_curPalm.dot(_fDir));
      if (_curPalm.lengthSq() > 1e-5) {
        _curPalm.normalize();
        _qTwist.setFromUnitVectors(_curPalm, _pDir);
        _qHand.premultiply(_qTwist);
      }
      if (ha.bone.parent) ha.bone.parent.getWorldQuaternion(_qParentW);
      else _qParentW.identity();
      _qTargetLocal
        .copy(_qParentW)
        .invert()
        .multiply(_qHand)
        .multiply(ha.parentCharQuat)
        .multiply(ha.restLocalQuat);
      ha.bone.quaternion.slerp(_qTargetLocal, slerpAlpha);
      ha.bone.updateMatrixWorld(true);
    };

    const setLocalFingerPose = (
      boneName: string,
      lx: number,
      ly: number,
      lz: number,
      alpha: number
    ) => {
      const entry = rig[boneName];
      if (!entry) return;
      entry.curAngles.x = THREE.MathUtils.lerp(entry.curAngles.x, lx, alpha);
      entry.curAngles.y = THREE.MathUtils.lerp(entry.curAngles.y, ly, alpha);
      entry.curAngles.z = THREE.MathUtils.lerp(entry.curAngles.z, lz, alpha);
      _eulLocal.set(entry.curAngles.x, entry.curAngles.y, entry.curAngles.z, 'XYZ');
      _qTargetLocal.setFromEuler(_eulLocal);
      _qTargetLocal.premultiply(entry.restLocalQuat);
      entry.bone.quaternion.slerp(_qTargetLocal, Math.min(1, alpha * 1.35));
    };

    const onResize = () => {
      if (!host) return;
      const w = host.clientWidth || window.innerWidth;
      const h = Math.max(1, host.clientHeight || 220);
      layout = syncCameraAndControlsLayout(w / h);
      if (joystickBaseGroup) joystickBaseGroup.position.x = layout.joyPosX;
      if (fireButtonGroup) fireButtonGroup.position.x = -layout.btnPosX;
      coinSlotBox.position.x = -(layout.btnPosX + 0.118);
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let last = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now * 0.001;
      const lv = liveRef.current;

      accentGlowMat.color.set(lv.accentColor);
      accentGlowMat.emissive.set(lv.accentColor);
      tableGlowLight.color.set(lv.accentColor);
      plushMat.color.set(lv.plushieColor);

      lv.pressPulse = Math.max(0, lv.pressPulse - dt * 7.2);
      const slap = Math.sin(lv.pressPulse * Math.PI * 0.65);
      const breath = Math.sin(t * 2.1) * 0.0025;
      const ikAlpha = Math.min(1, dt * 22);
      const fingerAlpha = Math.min(1, dt * 20);

      activeCoinMesh.visible = false;
      wonTokensCluster.visible = false;
      wonPlushieGroup.visible = false;

      if (variant === 'joystick_console') {
        // 1. Tilt 3D Ball-Top Joystick in character space (+X = screen-left, -X = screen-right, +Z = forward)
        if (joystickPivot) {
          const targetRotZ = THREE.MathUtils.clamp(lv.joyX, -1, 1) * 0.38;
          const targetRotX = THREE.MathUtils.clamp(lv.joyY, -1, 1) * 0.32;
          joystickPivot.rotation.z = THREE.MathUtils.lerp(
            joystickPivot.rotation.z,
            targetRotZ,
            Math.min(1, dt * 18)
          );
          joystickPivot.rotation.x = THREE.MathUtils.lerp(
            joystickPivot.rotation.x,
            targetRotX,
            Math.min(1, dt * 18)
          );
          joystickPivot.updateMatrixWorld(true);
          _joyBallWorld.set(0, 0.066, 0);
          joystickPivot.localToWorld(_joyBallWorld);
        } else {
          _joyBallWorld.set(layout.joyPosX, 1.053, 0.275);
        }

        // LEFT HAND: Ergonomic straight-wrist top-cup arcade grip resting cleanly over the ball-top joystick!
        // Fingers point forward & gently inward (-X) aligned with the left forearm (zero sideways wrist kink!),
        // palm cups downward & slightly inward over the joystick sphere.
        const jx = THREE.MathUtils.clamp(lv.joyX, -1, 1);
        const jy = THREE.MathUtils.clamp(lv.joyY, -1, 1);
        _lPalm.set(-0.38 - jx * 0.12, -0.90, -0.20 - jy * 0.10).normalize();
        _lFing.set(-0.16 + jx * 0.06, -0.14 + breath, 0.975);
        _lFing.addScaledVector(_lPalm, -_lFing.dot(_lPalm)).normalize();
        _lWrist
          .copy(_joyBallWorld)
          .addScaledVector(_lPalm, -0.024)
          .addScaledVector(_lFing, -0.072);
        solveGlbArmIkAndPalm('left', _lWrist, _lFing, _lPalm, _bendL, ikAlpha);

        // 4 left fingers curled smoothly around the front-top curve of the joystick ball, thumb resting naturally on side
        const cBase = [0.62, 0.68, 0.72, 0.76];
        for (let fi = 0; fi < 4; fi++) {
          const fn = FINGER_NAMES[fi];
          const c = cBase[fi];
          setLocalFingerPose(`${fn}_01_l`, c, 0, 0, fingerAlpha);
          setLocalFingerPose(`${fn}_02_l`, c + 0.14, 0, 0, fingerAlpha);
          setLocalFingerPose(`${fn}_03_l`, c - 0.08, 0, 0, fingerAlpha);
        }
        setLocalFingerPose('thumb_01_l', 0.34, 0.24, -0.20, fingerAlpha);
        setLocalFingerPose('thumb_02_l', 0.42, 0, 0, fingerAlpha);
        setLocalFingerPose('thumb_03_l', 0.28, 0, 0, fingerAlpha);

        // Depress & flare the round illuminated table push-button whenever slapped!
        if (actionBtnDome) {
          actionBtnDome.position.y = 0.009 - slap * 0.0075;
          fireButtonDomeMat.emissiveIntensity = 1.15 + slap * 1.95;
        }

        // RIGHT HAND: Either inserting Xèng / scooping prize OR slapping the round push-button on the table!
        if (lv.coinAnim > 0) {
          lv.coinAnim += dt / 0.82;
          const p = Math.min(1, lv.coinAnim);
          const slotX = -(layout.btnPosX + 0.118);
          const btnX = -layout.btnPosX;

          if (p < 0.60) {
            const u = p / 0.60;
            const ease = u * u * (3 - 2 * u);
            const hx = THREE.MathUtils.lerp(btnX - 0.02, slotX + 0.015, ease);
            const hy = 1.022 + Math.sin(u * Math.PI) * 0.032;
            const hz = THREE.MathUtils.lerp(0.21, 0.255, ease);

            _rPalm.set(0.68, -0.58, -0.44).normalize();
            _rFing.set(-0.22, -0.06, 0.97).addScaledVector(_rPalm, -0.1).normalize();
            _rWrist.set(hx, hy, hz).addScaledVector(_rFing, -0.072);
            solveGlbArmIkAndPalm('right', _rWrist, _rFing, _rPalm, _bendR, ikAlpha);

            // Pinch gold Xèng between right thumb & index finger
            setLocalFingerPose('index_01_r', 0.52, 0, 0, fingerAlpha);
            setLocalFingerPose('index_02_r', 0.62, 0, 0, fingerAlpha);
            setLocalFingerPose('index_03_r', 0.35, 0, 0, fingerAlpha);
            for (const fn of ['middle', 'ring', 'pinky'] as const) {
              setLocalFingerPose(`${fn}_01_r`, 0.72, 0, 0, fingerAlpha);
              setLocalFingerPose(`${fn}_02_r`, 0.85, 0, 0, fingerAlpha);
              setLocalFingerPose(`${fn}_03_r`, 0.65, 0, 0, fingerAlpha);
            }
            setLocalFingerPose('thumb_01_r', 0.44, -0.32, 0.28, fingerAlpha);
            setLocalFingerPose('thumb_02_r', 0.46, 0, 0, fingerAlpha);

            activeCoinMesh.visible = true;
            activeCoinMesh.position.set(hx - 0.004, hy - 0.004, hz + 0.012);
            activeCoinMesh.rotation.y = u * 0.9;
          } else {
            const u = (p - 0.60) / 0.40;
            const hx = THREE.MathUtils.lerp(slotX + 0.015, btnX, u);
            const hy = THREE.MathUtils.lerp(1.028, 1.026, u);
            const hz = THREE.MathUtils.lerp(0.255, 0.275, u);
            _rPalm.set(0.06, -0.98, -0.18).normalize();
            _rFing.set(0.08, -0.15, 0.98).addScaledVector(_rPalm, -0.1).normalize();
            _rWrist.set(hx, hy, hz).addScaledVector(_rFing, -0.086);
            solveGlbArmIkAndPalm('right', _rWrist, _rFing, _rPalm, _bendR, ikAlpha);
          }
          if (lv.coinAnim >= 1) lv.coinAnim = 0;
        } else if (lv.winPlushieAnim > 0) {
          lv.winPlushieAnim += dt / 1.25;
          const p = Math.min(1, lv.winPlushieAnim);
          const lift = Math.sin(p * Math.PI);
          const hx = -layout.btnPosX * 0.45;
          const hy = 0.98 + lift * 0.13;
          const hz = 0.25 - lift * 0.04;
          _rPalm.set(0.25, 0.72, -0.64).normalize();
          _rFing.set(0.08, 0.12, 0.98).addScaledVector(_rPalm, -0.1).normalize();
          _rWrist.set(hx, hy, hz).addScaledVector(_rFing, -0.075);
          solveGlbArmIkAndPalm('right', _rWrist, _rFing, _rPalm, _bendR, ikAlpha);
          for (const fn of FINGER_NAMES) {
            setLocalFingerPose(`${fn}_01_r`, 0.48, 0, 0, fingerAlpha);
            setLocalFingerPose(`${fn}_02_r`, 0.56, 0, 0, fingerAlpha);
          }
          if (p > 0.22 && p < 0.88) {
            wonPlushieGroup.visible = true;
            wonPlushieGroup.position.set(hx, hy + 0.025, hz + 0.01);
            wonPlushieGroup.rotation.y = Math.sin(p * 8) * 0.25;
          }
          if (lv.winPlushieAnim >= 1) lv.winPlushieAnim = 0;
        } else if (lv.winTokenAnim > 0) {
          lv.winTokenAnim += dt / 1.05;
          const p = Math.min(1, lv.winTokenAnim);
          const lift = Math.sin(p * Math.PI);
          const hx = -layout.btnPosX - 0.04;
          const hy = 0.99 + lift * 0.11;
          const hz = 0.25 - lift * 0.03;
          _rPalm.set(0.18, 0.84, -0.50).normalize();
          _rFing.set(0.04, 0.10, 0.99).addScaledVector(_rPalm, -0.1).normalize();
          _rWrist.set(hx, hy, hz).addScaledVector(_rFing, -0.075);
          solveGlbArmIkAndPalm('right', _rWrist, _rFing, _rPalm, _bendR, ikAlpha);
          if (p > 0.22 && p < 0.86) {
            wonTokensCluster.visible = true;
            wonTokensCluster.position.set(hx, hy + 0.02, hz + 0.01);
            wonTokensCluster.rotation.y = p * 3.0;
          }
          if (lv.winTokenAnim >= 1) lv.winTokenAnim = 0;
        } else {
          // Pronated right palm poised gracefully above the round table push-button & pressing cleanly on tap!
          const btnX = -layout.btnPosX;
          const btnTopY = 1.006;
          const hoverY = btnTopY + 0.019 - slap * 0.019 + breath;

          _rPalm.set(0.10, -0.97, -0.20).normalize();
          _rFing.set(0.06, -0.18 - slap * 0.18, 0.98);
          _rFing.addScaledVector(_rPalm, -_rFing.dot(_rPalm)).normalize();
          // Place fingertips/pads centered cleanly over (-btnPosX, hoverY, 0.275)
          _rWrist
            .set(btnX, hoverY, 0.276)
            .addScaledVector(_rFing, -0.088);
          solveGlbArmIkAndPalm('right', _rWrist, _rFing, _rPalm, _bendR, ikAlpha);

          // Natural relaxed arched fingers pressing gently onto the round button dome
          const slapFlatten = slap * 0.10;
          setLocalFingerPose('index_01_r', 0.24 - slapFlatten, 0, 0, fingerAlpha);
          setLocalFingerPose('index_02_r', 0.28 - slapFlatten, 0, 0, fingerAlpha);
          setLocalFingerPose('index_03_r', 0.16 - slapFlatten * 0.6, 0, 0, fingerAlpha);

          setLocalFingerPose('middle_01_r', 0.26 - slapFlatten, 0, 0, fingerAlpha);
          setLocalFingerPose('middle_02_r', 0.30 - slapFlatten, 0, 0, fingerAlpha);
          setLocalFingerPose('middle_03_r', 0.18 - slapFlatten * 0.6, 0, 0, fingerAlpha);

          setLocalFingerPose('ring_01_r', 0.28 - slapFlatten, 0, 0, fingerAlpha);
          setLocalFingerPose('ring_02_r', 0.32 - slapFlatten, 0, 0, fingerAlpha);
          setLocalFingerPose('ring_03_r', 0.18 - slapFlatten * 0.6, 0, 0, fingerAlpha);

          setLocalFingerPose('pinky_01_r', 0.30 - slapFlatten, 0, 0, fingerAlpha);
          setLocalFingerPose('pinky_02_r', 0.34 - slapFlatten, 0, 0, fingerAlpha);
          setLocalFingerPose('pinky_03_r', 0.20 - slapFlatten * 0.6, 0, 0, fingerAlpha);

          setLocalFingerPose('thumb_01_r', 0.22, -0.18, 0.12, fingerAlpha);
          setLocalFingerPose('thumb_02_r', 0.24, 0, 0, fingerAlpha);
          setLocalFingerPose('thumb_03_r', 0.14, 0, 0, fingerAlpha);
        }
      } else if (variant === 'gun_pink_pistol' && gunPivot) {
        // =====================================================================
        // TWO-HANDED WEAVER / ISOSCELES GRIP ON 3D PINK ARCADE PISTOL ("Súng lục hồng")
        // - Right hand wraps angled pink grip + right index finger squeezes trigger!
        // - Left support hand cups snugly around right fingers & left grip panel!
        // - All palm/finger axes transform through gunPivot.quaternion for 0.0mm slip!
        // =====================================================================
        const yaw = -THREE.MathUtils.clamp(lv.joyX, -1, 1) * 0.34;
        const pitch = THREE.MathUtils.clamp(lv.joyY, -1, 1) * 0.22 - slap * 0.15;
        const recoilZ = -slap * 0.030;
        gunPivot.rotation.set(pitch, yaw, -lv.joyX * 0.04);
        gunPivot.position.set(yaw * 0.035, 1.124 + breath, 0.245 + recoilZ);
        gunPivot.updateMatrixWorld(true);

        if (pistolSlideGroup) {
          pistolSlideGroup.position.z = -slap * 0.028;
        }
        if (gunTriggerMesh) {
          gunTriggerMesh.rotation.x = -0.32 + slap * 0.34;
        }
        if (muzzleFlashStar) {
          muzzleFlashStar.visible = lv.pressPulse > 0.45;
          muzzleFlashStar.rotation.z = t * 30;
          const fs = 0.82 + slap * 0.42;
          muzzleFlashStar.scale.set(fs, fs, 1);
        }

        const gunQuat = gunPivot.quaternion;
        const gunIkAlpha = Math.min(1, dt * 34);

        // Left support hand cupping left side of pink pistol grip & wrapping over right fingers
        _lPalm.set(-0.89, 0.10, 0.44).normalize().applyQuaternion(gunQuat);
        _lFing.set(-0.41, -0.12, 0.90);
        _lFing.addScaledVector(new THREE.Vector3(-0.89, 0.10, 0.44).normalize(), 0).normalize().applyQuaternion(gunQuat);
        _lFing.addScaledVector(_lPalm, -_lFing.dot(_lPalm)).normalize();
        const gripSupportL = _joyBallWorld.set(0.008, -0.062, -0.016);
        gunPivot.localToWorld(gripSupportL);
        _lWrist
          .copy(gripSupportL)
          .addScaledVector(_lFing, -0.075)
          .addScaledVector(_lPalm, -0.023);
        solveGlbArmIkAndPalm('left', _lWrist, _lFing, _lPalm, _bendL, gunIkAlpha);

        for (const fn of FINGER_NAMES) {
          setLocalFingerPose(`${fn}_01_l`, 0.90, 0, 0, fingerAlpha);
          setLocalFingerPose(`${fn}_02_l`, 1.14, 0, 0, fingerAlpha);
          setLocalFingerPose(`${fn}_03_l`, 0.84, 0, 0, fingerAlpha);
        }
        // Thumbs-forward tactical support thumb along left frame rail
        setLocalFingerPose('thumb_01_l', 0.20, 0.24, -0.16, fingerAlpha);
        setLocalFingerPose('thumb_02_l', 0.18, 0, 0, fingerAlpha);
        setLocalFingerPose('thumb_03_l', 0.12, 0, 0, fingerAlpha);

        // Right hand: either briefly inserting Xèng coin into right coin slot OR locked on pink pistol grip + trigger!
        if (lv.coinAnim > 0) {
          lv.coinAnim += dt / 0.78;
          const p = Math.min(1, lv.coinAnim);
          const slotX = -(layout.btnPosX + 0.118);
          if (p < 0.62) {
            const u = p / 0.62;
            const ease = u * u * (3 - 2 * u);
            const hx = THREE.MathUtils.lerp(-0.04, slotX + 0.015, ease);
            const hy = THREE.MathUtils.lerp(1.06, 1.022, ease) + Math.sin(u * Math.PI) * 0.03;
            const hz = THREE.MathUtils.lerp(0.20, 0.255, ease);
            _rPalm.set(0.68, -0.58, -0.44).normalize();
            _rFing.set(-0.22, -0.06, 0.97).addScaledVector(_rPalm, -0.1).normalize();
            _rWrist.set(hx, hy, hz).addScaledVector(_rFing, -0.072);
            solveGlbArmIkAndPalm('right', _rWrist, _rFing, _rPalm, _bendR, gunIkAlpha);
            activeCoinMesh.visible = true;
            activeCoinMesh.position.set(hx - 0.004, hy - 0.004, hz + 0.012);
            activeCoinMesh.rotation.y = u * 0.9;
          }
          if (lv.coinAnim >= 1) lv.coinAnim = 0;
        } else {
          _rPalm.set(0.91, -0.06, 0.41).normalize().applyQuaternion(gunQuat);
          _rFing.set(0.38, -0.14, 0.91).normalize().applyQuaternion(gunQuat);
          _rFing.addScaledVector(_rPalm, -_rFing.dot(_rPalm)).normalize();
          const gripMainR = _joyBallWorld.set(-0.003, -0.056, -0.025);
          gunPivot.localToWorld(gripMainR);
          _rWrist
            .copy(gripMainR)
            .addScaledVector(_rFing, -0.073)
            .addScaledVector(_rPalm, -0.019);
          solveGlbArmIkAndPalm('right', _rWrist, _rFing, _rPalm, _bendR, gunIkAlpha);

          // Right index finger inside trigger guard squeezing trigger; middle/ring/pinky wrapped around pink grip!
          setLocalFingerPose('index_01_r', 0.28 + slap * 0.36, 0, 0, fingerAlpha);
          setLocalFingerPose('index_02_r', 0.50 + slap * 0.28, 0, 0, fingerAlpha);
          setLocalFingerPose('index_03_r', 0.22 + slap * 0.16, 0, 0, fingerAlpha);
          for (const fn of ['middle', 'ring', 'pinky'] as const) {
            setLocalFingerPose(`${fn}_01_r`, 0.94, 0, 0, fingerAlpha);
            setLocalFingerPose(`${fn}_02_r`, 1.18, 0, 0, fingerAlpha);
            setLocalFingerPose(`${fn}_03_r`, 0.88, 0, 0, fingerAlpha);
          }
          setLocalFingerPose('thumb_01_r', 0.36, -0.26, 0.24, fingerAlpha);
          setLocalFingerPose('thumb_02_r', 0.38, 0, 0, fingerAlpha);
          setLocalFingerPose('thumb_03_r', 0.22, 0, 0, fingerAlpha);
        }
      } else if (variant === 'gun_turret_chrome' && gunPivot) {
        const yaw = -THREE.MathUtils.clamp(lv.joyX, -1, 1) * 0.34;
        const pitch = THREE.MathUtils.clamp(lv.joyY, -1, 1) * 0.20 - slap * 0.10;
        const recoilZ = -slap * 0.036;
        gunPivot.rotation.set(pitch, yaw, 0);
        gunPivot.position.set(yaw * 0.025, 1.078 + breath, 0.272 + recoilZ);
        gunPivot.updateMatrixWorld(true);
        if (muzzleFlashStar) {
          muzzleFlashStar.visible = lv.pressPulse > 0.45;
          muzzleFlashStar.rotation.z = t * 28;
        }

        const gunQuat = gunPivot.quaternion;
        const gunIkAlpha = Math.min(1, dt * 34);

        // Both palms wrap coaxially around the left & right curved chrome spade handles
        _lPalm.set(-0.92, -0.10, 0.38).normalize().applyQuaternion(gunQuat);
        _lFing.set(0.36, -0.16, 0.92).normalize().applyQuaternion(gunQuat);
        _lFing.addScaledVector(_lPalm, -_lFing.dot(_lPalm)).normalize();
        const gripL = _joyBallWorld.set(0.084, -0.006, -0.086);
        gunPivot.localToWorld(gripL);
        _lWrist.copy(gripL).addScaledVector(_lFing, -0.074).addScaledVector(_lPalm, -0.020);
        solveGlbArmIkAndPalm('left', _lWrist, _lFing, _lPalm, _bendL, gunIkAlpha);

        _rPalm.set(0.92, -0.10, 0.38).normalize().applyQuaternion(gunQuat);
        _rFing.set(-0.36, -0.16, 0.92).normalize().applyQuaternion(gunQuat);
        _rFing.addScaledVector(_rPalm, -_rFing.dot(_rPalm)).normalize();
        const gripR = _joyBallWorld.set(-0.084, -0.006, -0.086);
        gunPivot.localToWorld(gripR);
        _rWrist.copy(gripR).addScaledVector(_rFing, -0.074).addScaledVector(_rPalm, -0.020);
        solveGlbArmIkAndPalm('right', _rWrist, _rFing, _rPalm, _bendR, gunIkAlpha);

        for (const sfx of ['l', 'r'] as const) {
          for (const fn of FINGER_NAMES) {
            setLocalFingerPose(`${fn}_01_${sfx}`, 0.92, 0, 0, fingerAlpha);
            setLocalFingerPose(`${fn}_02_${sfx}`, 1.15, 0, 0, fingerAlpha);
            setLocalFingerPose(`${fn}_03_${sfx}`, 0.86, 0, 0, fingerAlpha);
          }
          const sgn = sfx === 'l' ? 1 : -1;
          setLocalFingerPose(`thumb_01_${sfx}`, 0.46, sgn * 0.34, -sgn * 0.32, fingerAlpha);
          setLocalFingerPose(`thumb_02_${sfx}`, 0.56, 0, 0, fingerAlpha);
        }
      } else if (variant === 'gun_ar_sniper' && gunPivot) {
        // =====================================================================
        // MARKSMAN GRIP ON 3D SCOPED AR SNIPER RIFLE ("Súng trường ngắm" Photo 8)
        // - Buttstock tucked toward right shoulder (-X)
        // - Right hand grips angled sniper pistol grip + right index finger squeezes trigger!
        // - Left hand supinates forward underneath the M-LOK forend cradling the handguard!
        // =====================================================================
        const yaw = -THREE.MathUtils.clamp(lv.joyX, -1, 1) * 0.30;
        const pitch = THREE.MathUtils.clamp(lv.joyY, -1, 1) * 0.19 - slap * 0.12;
        const recoilZ = -slap * 0.038;
        gunPivot.rotation.set(pitch, yaw, -lv.joyX * 0.025);
        gunPivot.position.set(-0.042 + yaw * 0.040, 1.132 + breath, 0.212 + recoilZ);
        gunPivot.updateMatrixWorld(true);

        if (gunTriggerMesh) {
          gunTriggerMesh.rotation.x = -0.30 + slap * 0.34;
        }
        if (muzzleFlashStar) {
          muzzleFlashStar.visible = lv.pressPulse > 0.45;
          muzzleFlashStar.rotation.z = t * 24;
          const fs = 0.85 + slap * 0.45;
          muzzleFlashStar.scale.set(fs, fs, 1);
        }

        const gunQuat = gunPivot.quaternion;
        const gunIkAlpha = Math.min(1, dt * 34);

        // Left hand supinated underneath the M-LOK forend handguard (thumb wraps left, 4 fingers wrap bottom & right!)
        _lPalm.set(-0.46, 0.87, 0.16).normalize().applyQuaternion(gunQuat);
        _lFing.set(-0.36, -0.34, 0.87).normalize().applyQuaternion(gunQuat);
        _lFing.addScaledVector(_lPalm, -_lFing.dot(_lPalm)).normalize();
        const forendL = _joyBallWorld.set(0.004, -0.022, 0.122);
        gunPivot.localToWorld(forendL);
        _lWrist
          .copy(forendL)
          .addScaledVector(_lFing, -0.074)
          .addScaledVector(_lPalm, -0.022);
        solveGlbArmIkAndPalm('left', _lWrist, _lFing, _lPalm, _bendL, gunIkAlpha);

        for (const fn of FINGER_NAMES) {
          setLocalFingerPose(`${fn}_01_l`, 0.82, 0, 0, fingerAlpha);
          setLocalFingerPose(`${fn}_02_l`, 1.04, 0, 0, fingerAlpha);
          setLocalFingerPose(`${fn}_03_l`, 0.78, 0, 0, fingerAlpha);
        }
        setLocalFingerPose('thumb_01_l', 0.38, 0.28, -0.24, fingerAlpha);
        setLocalFingerPose('thumb_02_l', 0.44, 0, 0, fingerAlpha);
        setLocalFingerPose('thumb_03_l', 0.26, 0, 0, fingerAlpha);

        // Right hand: coin-insert pinch when starting new Xèng round, otherwise locked on sniper pistol grip + trigger!
        if (lv.coinAnim > 0) {
          lv.coinAnim += dt / 0.78;
          const p = Math.min(1, lv.coinAnim);
          const slotX = -(layout.btnPosX + 0.118);
          if (p < 0.62) {
            const u = p / 0.62;
            const ease = u * u * (3 - 2 * u);
            const hx = THREE.MathUtils.lerp(-0.08, slotX + 0.015, ease);
            const hy = THREE.MathUtils.lerp(1.06, 1.022, ease) + Math.sin(u * Math.PI) * 0.03;
            const hz = THREE.MathUtils.lerp(0.18, 0.255, ease);
            _rPalm.set(0.68, -0.58, -0.44).normalize();
            _rFing.set(-0.22, -0.06, 0.97).addScaledVector(_rPalm, -0.1).normalize();
            _rWrist.set(hx, hy, hz).addScaledVector(_rFing, -0.072);
            solveGlbArmIkAndPalm('right', _rWrist, _rFing, _rPalm, _bendR, gunIkAlpha);
            activeCoinMesh.visible = true;
            activeCoinMesh.position.set(hx - 0.004, hy - 0.004, hz + 0.012);
            activeCoinMesh.rotation.y = u * 0.9;
          }
          if (lv.coinAnim >= 1) lv.coinAnim = 0;
        } else {
          _rPalm.set(0.92, -0.08, 0.38).normalize().applyQuaternion(gunQuat);
          _rFing.set(0.35, -0.14, 0.93).normalize().applyQuaternion(gunQuat);
          _rFing.addScaledVector(_rPalm, -_rFing.dot(_rPalm)).normalize();
          const gripR = _joyBallWorld.set(-0.003, -0.056, -0.036);
          gunPivot.localToWorld(gripR);
          _rWrist
            .copy(gripR)
            .addScaledVector(_rFing, -0.073)
            .addScaledVector(_rPalm, -0.019);
          solveGlbArmIkAndPalm('right', _rWrist, _rFing, _rPalm, _bendR, gunIkAlpha);

          setLocalFingerPose('index_01_r', 0.28 + slap * 0.36, 0, 0, fingerAlpha);
          setLocalFingerPose('index_02_r', 0.50 + slap * 0.26, 0, 0, fingerAlpha);
          setLocalFingerPose('index_03_r', 0.22 + slap * 0.16, 0, 0, fingerAlpha);
          for (const fn of ['middle', 'ring', 'pinky'] as const) {
            setLocalFingerPose(`${fn}_01_r`, 0.94, 0, 0, fingerAlpha);
            setLocalFingerPose(`${fn}_02_r`, 1.16, 0, 0, fingerAlpha);
            setLocalFingerPose(`${fn}_03_r`, 0.86, 0, 0, fingerAlpha);
          }
          setLocalFingerPose('thumb_01_r', 0.40, -0.28, 0.26, fingerAlpha);
          setLocalFingerPose('thumb_02_r', 0.42, 0, 0, fingerAlpha);
          setLocalFingerPose('thumb_03_r', 0.24, 0, 0, fingerAlpha);
        }
      }

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      fallbackSkinTex.dispose();
      refinedNeutralSkinTex?.dispose();
      lotusTopTex?.dispose();
      for (const g of clonedGeomsToDispose) g.dispose();
      for (const m of clonedMatsToDispose) m.dispose();
      for (const d of extraDisposables) d.dispose();
      chromeMat.dispose();
      darkMetalMat.dispose();
      consoleDeckMat.dispose();
      goldCoinMat.dispose();
      accentGlowMat.dispose();
      fireButtonDomeMat.dispose();
      plushMat.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentElement) {
        renderer.domElement.parentElement.removeChild(renderer.domElement);
      }
    };
  }, [variant]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      data-testid="arcade-pov-arms-3d"
      style={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 0,
        height: 'min(265px, 32dvh)',
        pointerEvents: 'none',
        zIndex: 91
      }}
    />
  );
}
