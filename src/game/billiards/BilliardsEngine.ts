import * as THREE from 'three';
import { preloadSafeGLTF } from '../../scene/safeTextureLoader';
import { BilliardsCharacterRig3D } from './BilliardsCharacterRig3D';
import { BilliardsNpcRig3D } from './BilliardsNpcRig3D';
import { billiardsAudio } from './audio';
import {
  createRegulationRackBalls,
  isValidCueBallPlacement,
  predictAimGuideline,
  stepBilliardsPhysics,
  strikeCueBall,
  TABLE_POCKETS,
  type BallBody,
  type StepPhysicsEvents
} from './physics';
import {
  BALL_REST_Y,
  BILLIARDS_MODELS,
  WPA_SPECS,
  type AssignedGroup,
  type BilliardsChallengerNpcSpec,
  type BilliardsHudSnapshot,
  type BilliardsPhase,
  type BilliardsPlayerStance,
  type BilliardsViewMode,
  type CueHandControlMode,
  type TurnOwner
} from './types';

const R = WPA_SPECS.ballRadiusM;

export interface BilliardsEngineCallbacks {
  onHudUpdate: (snapshot: BilliardsHudSnapshot) => void;
  onMatchWinReward?: (tokensWon: number) => void;
}

/** Creates a brighter architectural stone-tile playing floor texture ("sáng màu đá lát hơn 1 chút") fading smoothly into the dark outer void */
function createPlayingZoneFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#04060b';
  ctx.fillRect(0, 0, 512, 512);

  // Warm-neutral medium-light architectural stone-slate base illuminated by the 2 overhead golden lamps
  const baseGrad = ctx.createRadialGradient(256, 256, 24, 256, 256, 246);
  baseGrad.addColorStop(0.0, '#788292');
  baseGrad.addColorStop(0.42, '#626c7d');
  baseGrad.addColorStop(0.72, '#343c4b');
  baseGrad.addColorStop(1.0, '#04060b');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Natural stone tile grid (64x64 stone pavers with subtle per-tile tonal variation & mineral grain)
  const tile = 42;
  for (let y = 0; y < 512; y += tile) {
    for (let x = 0; x < 512; x += tile) {
      const h = ((x * 17 + y * 31) % 19) - 9;
      ctx.fillStyle = h >= 0 ? `rgba(241, 245, 249, ${(h * 0.006).toFixed(3)})` : `rgba(15, 23, 42, ${(-h * 0.007).toFixed(3)})`;
      ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);
    }
  }

  // Crisp stone grout lines + subtle highlight bevel
  ctx.strokeStyle = 'rgba(20, 26, 36, 0.42)';
  ctx.lineWidth = 1.4;
  for (let p = 0; p <= 512; p += tile) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  // Fine natural stone mineral speckles
  for (let i = 0; i < 520; i++) {
    const sx = (i * 137.5) % 512;
    const sy = (i * 89.3) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.055)' : 'rgba(15, 23, 42, 0.075)';
    ctx.fillRect(sx, sy, 2, 2);
  }

  // Smooth outer radial fade into #04060b deep arena background
  const mask = ctx.createRadialGradient(256, 256, 134, 256, 256, 252);
  mask.addColorStop(0.0, 'rgba(4, 6, 11, 0.0)');
  mask.addColorStop(0.62, 'rgba(4, 6, 11, 0.22)');
  mask.addColorStop(0.86, 'rgba(4, 6, 11, 0.82)');
  mask.addColorStop(1.0, 'rgba(4, 6, 11, 1.0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft-penumbra floor shadow + 6-leg contact AO cast directly beneath the Billiards table by the 2 overhead golden lamps */
function createTableUnderShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 256);

  // Soft elliptical-rectangular table body umbra & penumbra
  ctx.save();
  ctx.filter = 'blur(18px)';
  ctx.fillStyle = 'rgba(4, 7, 14, 0.68)';
  ctx.beginPath();
  ctx.roundRect(62, 42, 388, 172, 38);
  ctx.fill();
  ctx.filter = 'blur(9px)';
  ctx.fillStyle = 'rgba(2, 4, 9, 0.42)';
  ctx.beginPath();
  ctx.roundRect(88, 58, 336, 140, 26);
  ctx.fill();
  ctx.restore();

  // 6 concentrated contact AO pools around the 6 fluted pedestal legs
  for (const lx of [104, 256, 408]) {
    for (const ly of [64, 192]) {
      const g = ctx.createRadialGradient(lx, ly, 3, lx, ly, 30);
      g.addColorStop(0.0, 'rgba(0, 0, 0, 0.78)');
      g.addColorStop(0.5, 'rgba(2, 4, 10, 0.36)');
      g.addColorStop(1.0, 'rgba(2, 4, 10, 0.0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, 30, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Vertical warm amber-gold translucent gradient for the 2 suspended golden funnel lamp glow cones */
function createGoldenVolumetricConeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, 'rgba(255, 232, 165, 0.36)');
  g.addColorStop(0.26, 'rgba(255, 212, 118, 0.22)');
  g.addColorStop(0.62, 'rgba(245, 178, 66, 0.08)');
  g.addColorStop(1.0, 'rgba(245, 158, 11, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class BilliardsEngine {
  private host: HTMLElement;
  private callbacks: BilliardsEngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private arenaBgColor = new THREE.Color('#04060b');

  private characterRig: BilliardsCharacterRig3D | null = null;
  private npcRig: BilliardsNpcRig3D | null = null;
  private activePostureLabelVi = 'Tư thế cơ thủ chuẩn 90°–30°';
  private rafId: number | null = null;
  private disposed = false;
  private lastFrameMs = 0;

  // View Mode & Player Walk / Stance State
  private viewMode: BilliardsViewMode = 'arena_3d';
  private playerStance: BilliardsPlayerStance = 'walking';
  private stanceTransitionSec = 0;
  private nearCueBall = true;

  // Player 3D Walk-Around Coordinates (starts at closest perimeter spot behind white cue ball!)
  private playerX = -(WPA_SPECS.outerApronHalfX + 0.36);
  private playerZ = 0.0;
  private playerRotY = Math.PI * 0.5;
  private moveInputX = 0;
  private moveInputY = 0;
  private currentWalkSpeed = 0;

  // 3D Arena Orbit, Zoom & Close Cue-Ball Rolling Chase Camera State
  private orbitYaw = Math.PI; // camera at -X looking +X across the table
  private orbitPitch = 0.46;
  private orbitDist = 3.35;
  private targetOrbitYaw = Math.PI;
  private targetOrbitPitch = 0.46;
  private targetOrbitDist = 3.35;
  private lastCueRollDirX = 1;
  private lastCueRollDirZ = 0;
  private simChaseDist = 0.84;
  private simChaseYawOffset = 0;
  private strikeOriginCueX = 0;
  private strikeOriginCueZ = 0;
  private smoothCamFocus = new THREE.Vector3(-0.6, 0.96, 0);
  private smoothCamPos = new THREE.Vector3(-3.8, 2.35, 0);
  private hudEmitAccumSec = 0;

  // Players & Match State
  private playerName: string;
  private playerLevel = 52;
  private npc: BilliardsChallengerNpcSpec;
  private phase: BilliardsPhase = 'loading';
  private turn: TurnOwner = 'player';
  private isBreakShot = true;
  private ballInHand = true;
  private playerGroup: AssignedGroup = 'unassigned';
  private npcGroup: AssignedGroup = 'unassigned';
  private playerPottedCount = 0;
  private npcPottedCount = 0;
  private playerScore = 0;
  private npcScore = 0;
  private collectorRailBalls: number[] = [];
  private bannerText = 'Đang tải không gian bàn Bi-a chuyên nghiệp...';
  private foulReason: string | null = null;
  private winner: TurnOwner | null = null;
  private winReason: string | null = null;

  // Cue Aim, Spin & Strike Controls
  private aimAngle = 0; // 0 = +X toward Foot Spot triangle rack
  private spinX = 0; // -1..1 left/right English
  private spinY = 0; // -1..1 bottom draw / top follow
  private elevationDeg = 4; // 3..28 degrees
  private pullPower = 0; // 0..1 live pullback
  private pendingStrikePower = 0.65;
  private strikeAnimProgress = 0;
  private strikePullPeak = 0;

  // Physics & Shot Tracking
  private balls: BallBody[] = [];
  private shotEvents: StepPhysicsEvents = this.freshShotEvents();

  // 3D Scene Objects
  private pendantLampVisuals = new THREE.Group();
  private floorTex: THREE.CanvasTexture | null = null;
  private tableShadowTex: THREE.CanvasTexture | null = null;
  private coneGlowTex: THREE.CanvasTexture | null = null;
  private ballMeshes = new Map<number, THREE.Object3D>();
  private ballShadows = new Map<number, THREE.Mesh>();
  private cuePivot = new THREE.Group();
  private cueTiltGroup = new THREE.Group();
  private cueMeshHolder = new THREE.Group();
  private guidelineGroup = new THREE.Group();
  private aimLine!: THREE.Line;
  private objectLine!: THREE.Line;
  private deflectLine!: THREE.Line;
  private ghostRing!: THREE.Mesh;
  private ballInHandHalo!: THREE.Mesh;
  private breakDirArrow!: THREE.Group;

  // Pointer, Interactive Cue-Hand Grab/Pull & Multi-Touch Interaction
  private isDraggingCueBall = false;
  private isGrabbingCueShaft = false;
  private isAimDragging = false;
  private isOrbitDragging = false;
  private cueHandMode: CueHandControlMode = 'idle';
  private cueHandScreenX = 0;
  private cueHandScreenY = 0;
  private cueHandAngleDeg = -90;
  private cueGrabParamT = 0.34;
  private cueGrabPrevTablePt = { x: 0, z: 0 };
  private cueGrabPullAccumM = 0;
  private _projVec = new THREE.Vector3();
  private activePointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;
  private primaryPointerId: number | null = null;
  private lastDragAngle = 0;
  private lastOrbitClientX = 0;
  private lastOrbitClientY = 0;

  // NPC AI 3D Walk + Rigged Shot State
  private npcTimer: number | null = null;
  private npcAnimTargetAngle = 0;
  private npcAnimStartAngle = 0;
  private npcAnimElapsed = 0;
  private npcAnimPower = 0.6;
  private npcStyleLeanJitter = 0;
  private npcShootingStage: 'idle' | 'walking_to_shot' | 'bending_stance' | 'aiming_pulling' = 'idle';

  constructor(
    host: HTMLElement,
    playerName: string,
    npc: BilliardsChallengerNpcSpec,
    callbacks: BilliardsEngineCallbacks
  ) {
    this.host = host;
    this.playerName = playerName;
    this.npc = npc;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = this.arenaBgColor;
    this.scene.fog = new THREE.FogExp2('#04060b', 0.088);

    const w = Math.max(320, host.clientWidth || window.innerWidth);
    const h = Math.max(240, host.clientHeight || window.innerHeight);

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.14, 24);
    this.camera.layers.set(0);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    host.innerHTML = '';
    host.appendChild(this.renderer.domElement);

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 4);
    this.setupLightingFloorAndGuides();
    this.characterRig = new BilliardsCharacterRig3D(this.scene, playerName, maxAniso);
    this.characterRig.setTransformImmediate(this.playerX, this.playerZ, this.playerRotY);
    this.npcRig = new BilliardsNpcRig3D(this.scene, npc, maxAniso);

    this.balls = createRegulationRackBalls();
    this.bindCanvasEvents();
    window.addEventListener('resize', this.handleResize);

    this.loadGlbAssets().then(() => {
      if (this.disposed) return;
      this.phase = 'aiming';
      this.nearCueBall = this.computeIsNearCueBall();
      this.bannerText = 'Đi vòng quanh bàn hoặc bấm "Vào Thế" khi đứng gần Bi Cái!';
      this.emitHud();
    });

    this.lastFrameMs = performance.now();
    this.loop(this.lastFrameMs);
  }

  private freshShotEvents(): StepPhysicsEvents {
    return {
      firstHitBallId: null,
      ballCollisions: [],
      cushionHits: [],
      slateBounces: [],
      newlyPocketed: [],
      jumpedOutBalls: []
    };
  }

  /**
   * Vertical (Portrait) Top-Down Sky (+Y) Camera:
   * Sets `camera.up = (1, 0, 0)` so the long table axis `X` runs vertically UP on screen,
   * matching mobile portrait orientation & reference layout `media_1798100493072_62ef4083.jpg`!
   */
  private updateTopDownVerticalCamera(w: number, h: number): void {
    const aspect = w / Math.max(1, h);
    this.camera.fov = 36;
    this.camera.aspect = aspect;

    // Reserve visual breathing room for top scoreboard (~78px) & bottom reference dock (~96px)
    const topHudPx = 78;
    const botDockPx = 96;
    const usableH = Math.max(200, h - topHudPx - botDockPx);
    const vertScale = h / usableH;

    // Table outer dimensions (1.28x): ~3.70m long (X = vertical) x 2.07m wide (Z = horizontal)
    const baseSpanVertX = 3.98;
    const targetSpanVertX = baseSpanVertX * vertScale;
    const targetSpanHorizZ = 2.22;

    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const tanHalfV = Math.tan(vFovRad * 0.5);
    const tanHalfH = tanHalfV * aspect;

    const distForVert = (targetSpanVertX * 0.5) / tanHalfV;
    const distForHoriz = (targetSpanHorizZ * 0.5) / Math.max(0.14, tanHalfH);
    const dist = Math.max(distForVert, distForHoriz);

    // Shift camera slightly toward -X so table center (X = 0) sits centered between top & bottom UI bars
    const actualVisibleVertM = 2 * dist * tanHalfV;
    const centerShiftX = -((botDockPx - topHudPx) * 0.5 / Math.max(1, h)) * actualVisibleVertM;

    this.camera.up.set(1, 0, 0);
    this.camera.position.set(centerShiftX, WPA_SPECS.bedTopY + dist, 0);
    this.camera.lookAt(centerShiftX, WPA_SPECS.bedTopY, 0);
    this.camera.updateProjectionMatrix();
  }

  /** Snaps the 3D Arena Camera directly into the close-follow pose behind the rolling white Cue Ball */
  private snapCloseCueChaseCameraImmediate(): void {
    const cue = this.balls[0];
    if (!cue || cue.status !== 'active') return;
    const baseYaw = Math.atan2(this.lastCueRollDirZ, this.lastCueRollDirX) + this.simChaseYawOffset;
    const dirX = Math.cos(baseYaw);
    const dirZ = Math.sin(baseYaw);
    const chaseDist = THREE.MathUtils.clamp(this.simChaseDist, 0.54, 1.85);
    this.smoothCamFocus.set(cue.x + dirX * 0.28, BALL_REST_Y + 0.015, cue.z + dirZ * 0.28);
    this.smoothCamPos.set(
      cue.x - dirX * chaseDist,
      BALL_REST_Y + 0.30 * (chaseDist / 0.84),
      cue.z - dirZ * chaseDist
    );
    const camBackYaw = Math.atan2(
      this.smoothCamPos.z - this.smoothCamFocus.z,
      this.smoothCamPos.x - this.smoothCamFocus.x
    );
    this.orbitYaw = camBackYaw;
    this.targetOrbitYaw = camBackYaw;
  }

  private updateArena3DCamera(dt: number, w: number, h: number): void {
    const aspect = w / Math.max(1, h);
    if (this.camera.fov !== 44 || Math.abs(this.camera.aspect - aspect) > 1e-4) {
      this.camera.fov = 44;
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }

    const cue = this.balls[0];

    // Close-Follow 3D Cue-Ball Rolling Camera ("khi quay lại chế độ 3D bình thường để view gần thì bám sát camera theo hướng bi cái lăn")
    if (this.phase === 'simulating' && cue && cue.status === 'active') {
      const baseYaw = Math.atan2(this.lastCueRollDirZ, this.lastCueRollDirX) + this.simChaseYawOffset;
      const dirX = Math.cos(baseYaw);
      const dirZ = Math.sin(baseYaw);
      const chaseDist = THREE.MathUtils.clamp(this.simChaseDist, 0.54, 1.85);

      const focusX = cue.x + dirX * 0.28;
      const focusY = BALL_REST_Y + 0.015;
      const focusZ = cue.z + dirZ * 0.28;

      const desiredX = cue.x - dirX * chaseDist;
      const desiredY = BALL_REST_Y + 0.30 * (chaseDist / 0.84);
      const desiredZ = cue.z - dirZ * chaseDist;

      this.smoothCamFocus.x = THREE.MathUtils.damp(this.smoothCamFocus.x, focusX, 13, dt);
      this.smoothCamFocus.y = THREE.MathUtils.damp(this.smoothCamFocus.y, focusY, 13, dt);
      this.smoothCamFocus.z = THREE.MathUtils.damp(this.smoothCamFocus.z, focusZ, 13, dt);

      this.smoothCamPos.x = THREE.MathUtils.damp(this.smoothCamPos.x, desiredX, 9.5, dt);
      this.smoothCamPos.y = THREE.MathUtils.damp(this.smoothCamPos.y, desiredY, 9.5, dt);
      this.smoothCamPos.z = THREE.MathUtils.damp(this.smoothCamPos.z, desiredZ, 9.5, dt);

      const liveBackYaw = Math.atan2(
        this.smoothCamPos.z - this.smoothCamFocus.z,
        this.smoothCamPos.x - this.smoothCamFocus.x
      );
      this.orbitYaw = liveBackYaw;
      this.targetOrbitYaw = liveBackYaw;

      this.camera.up.set(0, 1, 0);
      this.camera.position.copy(this.smoothCamPos);
      this.camera.lookAt(this.smoothCamFocus);
      return;
    }

    this.orbitYaw = THREE.MathUtils.damp(this.orbitYaw, this.targetOrbitYaw, 10, dt);
    this.orbitPitch = THREE.MathUtils.damp(this.orbitPitch, this.targetOrbitPitch, 10, dt);
    this.orbitDist = THREE.MathUtils.damp(this.orbitDist, this.targetOrbitDist, 10, dt);

    let focusX = 0;
    let focusY = 0.96;
    let focusZ = 0;

    if (this.turn === 'npc' && this.npcRig) {
      const np = this.npcRig.getPosition();
      focusX = np.x * 0.38 + (cue ? cue.x * 0.32 : 0);
      focusY = 0.96;
      focusZ = np.z * 0.38 + (cue ? cue.z * 0.32 : 0);
    } else if (this.playerStance !== 'walking' && cue) {
      const pt = this.characterRig?.getTransform();
      focusX = cue.x * 0.58 + (pt ? pt.x * 0.42 : 0);
      focusY = 0.94;
      focusZ = cue.z * 0.58 + (pt ? pt.z * 0.42 : 0);
    } else {
      focusX = this.playerX * 0.62;
      focusY = 1.02;
      focusZ = this.playerZ * 0.62;
    }

    this.smoothCamFocus.x = THREE.MathUtils.damp(this.smoothCamFocus.x, focusX, 8.5, dt);
    this.smoothCamFocus.y = THREE.MathUtils.damp(this.smoothCamFocus.y, focusY, 8.5, dt);
    this.smoothCamFocus.z = THREE.MathUtils.damp(this.smoothCamFocus.z, focusZ, 8.5, dt);

    const cosP = Math.cos(this.orbitPitch);
    const sinP = Math.sin(this.orbitPitch);
    const desiredX = this.smoothCamFocus.x + Math.cos(this.orbitYaw) * cosP * this.orbitDist;
    const desiredY = Math.max(0.45, this.smoothCamFocus.y + sinP * this.orbitDist);
    const desiredZ = this.smoothCamFocus.z + Math.sin(this.orbitYaw) * cosP * this.orbitDist;

    this.smoothCamPos.x = THREE.MathUtils.damp(this.smoothCamPos.x, desiredX, 12, dt);
    this.smoothCamPos.y = THREE.MathUtils.damp(this.smoothCamPos.y, desiredY, 12, dt);
    this.smoothCamPos.z = THREE.MathUtils.damp(this.smoothCamPos.z, desiredZ, 12, dt);

    this.camera.up.set(0, 1, 0);
    this.camera.position.copy(this.smoothCamPos);
    this.camera.lookAt(this.smoothCamFocus);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(320, this.host.clientWidth || window.innerWidth);
    const h = Math.max(240, this.host.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    if (this.viewMode === 'top_down_aim') {
      this.updateTopDownVerticalCamera(w, h);
    } else {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
  };

  private setupLightingFloorAndGuides(): void {
    // 1. Subtle moody dark ambient bounce so deep shadows & dark pockets retain sculptural form
    const hemi = new THREE.HemisphereLight('#ffe9ba', '#090d16', 0.42);
    this.scene.add(hemi);

    // Subtle cool outer rim fill so character silhouettes separate crisply from the deep dark background
    const rimLight = new THREE.DirectionalLight('#93c5fd', 0.34);
    rimLight.position.set(-2.6, 3.2, -2.4);
    this.scene.add(rimLight);

    // 2. Twin Ceiling-Suspended Golden Funnel Pendant Lamps ("2 phễu đèn vàng từ trên trần thả xuống")
    this.coneGlowTex = createGoldenVolumetricConeTexture();
    this.pendantLampVisuals.name = 'billiards-twin-golden-pendant-lamps';
    this.scene.add(this.pendantLampVisuals);

    const shadeOuterMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      metalness: 0.84,
      roughness: 0.22,
      side: THREE.FrontSide
    });
    const shadeInnerMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#f59e0b',
      emissiveIntensity: 1.85,
      roughness: 0.28,
      side: THREE.BackSide
    });
    const brassTrimMat = new THREE.MeshStandardMaterial({
      color: '#d4af37',
      metalness: 0.90,
      roughness: 0.18
    });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fffbeb',
      emissive: '#fde68a',
      emissiveIntensity: 3.4,
      toneMapped: false
    });
    const glowConeMat = new THREE.MeshBasicMaterial({
      map: this.coneGlowTex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    for (const lx of [-0.90, 0.90] as const) {
      const lampUnit = new THREE.Group();
      lampUnit.position.set(lx, 0, 0);

      // Ceiling rosette at Y = 4.70m + slender golden suspension cable down to Y = 2.60m
      const rosette = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.036, 20), brassTrimMat);
      rosette.position.y = 4.70;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 2.10, 10), brassTrimMat);
      rod.position.y = 3.65;
      const socketCap = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.066, 0.09, 20), brassTrimMat);
      socketCap.position.y = 2.60;

      // Flared Golden Funnel Shade (Y = 2.34m..2.57m — comfortable clearance over taller 0.865m table)
      const outerCone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.066, 0.38, 0.24, 36, 1, true),
        shadeOuterMat
      );
      outerCone.position.y = 2.455;

      const innerCone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.063, 0.374, 0.236, 36, 1, true),
        shadeInnerMat
      );
      innerCone.position.y = 2.453;

      const rimTorus = new THREE.Mesh(new THREE.TorusGeometry(0.378, 0.011, 10, 36), brassTrimMat);
      rimTorus.position.y = 2.336;
      rimTorus.rotation.x = Math.PI / 2;

      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.074, 18, 14), bulbMat);
      bulb.position.y = 2.42;

      // Wide Ethereal Volumetric Golden Glow Cone ("tỏa rộng nhưng vùng sáng glow mờ ảo")
      const glowCone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 1.68, 1.50, 36, 1, true),
        glowConeMat
      );
      glowCone.position.y = 1.59;

      lampUnit.add(rosette, rod, socketCap, outerCone, innerCone, rimTorus, bulb, glowCone);
      this.pendantLampVisuals.add(lampUnit);

      // Accurate Real-Time Shadow-Casting SpotLight inside each Golden Funnel Lamp!
      const spot = new THREE.SpotLight('#ffebc2', 13.5, 9.0, Math.PI * 0.46, 0.84, 1.32);
      spot.position.set(lx, 2.38, 0);
      spot.target.position.set(lx * 0.82, WPA_SPECS.bedTopY, 0);
      spot.castShadow = true;
      spot.shadow.mapSize.set(1024, 1024);
      spot.shadow.camera.near = 0.45;
      spot.shadow.camera.far = 5.6;
      spot.shadow.bias = -0.00035;
      spot.shadow.radius = 2.8;
      this.scene.add(spot);
      this.scene.add(spot.target);
    }

    // 3. Localized Brighter Stone-Tile Playing Zone Floor Pad ("sáng màu đá lát hơn 1 chút")
    this.floorTex = createPlayingZoneFloorTexture();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(10.2, 8.6),
      new THREE.MeshStandardMaterial({
        map: this.floorTex,
        roughness: 0.36,
        metalness: 0.08
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // 3B. Soft-Penumbra Table & 6-Leg Drop Shadow cast onto the stone floor by the 2 overhead golden lamps
    this.tableShadowTex = createTableUnderShadowTexture();
    const tableFloorShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(4.52, 2.78),
      new THREE.MeshBasicMaterial({
        map: this.tableShadowTex,
        transparent: true,
        opacity: 0.88,
        depthWrite: false
      })
    );
    tableFloorShadow.rotation.x = -Math.PI / 2;
    tableFloorShadow.position.y = 0.004;
    this.scene.add(tableFloorShadow);

    // 4. Recessed Deep Dark Pocket Throat Shadow Discs reinforcing pocket depth
    const pocketAbyssMat = new THREE.MeshBasicMaterial({
      color: '#010203',
      side: THREE.DoubleSide
    });
    for (const pk of TABLE_POCKETS) {
      const abyss = new THREE.Mesh(
        new THREE.CircleGeometry(pk.captureRadius * 1.04, 24),
        pocketAbyssMat
      );
      abyss.rotation.x = -Math.PI / 2;
      abyss.position.set(pk.hx, WPA_SPECS.bedTopY - 0.195, pk.hz);
      this.scene.add(abyss);
    }

    // 5. Player Cue Pivot Hierarchy
    this.cuePivot.add(this.cueTiltGroup);
    this.cueTiltGroup.add(this.cueMeshHolder);
    this.scene.add(this.cuePivot);

    // 6. Top-Down Aiming Trajectory Lines & Ghost Ball Ring
    const makeLine = (color: string, opacity = 0.94) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(0.1, 0, 0)
      ]);
      const mat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthTest: false
      });
      const ln = new THREE.Line(geo, mat);
      ln.renderOrder = 12;
      return ln;
    };

    this.aimLine = makeLine('#ffffff', 0.96);
    this.objectLine = makeLine('#fef08a', 0.96);
    this.deflectLine = makeLine('#bae6fd', 0.85);

    this.ghostRing = new THREE.Mesh(
      new THREE.RingGeometry(R * 0.78, R * 1.04, 28),
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.94,
        depthTest: false
      })
    );
    this.ghostRing.rotation.x = -Math.PI / 2;
    this.ghostRing.renderOrder = 13;

    this.ballInHandHalo = new THREE.Mesh(
      new THREE.RingGeometry(R * 1.28, R * 1.56, 32),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthTest: false
      })
    );
    this.ballInHandHalo.rotation.x = -Math.PI / 2;
    this.ballInHandHalo.renderOrder = 11;

    this.breakDirArrow = new THREE.Group();
    const arrowShaft = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.014),
      new THREE.MeshBasicMaterial({ color: '#86efac', transparent: true, opacity: 0.55 })
    );
    arrowShaft.rotation.x = -Math.PI / 2;
    const arrowHead = new THREE.Mesh(
      new THREE.CircleGeometry(0.026, 3),
      new THREE.MeshBasicMaterial({ color: '#86efac', transparent: true, opacity: 0.68 })
    );
    arrowHead.rotation.x = -Math.PI / 2;
    arrowHead.position.x = 0.12;
    this.breakDirArrow.add(arrowShaft, arrowHead);
    this.breakDirArrow.position.set(WPA_SPECS.headStringX + 0.18, WPA_SPECS.bedTopY + 0.002, 0);
    this.scene.add(this.breakDirArrow);

    this.guidelineGroup.add(this.aimLine, this.objectLine, this.deflectLine, this.ghostRing);
    this.scene.add(this.guidelineGroup);
    this.scene.add(this.ballInHandHalo);
  }

  private async loadGlbAssets(): Promise<void> {
    const [tableGltf, ballsGltf, cueGltf] = await Promise.all([
      preloadSafeGLTF(BILLIARDS_MODELS.tableGlb),
      preloadSafeGLTF(BILLIARDS_MODELS.ballsGlb),
      preloadSafeGLTF(BILLIARDS_MODELS.cueGlb)
    ]);
    if (this.disposed) return;

    if (tableGltf?.scene) {
      const tableClone = tableGltf.scene.clone(true);
      tableClone.traverse((obj: THREE.Object3D) => {
        if (obj.name.startsWith('Showcase_')) {
          obj.visible = false;
          return;
        }
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.receiveShadow = true;
          mesh.castShadow = true;
        }
      });
      this.scene.add(tableClone);
    }

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 4);
    const pureWhiteCuePorcelainMat = new THREE.MeshPhysicalMaterial({
      name: 'Mat_CueBall_PureWhitePorcelain',
      color: '#fcfbf8',
      roughness: 0.038,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.022,
      reflectivity: 0.92
    });

    const shadowGeo = new THREE.CircleGeometry(R * 1.12, 20);
    for (let id = 0; id <= 15; id++) {
      let ballObj: THREE.Object3D | null = null;
      if (ballsGltf?.scene) {
        const found = ballsGltf.scene.getObjectByName(`Ball_${id}`);
        if (found) {
          ballObj = found.clone(true);
          ballObj.position.set(0, 0, 0);
          ballObj.rotation.set(0, 0, 0);
          ballObj.scale.set(1, 1, 1);
        }
      }
      if (!ballObj) {
        ballObj = new THREE.Mesh(
          new THREE.SphereGeometry(R, 36, 24),
          id === 0
            ? pureWhiteCuePorcelainMat
            : new THREE.MeshPhysicalMaterial({
                color: '#f5b800',
                roughness: 0.042,
                clearcoat: 1.0,
                clearcoatRoughness: 0.022
              })
        );
      }
      ballObj.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
          if (id === 0) {
            // Guarantee Cue Ball (`Ball_0`) is ALWAYS 100% spotless pure white porcelain with NO number or red dots!
            m.material = pureWhiteCuePorcelainMat;
          } else if (m.material) {
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            for (const rawMat of mats) {
              const std = rawMat as THREE.MeshPhysicalMaterial;
              if (std.map) {
                std.map.colorSpace = THREE.SRGBColorSpace;
                std.map.anisotropy = maxAniso;
                std.map.needsUpdate = true;
              }
              std.roughness = 0.042;
              std.metalness = 0.0;
              if ('clearcoat' in std) {
                std.clearcoat = 1.0;
                std.clearcoatRoughness = 0.022;
              }
              std.needsUpdate = true;
            }
          }
        }
      });
      this.ballMeshes.set(id, ballObj);
      this.scene.add(ballObj);

      const shMat = new THREE.MeshBasicMaterial({
        color: '#020b05',
        transparent: true,
        opacity: 0.40,
        depthWrite: false
      });
      const shMesh = new THREE.Mesh(shadowGeo, shMat);
      shMesh.rotation.x = -Math.PI / 2;
      shMesh.position.y = WPA_SPECS.bedTopY + 0.0012;
      this.ballShadows.set(id, shMesh);
      this.scene.add(shMesh);
    }

    if (cueGltf?.scene) {
      const cueClone = cueGltf.scene.clone(true);
      cueClone.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
        }
      });
      this.cueMeshHolder.add(cueClone);
    }
  }

  // ── Canvas Pointer Events (3D Orbit/Zoom + Interactive Hand-on-Cue Grab to Aim & Pull Power!) ──
  private screenToTableXZ(clientX: number, clientY: number): { x: number; z: number } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ndcY = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const dir = raycaster.ray.direction;
    const orig = raycaster.ray.origin;
    const t = Math.abs(dir.y) > 1e-5 ? (BALL_REST_Y - orig.y) / dir.y : 0;
    return {
      x: orig.x + dir.x * t,
      z: orig.z + dir.z * t
    };
  }

  private projectWorldToClient(wx: number, wy: number, wz: number): { x: number; y: number } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this._projVec.set(wx, wy, wz).project(this.camera);
    return {
      x: rect.left + (this._projVec.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-this._projVec.y * 0.5 + 0.5) * rect.height
    };
  }

  private isCueTableAimInteractive(): boolean {
    const cue = this.balls[0];
    return Boolean(
      this.phase === 'aiming' &&
        this.turn === 'player' &&
        cue &&
        cue.status === 'active' &&
        (this.viewMode === 'top_down_aim' || this.playerStance === 'in_stance')
    );
  }

  /**
   * Computes screen-space distance (px) from pointer `(clientX, clientY)` to the 3D wooden cue shaft
   * so moving the mouse/finger onto the cue stick lets the hand grab, rotate aim, and pull power!
   */
  private evaluatePointerCueShaftHit(
    clientX: number,
    clientY: number
  ): { distPx: number; t: number; sx: number; sy: number; angleDeg: number } | null {
    if (!this.isCueTableAimInteractive()) return null;
    const cue = this.balls[0];
    const aimDx = Math.cos(this.aimAngle);
    const aimDz = Math.sin(this.aimAngle);
    const elevRad = THREE.MathUtils.degToRad(this.elevationDeg);
    const cosE = Math.cos(elevRad);
    const sinE = Math.sin(elevRad);

    const tipBack = R + 0.014 + this.pullPower * 0.34;
    const buttBack = tipBack + WPA_SPECS.cueLengthM;

    const tipScreen = this.projectWorldToClient(
      cue.x - aimDx * cosE * tipBack,
      BALL_REST_Y + sinE * tipBack,
      cue.z - aimDz * cosE * tipBack
    );
    const buttScreen = this.projectWorldToClient(
      cue.x - aimDx * cosE * buttBack,
      BALL_REST_Y + sinE * buttBack,
      cue.z - aimDz * cosE * buttBack
    );

    const abx = buttScreen.x - tipScreen.x;
    const aby = buttScreen.y - tipScreen.y;
    const lenSq = abx * abx + aby * aby;
    if (lenSq < 16) return null;

    const rawT = ((clientX - tipScreen.x) * abx + (clientY - tipScreen.y) * aby) / lenSq;
    const t = THREE.MathUtils.clamp(rawT, 0.05, 0.96);
    const sx = tipScreen.x + abx * t;
    const sy = tipScreen.y + aby * t;
    const distPx = Math.hypot(clientX - sx, clientY - sy);
    const angleDeg = (Math.atan2(tipScreen.y - buttScreen.y, tipScreen.x - buttScreen.x) * 180) / Math.PI;
    return { distPx, t, sx, sy, angleDeg };
  }

  private syncCueHandOverlayScreenPos(): boolean {
    if (!this.isCueTableAimInteractive()) {
      const wasVis = this.cueHandScreenX !== 0 || this.cueHandMode !== 'idle';
      this.cueHandMode = 'idle';
      return wasVis;
    }
    const cue = this.balls[0];
    const aimDx = Math.cos(this.aimAngle);
    const aimDz = Math.sin(this.aimAngle);
    const elevRad = THREE.MathUtils.degToRad(this.elevationDeg);
    const cosE = Math.cos(elevRad);
    const sinE = Math.sin(elevRad);

    const tipBack = R + 0.014 + this.pullPower * 0.34;
    const buttBack = tipBack + WPA_SPECS.cueLengthM;
    const holdBack = THREE.MathUtils.lerp(tipBack, buttBack, this.cueGrabParamT);

    const tipScreen = this.projectWorldToClient(
      cue.x - aimDx * cosE * tipBack,
      BALL_REST_Y + sinE * tipBack,
      cue.z - aimDz * cosE * tipBack
    );
    const buttScreen = this.projectWorldToClient(
      cue.x - aimDx * cosE * buttBack,
      BALL_REST_Y + sinE * buttBack,
      cue.z - aimDz * cosE * buttBack
    );
    const gripScreen = this.projectWorldToClient(
      cue.x - aimDx * cosE * holdBack,
      BALL_REST_Y + sinE * holdBack,
      cue.z - aimDz * cosE * holdBack
    );

    const angleDeg =
      (Math.atan2(tipScreen.y - buttScreen.y, tipScreen.x - buttScreen.x) * 180) / Math.PI;
    const moved =
      Math.hypot(gripScreen.x - this.cueHandScreenX, gripScreen.y - this.cueHandScreenY) > 1.2 ||
      Math.abs(angleDeg - this.cueHandAngleDeg) > 0.6;
    this.cueHandScreenX = gripScreen.x;
    this.cueHandScreenY = gripScreen.y;
    this.cueHandAngleDeg = angleDeg;
    return moved;
  }

  private bindCanvasEvents(): void {
    const dom = this.renderer.domElement;

    const onDown = (e: PointerEvent) => {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        dom.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic capture error
      }

      if (this.viewMode === 'arena_3d' && this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        this.isOrbitDragging = false;
        this.isGrabbingCueShaft = false;
        return;
      }

      const cue = this.balls[0];

      // 1. In Top-Down Aim with Ball-in-Hand: dragging directly on the white Cue Ball repositions it
      if (
        this.viewMode === 'top_down_aim' &&
        this.phase === 'aiming' &&
        this.turn === 'player' &&
        this.ballInHand &&
        cue?.status === 'active'
      ) {
        const pt = this.screenToTableXZ(e.clientX, e.clientY);
        const distToCue = Math.hypot(pt.x - cue.x, pt.z - cue.z);
        if (distToCue <= R * 2.3) {
          this.primaryPointerId = e.pointerId;
          this.isDraggingCueBall = true;
          dom.style.cursor = 'grabbing';
          return;
        }
      }

      // 2. Interactive Hand Grabbing the 3D Cue Shaft ("bàn tay nắm vào cần gậy để chỉnh hướng ngắm, sau đó kéo lực đánh cần")
      const cueHit = this.evaluatePointerCueShaftHit(e.clientX, e.clientY);
      if (cueHit && cueHit.distPx <= 42 && cue?.status === 'active') {
        this.primaryPointerId = e.pointerId;
        this.isGrabbingCueShaft = true;
        this.isOrbitDragging = false;
        this.isAimDragging = false;
        this.cueGrabParamT = cueHit.t;
        this.cueHandMode = 'aim';
        this.cueGrabPullAccumM = 0;
        this.pullPower = 0;
        const pt = this.screenToTableXZ(e.clientX, e.clientY);
        this.cueGrabPrevTablePt = pt;
        this.lastDragAngle = Math.atan2(pt.z - cue.z, pt.x - cue.x);
        dom.style.cursor = 'grabbing';
        this.syncCueHandOverlayScreenPos();
        this.bannerText = 'Đang nắm cần gậy: Xoay ngang để chỉnh hướng ngắm · Kéo lùi dọc gậy để đánh!';
        this.emitHud();
        return;
      }

      if (this.viewMode === 'arena_3d') {
        this.primaryPointerId = e.pointerId;
        this.isOrbitDragging = true;
        this.lastOrbitClientX = e.clientX;
        this.lastOrbitClientY = e.clientY;
        return;
      }

      // 3. Top-Down Aim Fallback: dragging elsewhere on the green cloth smoothly rotates aim direction
      if (this.phase !== 'aiming' || this.turn !== 'player' || !cue) return;
      this.primaryPointerId = e.pointerId;
      const pt = this.screenToTableXZ(e.clientX, e.clientY);
      this.isAimDragging = true;
      this.lastDragAngle = Math.atan2(pt.z - cue.z, pt.x - cue.x);
    };

    const onMove = (e: PointerEvent) => {
      if (this.activePointers.has(e.pointerId)) {
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      // Hover detection when no pointer button is pressed: highlight Hand on Cue Shaft!
      if (this.activePointers.size === 0) {
        const hoverHit = this.evaluatePointerCueShaftHit(e.clientX, e.clientY);
        if (hoverHit && hoverHit.distPx <= 38) {
          dom.style.cursor = 'grab';
          const prevMode = this.cueHandMode;
          this.cueHandMode = 'hover';
          this.cueGrabParamT = hoverHit.t;
          const moved = this.syncCueHandOverlayScreenPos();
          if (prevMode !== 'hover' || moved) {
            this.emitHud();
          }
          return;
        } else {
          if (this.viewMode === 'top_down_aim' && this.ballInHand && this.balls[0]?.status === 'active') {
            const ptH = this.screenToTableXZ(e.clientX, e.clientY);
            const overBall = Math.hypot(ptH.x - this.balls[0].x, ptH.z - this.balls[0].z) <= R * 2.3;
            dom.style.cursor = overBall ? 'move' : 'default';
          } else {
            dom.style.cursor = 'default';
          }
          if (this.cueHandMode === 'hover') {
            this.cueHandMode = 'idle';
            this.cueGrabParamT = 0.34;
            this.syncCueHandOverlayScreenPos();
            this.emitHud();
          }
          return;
        }
      }

      // Active Hand-on-Cue Shaft Dragging (Sideways Swing = Aim; Axial Pull Back = Power & Release to Shoot!)
      if (this.isGrabbingCueShaft && e.pointerId === this.primaryPointerId) {
        const cue = this.balls[0];
        if (!cue || this.phase !== 'aiming' || this.turn !== 'player') return;
        const pt = this.screenToTableXZ(e.clientX, e.clientY);
        const dPtX = pt.x - this.cueGrabPrevTablePt.x;
        const dPtZ = pt.z - this.cueGrabPrevTablePt.z;
        this.cueGrabPrevTablePt = pt;

        const backX = -Math.cos(this.aimAngle);
        const backZ = -Math.sin(this.aimAngle);
        const perpX = -backZ;
        const perpZ = backX;

        const dAxial = dPtX * backX + dPtZ * backZ; // + = pulling backward away from white cue ball
        const dTrans = dPtX * perpX + dPtZ * perpZ; // sideways swing perpendicular to shaft

        if (this.cueHandMode !== 'pull') {
          if (dAxial > 0.002 && Math.abs(dAxial) > Math.abs(dTrans) * 1.28) {
            this.cueGrabPullAccumM += dAxial;
            if (this.cueGrabPullAccumM >= 0.022) {
              this.cueHandMode = 'pull';
              this.pullPower = THREE.MathUtils.clamp((this.cueGrabPullAccumM - 0.018) / 0.38, 0, 1);
              this.bannerText = `Đang kéo lực cần gậy (${Math.round(this.pullPower * 100)}%) — Thả tay để chọc bi!`;
            }
          } else {
            this.cueGrabPullAccumM = Math.max(0, this.cueGrabPullAccumM * 0.65);
            const curAng = Math.atan2(pt.z - cue.z, pt.x - cue.x);
            let delta = curAng - this.lastDragAngle;
            while (delta > Math.PI) delta -= Math.PI * 2;
            while (delta < -Math.PI) delta += Math.PI * 2;
            this.aimAngle += delta * 0.96;
            this.lastDragAngle = curAng;
          }
        } else {
          // Locked Aim Direction while pulling cue shaft backward / pushing forward
          this.cueGrabPullAccumM = THREE.MathUtils.clamp(this.cueGrabPullAccumM + dAxial, 0, 0.46);
          if (this.cueGrabPullAccumM <= 0.014) {
            this.pullPower = 0;
            this.cueHandMode = 'aim';
            this.lastDragAngle = Math.atan2(pt.z - cue.z, pt.x - cue.x);
            this.bannerText = 'Đã thu gậy — Xoay ngang để chỉnh hướng ngắm hoặc kéo lùi để đánh!';
          } else {
            this.pullPower = THREE.MathUtils.clamp((this.cueGrabPullAccumM - 0.018) / 0.38, 0, 1);
            this.pendingStrikePower = Math.max(0.06, this.pullPower);
            this.bannerText = `Đang kéo lực cần gậy (${Math.round(this.pullPower * 100)}%) — Thả tay để chọc bi!`;
          }
        }

        this.syncCueHandOverlayScreenPos();
        this.emitHud();
        return;
      }

      if (this.viewMode === 'arena_3d') {
        if (this.activePointers.size === 2) {
          const pts = Array.from(this.activePointers.values());
          const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          if (this.lastPinchDist > 10) {
            const scale = this.lastPinchDist / Math.max(10, d);
            if (this.phase === 'simulating') {
              this.simChaseDist = THREE.MathUtils.clamp(this.simChaseDist * scale, 0.54, 1.85);
            } else {
              this.targetOrbitDist = THREE.MathUtils.clamp(this.targetOrbitDist * scale, 1.85, 5.4);
            }
          }
          this.lastPinchDist = d;
          return;
        }
        if (this.isOrbitDragging && e.pointerId === this.primaryPointerId) {
          const dx = e.clientX - this.lastOrbitClientX;
          const dy = e.clientY - this.lastOrbitClientY;
          this.lastOrbitClientX = e.clientX;
          this.lastOrbitClientY = e.clientY;
          if (this.phase === 'simulating') {
            this.simChaseYawOffset += dx * 0.0055;
          } else {
            this.targetOrbitYaw += dx * 0.0068;
            this.targetOrbitPitch = THREE.MathUtils.clamp(
              this.targetOrbitPitch + dy * 0.0052,
              0.16,
              1.15
            );
          }
        }
        return;
      }

      // Top-Down Vertical Aim Mode (Cue Ball Drag or Cloth Fine-Aim Drag)
      if (e.pointerId !== this.primaryPointerId) return;
      if (this.phase !== 'aiming' || this.turn !== 'player') return;
      const pt = this.screenToTableXZ(e.clientX, e.clientY);
      const cue = this.balls[0];

      if (this.isDraggingCueBall && this.ballInHand && cue) {
        const pad = R + 0.006;
        const maxX = this.isBreakShot ? WPA_SPECS.headStringX : WPA_SPECS.halfLengthX - pad;
        const clampedX = Math.max(-WPA_SPECS.halfLengthX + pad, Math.min(maxX, pt.x));
        const clampedZ = Math.max(
          -WPA_SPECS.halfWidthZ + pad,
          Math.min(WPA_SPECS.halfWidthZ - pad, pt.z)
        );
        if (isValidCueBallPlacement(this.balls, clampedX, clampedZ, this.isBreakShot)) {
          cue.x = clampedX;
          cue.z = clampedZ;
          this.syncCueHandOverlayScreenPos();
          this.emitHud();
        }
        return;
      }

      if (this.isAimDragging && cue) {
        const curAng = Math.atan2(pt.z - cue.z, pt.x - cue.x);
        let delta = curAng - this.lastDragAngle;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        const dist = Math.hypot(pt.x - cue.x, pt.z - cue.z);
        const sensitivity = dist < 0.38 ? 0.45 : 0.88;
        this.aimAngle += delta * sensitivity;
        this.lastDragAngle = curAng;
        this.syncCueHandOverlayScreenPos();
        this.emitHud();
      }
    };

    const onUp = (e: PointerEvent) => {
      this.activePointers.delete(e.pointerId);
      if (e.pointerId === this.primaryPointerId) {
        const wasGrabbingCue = this.isGrabbingCueShaft;
        const finalCuePull = this.pullPower;

        this.primaryPointerId = null;
        this.isDraggingCueBall = false;
        this.isGrabbingCueShaft = false;
        this.isAimDragging = false;
        this.isOrbitDragging = false;
        this.cueGrabPullAccumM = 0;

        if (wasGrabbingCue) {
          if (finalCuePull >= 0.055) {
            dom.style.cursor = 'default';
            this.cueHandMode = 'idle';
            this.releasePullAndStrike(finalCuePull);
          } else {
            // Player only swung the cue with the hand to aim — lock new angle ready for the pull stroke!
            this.pullPower = 0;
            const hoverHit = this.evaluatePointerCueShaftHit(e.clientX, e.clientY);
            this.cueHandMode = hoverHit && hoverHit.distPx <= 40 ? 'hover' : 'idle';
            dom.style.cursor = this.cueHandMode === 'hover' ? 'grab' : 'default';
            this.bannerText = 'Đã chỉnh hướng ngắm — Nắm kéo lùi cần gậy để ra lực đánh!';
            this.syncCueHandOverlayScreenPos();
            this.emitHud();
          }
        } else {
          dom.style.cursor = 'default';
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (this.viewMode !== 'arena_3d') return;
      e.preventDefault();
      if (this.phase === 'simulating') {
        this.simChaseDist = THREE.MathUtils.clamp(
          this.simChaseDist + e.deltaY * 0.0016,
          0.54,
          1.85
        );
      } else {
        this.targetOrbitDist = THREE.MathUtils.clamp(
          this.targetOrbitDist + e.deltaY * 0.0024,
          1.85,
          5.4
        );
      }
    };

    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);
    dom.addEventListener('pointercancel', onUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
  }

  // ── Public Player Movement, "Vào Thế" Stance, "Ngắm" Vertical View & Control Bar API ──
  setPlayerMoveInput(ix: number, iy: number): void {
    const mag = Math.hypot(ix, iy);
    if (mag > 1) {
      this.moveInputX = ix / mag;
      this.moveInputY = iy / mag;
    } else {
      this.moveInputX = ix;
      this.moveInputY = iy;
    }
  }

  /**
   * "Vào Thế": Automatically evaluates the white cue ball's position relative to the 4 table edges,
   * picks an intelligent initial aim direction from the player's standing side, and transitions
   * the protagonist into the matching biomechanically rigged billiard stance!
   */
  enterPlayerStance(): void {
    if (this.turn !== 'player' || this.phase !== 'aiming' || this.playerStance !== 'walking') {
      return;
    }
    const cue = this.balls[0];
    if (!cue || cue.status !== 'active') return;

    const fromPlayerAng = Math.atan2(cue.z - this.playerZ, cue.x - this.playerX);
    const fpx = Math.cos(fromPlayerAng);
    const fpz = Math.sin(fromPlayerAng);

    if (this.isBreakShot) {
      this.aimAngle = Math.atan2(0 - cue.z, WPA_SPECS.footSpotX - cue.x);
    } else {
      // Find best legal target ball along the player's natural sightline across the cue ball
      let bestScore = -999;
      let chosenAngle = fromPlayerAng;
      for (let id = 1; id <= 15; id++) {
        const b = this.balls[id];
        if (!b || b.status !== 'active') continue;
        if (!this.isLegalFirstTarget(id, 'player')) continue;
        const dx = b.x - cue.x;
        const dz = b.z - cue.z;
        const d = Math.hypot(dx, dz);
        if (d < 1e-3) continue;
        const dot = (dx / d) * fpx + (dz / d) * fpz;
        const score = dot * 1.8 - d * 0.25;
        if (score > bestScore) {
          bestScore = score;
          chosenAngle = Math.atan2(dz, dx);
        }
      }
      this.aimAngle = chosenAngle;
    }

    this.playerStance = 'entering_stance';
    this.stanceTransitionSec = 0.36;
    this.moveInputX = 0;
    this.moveInputY = 0;

    // Frame a cinematic 3/4 pro shoulder-and-bridge angle in 3D Arena
    let desiredYaw = this.aimAngle + Math.PI - 0.42;
    let diff = desiredYaw - this.targetOrbitYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.targetOrbitYaw += diff;
    this.targetOrbitPitch = 0.38;
    this.targetOrbitDist = 2.45;

    this.bannerText = 'Đang vào thế cơ chuẩn — Bấm "Ngắm" (👁) để chuyển góc nhìn dọc!';
    this.emitHud();
  }

  /** Allows the player to stand back up from stance and continue walking around the table */
  exitPlayerStance(): void {
    if (this.playerStance === 'walking') return;
    if (this.characterRig) {
      const tr = this.characterRig.getTransform();
      this.playerX = tr.x;
      this.playerZ = tr.z;
      this.playerRotY = tr.rotY;
      this.enforceArenaWalkBounds();
    }
    this.viewMode = 'arena_3d';
    this.playerStance = 'walking';
    this.nearCueBall = this.computeIsNearCueBall();
    this.bannerText = 'Đi vòng quanh bàn để chọn góc đứng hoặc bấm "Vào Thế"!';
    this.emitHud();
  }

  /**
   * "Ngắm" (Eye Icon): Switches the entire screen to the unobstructed Top-Down (+Y) view
   * with the Billiards table oriented VERTICALLY (portrait) and full trajectory guidelines!
   */
  enterTopDownAimView(): void {
    if (this.turn !== 'player' || this.phase !== 'aiming') return;
    if (this.playerStance === 'walking') {
      this.enterPlayerStance();
      this.playerStance = 'in_stance';
    }
    this.viewMode = 'top_down_aim';
    this.cueHandMode = 'idle';
    this.cueGrabParamT = 0.34;
    const w = Math.max(320, this.host.clientWidth || window.innerWidth);
    const h = Math.max(240, this.host.clientHeight || window.innerHeight);
    this.updateTopDownVerticalCamera(w, h);
    this.syncCueHandOverlayScreenPos();
    this.bannerText = 'Đưa chuột/tay nắm vào cần gậy để xoay ngắm, sau đó kéo lùi cần gậy để đánh!';
    this.emitHud();
  }

  /**
   * "X" Button inside Aiming View: Exits Top-Down Aiming View back to the Full 3D Arena View
   * while remaining inside the active Billiards match!
   */
  exitTopDownAimView(): void {
    if (this.viewMode !== 'top_down_aim') return;
    this.viewMode = 'arena_3d';
    this.pullPower = 0;
    if (this.phase === 'simulating') {
      this.snapCloseCueChaseCameraImmediate();
      this.bannerText = 'Góc nhìn 3D cận cảnh — Camera đang bám sát theo hướng Bi Cái lăn!';
    } else {
      this.bannerText = 'Đã trở lại khung cảnh 3D — Bấm "Ngắm" để ngắm đánh hoặc đi vòng quanh bàn!';
    }
    this.emitHud();
  }

  setTipSpin(spinX: number, spinY: number): void {
    let sx = spinX;
    let sy = spinY;
    const mag = Math.hypot(sx, sy);
    if (mag > 1) {
      sx /= mag;
      sy /= mag;
    }
    this.spinX = sx;
    this.spinY = sy;
    this.emitHud();
  }

  setCueElevation(deg: number): void {
    this.elevationDeg = Math.max(3, Math.min(28, Math.round(deg)));
    this.emitHud();
  }

  nudgeAim(deltaRad: number): void {
    if (this.phase !== 'aiming' || this.turn !== 'player') return;
    this.aimAngle += deltaRad;
  }

  setPullBackPower(powerNorm: number): void {
    if (this.phase !== 'aiming' || this.turn !== 'player') return;
    this.pullPower = Math.max(0, Math.min(1, powerNorm));
    if (this.pullPower > 0.03) {
      this.pendingStrikePower = this.pullPower;
    }
    this.emitHud();
  }

  releasePullAndStrike(finalPower?: number): void {
    if (this.phase !== 'aiming' || this.turn !== 'player') return;
    const p = Math.max(
      0.05,
      Math.min(1, finalPower ?? (this.pullPower > 0.04 ? this.pullPower : this.pendingStrikePower))
    );
    this.beginCueStrikeAnimation(p);
  }

  restartMatch(): void {
    if (this.npcTimer !== null) {
      window.clearTimeout(this.npcTimer);
      this.npcTimer = null;
    }
    this.balls = createRegulationRackBalls();
    this.turn = 'player';
    this.viewMode = 'arena_3d';
    this.playerStance = 'walking';
    this.playerX = -(WPA_SPECS.outerApronHalfX + 0.36);
    this.playerZ = 0.0;
    this.playerRotY = Math.PI * 0.5;
    this.targetOrbitYaw = Math.PI;
    this.targetOrbitPitch = 0.46;
    this.targetOrbitDist = 3.35;
    this.characterRig?.setTransformImmediate(this.playerX, this.playerZ, this.playerRotY);
    this.npcRig?.resetToWaitingCorner();
    this.npcShootingStage = 'idle';

    this.isBreakShot = true;
    this.ballInHand = true;
    this.playerGroup = 'unassigned';
    this.npcGroup = 'unassigned';
    this.playerPottedCount = 0;
    this.npcPottedCount = 0;
    this.playerScore = 0;
    this.npcScore = 0;
    this.collectorRailBalls = [];
    this.aimAngle = 0;
    this.spinX = 0;
    this.spinY = 0;
    this.elevationDeg = 4;
    this.pullPower = 0;
    this.foulReason = null;
    this.winner = null;
    this.winReason = null;
    this.phase = 'aiming';
    this.nearCueBall = this.computeIsNearCueBall();
    this.bannerText = 'Ván mới! Đi gần Bi Cái và bấm "Vào Thế" để phá bi!';
    this.emitHud();
  }

  /**
   * Strict Cue-Ball Proximity Rule:
   * Only shows "Vào Thế" when the player walks around the table perimeter to the sector
   * CLOSEST to the white Cue Ball (`balls[0]`), never when standing near colored object balls far away!
   */
  private computeIsNearCueBall(): boolean {
    const cue = this.balls[0];
    if (!cue || cue.status !== 'active') return false;
    if (this.turn !== 'player' || this.phase !== 'aiming' || this.playerStance !== 'walking') {
      return false;
    }
    const keepX = WPA_SPECS.outerApronHalfX + 0.32;
    const keepZ = WPA_SPECS.outerApronHalfZ + 0.32;
    const minPossiblePerimDist = Math.min(
      Math.max(0.2, keepX - cue.x),
      Math.max(0.2, keepX + cue.x),
      Math.max(0.2, keepZ - cue.z),
      Math.max(0.2, keepZ + cue.z)
    );
    const playerDistToWhiteBall = Math.hypot(this.playerX - cue.x, this.playerZ - cue.z);
    return playerDistToWhiteBall <= minPossiblePerimDist + 0.40 && playerDistToWhiteBall <= 1.78;
  }

  private enforceArenaWalkBounds(): void {
    // 1. Keep outside enlarged outer table apron
    const keepX = WPA_SPECS.outerApronHalfX + 0.32;
    const keepZ = WPA_SPECS.outerApronHalfZ + 0.32;
    if (Math.abs(this.playerX) < keepX && Math.abs(this.playerZ) < keepZ) {
      const penX = keepX - Math.abs(this.playerX);
      const penZ = keepZ - Math.abs(this.playerZ);
      if (penX < penZ) {
        this.playerX = (this.playerX >= 0 ? 1 : -1) * keepX;
      } else {
        this.playerZ = (this.playerZ >= 0 ? 1 : -1) * keepZ;
      }
    }

    // 2. Keep polite body separation from Opponent NPC
    if (this.npcRig) {
      const np = this.npcRig.getPosition();
      const dx = this.playerX - np.x;
      const dz = this.playerZ - np.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.66 && d > 1e-4) {
        this.playerX = np.x + (dx / d) * 0.66;
        this.playerZ = np.z + (dz / d) * 0.66;
      }
    }

    // 3. Clamp within localized playing floor pad so player cannot walk far away from the table!
    const maxArenaX = WPA_SPECS.outerApronHalfX + 1.68;
    const maxArenaZ = WPA_SPECS.outerApronHalfZ + 1.68;
    this.playerX = THREE.MathUtils.clamp(this.playerX, -maxArenaX, maxArenaX);
    this.playerZ = THREE.MathUtils.clamp(this.playerZ, -maxArenaZ, maxArenaZ);
  }

  private stepPlayerArenaLocomotion(dt: number): void {
    if (this.viewMode !== 'arena_3d' || this.playerStance !== 'walking') {
      this.currentWalkSpeed = 0;
      return;
    }

    const inMag = Math.hypot(this.moveInputX, this.moveInputY);
    if (inMag > 0.04) {
      const camFwdX = -Math.cos(this.orbitYaw);
      const camFwdZ = -Math.sin(this.orbitYaw);
      const camRightX = Math.sin(this.orbitYaw);
      const camRightZ = -Math.cos(this.orbitYaw);

      const wx = camFwdX * this.moveInputY + camRightX * this.moveInputX;
      const wz = camFwdZ * this.moveInputY + camRightZ * this.moveInputX;
      const wLen = Math.hypot(wx, wz) || 1;

      const walkSpd = 1.88 * Math.min(1, inMag);
      const prevX = this.playerX;
      const prevZ = this.playerZ;
      this.playerX += (wx / wLen) * walkSpd * dt;
      this.playerZ += (wz / wLen) * walkSpd * dt;
      this.enforceArenaWalkBounds();

      const moved = Math.hypot(this.playerX - prevX, this.playerZ - prevZ);
      this.currentWalkSpeed = moved / Math.max(1e-4, dt);
      if (moved > 0.001) {
        this.playerRotY = Math.atan2(this.playerX - prevX, this.playerZ - prevZ);
      }
    } else {
      this.currentWalkSpeed = 0;
      // Gently face toward the white cue ball / table center when standing idle
      const cue = this.balls[0];
      const tx = cue?.status === 'active' ? cue.x : 0;
      const tz = cue?.status === 'active' ? cue.z : 0;
      const dx = tx - this.playerX;
      const dz = tz - this.playerZ;
      if (Math.hypot(dx, dz) > 0.1) {
        const faceYaw = Math.atan2(dx, dz);
        let diff = faceYaw - this.playerRotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerRotY += diff * Math.min(1, dt * 4.5);
      }
    }

    const nowNear = this.computeIsNearCueBall();
    if (nowNear !== this.nearCueBall) {
      this.nearCueBall = nowNear;
      this.emitHud();
    }
  }

  private beginCueStrikeAnimation(power: number): void {
    const cue = this.balls[0];
    this.strikeOriginCueX = cue?.x ?? 0;
    this.strikeOriginCueZ = cue?.z ?? 0;
    this.pendingStrikePower = power;
    this.strikePullPeak = Math.max(0.06, power * 0.34);
    this.strikeAnimProgress = 0;
    this.pullPower = 0;
    this.phase = 'striking';
    this.foulReason = null;
    this.emitHud();
  }

  private executePhysicalStrike(): void {
    const cue = this.balls[0];
    this.shotEvents = this.freshShotEvents();
    const { offCenterNorm } = strikeCueBall(
      cue,
      this.aimAngle,
      this.pendingStrikePower,
      this.spinX,
      this.spinY,
      this.elevationDeg
    );
    billiardsAudio.playCueStrike(this.pendingStrikePower, offCenterNorm);
    this.ballInHand = false;
    this.isGrabbingCueShaft = false;
    this.cueHandMode = 'idle';
    this.lastCueRollDirX = Math.cos(this.aimAngle);
    this.lastCueRollDirZ = Math.sin(this.aimAngle);
    this.simChaseDist = 0.84;
    this.simChaseYawOffset = 0;
    this.phase = 'simulating';
    // Immediately hide the table shooting cue as soon as the white cue ball starts rolling (ZERO chasing!)
    this.cuePivot.visible = false;
    this.npcRig?.setCueVisibleOverride(false);
    if (this.viewMode === 'arena_3d') {
      this.snapCloseCueChaseCameraImmediate();
    }
    this.bannerText = this.turn === 'player' ? 'Đang lăn bi...' : `${this.npc.name} vừa ra cơ...`;
    this.emitHud();
  }

  // ── Main 60-FPS Render + 240-Hz Physics Loop ──
  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.loop);

    const dt = Math.min(0.045, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    // Advance stance transition timer ("entering_stance" -> "in_stance")
    if (this.playerStance === 'entering_stance') {
      this.stanceTransitionSec -= dt;
      if (this.stanceTransitionSec <= 0) {
        this.playerStance = 'in_stance';
        this.bannerText = 'Đã vào thế cơ — Bấm nút "Ngắm" (👁) để chuyển góc nhìn trên cao!';
        this.emitHud();
      }
    }

    this.stepPlayerArenaLocomotion(dt);

    if (this.phase === 'striking') {
      this.strikeAnimProgress += dt / 0.085;
      if (this.strikeAnimProgress >= 1) {
        this.executePhysicalStrike();
      }
    } else if (this.phase === 'npc_thinking') {
      this.stepNpcTurnSequence(dt);
    } else if (this.phase === 'simulating') {
      const frameEvents = this.freshShotEvents();
      frameEvents.firstHitBallId = this.shotEvents.firstHitBallId;
      const stillMoving = stepBilliardsPhysics(this.balls, dt, frameEvents);

      // Smoothly update live white Cue Ball rolling direction for the 3D Close Chase Camera
      const cue = this.balls[0];
      if (cue && cue.status === 'active') {
        const cSpd = Math.hypot(cue.vx, cue.vz);
        if (cSpd > 0.055) {
          const tx = cue.vx / cSpd;
          const tz = cue.vz / cSpd;
          const turnRate = Math.min(1, dt * 8.5);
          const nx = this.lastCueRollDirX + (tx - this.lastCueRollDirX) * turnRate;
          const nz = this.lastCueRollDirZ + (tz - this.lastCueRollDirZ) * turnRate;
          const nLen = Math.hypot(nx, nz) || 1;
          this.lastCueRollDirX = nx / nLen;
          this.lastCueRollDirZ = nz / nLen;
        }
      }

      if (this.shotEvents.firstHitBallId === null && frameEvents.firstHitBallId !== null) {
        this.shotEvents.firstHitBallId = frameEvents.firstHitBallId;
      }

      for (const bc of frameEvents.ballCollisions) {
        billiardsAudio.playBallCollision(bc.speed, bc.x);
      }
      for (const ch of frameEvents.cushionHits) {
        this.shotEvents.cushionHits.push(ch);
        billiardsAudio.playCushionBounce(ch.speed, ch.x);
      }
      for (const sb of frameEvents.slateBounces) {
        billiardsAudio.playSlateBounce(sb);
      }
      for (const pid of frameEvents.newlyPocketed) {
        this.shotEvents.newlyPocketed.push(pid);
        billiardsAudio.playPocketDrop();
        if (pid === 0) {
          this.npcRig?.stopApplause();
        } else {
          if (!this.collectorRailBalls.includes(pid)) {
            this.collectorRailBalls = [...this.collectorRailBalls, pid];
            this.emitHud();
          }
          // Trigger Opponent NPC Applause ("Vỗ tay") when the player pockets a ball!
          if (this.turn === 'player' && !this.shotEvents.newlyPocketed.includes(0)) {
            const isEarly8Loss =
              pid === 8 &&
              !this.isBreakShot &&
              (this.playerGroup === 'unassigned' ||
                this.getActiveGroupBalls(this.playerGroup).length > 0);
            if (!isEarly8Loss) {
              this.npcRig?.triggerApplause(2.8);
              billiardsAudio.playNpcApplause();
            }
          }
        }
      }
      for (const jid of frameEvents.jumpedOutBalls) {
        this.shotEvents.jumpedOutBalls.push(jid);
      }

      if (!stillMoving) {
        this.evaluateShotRules();
      }
    }

    this.sync3DScene(dt, nowMs * 0.001);

    const w = Math.max(1, this.host.clientWidth || window.innerWidth);
    const h = Math.max(1, this.host.clientHeight || window.innerHeight);
    if (this.viewMode === 'top_down_aim') {
      this.updateTopDownVerticalCamera(w, h);
    } else {
      this.updateArena3DCamera(dt, w, h);
    }

    this.renderer.render(this.scene, this.camera);

    this.hudEmitAccumSec += dt;
    if (this.hudEmitAccumSec >= 0.12 && this.phase === 'aiming') {
      this.hudEmitAccumSec = 0;
      const nn = this.computeIsNearCueBall();
      const handMoved = this.syncCueHandOverlayScreenPos();
      if (nn !== this.nearCueBall || handMoved) {
        this.nearCueBall = nn;
        this.emitHud();
      }
    }
  };

  private findFastestActiveBallLookTarget(): { x: number; z: number } {
    let bestSpeed = -1;
    let tx = this.balls[0]?.x ?? 0;
    let tz = this.balls[0]?.z ?? 0;
    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      if (b.status !== 'active') continue;
      const sp = Math.hypot(b.vx, b.vz);
      if (sp > bestSpeed) {
        bestSpeed = sp;
        tx = b.x;
        tz = b.z;
      }
    }
    return { x: tx, z: tz };
  }

  // ── WPA 8-Ball Rules & Turn Evaluation ──
  private isBallSolid(id: number): boolean {
    return id >= 1 && id <= 7;
  }

  private isBallStripe(id: number): boolean {
    return id >= 9 && id <= 15;
  }

  private getActiveGroupBalls(group: AssignedGroup): number[] {
    if (group === 'unassigned') return [];
    const list: number[] = [];
    for (let id = 1; id <= 15; id++) {
      if (id === 8) continue;
      const match = group === 'solids' ? this.isBallSolid(id) : this.isBallStripe(id);
      if (match && this.balls[id]?.status === 'active') {
        list.push(id);
      }
    }
    return list;
  }

  private isLegalFirstTarget(ballId: number, shooter: TurnOwner): boolean {
    if (ballId <= 0) return false;
    const grp = shooter === 'player' ? this.playerGroup : this.npcGroup;
    if (grp === 'unassigned') {
      return ballId !== 8;
    }
    const rem = this.getActiveGroupBalls(grp);
    if (rem.length === 0) {
      return ballId === 8;
    }
    return grp === 'solids' ? this.isBallSolid(ballId) : this.isBallStripe(ballId);
  }

  private respawnBallOnFootSpot(ballId: number): void {
    const b = this.balls[ballId];
    if (!b) return;
    b.status = 'active';
    b.vx = b.vy = b.vz = 0;
    b.wx = b.wy = b.wz = 0;
    b.y = BALL_REST_Y;
    for (let offset = 0; offset < 0.65; offset += 0.035) {
      const tx = Math.min(WPA_SPECS.halfLengthX - R - 0.02, WPA_SPECS.footSpotX + offset);
      if (isValidCueBallPlacement(this.balls, tx, 0, false)) {
        b.x = tx;
        b.z = 0;
        this.collectorRailBalls = this.collectorRailBalls.filter((n) => n !== ballId);
        return;
      }
    }
    b.x = 0.25;
    b.z = 0;
    this.collectorRailBalls = this.collectorRailBalls.filter((n) => n !== ballId);
  }

  private respawnCueBallForBallInHand(): void {
    const cue = this.balls[0];
    cue.status = 'active';
    cue.vx = cue.vy = cue.vz = 0;
    cue.wx = cue.wy = cue.wz = 0;
    cue.y = BALL_REST_Y;
    const candidates: Array<[number, number]> = [
      [WPA_SPECS.headStringX, 0],
      [WPA_SPECS.headStringX, 0.22],
      [WPA_SPECS.headStringX, -0.22],
      [-0.95, 0],
      [0, 0]
    ];
    for (const [cx, cz] of candidates) {
      if (isValidCueBallPlacement(this.balls, cx, cz, false)) {
        cue.x = cx;
        cue.z = cz;
        return;
      }
    }
    cue.x = WPA_SPECS.headStringX;
    cue.z = 0;
  }

  /** Politely moves NPC to an unblocking outer corner when player's turn begins */
  private sendNpcToWaitingCorner(): void {
    if (!this.npcRig) return;
    const cue = this.balls[0];
    const waitX =
      (cue?.x ?? 0) < 0 ? WPA_SPECS.outerApronHalfX + 0.56 : -(WPA_SPECS.outerApronHalfX + 0.56);
    const waitZ = (cue?.z ?? 0) >= 0 ? -0.68 : 0.68;
    this.npcRig.planPerimeterPathTo(waitX, waitZ, this.playerX, this.playerZ);
  }

  private stepPlayerBackToWalkingAfterShot(): void {
    if (this.characterRig && this.playerStance !== 'walking') {
      const tr = this.characterRig.getTransform();
      this.playerX = tr.x;
      this.playerZ = tr.z;
      this.playerRotY = tr.rotY;
      this.enforceArenaWalkBounds();
    }
    this.playerStance = 'walking';
    this.viewMode = 'arena_3d';
  }

  private evaluateShotRules(): void {
    const shooter = this.turn;
    const opponent: TurnOwner = shooter === 'player' ? 'npc' : 'player';
    const shooterName = shooter === 'player' ? this.playerName : this.npc.name;
    const shooterGrp = shooter === 'player' ? this.playerGroup : this.npcGroup;
    const wasBreak = this.isBreakShot;
    this.isBreakShot = false;

    const potted = this.shotEvents.newlyPocketed;
    const jumped = this.shotEvents.jumpedOutBalls;
    const firstHit = this.shotEvents.firstHitBallId;

    const cueScratch = potted.includes(0) || jumped.includes(0) || this.balls[0].status !== 'active';
    const eightPotted = potted.includes(8);
    const eightJumped = jumped.includes(8);
    const objectPotted = potted.filter((id) => id !== 0 && id !== 8);

    for (const jid of jumped) {
      if (jid > 0 && jid !== 8) {
        this.respawnBallOnFootSpot(jid);
      }
    }

    // 1. Check 8-Ball End-of-Match Conditions
    if (eightPotted || eightJumped) {
      if (wasBreak && eightPotted && !cueScratch) {
        this.respawnBallOnFootSpot(8);
      } else {
        const hadClearedGroup =
          shooterGrp !== 'unassigned' && this.getActiveGroupBalls(shooterGrp).length === 0;
        if (eightPotted && hadClearedGroup && !cueScratch && firstHit === 8) {
          if (shooter === 'player') {
            this.npcRig?.triggerApplause(3.2);
            billiardsAudio.playNpcApplause();
          }
          this.finishMatch(shooter, `${shooterName} đã ăn Bi số 8 hợp lệ!`);
          return;
        } else {
          const reason = cueScratch
            ? `${shooterName} làm rơi cả Bi Cái khi đánh Bi số 8!`
            : `${shooterName} làm rơi Bi số 8 sớm trước khi hết bi mục tiêu!`;
          this.finishMatch(opponent, reason);
          return;
        }
      }
    }

    // 2. Check Standard Fouls
    let foul: string | null = null;
    if (cueScratch) {
      foul = jumped.includes(0)
        ? 'Lỗi: Bi Cái văng khỏi bàn!'
        : 'Lỗi: Bi Cái rơi xuống lỗ!';
      this.respawnCueBallForBallInHand();
    } else if (firstHit === null) {
      foul = 'Lỗi: Bi Cái không chạm trúng bi mục tiêu!';
    } else if (!wasBreak && !this.isLegalFirstTarget(firstHit, shooter)) {
      foul = `Lỗi: Chạm nhầm Bi số ${firstHit} trước tiên!`;
    } else if (jumped.some((id) => id > 0)) {
      foul = 'Lỗi: Đánh văng bi mục tiêu ra ngoài!';
    } else if (objectPotted.length === 0 && this.shotEvents.cushionHits.length === 0) {
      foul = 'Lỗi: Không có bi ăn lỗ hoặc chạm băng!';
    }

    // 3. Assign Solids / Stripes Group if Open Table & Legal Post-Break Pot
    let currentShooterGrp = shooterGrp;
    if (!foul && !wasBreak && currentShooterGrp === 'unassigned' && objectPotted.length > 0) {
      const firstPot = objectPotted[0];
      const chosen: AssignedGroup = this.isBallSolid(firstPot) ? 'solids' : 'stripes';
      const other: AssignedGroup = chosen === 'solids' ? 'stripes' : 'solids';
      if (shooter === 'player') {
        this.playerGroup = chosen;
        this.npcGroup = other;
      } else {
        this.npcGroup = chosen;
        this.playerGroup = other;
      }
      currentShooterGrp = chosen;
    }

    // 4. Update Potted Counts & Scores (Works identically for Player AND NPC streaks!)
    const allSolidsPotted = 7 - this.getActiveGroupBalls('solids').length;
    const allStripesPotted = 7 - this.getActiveGroupBalls('stripes').length;
    if (this.playerGroup === 'solids') {
      this.playerPottedCount = allSolidsPotted;
      this.npcPottedCount = allStripesPotted;
    } else if (this.playerGroup === 'stripes') {
      this.playerPottedCount = allStripesPotted;
      this.npcPottedCount = allSolidsPotted;
    } else if (!foul && objectPotted.length > 0) {
      if (shooter === 'player') this.playerScore += objectPotted.length * 100;
      else this.npcScore += objectPotted.length * 100;
    }
    if (this.playerGroup !== 'unassigned') {
      this.playerScore = this.playerPottedCount * 100;
      this.npcScore = this.npcPottedCount * 100;
    }

    this.spinX = 0;
    this.spinY = 0;
    this.elevationDeg = 4;

    if (shooter === 'player') {
      this.stepPlayerBackToWalkingAfterShot();
    }

    if (foul) {
      billiardsAudio.playFoulTone();
      this.foulReason = foul;
      this.turn = opponent;
      this.ballInHand = true;
      if (opponent === 'player') {
        this.npcShootingStage = 'idle';
        this.sendNpcToWaitingCorner();
        this.phase = 'aiming';
        this.nearCueBall = this.computeIsNearCueBall();
        this.bannerText = `${foul} — Lượt của bạn (Đặt Bi Cái tự do)!`;
      } else {
        this.bannerText = `${foul} — Đến lượt ${this.npc.name} ra cơ!`;
        this.scheduleNpcTurn(true);
      }
      this.emitHud();
      return;
    }

    const keptTurn = objectPotted.some((id) => {
      if (currentShooterGrp === 'unassigned') return true;
      return currentShooterGrp === 'solids' ? this.isBallSolid(id) : this.isBallStripe(id);
    });

    this.foulReason = null;
    this.ballInHand = false;

    if (keptTurn) {
      this.turn = shooter;
      if (shooter === 'player') {
        this.npcRig?.triggerApplause(2.2);
        this.phase = 'aiming';
        this.nearCueBall = this.computeIsNearCueBall();
        const grpLabel =
          this.playerGroup === 'solids'
            ? 'Bi Trơn 1–7'
            : this.playerGroup === 'stripes'
              ? 'Bi Sọc 9–15'
              : 'Bàn Mở';
        this.bannerText = `Ăn bi đẹp! ${this.npc.name} vỗ tay tán thưởng — Tiếp tục lượt của bạn (${grpLabel})!`;
      } else {
        this.bannerText = `${this.npc.name} ăn bi ghi điểm! Đang di chuyển đánh tiếp...`;
        this.scheduleNpcTurn(false);
      }
    } else {
      this.turn = opponent;
      if (opponent === 'player') {
        this.npcShootingStage = 'idle';
        this.sendNpcToWaitingCorner();
        this.phase = 'aiming';
        this.nearCueBall = this.computeIsNearCueBall();
        this.bannerText = 'Đến lượt của bạn — Đi đến gần Bi Cái và bấm "Vào Thế"!';
      } else {
        this.bannerText = `Đến lượt ${this.npc.name} đang di chuyển quanh bàn vào thế đánh...`;
        this.scheduleNpcTurn(false);
      }
    }
    this.emitHud();
  }

  private finishMatch(winner: TurnOwner, reason: string): void {
    this.stepPlayerBackToWalkingAfterShot();
    this.npcShootingStage = 'idle';
    this.winner = winner;
    this.winReason = reason;
    this.phase = 'game_over';
    if (winner === 'player') {
      this.playerScore += 300;
      this.bannerText = `Thắng rồi ! +${this.npc.potStakeTokens} Xèng — ${reason}`;
      billiardsAudio.playVictoryFanfare();
      this.callbacks.onMatchWinReward?.(this.npc.potStakeTokens);
    } else {
      this.npcScore += 300;
      this.bannerText = `Thua ! ${reason}`;
      billiardsAudio.playFoulTone();
    }
    this.emitHud();
  }

  // ── Smart Solo AI NPC Opponent: Collision-Free Perimeter Walk -> Rigged Stance -> Strike -> Streak ──
  private scheduleNpcTurn(hasBallInHand: boolean): void {
    this.viewMode = 'arena_3d';
    this.playerStance = 'walking';
    this.phase = 'npc_thinking';
    this.npcShootingStage = 'idle';
    if (this.npcTimer !== null) window.clearTimeout(this.npcTimer);

    this.npcTimer = window.setTimeout(() => {
      if (this.disposed || this.phase !== 'npc_thinking') return;
      this.planAndStartNpcShot(hasBallInHand);
    }, 450);
  }

  private planAndStartNpcShot(hasBallInHand: boolean): void {
    const cue = this.balls[0];
    const targets: BallBody[] = [];
    for (let id = 1; id <= 15; id++) {
      const b = this.balls[id];
      if (b.status !== 'active') continue;
      if (this.isLegalFirstTarget(id, 'npc')) {
        targets.push(b);
      }
    }

    if (hasBallInHand && targets.length > 0) {
      outerPlace: for (const tb of targets) {
        for (const pk of TABLE_POCKETS) {
          const toPkX = pk.hx - tb.x;
          const toPkZ = pk.hz - tb.z;
          const d = Math.hypot(toPkX, toPkZ) || 1;
          const placeX = tb.x - (toPkX / d) * 0.38;
          const placeZ = tb.z - (toPkZ / d) * 0.38;
          if (isValidCueBallPlacement(this.balls, placeX, placeZ, false)) {
            cue.x = placeX;
            cue.z = placeZ;
            break outerPlace;
          }
        }
      }
      this.ballInHand = false;
    }

    let bestScore = -999;
    let bestAngle = 0;
    let bestPower = 0.58;
    let bestSpinY = 0;

    for (const tb of targets) {
      for (const pk of TABLE_POCKETS) {
        const opX = pk.hx - tb.x;
        const opZ = pk.hz - tb.z;
        const distToPocket = Math.hypot(opX, opZ);
        if (distToPocket < 1e-3) continue;
        const ux = opX / distToPocket;
        const uz = opZ / distToPocket;

        const gx = tb.x - ux * (2 * R);
        const gz = tb.z - uz * (2 * R);

        const cgX = gx - cue.x;
        const cgZ = gz - cue.z;
        const distCueToGhost = Math.hypot(cgX, cgZ);
        if (distCueToGhost < R * 1.1) continue;

        const dirX = cgX / distCueToGhost;
        const dirZ = cgZ / distCueToGhost;
        const cosCut = dirX * ux + dirZ * uz;
        if (cosCut < 0.22) continue;

        if (this.isSegmentBlocked(cue.x, cue.z, gx, gz, tb.id)) continue;
        if (this.isSegmentBlocked(tb.x, tb.z, pk.hx * 0.94, pk.hz * 0.94, tb.id)) continue;

        const score = cosCut * 2.4 - distToPocket * 0.42 - distCueToGhost * 0.30;
        if (score > bestScore) {
          bestScore = score;
          bestAngle = Math.atan2(dirZ, dirX);
          const totalDist = distCueToGhost + distToPocket;
          bestPower = Math.min(0.88, Math.max(0.32, 0.30 + totalDist * 0.20 + (1 - cosCut) * 0.2));
          bestSpinY = cosCut > 0.75 ? -0.32 : 0.18;
        }
      }
    }

    if (bestScore < -100 && targets.length > 0) {
      let nearest = targets[0];
      let minD = Infinity;
      for (const tb of targets) {
        const d = Math.hypot(tb.x - cue.x, tb.z - cue.z);
        if (d < minD) {
          minD = d;
          nearest = tb;
        }
      }
      bestAngle = Math.atan2(nearest.z - cue.z, nearest.x - cue.x);
      bestPower = 0.58;
    }

    const maxErr = (1 - this.npc.skillAccuracy) * 0.055;
    const err = (Math.random() - 0.5) * 2 * maxErr;
    const finalAngle = bestAngle + err;

    this.npcAnimStartAngle = finalAngle + (Math.random() - 0.5) * 0.16;
    this.npcAnimTargetAngle = finalAngle;
    this.aimAngle = this.npcAnimStartAngle;
    this.npcAnimPower = bestPower;
    this.npcStyleLeanJitter = (Math.random() - 0.5) * 0.14; // randomized authentic pro posture variation!
    this.spinX = 0;
    this.spinY = bestSpinY;
    this.elevationDeg = 4;
    this.npcAnimElapsed = 0;

    if (this.npcRig) {
      const spot = this.npcRig.computeShootingStandSpot(cue.x, cue.z, finalAngle, 4);
      // If player is standing right on NPC's shooting stance spot, politely slide player slightly aside along the rail
      const distPlayerSpot = Math.hypot(this.playerX - spot.x, this.playerZ - spot.z);
      if (distPlayerSpot < 0.72) {
        const tangX = -Math.sin(finalAngle);
        const tangZ = Math.cos(finalAngle);
        this.playerX += tangX * 0.78;
        this.playerZ += tangZ * 0.78;
        this.enforceArenaWalkBounds();
      }
      this.npcRig.planPerimeterPathTo(spot.x, spot.z, this.playerX, this.playerZ);
    }

    this.npcShootingStage = 'walking_to_shot';
    this.bannerText = `${this.npc.name} đang di chuyển chọn thế đánh...`;
    this.emitHud();
  }

  private isSegmentBlocked(ax: number, az: number, bx: number, bz: number, ignoreId: number): boolean {
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 1e-6) return false;
    const clearDist = R * 1.96;
    for (let i = 1; i < this.balls.length; i++) {
      const b = this.balls[i];
      if (b.id === ignoreId || b.status !== 'active') continue;
      const t = ((b.x - ax) * abx + (b.z - az) * abz) / lenSq;
      if (t <= 0.04 || t >= 0.96) continue;
      const px = ax + abx * t;
      const pz = az + abz * t;
      if (Math.hypot(b.x - px, b.z - pz) < clearDist) return true;
    }
    return false;
  }

  private stepNpcTurnSequence(dt: number): void {
    if (this.npcShootingStage === 'idle') return;

    if (this.npcShootingStage === 'walking_to_shot') {
      // Handled inside sync3DScene via npcRig.updateWalkingOrWaiting checking arrival!
      return;
    }

    this.npcAnimElapsed += dt;
    if (this.npcShootingStage === 'bending_stance') {
      if (this.npcAnimElapsed >= 0.44) {
        this.npcShootingStage = 'aiming_pulling';
        this.npcAnimElapsed = 0;
        this.bannerText = `${this.npc.name} đang ngắm cơ...`;
        this.emitHud();
      }
    } else if (this.npcShootingStage === 'aiming_pulling') {
      const aimT = Math.min(1, this.npcAnimElapsed / 0.52);
      const ease = aimT * aimT * (3 - 2 * aimT);
      this.aimAngle = THREE.MathUtils.lerp(this.npcAnimStartAngle, this.npcAnimTargetAngle, ease);

      if (this.npcAnimElapsed > 0.44) {
        const pullT = Math.min(1, (this.npcAnimElapsed - 0.44) / 0.45);
        this.pullPower = this.npcAnimPower * (pullT * pullT);
      }
      if (this.npcAnimElapsed >= 0.92) {
        this.npcShootingStage = 'idle';
        this.beginCueStrikeAnimation(this.npcAnimPower);
      }
    }
  }

  // ── Synchronize 3D Meshes, Lamps, Player Rig, NPC Rig & Top-Down Trajectory Lines ──
  private sync3DScene(dt = 0.016, timeSec = 0): void {
    const isTopDown = this.viewMode === 'top_down_aim';

    // Hide overhead lamp meshes & characters ONLY in vertical Top-Down Aim view so zero obstacles block the view!
    this.pendantLampVisuals.visible = !isTopDown;
    this.characterRig?.setVisible(!isTopDown);
    this.npcRig?.setVisible(!isTopDown);

    for (let id = 0; id <= 15; id++) {
      const b = this.balls[id];
      const mesh = this.ballMeshes.get(id);
      const sh = this.ballShadows.get(id);
      if (!b || !mesh || !sh) continue;

      if (b.status === 'pocketed' || b.status === 'jumped_out') {
        mesh.visible = false;
        sh.visible = false;
        continue;
      }

      mesh.visible = true;
      mesh.position.set(b.x, b.y, b.z);
      mesh.quaternion.copy(b.quat);

      if (b.status === 'falling') {
        const s = Math.max(0.32, 1 - b.fallProgress * 0.52);
        mesh.scale.setScalar(s);
        sh.visible = false;
      } else {
        mesh.scale.setScalar(1);
        sh.visible = true;
        const heightAboveBed = Math.max(0, b.y - BALL_REST_Y);
        sh.position.set(
          b.x + heightAboveBed * 0.18,
          WPA_SPECS.bedTopY + 0.0012,
          b.z + heightAboveBed * 0.22
        );
        const shScale = 1 + heightAboveBed * 2.2;
        sh.scale.setScalar(shScale);
        (sh.material as THREE.MeshBasicMaterial).opacity = Math.max(
          0.08,
          0.40 - heightAboveBed * 1.9
        );
      }
    }

    const cue = this.balls[0];
    const isPlayerTurn = this.turn === 'player';
    const lookBall = this.findFastestActiveBallLookTarget();

    // Live stroke offset (pull-back while aiming + rapid forward strike; cue hides the instant balls start rolling!)
    let liveBackOffset = R + 0.014 + this.pullPower * 0.34;
    if (this.phase === 'striking') {
      const s = Math.min(1, this.strikeAnimProgress);
      const drive = s * s * (2.2 - 1.2 * s);
      liveBackOffset = R + 0.014 + this.strikePullPeak * (1 - drive) - s * s * 0.016;
    }

    // 1. Update Playable Character 3D Rig & Player Cue Stick
    //    (Strictly active ONLY during `aiming` / `striking` — NEVER during `simulating` when balls are rolling!)
    const playerInCueStance =
      isPlayerTurn &&
      cue &&
      cue.status === 'active' &&
      ((this.phase === 'aiming' && this.playerStance !== 'walking') || this.phase === 'striking');

    let effPlayerElevationDeg = this.elevationDeg;
    if (this.characterRig && cue) {
      if (playerInCueStance) {
        const evalGeo = this.characterRig.updateCueStance({
          dt,
          timeSec,
          cueBallX: cue.x,
          cueBallY: cue.y,
          cueBallZ: cue.z,
          aimAngle: this.aimAngle,
          spinX: this.spinX,
          spinY: this.spinY,
          requestedElevationDeg: this.elevationDeg,
          cueTipBackOffsetM: liveBackOffset,
          isPostShotChalking: false,
          lookTargetX: lookBall.x,
          lookTargetZ: lookBall.z,
          cuePivot: this.cuePivot,
          cueTiltGroup: this.cueTiltGroup,
          cueMeshHolder: this.cueMeshHolder
        });
        effPlayerElevationDeg = evalGeo.effectiveElevationDeg;
        if (evalGeo.posture.labelVi !== this.activePostureLabelVi) {
          this.activePostureLabelVi = evalGeo.posture.labelVi;
        }
      } else {
        this.characterRig.updateWalkingMode({
          dt,
          timeSec,
          x: this.playerX,
          z: this.playerZ,
          rotY: this.playerRotY,
          walkSpeed: this.currentWalkSpeed,
          lookTargetX: lookBall.x,
          lookTargetZ: lookBall.z,
          cuePivot: this.cuePivot,
          cueTiltGroup: this.cueTiltGroup,
          cueMeshHolder: this.cueMeshHolder,
          carryCueStick: !isTopDown
        });
      }
    }

    if (playerInCueStance) {
      const anchorX = this.phase === 'striking' ? this.strikeOriginCueX : cue.x;
      const anchorZ = this.phase === 'striking' ? this.strikeOriginCueZ : cue.z;
      this.cuePivot.visible = true;
      this.cuePivot.position.set(anchorX, BALL_REST_Y, anchorZ);
      this.cuePivot.rotation.set(0, -this.aimAngle, 0);
      this.cueTiltGroup.rotation.set(0, 0, -THREE.MathUtils.degToRad(effPlayerElevationDeg));
      this.cueMeshHolder.position.set(
        -liveBackOffset,
        this.spinY * R * 0.68,
        this.spinX * R * 0.68
      );
    } else if (isTopDown) {
      // Strictly hide cue stick on vertical screen whenever balls are rolling (`simulating`) or not aiming!
      this.cuePivot.visible = false;
    }

    // 2. Update Opponent NPC 3D Rig (Strictly active ONLY before impact — NEVER chases rolling white ball!)
    const npcInCueStance =
      !isPlayerTurn &&
      cue &&
      cue.status === 'active' &&
      ((this.phase === 'npc_thinking' &&
        (this.npcShootingStage === 'bending_stance' ||
          this.npcShootingStage === 'aiming_pulling')) ||
        this.phase === 'striking');

    if (this.npcRig) {
      if (npcInCueStance && cue) {
        const anchorX = this.phase === 'striking' ? this.strikeOriginCueX : cue.x;
        const anchorZ = this.phase === 'striking' ? this.strikeOriginCueZ : cue.z;
        this.npcRig.updateCueingStance({
          dt,
          timeSec,
          cueBallX: anchorX,
          cueBallZ: anchorZ,
          aimAngle: this.aimAngle,
          spinX: this.spinX,
          spinY: this.spinY,
          elevationDeg: this.elevationDeg,
          cueTipBackOffsetM: liveBackOffset,
          styleLeanJitter: this.npcStyleLeanJitter
        });
        if (isTopDown) {
          this.npcRig.setCueVisibleOverride(true);
        }
      } else {
        const arrived = this.npcRig.updateWalkingOrWaiting(
          dt,
          timeSec,
          this.playerX,
          this.playerZ,
          lookBall.x,
          lookBall.z
        );
        if (isTopDown) {
          this.npcRig.setCueVisibleOverride(false);
        }
        if (
          !isPlayerTurn &&
          this.phase === 'npc_thinking' &&
          this.npcShootingStage === 'walking_to_shot' &&
          arrived
        ) {
          this.npcShootingStage = 'bending_stance';
          this.npcAnimElapsed = 0;
        }
      }
    }

    // 3. Top-Down Aiming Trajectory Guidelines (shown unobstructed in Top-Down Aim mode!)
    this.breakDirArrow.visible = isTopDown && this.isBreakShot && this.phase === 'aiming';
    this.ballInHandHalo.visible =
      isTopDown &&
      this.ballInHand &&
      this.phase === 'aiming' &&
      isPlayerTurn &&
      cue?.status === 'active';
    if (this.ballInHandHalo.visible && cue) {
      this.ballInHandHalo.position.set(cue.x, WPA_SPECS.bedTopY + 0.0025, cue.z);
    }

    const showGuide =
      isTopDown &&
      isPlayerTurn &&
      this.phase === 'aiming' &&
      cue &&
      cue.status === 'active';
    this.guidelineGroup.visible = Boolean(showGuide);

    if (showGuide && cue) {
      const pred = predictAimGuideline(this.balls, this.aimAngle, this.spinX, this.spinY);
      if (pred) {
        const gy = WPA_SPECS.bedTopY + 0.0035;
        this.setLineEndpoints(this.aimLine, pred.cueX, gy, pred.cueZ, pred.ghostX, gy, pred.ghostZ);
        this.ghostRing.position.set(pred.ghostX, gy, pred.ghostZ);

        const isLegal =
          pred.hitBallId === null
            ? true
            : this.isBreakShot || this.isLegalFirstTarget(pred.hitBallId, this.turn);
        (this.ghostRing.material as THREE.MeshBasicMaterial).color.set(
          isLegal ? '#ffffff' : '#ef4444'
        );

        if (pred.hitBallId !== null && isLegal) {
          const hitB = this.balls[pred.hitBallId];
          this.objectLine.visible = true;
          this.setLineEndpoints(
            this.objectLine,
            hitB.x,
            gy,
            hitB.z,
            hitB.x + pred.objectDirX * pred.objectLineLen,
            gy,
            hitB.z + pred.objectDirZ * pred.objectLineLen
          );
          this.deflectLine.visible = true;
          this.setLineEndpoints(
            this.deflectLine,
            pred.ghostX,
            gy,
            pred.ghostZ,
            pred.ghostX + pred.cueDeflectX * pred.cueDeflectLen,
            gy,
            pred.ghostZ + pred.cueDeflectZ * pred.cueDeflectLen
          );
        } else {
          this.objectLine.visible = false;
          this.deflectLine.visible = pred.hitBallId === null;
          if (pred.hitBallId === null) {
            this.setLineEndpoints(
              this.deflectLine,
              pred.ghostX,
              gy,
              pred.ghostZ,
              pred.ghostX + pred.cueDeflectX * pred.cueDeflectLen,
              gy,
              pred.ghostZ + pred.cueDeflectZ * pred.cueDeflectLen
            );
          }
        }
      }
    }
  }

  private setLineEndpoints(
    line: THREE.Line,
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number
  ): void {
    const pos = line.geometry.attributes.position as THREE.BufferAttribute;
    pos.setXYZ(0, x1, y1, z1);
    pos.setXYZ(1, x2, y2, z2);
    pos.needsUpdate = true;
  }

  private emitHud(): void {
    const pTargets =
      this.playerGroup === 'unassigned' ? [] : this.getActiveGroupBalls(this.playerGroup);
    const nTargets =
      this.npcGroup === 'unassigned' ? [] : this.getActiveGroupBalls(this.npcGroup);

    if (
      this.playerGroup !== 'unassigned' &&
      pTargets.length === 0 &&
      this.balls[8]?.status === 'active'
    ) {
      pTargets.push(8);
    }
    if (
      this.npcGroup !== 'unassigned' &&
      nTargets.length === 0 &&
      this.balls[8]?.status === 'active'
    ) {
      nTargets.push(8);
    }

    this.syncCueHandOverlayScreenPos();
    this.callbacks.onHudUpdate({
      phase: this.phase,
      turn: this.turn,
      viewMode: this.viewMode,
      playerStance: this.playerStance,
      nearCueBall: this.nearCueBall,
      cueHand: {
        visible: this.isCueTableAimInteractive(),
        mode: this.cueHandMode,
        x: this.cueHandScreenX,
        y: this.cueHandScreenY,
        angleDeg: this.cueHandAngleDeg
      },
      isBreakShot: this.isBreakShot,
      ballInHand: this.ballInHand,
      playerName: this.playerName,
      playerLevel: this.playerLevel,
      npc: this.npc,
      playerGroup: this.playerGroup,
      npcGroup: this.npcGroup,
      playerTargetBalls: pTargets,
      npcTargetBalls: nTargets,
      playerPottedCount: this.playerPottedCount,
      npcPottedCount: this.npcPottedCount,
      playerScore: this.playerScore,
      npcScore: this.npcScore,
      collectorRailBalls: this.collectorRailBalls,
      spinX: this.spinX,
      spinY: this.spinY,
      elevationDeg: this.elevationDeg,
      power: this.pullPower,
      cueBallX: this.balls[0]?.x ?? WPA_SPECS.headStringX,
      cueBallZ: this.balls[0]?.z ?? 0,
      postureLabelVi: this.activePostureLabelVi,
      bannerText: this.bannerText,
      foulReason: this.foulReason,
      winner: this.winner,
      winReason: this.winReason
    });
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    if (this.npcTimer !== null) window.clearTimeout(this.npcTimer);
    window.removeEventListener('resize', this.handleResize);
    this.characterRig?.dispose();
    this.characterRig = null;
    this.npcRig?.dispose();
    this.npcRig = null;
    this.floorTex?.dispose();
    this.tableShadowTex?.dispose();
    this.coneGlowTex?.dispose();

    this.scene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          mat?.dispose();
        }
      }
    });
    this.renderer.dispose();
    this.host.innerHTML = '';
  }
}
