import * as THREE from 'three';
import {
  AMMO_WEAPONS,
  FISH_ROSTER,
  FISHING_TABLE_BACKGROUNDS,
  getAmmoWeaponById,
  pickRandomFishingBackground,
  type AmmoWeaponDef,
  type AmmoWeaponId,
  type FishShooterHudSnapshot,
  type FishShooterPersistedData,
  type FishSpeciesDef,
  type FishTier,
  type ScorePopupEvent,
  type SeatIndex,
  type SeatState
} from './types';
import { FishShooterAudio } from './audio';
import {
  buildProceduralFish3D,
  ensureFishGlbLoaded,
  FISH_DISPLAY_SCALE,
  type FishRig
} from './fishModels';
import type { SeatedFishCustomerNpcDef } from '../../scene/gameCenterState';
import {
  claimReliefCoins,
  loadFishShooterData,
  recordLeaderboardScore,
  resetFishShooterData,
  saveFishShooterData
} from './persistence';
import { createInitialArcadeSeats, FishMultiplayerClient } from './multiplayer';

const TANK_HALF_W = 16.0;
const TANK_HALF_D = 9.5;
const FISH_PLANE_Y = 0.0;
const TABLE_BG_Y = -0.36;
/** Full 180° semicircle rotation (-90° to +90° relative to the cannon mounting edge!) */
const MAX_AIM_ARC = Math.PI * 0.5;

const CANNON_TURRET_PNG = '/textures/gameshop/Fishing/cannon_turret.png';
const CANNON_PEDESTAL_PNG = '/textures/gameshop/Fishing/cannon_pedestal.png';
const FISH_FX_HIT_RING_URL = '/textures/gameshop/Fishing/effects/hit_ring.webp';
const FISH_FX_HIT_SPARK_URL = '/textures/gameshop/Fishing/effects/hit_spark.webp';
const FISH_FX_BULLET_STREAK_URL = '/textures/gameshop/Fishing/effects/bullet_streak.webp';
const FISH_FX_ROCKET_URL = '/textures/gameshop/Fishing/effects/rocket_missile.webp';
const FISH_FX_GRENADE_URL = '/textures/gameshop/Fishing/effects/grenade.webp';
const FISH_FX_LASER_BEAM_URL = '/textures/gameshop/Fishing/effects/laser_beam.webp';
const FISH_FX_LASER_FLARE_URL = '/textures/gameshop/Fishing/effects/laser_flare.webp';
const VFX_EXPLOSION_BURST_URL = '/vfx/explosion_burst.webp';
const VFX_EXPLOSION_FIREBALL_URL = '/vfx/explosion_fireball.webp';

// 10 organized depth lanes across the zoomed-out ocean map so MANY fish schools swim simultaneously!
const SWIM_ROW_ZS = [-7.8, -6.1, -4.4, -2.7, -1.0, 0.7, 2.4, 4.1, 5.8, 7.3] as const;

interface ActiveFish {
  id: number;
  species: FishSpeciesDef;
  rig: FishRig;
  curve: THREE.CatmullRomCurve3;
  t: number;
  duration: number;
  hp: number;
  maxHp: number;
  puffScale: number;
  hitFlash: number;
  dying: boolean;
  dieTimer: number;
  swimPhase: number;
}

interface ActiveBullet {
  seatIndex: SeatIndex;
  isNpc: boolean;
  weapon: AmmoWeaponDef;
  mesh: THREE.Group;
  vx: number;
  vz: number;
  lockedFishId: number | null;
  age: number;
  trailTimer: number;
}

interface ActiveLaserBeam {
  mesh: THREE.Group;
  age: number;
  duration: number;
}

interface ActiveNet {
  mesh: THREE.Group;
  age: number;
  duration: number;
  maxRadius: number;
}

interface ActiveWaterRipple {
  mesh: THREE.Mesh;
  age: number;
  duration: number;
  maxScale: number;
  baseOpacity: number;
}

interface ActiveMuzzleFlame {
  mesh: THREE.Group;
  age: number;
  duration: number;
}

interface ActiveCoin {
  mesh: THREE.Mesh;
  glintSprite?: THREE.Sprite;
  hitOrigin: THREE.Vector3;
  landSpot: THREE.Vector3;
  ctrlPoint: THREE.Vector3;
  bankTarget: THREE.Vector3;
  peakHeight: number;
  age: number;
  scatterDur: number;
  collectDur: number;
  spinSpeedX: number;
  spinSpeedZ: number;
  glintPhase: number;
  sparkleTimer: number;
  isNpc: boolean;
}

interface ActiveParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  age: number;
  duration: number;
  alignToVelocity?: boolean;
}

interface ActiveSmokePuff {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  duration: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
  rotSpeed: number;
}

interface RisingBubble {
  sprite: THREE.Sprite;
  baseX: number;
  baseZ: number;
  speedY: number;
  wobbleAmp: number;
  wobbleFreq: number;
  phase: number;
  temporary?: boolean;
  maxY: number;
}

interface CannonVisual {
  root: THREE.Group;
  turret: THREE.Group;
  barrelGroup: THREE.Group;
  ledRing: THREE.Mesh;
  recoil: number;
  currentAngle: number;
}

export interface FishShooterEngineCallbacks {
  onHudUpdate: (snap: FishShooterHudSnapshot) => void;
  onScorePopup: (popup: ScorePopupEvent) => void;
  onCoinsChanged?: (playerCoins: number) => void;
  onNotice?: (message: string) => void;
}

function createGlossyBubbleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 58);
  g.addColorStop(0, 'rgba(224, 242, 254, 0.04)');
  g.addColorStop(0.62, 'rgba(125, 211, 252, 0.16)');
  g.addColorStop(0.88, 'rgba(186, 230, 253, 0.68)');
  g.addColorStop(0.97, 'rgba(255, 255, 255, 0.92)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.beginPath();
  ctx.ellipse(44, 40, 13, 8, -0.55, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
  ctx.beginPath();
  ctx.ellipse(82, 86, 9, 5, -0.55, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGoldCoinFaceTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(44, 40, 6, 64, 64, 62);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.24, '#fef08a');
  g.addColorStop(0.58, '#facc15');
  g.addColorStop(0.88, '#eab308');
  g.addColorStop(1, '#b45309');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(64, 64, 62, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#fef9c3';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(64, 64, 50, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#92400e';
  ctx.font = '900 54px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('$', 64, 67);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftSmokePuffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  const lobes: Array<[number, number, number, number]> = [
    [64, 64, 54, 0.72],
    [48, 56, 38, 0.48],
    [80, 58, 36, 0.46],
    [58, 78, 36, 0.44],
    [74, 48, 32, 0.40]
  ];
  for (const [lx, ly, lr, alpha] of lobes) {
    const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, lr);
    g.addColorStop(0, `rgba(255, 245, 235, ${alpha})`);
    g.addColorStop(0.48, `rgba(210, 200, 192, ${alpha * 0.62})`);
    g.addColorStop(1, 'rgba(120, 113, 108, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGoldSparkleGlintTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  const halo = ctx.createRadialGradient(64, 64, 2, 64, 64, 56);
  halo.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  halo.addColorStop(0.22, 'rgba(254, 240, 138, 0.88)');
  halo.addColorStop(0.55, 'rgba(250, 204, 21, 0.28)');
  halo.addColorStop(1, 'rgba(250, 204, 21, 0.0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.fill();

  // Crisp 4-point diamond starburst rays + diagonal mini-rays
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  for (let k = 0; k < 4; k++) {
    ctx.save();
    ctx.translate(64, 64);
    ctx.rotate((k * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(0, -60);
    ctx.quadraticCurveTo(5, -8, 12, 0);
    ctx.quadraticCurveTo(5, 8, 0, 60);
    ctx.quadraticCurveTo(-5, 8, -12, 0);
    ctx.quadraticCurveTo(-5, -8, 0, -60);
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(254, 249, 195, 0.78)';
  for (let k = 0; k < 2; k++) {
    ctx.save();
    ctx.translate(64, 64);
    ctx.rotate(Math.PI / 4 + (k * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.quadraticCurveTo(3, -4, 6, 0);
    ctx.quadraticCurveTo(3, 4, 0, 34);
    ctx.quadraticCurveTo(-3, 4, -6, 0);
    ctx.quadraticCurveTo(-3, -4, 0, -34);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a pool of randomized multi-pointed, multi-spiked irregular starburst textures
 * with alternating Fiery Red (#ef4444 / #ff2424) and Blazing Golden-Yellow (#fde047 / #facc15)
 * glowing blast rims ("hình sao nhiều góc, nhiều gai ngẫu nhiên và viền ánh sáng nổ màu đỏ, vàng đan xen").
 */
function createRandomSpikyStarburstTextures(variantCount = 8): THREE.CanvasTexture[] {
  const list: THREE.CanvasTexture[] = [];
  for (let v = 0; v < variantCount; v++) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);

    const cx = 128;
    const cy = 128;
    const maxR = 116;
    const spikeCount = 13 + ((v * 3) % 9); // 13..21 irregular sharp spikes!

    // Deterministic-yet-chaotic per-spike angles & jagged lengths
    const tips: Array<{ ang: number; outerR: number; valleyAng: number; innerR: number }> = [];
    for (let i = 0; i < spikeCount; i++) {
      const baseA = (i / spikeCount) * Math.PI * 2;
      const step = (Math.PI * 2) / spikeCount;
      const jitterA = (Math.random() - 0.5) * step * 0.42;
      const tier = (i + v) % 3;
      const outerR =
        tier === 0
          ? maxR * (0.82 + Math.random() * 0.17)
          : tier === 1
            ? maxR * (0.54 + Math.random() * 0.24)
            : maxR * (0.38 + Math.random() * 0.22);
      const innerR = maxR * (0.13 + Math.random() * 0.13);
      tips.push({
        ang: baseA + jitterA,
        outerR,
        valleyAng: baseA + step * (0.45 + Math.random() * 0.16),
        innerR
      });
    }

    // Draw each sharp spike wedge with strictly alternating RED and YELLOW glowing neon borders!
    for (let i = 0; i < spikeCount; i++) {
      const prev = tips[(i - 1 + spikeCount) % spikeCount];
      const cur = tips[i];
      const isRedEdge = i % 2 === 0;
      const rimColor = isRedEdge ? '#ff2626' : '#fde047';
      const fillMidColor = isRedEdge ? 'rgba(239, 68, 68, 0.72)' : 'rgba(250, 204, 21, 0.78)';

      const xL = cx + Math.cos(prev.valleyAng) * prev.innerR;
      const yL = cy + Math.sin(prev.valleyAng) * prev.innerR;
      const xTip = cx + Math.cos(cur.ang) * cur.outerR;
      const yTip = cy + Math.sin(cur.ang) * cur.outerR;
      const xR = cx + Math.cos(cur.valleyAng) * cur.innerR;
      const yR = cy + Math.sin(cur.valleyAng) * cur.innerR;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(xL, yL);
      ctx.lineTo(xTip, yTip);
      ctx.lineTo(xR, yR);
      ctx.closePath();

      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, cur.outerR);
      grad.addColorStop(0, 'rgba(255, 254, 240, 0.96)');
      grad.addColorStop(0.32, fillMidColor);
      grad.addColorStop(1, isRedEdge ? 'rgba(220, 38, 38, 0.15)' : 'rgba(253, 224, 71, 0.18)');
      ctx.fillStyle = grad;
      ctx.fill();

      // Luminous alternating Red / Yellow outer spike rim!
      ctx.shadowColor = rimColor;
      ctx.shadowBlur = 11;
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = 3.2;
      ctx.lineJoin = 'miter';
      ctx.miterLimit = 8;
      ctx.beginPath();
      ctx.moveTo(xL, yL);
      ctx.lineTo(xTip, yTip);
      ctx.lineTo(xR, yR);
      ctx.stroke();
      ctx.restore();
    }

    // Crisp hot white-yellow multi-pointed micro-core
    const core = ctx.createRadialGradient(cx, cy, 1, cx, cy, maxR * 0.22);
    core.addColorStop(0, 'rgba(255, 255, 255, 1)');
    core.addColorStop(0.55, 'rgba(254, 240, 138, 0.92)');
    core.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, maxR * 0.22, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    list.push(tex);
  }
  return list;
}

export class FishShooterEngine {
  private container: HTMLElement;
  private callbacks: FishShooterEngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private baseCamPos = new THREE.Vector3(0, 15.0, 3.4);
  private clock = new THREE.Clock();
  private rafId = 0;
  private disposed = false;

  private audio = new FishShooterAudio();
  private mp = new FishMultiplayerClient();
  private persisted: FishShooterPersistedData;
  private seats: SeatState[];
  private cannonVisuals: CannonVisual[] = [];

  private fishes: ActiveFish[] = [];
  private bullets: ActiveBullet[] = [];
  private laserBeams: ActiveLaserBeam[] = [];
  private nets: ActiveNet[] = [];
  private waterRipples: ActiveWaterRipple[] = [];
  private muzzleFlames: ActiveMuzzleFlame[] = [];
  private coins3D: ActiveCoin[] = [];
  private particles: ActiveParticle[] = [];
  private smokePuffs: ActiveSmokePuff[] = [];
  private bubbles: RisingBubble[] = [];

  private tankHalfW = TANK_HALF_W;
  private tableBgMesh!: THREE.Mesh;
  private railNorth!: THREE.Mesh;
  private railSouth!: THREE.Mesh;
  private railWest!: THREE.Mesh;
  private railEast!: THREE.Mesh;
  private trimNorth!: THREE.Mesh;
  private trimSouth!: THREE.Mesh;
  private playerCannonCoinPulse = 0;

  private texLoader = new THREE.TextureLoader();
  private loadedBgTextures = new Map<string, THREE.Texture>();
  private tableBgMat!: THREE.MeshBasicMaterial;
  private activeBackgroundUrl: string;
  private cannonTurretTex: THREE.Texture;
  private cannonPedestalTex: THREE.Texture;
  private fxHitRingTex: THREE.Texture;
  private fxHitSparkTex: THREE.Texture;
  private fxBulletStreakTex: THREE.Texture;
  private fxRocketTex: THREE.Texture;
  private fxGrenadeTex: THREE.Texture;
  private fxLaserBeamTex: THREE.Texture;
  private fxLaserFlareTex: THREE.Texture;
  private vfxExplosionBurstTex: THREE.Texture;
  private vfxExplosionFireballTex: THREE.Texture;
  private turretPivotGeo: THREE.PlaneGeometry;
  private pedestalGeo: THREE.PlaneGeometry;

  private bubbleTex: THREE.CanvasTexture;
  private bubbleMat: THREE.SpriteMaterial;
  private coinFaceTex: THREE.CanvasTexture;
  private smokePuffTex: THREE.CanvasTexture;
  private sparkleGlintTex: THREE.CanvasTexture;
  private spikyStarburstTexPool: THREE.CanvasTexture[];
  private starburstPlaneGeo = new THREE.PlaneGeometry(2, 2);
  private lockReticle: THREE.Group;
  private aimSightGroup: THREE.Group;
  private aimSightDots: THREE.Mesh[] = [];

  private nextFishId = 1;
  private nextPopupId = 1;
  private spawnTimer = 0;
  private rowCursor = 0;
  private speciesBag: FishSpeciesDef[] = [];
  private hudEmitTimer = 0;
  private botTimers = [0, 0.32, 0.68, 0.95];
  private botTargetAngles = [0, 0, Math.PI, Math.PI];
  private shakeIntensity = 0;

  private aimingPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -FISH_PLANE_Y);
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2(0, 0);
  private aimWorldPoint = new THREE.Vector3(-2.5, FISH_PLANE_Y, 0);
  /** Relative angle ∈ [-π/2, +π/2] from the seat's inward normal (full 180° sweep!) */
  private manualAimAngle = 0;
  private joyNormX = 0;
  private joyNormY = 0;
  private joyActive = false;
  private keyLeft = false;
  private keyRight = false;
  private isCanvasDragAiming = false;
  private canvasDragPointerId: number | null = null;
  private fireCooldown = 0;

  // Player ammo pools & round lifecycle
  private selectedWeaponId: AmmoWeaponId = 'normal';
  private ammoCounts: Record<AmmoWeaponId, number> = {
    normal: 1000,
    mortar: 0,
    laser: 0,
    grenade: 0,
    missile: 0
  };
  /** Continuous automatic fire latch ("khi bấm nút bắn là bắn tự động liên tục, có nút dừng bắn") */
  private autoFire = false;
  private lockMode = false;
  private lockedFishId: number | null = null;
  private skillEnergy = 0;
  private bossAlert: string | null = null;
  private bossAlertTimer = 0;
  private roundStarted = true;
  private roundTimeLeft = 60.0;
  private roundFinished = false;
  private tokensExchanged = false;
  private humanFireSeq = 0;
  private rippleSpawnTimer = 0;

  private coinGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.055, 16);
  private coinMat: THREE.MeshStandardMaterial;
  private npcCoinMat: THREE.MeshBasicMaterial;
  private sparkGeo = new THREE.SphereGeometry(0.06, 6, 6);
  private sparkStreakGeo = new THREE.CapsuleGeometry(0.028, 0.18, 4, 6);

  constructor(
    container: HTMLElement,
    playerName: string,
    initialNormalBullets: number,
    callbacks: FishShooterEngineCallbacks,
    seatedTableNpcs: readonly SeatedFishCustomerNpcDef[] = []
  ) {
    this.container = container;
    this.callbacks = callbacks;

    ensureFishGlbLoaded();

    this.persisted = loadFishShooterData();
    this.audio.enabled = this.persisted.soundEnabled;

    const startingBullets = Math.max(1000, Math.floor(initialNormalBullets));
    this.ammoCounts.normal = startingBullets;
    this.persisted.coins = startingBullets;
    saveFishShooterData(this.persisted);

    this.seats = createInitialArcadeSeats(playerName, startingBullets, seatedTableNpcs);
    // Anchor all 4 cannon pedestals flush along the bottom (+Z) & top (-Z) table edges
    this.seats[0].posX = -4.2;
    this.seats[0].posZ = 5.72;
    this.seats[1].posX = 4.2;
    this.seats[1].posZ = 5.72;
    this.seats[2].posX = -4.2;
    this.seats[2].posZ = -5.72;
    this.seats[3].posX = 4.2;
    this.seats[3].posZ = -5.72;

    this.seats[0].cannonLevel = 1;
    this.seats[0].weaponId = 'normal';
    this.seats[1].weaponId = 'normal';
    this.seats[2].weaponId = 'normal';
    this.seats[3].weaponId = 'normal';

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );
    this.renderer.shadowMap.enabled = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.activeBackgroundUrl = pickRandomFishingBackground();

    // Load extracted Cannon Turret & Curved Blue-Gold Pedestal PNG assets!
    this.cannonTurretTex = this.texLoader.load(CANNON_TURRET_PNG, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
    });
    this.cannonTurretTex.colorSpace = THREE.SRGBColorSpace;

    this.cannonPedestalTex = this.texLoader.load(CANNON_PEDESTAL_PNG, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
    });
    this.cannonPedestalTex.colorSpace = THREE.SRGBColorSpace;

    const loadFxTex = (url: string): THREE.Texture => {
      const tex = this.texLoader.load(url, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
      });
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };
    this.fxHitRingTex = loadFxTex(FISH_FX_HIT_RING_URL);
    this.fxHitSparkTex = loadFxTex(FISH_FX_HIT_SPARK_URL);
    this.fxBulletStreakTex = loadFxTex(FISH_FX_BULLET_STREAK_URL);
    this.fxRocketTex = loadFxTex(FISH_FX_ROCKET_URL);
    this.fxGrenadeTex = loadFxTex(FISH_FX_GRENADE_URL);
    this.fxLaserBeamTex = loadFxTex(FISH_FX_LASER_BEAM_URL);
    this.fxLaserFlareTex = loadFxTex(FISH_FX_LASER_FLARE_URL);
    this.vfxExplosionBurstTex = loadFxTex(VFX_EXPLOSION_BURST_URL);
    this.vfxExplosionFireballTex = loadFxTex(VFX_EXPLOSION_FIREBALL_URL);

    // Turret sprite (220x260) pivoted directly at its spherical red drum center — compact scale for zoomed-out map!
    const turretW = 1.68;
    const turretH = turretW * (260 / 220);
    this.turretPivotGeo = new THREE.PlaneGeometry(turretW, turretH);
    this.turretPivotGeo.translate(0, 0.2231 * turretH, 0);
    this.turretPivotGeo.rotateX(-Math.PI / 2);

    const pedW = 2.52;
    const pedH = pedW * (122 / 342);
    this.pedestalGeo = new THREE.PlaneGeometry(pedW, pedH);
    this.pedestalGeo.rotateX(-Math.PI / 2);

    const aspect =
      (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(44, aspect, 0.5, 95);

    this.bubbleTex = createGlossyBubbleTexture();
    this.bubbleMat = new THREE.SpriteMaterial({
      map: this.bubbleTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });
    this.coinFaceTex = createGoldCoinFaceTexture();
    this.smokePuffTex = createSoftSmokePuffTexture();
    this.sparkleGlintTex = createGoldSparkleGlintTexture();
    this.spikyStarburstTexPool = createRandomSpikyStarburstTextures(8);
    this.coinMat = new THREE.MeshStandardMaterial({
      map: this.coinFaceTex,
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 0.68,
      metalness: 0.82,
      roughness: 0.14
    });
    this.npcCoinMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });

    this.setupLightingAndTank();
    this.setupCannons();

    // Glowing dotted Aim-Guide Sightline extending out from player's cannon barrel
    this.aimSightGroup = new THREE.Group();
    const dotGeo = new THREE.SphereGeometry(0.085, 8, 8);
    for (let i = 0; i < 11; i++) {
      const dot = new THREE.Mesh(
        dotGeo,
        new THREE.MeshBasicMaterial({
          color: '#7dd3fc',
          transparent: true,
          opacity: Math.max(0.16, 0.88 - i * 0.065),
          depthWrite: false
        })
      );
      dot.position.set(0, 0.42, -(1.65 + i * 0.82));
      this.aimSightGroup.add(dot);
      this.aimSightDots.push(dot);
    }
    this.aimSightGroup.position.set(this.seats[0].posX, FISH_PLANE_Y, this.seats[0].posZ);
    this.scene.add(this.aimSightGroup);

    // Sync tank width, bezels, 4 cannon seats & camera frustum so the map fills 100% of the upper App area!
    this.adaptCameraForVerticalAspect(aspect);

    // Target-Lock Rotating Green Reticle
    this.lockReticle = new THREE.Group();
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.05, 0.065, 8, 28),
      new THREE.MeshBasicMaterial({ color: '#4ade80' })
    );
    outerRing.rotation.x = Math.PI / 2;
    this.lockReticle.add(outerRing);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const tick = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.07, 0.38),
        new THREE.MeshBasicMaterial({ color: '#facc15' })
      );
      tick.position.set(Math.cos(a) * 1.05, 0, Math.sin(a) * 1.05);
      tick.rotation.y = -a + Math.PI / 2;
      this.lockReticle.add(tick);
    }
    this.lockReticle.visible = false;
    this.scene.add(this.lockReticle);

    // Seed lively multi-row parades of diverse species immediately across all 10 lanes
    for (let i = 0; i < 26; i++) {
      this.spawnFishWave(true);
    }

    this.bindEvents();
    this.emitHudSnapshot();
    this.clock.start();
    this.loop();
  }

  private adaptCameraForVerticalAspect(aspect: number): void {
    const safeAspect = Math.max(0.38, aspect);
    this.camera.fov = 44;
    this.camera.aspect = safeAspect;
    this.camera.updateProjectionMatrix();

    // Exact frustum fit so the ocean map fills 100% of the upper viewport edge-to-edge (zero top/side gaps!)
    const halfV = TANK_HALF_D + 0.30;
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const camDist = halfV / tanHalfFov;
    this.baseCamPos.set(0, camDist * 0.992, 1.35);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(0, -0.10, 0.12);

    this.tankHalfW = THREE.MathUtils.clamp(halfV * safeAspect - 0.24, 3.8, 16.2);

    if (this.tableBgMesh) {
      this.tableBgMesh.scale.set(this.tankHalfW * 2 + 0.55, TANK_HALF_D * 2 + 0.55, 1);
    }
    if (this.railSouth && this.railNorth && this.railWest && this.railEast) {
      const spanW = this.tankHalfW * 2 + 1.4;
      const spanD = TANK_HALF_D * 2 + 1.4;
      this.railSouth.scale.x = spanW;
      this.railSouth.position.set(0, 0.08, TANK_HALF_D + 0.42);
      this.railNorth.scale.x = spanW;
      this.railNorth.position.set(0, 0.08, -TANK_HALF_D - 0.42);
      this.railWest.scale.z = spanD;
      this.railWest.position.set(-this.tankHalfW - 0.42, 0.08, 0);
      this.railEast.scale.z = spanD;
      this.railEast.position.set(this.tankHalfW + 0.42, 0.08, 0);
    }
    if (this.trimSouth && this.trimNorth) {
      const trimW = this.tankHalfW * 2 + 0.16;
      this.trimSouth.scale.x = trimW;
      this.trimSouth.position.set(0, 0.46, TANK_HALF_D + 0.08);
      this.trimNorth.scale.x = trimW;
      this.trimNorth.position.set(0, 0.46, -TANK_HALF_D - 0.08);
    }

    const seatX = THREE.MathUtils.clamp(this.tankHalfW * 0.40, 2.2, 7.6);
    const seatZ = TANK_HALF_D - 0.58;
    if (this.seats.length >= 4) {
      this.seats[0].posX = -seatX;
      this.seats[0].posZ = seatZ;
      this.seats[1].posX = seatX;
      this.seats[1].posZ = seatZ;
      this.seats[2].posX = -seatX;
      this.seats[2].posZ = -seatZ;
      this.seats[3].posX = seatX;
      this.seats[3].posZ = -seatZ;
      for (let si = 0; si < this.cannonVisuals.length; si++) {
        this.cannonVisuals[si].root.position.set(
          this.seats[si].posX,
          FISH_PLANE_Y + 0.12,
          this.seats[si].posZ
        );
      }
      if (this.aimSightGroup) {
        this.aimSightGroup.position.set(this.seats[0].posX, FISH_PLANE_Y, this.seats[0].posZ);
      }
    }
  }

  private applyTableBackgroundUrl(url: string): void {
    this.activeBackgroundUrl = url;
    const existing = this.loadedBgTextures.get(url);
    if (existing) {
      this.tableBgMat.map = existing;
      this.tableBgMat.color.set('#ffffff');
      this.tableBgMat.needsUpdate = true;
      return;
    }
    this.texLoader.load(url, (tex) => {
      if (this.disposed) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      this.loadedBgTextures.set(url, tex);
      if (this.activeBackgroundUrl === url) {
        this.tableBgMat.map = tex;
        this.tableBgMat.color.set('#ffffff');
        this.tableBgMat.needsUpdate = true;
      }
    });
  }

  private setupLightingAndTank(): void {
    const hemi = new THREE.HemisphereLight('#ffffff', '#0c4a6e', 1.45);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight('#ffffff', 1.45);
    dir.position.set(3, 18, 5);
    this.scene.add(dir);

    // Uploaded Ocean Background Image Plane — dynamically scaled 1:1 across the entire upper viewport
    this.tableBgMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      toneMapped: false
    });
    this.tableBgMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.tableBgMat);
    this.tableBgMesh.scale.set(this.tankHalfW * 2 + 0.55, TANK_HALF_D * 2 + 0.55, 1);
    this.tableBgMesh.rotation.x = -Math.PI / 2;
    this.tableBgMesh.position.y = TABLE_BG_Y;
    this.tableBgMesh.renderOrder = 0;
    this.scene.add(this.tableBgMesh);

    for (const bgUrl of FISHING_TABLE_BACKGROUNDS) {
      if (bgUrl !== this.activeBackgroundUrl) {
        this.texLoader.load(bgUrl, (tex) => {
          if (this.disposed) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          this.loadedBgTextures.set(bgUrl, tex);
        });
      }
    }
    this.applyTableBackgroundUrl(this.activeBackgroundUrl);

    // Metallic / Neon Arcade Table Bezel Frame (unit-scalable along X / Z on resize)
    const frameMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.78, roughness: 0.24 });
    const neonMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#22d3ee',
      emissiveIntensity: 1.5
    });
    this.railSouth = new THREE.Mesh(new THREE.BoxGeometry(1, 0.72, 0.65), frameMat);
    this.railNorth = new THREE.Mesh(new THREE.BoxGeometry(1, 0.72, 0.65), frameMat);
    this.railWest = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.72, 1), frameMat);
    this.railEast = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.72, 1), frameMat);
    this.scene.add(this.railSouth, this.railNorth, this.railWest, this.railEast);

    this.trimSouth = new THREE.Mesh(new THREE.BoxGeometry(1, 0.08, 0.08), neonMat);
    this.trimNorth = new THREE.Mesh(new THREE.BoxGeometry(1, 0.08, 0.08), neonMat);
    this.scene.add(this.trimSouth, this.trimNorth);

    // Rich Multi-Layer Glossy Specular Aquarium Bubbles
    for (let i = 0; i < 76; i++) {
      const spr = new THREE.Sprite(this.bubbleMat);
      const bx = (Math.random() - 0.5) * this.tankHalfW * 1.92;
      const bz = (Math.random() - 0.5) * TANK_HALF_D * 1.88;
      const by = TABLE_BG_Y + 0.08 + Math.random() * 3.4;
      const size = 0.14 + Math.random() * 0.34;
      spr.position.set(bx, by, bz);
      spr.scale.setScalar(size);
      spr.renderOrder = 18;
      this.scene.add(spr);
      this.bubbles.push({
        sprite: spr,
        baseX: bx,
        baseZ: bz,
        speedY: 0.65 + Math.random() * 1.25,
        wobbleAmp: 0.12 + Math.random() * 0.28,
        wobbleFreq: 1.5 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        maxY: 3.1
      });
    }
  }

  private spawnBurstBubbles(x: number, z: number, count: number, spread = 0.9): void {
    if (this.bubbles.length > 155) return;
    for (let i = 0; i < count; i++) {
      const spr = new THREE.Sprite(this.bubbleMat);
      const bx = x + (Math.random() - 0.5) * spread;
      const bz = z + (Math.random() - 0.5) * spread;
      const size = 0.16 + Math.random() * 0.30;
      spr.position.set(bx, FISH_PLANE_Y + Math.random() * 0.3, bz);
      spr.scale.setScalar(size);
      spr.renderOrder = 22;
      this.scene.add(spr);
      this.bubbles.push({
        sprite: spr,
        baseX: bx,
        baseZ: bz,
        speedY: 1.8 + Math.random() * 2.4,
        wobbleAmp: 0.18 + Math.random() * 0.22,
        wobbleFreq: 3.2 + Math.random() * 2.4,
        phase: Math.random() * Math.PI * 2,
        temporary: true,
        maxY: 3.6
      });
    }
  }

  /**
   * Builds the uploaded PNG Cannon Barrel (`cannon_turret.png`) for any seat,
   * scaled proportionally to the equipped weapon caliber!
   */
  private buildCannonBarrels(weapon: AmmoWeaponDef, isHuman: boolean): THREE.Group {
    const g = new THREE.Group();
    const caliberScale =
      weapon.id === 'missile'
        ? 1.22
        : weapon.id === 'grenade'
          ? 1.15
          : weapon.id === 'laser'
            ? 1.10
            : weapon.id === 'mortar'
              ? 1.05
              : 1.0;

    const turretMesh = new THREE.Mesh(
      this.turretPivotGeo,
      new THREE.MeshBasicMaterial({
        map: this.cannonTurretTex,
        transparent: true,
        opacity: isHuman ? 1.0 : 0.76,
        depthWrite: false,
        toneMapped: false
      })
    );
    turretMesh.position.y = 0.42;
    turretMesh.scale.setScalar(caliberScale);
    turretMesh.renderOrder = isHuman ? 38 : 34;
    g.add(turretMesh);

    return g;
  }

  /**
   * Mounts the extracted Curved Blue-Gold Console Pedestal (`cannon_pedestal.png`)
   * and 180°-Rotatable Crimson-Chrome Cannon (`cannon_turret.png`) at all 4 playing positions!
   */
  private setupCannons(): void {
    this.cannonVisuals = this.seats.map((seat) => {
      const weapon = getAmmoWeaponById(seat.weaponId ?? 'normal');
      const root = new THREE.Group();
      root.position.set(seat.posX, FISH_PLANE_Y + 0.12, seat.posZ);

      // Static Curved Blue-Gold Arcade Pedestal Arch anchored to the seat's table edge
      const pedestalMesh = new THREE.Mesh(
        this.pedestalGeo,
        new THREE.MeshBasicMaterial({
          map: this.cannonPedestalTex,
          transparent: true,
          opacity: seat.isHuman ? 1.0 : 0.80,
          depthWrite: false,
          toneMapped: false
        })
      );
      pedestalMesh.position.set(0, 0.34, seat.aimSign === 1 ? 0.10 : -0.10);
      pedestalMesh.rotation.y = seat.aimSign === 1 ? 0 : Math.PI;
      pedestalMesh.renderOrder = 33;
      root.add(pedestalMesh);

      // Weapon caliber glowing halo ring beneath the spherical cannon drum
      const ledRing = new THREE.Mesh(
        new THREE.RingGeometry(0.62, 0.82, 28),
        new THREE.MeshBasicMaterial({
          color: seat.isHuman ? weapon.color : seat.ledColor,
          transparent: true,
          opacity: seat.isHuman ? 0.82 : 0.32,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      ledRing.rotation.x = -Math.PI / 2;
      ledRing.position.y = 0.36;
      ledRing.renderOrder = 35;
      root.add(ledRing);

      const turret = new THREE.Group();
      root.add(turret);

      const barrelGroup = this.buildCannonBarrels(weapon, seat.isHuman);
      turret.add(barrelGroup);

      const initAngle = seat.aimSign === 1 ? 0 : Math.PI;
      turret.rotation.y = initAngle;
      root.visible = seat.enabled;
      this.scene.add(root);

      return {
        root,
        turret,
        barrelGroup,
        ledRing,
        recoil: 0,
        currentAngle: initAngle
      };
    });
  }

  private rebuildSeatCannonMesh(seatIndex: SeatIndex): void {
    const vis = this.cannonVisuals[seatIndex];
    const seat = this.seats[seatIndex];
    if (!vis || !seat) return;
    const weapon = getAmmoWeaponById(seat.weaponId ?? 'normal');
    vis.turret.remove(vis.barrelGroup);
    vis.barrelGroup = this.buildCannonBarrels(weapon, seat.isHuman);
    vis.turret.add(vis.barrelGroup);
    if (seat.isHuman) {
      const ringMat = vis.ledRing.material as THREE.MeshBasicMaterial;
      ringMat.color.set(weapon.color);
      for (const dot of this.aimSightDots) {
        (dot.material as THREE.MeshBasicMaterial).color.set(weapon.glowColor);
      }
    }
  }

  private pickWeightedSpecies(): FishSpeciesDef {
    if (this.speciesBag.length === 0) {
      const total = FISH_ROSTER.reduce((acc, s) => acc + s.spawnWeight, 0);
      for (let k = 0; k < 12; k++) {
        let r = Math.random() * total;
        let chosen = FISH_ROSTER[0];
        for (const s of FISH_ROSTER) {
          r -= s.spawnWeight;
          if (r <= 0) {
            chosen = s;
            break;
          }
        }
        this.speciesBag.push(chosen);
      }
    }
    return this.speciesBag.pop() ?? FISH_ROSTER[0];
  }

  private spawnFishWave(initialSeed = false): void {
    if (this.fishes.length >= 96) return;
    let species = this.pickWeightedSpecies();

    const activeBossCount = this.fishes.filter((f) => f.species.tier === 'boss' && !f.dying).length;
    if (species.tier === 'boss' && activeBossCount >= 3) {
      species = FISH_ROSTER[Math.floor(Math.random() * 15)];
    }

    const rowIdx = this.rowCursor % SWIM_ROW_ZS.length;
    this.rowCursor += 1;
    const baseRowZ = SWIM_ROW_ZS[rowIdx];

    const fromLeft = (rowIdx + Math.floor(Math.random() * 2)) % 2 === 0;
    const effW = species.spriteWidth * FISH_DISPLAY_SCALE;
    const wSpan = this.tankHalfW + 2.2 + effW * 0.45;
    const startX = fromLeft ? -wSpan : wSpan;
    const endX = -startX;

    const pathStyle = Math.floor(Math.random() * 4);
    const endRowZ =
      pathStyle === 3
        ? SWIM_ROW_ZS[(rowIdx + (Math.random() < 0.5 ? 1 : SWIM_ROW_ZS.length - 1)) % SWIM_ROW_ZS.length]
        : baseRowZ + (Math.random() - 0.5) * 0.65;
    const waveZ = pathStyle === 1 ? (Math.random() < 0.5 ? 1.15 : -1.15) : (Math.random() - 0.5) * 0.7;

    const midX1 = THREE.MathUtils.lerp(startX, endX, 0.33);
    const midZ1 = THREE.MathUtils.clamp(
      THREE.MathUtils.lerp(baseRowZ, endRowZ, 0.33) + waveZ,
      -TANK_HALF_D + 0.85,
      TANK_HALF_D - 0.85
    );
    const midX2 = THREE.MathUtils.lerp(startX, endX, 0.67);
    const midZ2 = THREE.MathUtils.clamp(
      THREE.MathUtils.lerp(baseRowZ, endRowZ, 0.67) - waveZ,
      -TANK_HALF_D + 0.85,
      TANK_HALF_D - 0.85
    );

    const [minS, maxS] = species.schoolSize;
    const count = minS + Math.floor(Math.random() * (maxS - minS + 1));

    if (species.tier === 'boss' && !initialSeed && this.roundStarted) {
      this.bossAlert = `⚡ ${species.name.toUpperCase()} XUẤT HIỆN! (+${species.coinReward.toLocaleString('vi-VN')} ĐẠN) ⚡`;
      this.bossAlertTimer = 3.4;
      this.audio.playCelebrationFanfare(true);
    }

    const formation = count >= 4 ? Math.floor(Math.random() * 3) : 2;
    const dirSign = fromLeft ? 1 : -1;
    const spacingX = Math.max(0.66, effW * 0.92);
    const spacingZ = Math.max(0.42, effW * 0.52);

    const baseSeedT = initialSeed ? 0.12 + Math.random() * 0.68 : 0;

    for (let i = 0; i < count; i++) {
      let trailBack = 0;
      let laneOffsetZ = 0;

      if (formation === 0) {
        const col = Math.floor(i / 2);
        const row = i % 2;
        trailBack = col * spacingX;
        laneOffsetZ = (row === 0 ? -0.5 : 0.5) * spacingZ;
      } else if (formation === 1) {
        if (i > 0) {
          const rank = Math.ceil(i / 2);
          const side = i % 2 === 1 ? -1 : 1;
          trailBack = rank * spacingX * 0.85;
          laneOffsetZ = side * rank * spacingZ * 0.55;
        }
      } else {
        trailBack = i * spacingX;
        laneOffsetZ = Math.sin(i * 1.4) * 0.25;
      }

      const offX = -dirSign * trailBack;
      const offZ = laneOffsetZ;
      const yDepth =
        FISH_PLANE_Y +
        (species.tier === 'boss'
          ? 0.24
          : species.tier === 'giant' || species.tier === 'bomb'
            ? 0.14
            : (rowIdx % 3 - 1) * 0.08);

      const pts = [
        new THREE.Vector3(startX + offX, yDepth, baseRowZ + offZ),
        new THREE.Vector3(midX1 + offX, yDepth + 0.06, midZ1 + offZ),
        new THREE.Vector3(midX2 + offX, yDepth - 0.06, midZ2 + offZ),
        new THREE.Vector3(endX + offX, yDepth, endRowZ + offZ)
      ];
      const curve = new THREE.CatmullRomCurve3(pts);
      const rig = buildProceduralFish3D(species);
      const p0 = curve.getPoint(baseSeedT);
      rig.root.position.copy(p0);
      rig.flipUniform.value = fromLeft ? 1 : -1;
      this.scene.add(rig.root);

      const totalDist = Math.abs(endX - startX) + trailBack;
      this.fishes.push({
        id: this.nextFishId++,
        species,
        rig,
        curve,
        t: baseSeedT,
        duration: totalDist / Math.max(0.8, species.speed),
        hp: species.baseHp,
        maxHp: species.baseHp,
        puffScale: 1,
        hitFlash: 0,
        dying: false,
        dieTimer: 0,
        swimPhase: Math.random() * Math.PI * 2 + i * 0.55
      });
    }
  }

  private spawnMuzzleFireBurst(
    x: number,
    z: number,
    angleY: number,
    weapon: AmmoWeaponDef,
    isNpc: boolean
  ): void {
    const flameGroup = new THREE.Group();
    flameGroup.position.set(x, FISH_PLANE_Y + 0.52, z);
    flameGroup.rotation.y = angleY;

    const scale = isNpc
      ? 0.45
      : weapon.id === 'missile'
        ? 1.45
        : weapon.id === 'grenade'
          ? 1.2
          : weapon.id === 'laser'
            ? 1.15
            : weapon.id === 'mortar'
              ? 1.05
              : 0.72;
    const opacityScale = isNpc ? 0.22 : 0.92;

    const outerCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.26 * scale, 0.88 * scale, 10),
      new THREE.MeshBasicMaterial({
        color: isNpc ? weapon.color : '#ef4444',
        transparent: true,
        opacity: opacityScale,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    outerCone.rotation.x = -Math.PI / 2;
    outerCone.position.z = -0.34 * scale;
    flameGroup.add(outerCone);

    if (!isNpc) {
      const midCone = new THREE.Mesh(
        new THREE.ConeGeometry(0.19 * scale, 0.68 * scale, 9),
        new THREE.MeshBasicMaterial({
          color: '#f97316',
          transparent: true,
          opacity: 0.94,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      midCone.rotation.x = -Math.PI / 2;
      midCone.position.z = -0.28 * scale;
      flameGroup.add(midCone);

      const hotCore = new THREE.Mesh(
        new THREE.ConeGeometry(0.12 * scale, 0.48 * scale, 8),
        new THREE.MeshBasicMaterial({
          color: '#fef08a',
          transparent: true,
          opacity: 0.98,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      hotCore.rotation.x = -Math.PI / 2;
      hotCore.position.z = -0.20 * scale;
      flameGroup.add(hotCore);
    }

    this.scene.add(flameGroup);
    this.muzzleFlames.push({ mesh: flameGroup, age: 0, duration: isNpc ? 0.08 : 0.11 });
  }

  private spawnWaterRipple(
    x: number,
    z: number,
    maxScale = 1.15,
    color = '#7dd3fc',
    baseOpacity = 0.48
  ): void {
    if (this.waterRipples.length > 38) return;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.32, 24),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: baseOpacity,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, FISH_PLANE_Y - 0.08, z);
    ring.scale.setScalar(0.25);
    this.scene.add(ring);
    this.waterRipples.push({ mesh: ring, age: 0, duration: 0.68, maxScale, baseOpacity });
  }

  private attachRedYellowBulletFlameTail(group: THREE.Group, rearZ: number, tailScale: number): void {
    const flameTail = new THREE.Group();
    flameTail.position.z = rearZ;
    flameTail.userData.isBulletFlame = true;

    const redOuter = new THREE.Mesh(
      new THREE.ConeGeometry(0.18 * tailScale, 0.72 * tailScale, 9),
      new THREE.MeshBasicMaterial({
        color: '#ef4444',
        transparent: true,
        opacity: 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    redOuter.rotation.x = Math.PI / 2;
    redOuter.position.z = 0.28 * tailScale;
    flameTail.add(redOuter);

    const orangeMid = new THREE.Mesh(
      new THREE.ConeGeometry(0.13 * tailScale, 0.54 * tailScale, 8),
      new THREE.MeshBasicMaterial({
        color: '#f97316',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    orangeMid.rotation.x = Math.PI / 2;
    orangeMid.position.z = 0.21 * tailScale;
    flameTail.add(orangeMid);

    const yellowCore = new THREE.Mesh(
      new THREE.ConeGeometry(0.08 * tailScale, 0.36 * tailScale, 8),
      new THREE.MeshBasicMaterial({
        color: '#fef08a',
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    yellowCore.rotation.x = Math.PI / 2;
    yellowCore.position.z = 0.14 * tailScale;
    flameTail.add(yellowCore);

    group.add(flameTail);
  }

  private buildProjectileVisual(weapon: AmmoWeaponDef, isNpc: boolean): THREE.Group {
    const g = new THREE.Group();

    // NPC bullets use faint translucent bullet_streak.webp ("hình ảnh đạn của NPC mờ hơn")
    if (isNpc) {
      const npcPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.32, 0.82),
        new THREE.MeshBasicMaterial({
          map: this.fxBulletStreakTex,
          color: '#bae6fd',
          transparent: true,
          opacity: 0.34,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      npcPlane.rotation.x = -Math.PI / 2;
      npcPlane.renderOrder = 22;
      g.add(npcPlane);
      return g;
    }

    if (weapon.id === 'mortar') {
      const streak = new THREE.Mesh(
        new THREE.PlaneGeometry(0.76, 1.32),
        new THREE.MeshBasicMaterial({
          map: this.fxBulletStreakTex,
          color: '#fb923c',
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      streak.rotation.x = -Math.PI / 2;
      streak.renderOrder = 28;
      g.add(streak);

      const coreRing = new THREE.Mesh(
        new THREE.PlaneGeometry(0.68, 0.68),
        new THREE.MeshBasicMaterial({
          map: this.fxHitRingTex,
          color: '#fde047',
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      coreRing.rotation.x = -Math.PI / 2;
      coreRing.position.y = 0.02;
      coreRing.renderOrder = 29;
      g.add(coreRing);

      this.attachRedYellowBulletFlameTail(g, 0.28, 1.08);
      return g;
    }

    if (weapon.id === 'grenade') {
      const grenadeSprite = new THREE.Mesh(
        new THREE.PlaneGeometry(0.72, 0.72),
        new THREE.MeshBasicMaterial({
          map: this.fxGrenadeTex,
          transparent: true,
          alphaTest: 0.05,
          depthWrite: false,
          side: THREE.DoubleSide
        })
      );
      grenadeSprite.rotation.x = -Math.PI / 2;
      grenadeSprite.renderOrder = 30;
      g.add(grenadeSprite);

      const fuseGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(0.42, 0.42),
        new THREE.MeshBasicMaterial({
          map: this.fxHitSparkTex,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      fuseGlow.rotation.x = -Math.PI / 2;
      fuseGlow.position.set(0.12, 0.03, -0.26);
      fuseGlow.renderOrder = 31;
      g.add(fuseGlow);
      return g;
    }

    if (weapon.id === 'missile') {
      // Photorealistic rocket missile with blazing fire plume (`rocket_missile.webp`, nose aligned to -Z!)
      const rocketSprite = new THREE.Mesh(
        new THREE.PlaneGeometry(0.76, 2.68),
        new THREE.MeshBasicMaterial({
          map: this.fxRocketTex,
          transparent: true,
          alphaTest: 0.02,
          depthWrite: false,
          side: THREE.DoubleSide
        })
      );
      rocketSprite.rotation.x = -Math.PI / 2;
      rocketSprite.position.z = 0.56;
      rocketSprite.renderOrder = 32;
      g.add(rocketSprite);

      const noseGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(0.54, 0.54),
        new THREE.MeshBasicMaterial({
          map: this.fxHitSparkTex,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      noseGlow.rotation.x = -Math.PI / 2;
      noseGlow.position.set(0, 0.03, 0.46);
      noseGlow.renderOrder = 33;
      g.add(noseGlow);
      return g;
    }

    // Normal rapid-fire energy round using `bullet_streak.webp`!
    const bulletGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 1.18),
      new THREE.MeshBasicMaterial({
        map: this.fxBulletStreakTex,
        color: '#fde047',
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    bulletGlow.rotation.x = -Math.PI / 2;
    bulletGlow.renderOrder = 26;
    g.add(bulletGlow);

    const bulletCore = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.88),
      new THREE.MeshBasicMaterial({
        map: this.fxBulletStreakTex,
        color: '#ffffff',
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    bulletCore.rotation.x = -Math.PI / 2;
    bulletCore.position.y = 0.02;
    bulletCore.renderOrder = 27;
    g.add(bulletCore);

    this.attachRedYellowBulletFlameTail(g, 0.24, 0.72);
    return g;
  }

  private fireLaserBeam(
    seatIndex: SeatIndex,
    muzzleX: number,
    muzzleZ: number,
    dirX: number,
    dirZ: number,
    angleY: number,
    weapon: AmmoWeaponDef
  ): void {
    const beamLen = 24.5;
    const beamGroup = new THREE.Group();
    beamGroup.position.set(muzzleX, FISH_PLANE_Y + 0.44, muzzleZ);
    beamGroup.rotation.y = angleY;

    // Crimson glowing laser beam sprite (`laser_beam.webp`) stretching from muzzle across the ocean!
    const laserPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, beamLen),
      new THREE.MeshBasicMaterial({
        map: this.fxLaserBeamTex,
        color: '#ff3b3b',
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      })
    );
    laserPlane.rotation.x = -Math.PI / 2;
    laserPlane.position.z = -beamLen * 0.5;
    laserPlane.renderOrder = 34;
    beamGroup.add(laserPlane);

    // Hot luminous inner laser core
    const hotCore = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, beamLen),
      new THREE.MeshBasicMaterial({
        map: this.fxLaserBeamTex,
        color: '#fff1f2',
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      })
    );
    hotCore.rotation.x = -Math.PI / 2;
    hotCore.position.set(0, 0.02, -beamLen * 0.5);
    hotCore.renderOrder = 35;
    beamGroup.add(hotCore);

    // Blazing red starburst flare (`laser_flare.webp`) right at the laser cannon emitter!
    const muzzleFlare = new THREE.Mesh(
      new THREE.PlaneGeometry(2.35, 2.35),
      new THREE.MeshBasicMaterial({
        map: this.fxLaserFlareTex,
        transparent: true,
        opacity: 0.98,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      })
    );
    muzzleFlare.rotation.x = -Math.PI / 2;
    muzzleFlare.position.set(0, 0.04, -0.15);
    muzzleFlare.renderOrder = 36;
    beamGroup.add(muzzleFlare);

    this.scene.add(beamGroup);
    this.laserBeams.push({ mesh: beamGroup, age: 0, duration: 0.30 });

    const killedBatch: ActiveFish[] = [];
    let centroidX = 0;
    let centroidZ = 0;
    let hitAnyCount = 0;

    for (const f of this.fishes) {
      if (f.dying) continue;
      const fx = f.rig.root.position.x - muzzleX;
      const fz = f.rig.root.position.z - muzzleZ;
      const along = fx * dirX + fz * dirZ;
      if (along < -0.5 || along > beamLen) continue;
      const perpX = fx - dirX * along;
      const perpZ = fz - dirZ * along;
      const perpDist = Math.hypot(perpX, perpZ);

      if (perpDist <= weapon.aoeRadius + f.species.hitRadius * 0.65) {
        hitAnyCount += 1;
        f.hp -= weapon.damage;
        this.triggerFishHitFlash(f, '#ff6b6b');
        // Red laser impact starburst flare right on every struck fish!
        const impactFlare = new THREE.Mesh(
          new THREE.PlaneGeometry(1.85, 1.85),
          new THREE.MeshBasicMaterial({
            map: this.fxLaserFlareTex,
            transparent: true,
            opacity: 0.95,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false
          })
        );
        impactFlare.rotation.x = -Math.PI / 2;
        impactFlare.position.set(0, 0.05, -along);
        impactFlare.renderOrder = 37;
        beamGroup.add(impactFlare);

        this.spawnScaledExplosionVisual(
          f.rig.root.position.x,
          f.rig.root.position.z,
          1.15,
          '#f97316',
          0.95,
          false
        );
        this.spawnWaterRipple(f.rig.root.position.x, f.rig.root.position.z, 1.35, '#fb923c');
        if (f.hp <= 0) {
          killedBatch.push(f);
          centroidX += f.rig.root.position.x;
          centroidZ += f.rig.root.position.z;
        }
      }
    }

    if (hitAnyCount > 0 && seatIndex === 0) {
      this.audio.playWeaponImpact('laser', 0, true);
    }

    if (killedBatch.length > 0) {
      const cx = centroidX / killedBatch.length;
      const cz = centroidZ / killedBatch.length;
      this.resolveMultiKillDetonation(killedBatch, seatIndex, cx, cz, weapon);
    }
  }

  private triggerFishHitFlash(fish: ActiveFish, ringColor = '#fef08a', flashStrength = 1.0): void {
    fish.hitFlash = Math.max(fish.hitFlash, flashStrength);
    fish.rig.hitFlashUniform.value = fish.hitFlash;
    const ringMat = fish.rig.hitGlowRing.material as THREE.MeshBasicMaterial;
    ringMat.color.set(ringColor);
    ringMat.opacity = 0.96 * flashStrength;
    fish.rig.hitGlowRing.scale.setScalar(0.86);
    fish.rig.hitGlowRing.rotation.z = Math.random() * Math.PI * 0.5;

    // Spawn a crisp golden impact spark burst (`hit_spark.webp`) right where the fish is struck!
    if (flashStrength >= 0.5 && this.nets.length < 36) {
      const hitGrp = new THREE.Group();
      hitGrp.position.set(
        fish.rig.root.position.x,
        FISH_PLANE_Y + 0.36,
        fish.rig.root.position.z
      );
      const sparkMesh = new THREE.Mesh(
        this.starburstPlaneGeo,
        new THREE.MeshBasicMaterial({
          map: this.fxHitSparkTex,
          transparent: true,
          opacity: 0.94 * flashStrength,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      sparkMesh.rotation.x = -Math.PI / 2;
      sparkMesh.rotation.z = Math.random() * Math.PI * 2;
      sparkMesh.renderOrder = 35;
      hitGrp.add(sparkMesh);
      hitGrp.scale.setScalar(0.18);
      this.scene.add(hitGrp);
      this.nets.push({
        mesh: hitGrp,
        age: 0,
        duration: 0.17,
        maxRadius: THREE.MathUtils.clamp(fish.species.hitRadius * 0.62, 0.36, 0.85)
      });
    }

    if (fish.species.id === 'pufferfish_yellow' && flashStrength > 0.5) {
      fish.puffScale = Math.min(1.52, fish.puffScale + 0.16);
    }

    if (fish.rig.hpBarGroup && fish.rig.hpFillMesh && fish.rig.hpFillMat) {
      fish.rig.hpBarGroup.visible = true;
      const ratio = THREE.MathUtils.clamp(fish.hp / Math.max(1, fish.maxHp), 0, 1);
      const barW = (fish.rig.hpBarGroup.userData.barW as number) || 1.2;
      fish.rig.hpFillMesh.scale.x = Math.max(0.02, barW * ratio);
      fish.rig.hpFillMesh.position.x = -barW * (1 - ratio) * 0.5;
      fish.rig.hpFillMat.color.set(ratio > 0.52 ? '#4ade80' : ratio > 0.24 ? '#facc15' : '#ef4444');
    }
  }

  private fireFromSeat(seatIndex: SeatIndex, angleY: number): void {
    if (this.roundFinished) return;
    const seat = this.seats[seatIndex];
    const vis = this.cannonVisuals[seatIndex];
    if (!seat || !vis || !seat.enabled) return;

    const isNpc = !seat.isHuman;
    let weapon = seat.isHuman
      ? getAmmoWeaponById(this.selectedWeaponId)
      : getAmmoWeaponById('normal');

    if (seat.isHuman) {
      if (!this.roundStarted) {
        this.roundStarted = true;
      }

      // Check remaining bullets for the active weapon ("bắn sẽ giảm đạn")
      if (this.ammoCounts[weapon.id] <= 0) {
        if (weapon.id !== 'normal' && this.ammoCounts.normal > 0) {
          this.selectWeapon('normal');
          weapon = getAmmoWeaponById('normal');
          this.callbacks.onNotice?.(
            'Đã hết đạn lớn — tự chuyển về Đạn Thường! Bấm "Quy đổi" để mua thêm đạn lớn.'
          );
        } else {
          this.autoFire = false;
          this.callbacks.onNotice?.(
            'Hết đạn! Hãy bấm "+Nạp 1 Xèng (+1.000 đạn)" để bắn tiếp!'
          );
          this.emitHudSnapshot();
          return;
        }
      }

      this.ammoCounts[weapon.id] -= 1;
      seat.coins = this.getTotalEquivalentBullets();
      this.humanFireSeq += 1;
      this.mp.sendFire(seatIndex, angleY, seat.cannonLevel);
      this.syncPersistedCoins();
    }

    this.audio.playWeaponFire(weapon.id, seatIndex);

    vis.currentAngle = angleY;
    vis.turret.rotation.y = angleY;
    vis.recoil = isNpc ? 0.14 : weapon.id === 'missile' ? 0.42 : weapon.id === 'grenade' ? 0.34 : 0.22;

    // Bullet spawns from exact live rotated nozzle tip ("vừa bắn vừa quay nòng súng được, đạn sẽ đi theo hướng nòng súng mới")
    const dirX = -Math.sin(angleY);
    const dirZ = -Math.cos(angleY);
    const muzzleDist = 1.34;
    const muzzleX = seat.posX + dirX * muzzleDist;
    const muzzleZ = seat.posZ + dirZ * muzzleDist;

    this.spawnMuzzleFireBurst(muzzleX, muzzleZ, angleY, weapon, isNpc);

    if (!isNpc && weapon.id === 'laser') {
      this.fireLaserBeam(seatIndex, muzzleX, muzzleZ, dirX, dirZ, angleY, weapon);
      return;
    }

    const bulletGroup = this.buildProjectileVisual(weapon, isNpc);
    bulletGroup.position.set(muzzleX, FISH_PLANE_Y + 0.42, muzzleZ);
    bulletGroup.rotation.y = angleY;
    this.scene.add(bulletGroup);

    const speed = isNpc ? 24 : weapon.projectileSpeed;
    this.bullets.push({
      seatIndex,
      isNpc,
      weapon,
      mesh: bulletGroup,
      vx: dirX * speed,
      vz: dirZ * speed,
      lockedFishId: seat.isHuman && this.lockMode ? this.lockedFishId : null,
      age: 0,
      trailTimer: 0
    });
  }

  private spawnSmokeCloud(
    x: number,
    z: number,
    puffCount: number,
    spreadRadius: number,
    scaleMul = 1.0
  ): void {
    if (this.smokePuffs.length > 95) return;
    const smokeColors = ['#7c2d12', '#57534e', '#44403c', '#334155'];
    for (let i = 0; i < puffCount; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.smokePuffTex,
        color: smokeColors[i % smokeColors.length],
        transparent: true,
        opacity: 0.62,
        depthWrite: false
      });
      const spr = new THREE.Sprite(mat);
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * spreadRadius * 0.55;
      spr.position.set(
        x + Math.cos(ang) * r,
        FISH_PLANE_Y + 0.30 + Math.random() * 0.28,
        z + Math.sin(ang) * r
      );
      const startScale = (0.45 + Math.random() * 0.40) * scaleMul;
      const endScale = startScale * (2.15 + Math.random() * 0.95);
      spr.scale.setScalar(startScale);
      spr.renderOrder = 26;
      this.scene.add(spr);

      const driftSpd = (0.75 + Math.random() * 1.9) * scaleMul;
      this.smokePuffs.push({
        sprite: spr,
        mat,
        vx: Math.cos(ang) * driftSpd,
        vy: 1.35 + Math.random() * 1.65,
        vz: Math.sin(ang) * driftSpd,
        age: 0,
        duration: 0.48 + Math.random() * 0.38,
        startScale,
        endScale,
        baseOpacity: 0.58 + Math.random() * 0.16,
        rotSpeed: (Math.random() - 0.5) * 2.8
      });
    }
  }

  private spawnBulletTrailRedYellowSparks(
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    caliberScale: number,
    withSmoke: boolean
  ): void {
    if (this.particles.length > 220) return;
    const spd = Math.max(0.01, Math.hypot(vx, vz));
    const backX = -vx / spd;
    const backZ = -vz / spd;
    const sparkPalette = ['#fef08a', '#facc15', '#f97316', '#ef4444'];
    const count = caliberScale > 1.15 ? 3 : 2;

    for (let k = 0; k < count; k++) {
      const col = sparkPalette[(k + Math.floor(Math.random() * 4)) % sparkPalette.length];
      const pm = new THREE.Mesh(
        this.sparkStreakGeo,
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      const jitterX = (Math.random() - 0.5) * 0.16 * caliberScale;
      const jitterZ = (Math.random() - 0.5) * 0.16 * caliberScale;
      pm.position.set(x + backX * 0.34 + jitterX, y, z + backZ * 0.34 + jitterZ);
      pm.scale.setScalar((0.55 + Math.random() * 0.42) * caliberScale);
      pm.rotation.x = Math.PI / 2;
      pm.rotation.z = Math.atan2(backX, backZ);
      this.scene.add(pm);

      const eject = 2.6 + Math.random() * 3.8;
      this.particles.push({
        mesh: pm,
        vx: backX * eject + (Math.random() - 0.5) * 2.2,
        vy: 0.4 + Math.random() * 1.4,
        vz: backZ * eject + (Math.random() - 0.5) * 2.2,
        gravity: 3.5,
        age: 0,
        duration: 0.14 + Math.random() * 0.11,
        alignToVelocity: true
      });
    }

    if (withSmoke && Math.random() < 0.55) {
      this.spawnSmokeCloud(x + backX * 0.42, z + backZ * 0.42, 1, 0.25, 0.52 * caliberScale);
    }
  }

  private spawnScaledExplosionVisual(
    x: number,
    z: number,
    radius: number,
    _color: string,
    magnitude: number,
    isNpc = false
  ): void {
    const g = new THREE.Group();
    g.position.set(x, FISH_PLANE_Y + 0.30, z);

    const opacityMul = isNpc ? 0.24 : 1.0;

    // Shared `/vfx/explosion_burst.webp` outer starburst + `/vfx/explosion_fireball.webp` blazing core!
    const starOuter = new THREE.Mesh(
      this.starburstPlaneGeo,
      new THREE.MeshBasicMaterial({
        map: this.vfxExplosionBurstTex,
        transparent: true,
        opacity: 0.96 * opacityMul,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    starOuter.rotation.x = -Math.PI / 2;
    starOuter.rotation.z = Math.random() * Math.PI * 2;
    starOuter.renderOrder = 36;
    g.add(starOuter);

    if (!isNpc) {
      // Blazing fiery plasma fireball core (`explosion_fireball.webp`) layered on top for fish death & heavy weapon blasts!
      const fireballCore = new THREE.Mesh(
        this.starburstPlaneGeo,
        new THREE.MeshBasicMaterial({
          map: this.vfxExplosionFireballTex,
          transparent: true,
          opacity: 0.94,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      fireballCore.rotation.x = -Math.PI / 2;
      fireballCore.rotation.z = Math.random() * Math.PI * 2;
      fireballCore.position.y = 0.03;
      fireballCore.scale.setScalar(magnitude >= 1.1 ? 0.96 : 0.78);
      fireballCore.renderOrder = 37;
      g.add(fireballCore);
    }

    // Compact explosion size ("Việc nổ đạn cho nhỏ thôi · Giảm kích thước nổ")!
    const compactMaxRadius = isNpc
      ? 0.28
      : THREE.MathUtils.clamp(radius * 0.28 + magnitude * 0.14, 0.34, 1.15);

    g.scale.setScalar(0.14);
    this.scene.add(g);
    this.nets.push({
      mesh: g,
      age: 0,
      duration: isNpc ? 0.16 : Math.min(0.28, 0.17 + magnitude * 0.035),
      maxRadius: compactMaxRadius
    });

    if (isNpc) return;

    // Small sharp alternating Red & Yellow spark needles
    const firePalette = ['#fde047', '#ef4444', '#fef08a', '#dc2626', '#facc15', '#f97316'];
    const sparkCount = Math.min(14, Math.round(4 + magnitude * 3.2));
    for (let i = 0; i < sparkCount; i++) {
      const pm = new THREE.Mesh(
        this.sparkStreakGeo,
        new THREE.MeshBasicMaterial({
          color: firePalette[i % firePalette.length],
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      pm.position.set(x, FISH_PLANE_Y + 0.28, z);
      pm.scale.setScalar((0.45 + Math.random() * 0.32) * (0.65 + magnitude * 0.18));
      const a = Math.random() * Math.PI * 2;
      const spd = (2.2 + Math.random() * 3.8) * (0.68 + magnitude * 0.18);
      this.scene.add(pm);
      this.particles.push({
        mesh: pm,
        vx: Math.cos(a) * spd,
        vy: 1.1 + Math.random() * 2.2,
        vz: Math.sin(a) * spd,
        gravity: 8.5,
        age: 0,
        duration: 0.18 + Math.random() * 0.12,
        alignToVelocity: true
      });
    }

    // Subtle compact smoke puff proportional to the reduced explosion size
    if (magnitude >= 0.75) {
      const puffCount = THREE.MathUtils.clamp(Math.round(1 + magnitude * 0.9), 1, 4);
      this.spawnSmokeCloud(
        x,
        z,
        puffCount,
        compactMaxRadius * 0.55,
        THREE.MathUtils.clamp(0.32 + magnitude * 0.15, 0.34, 0.85)
      );
    }
  }

  private spawnExplodingGoldenCoinsAtHitSpot(
    hitSpot: THREE.Vector3,
    seatIndex: SeatIndex,
    totalReward: number,
    killCount: number
  ): void {
    const seat = this.seats[seatIndex];
    if (!seat) return;
    const isNpc = !seat.isHuman;

    // Stream directly into the shooter's cannon drum/muzzle ("chảy vào phía súng người chơi")!
    const bankTarget = new THREE.Vector3(seat.posX, FISH_PLANE_Y + 0.52, seat.posZ - seat.aimSign * 0.18);
    const coinCount = isNpc
      ? 2
      : THREE.MathUtils.clamp(
          Math.round(5 + Math.sqrt(totalReward) * 0.85 + killCount * 2),
          6,
          42
        );
    const scatterRadius = isNpc
      ? 0.6
      : THREE.MathUtils.clamp(0.95 + Math.log2(1 + totalReward / 12) * 0.55, 1.0, 3.6);

    if (!isNpc) {
      this.spawnWaterRipple(hitSpot.x, hitSpot.z, scatterRadius * 1.3, '#fde047', 0.62);
    }

    for (let i = 0; i < coinCount; i++) {
      const ang = (i / coinCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const dist = (0.24 + Math.random() * 0.76) * scatterRadius;
      const landSpot = new THREE.Vector3(
        THREE.MathUtils.clamp(hitSpot.x + Math.cos(ang) * dist, -this.tankHalfW + 0.5, this.tankHalfW - 0.5),
        FISH_PLANE_Y + 0.16,
        THREE.MathUtils.clamp(hitSpot.z + Math.sin(ang) * dist, -TANK_HALF_D + 0.5, TANK_HALF_D - 0.5)
      );

      // Curved midpoint control point so the coin river arcs gracefully toward the player's gun!
      const sideCurve = ((i % 2 === 0 ? 1 : -1) * 0.85 + (Math.random() - 0.5) * 0.9);
      const ctrlPoint = new THREE.Vector3(
        THREE.MathUtils.lerp(landSpot.x, bankTarget.x, 0.48) + sideCurve,
        FISH_PLANE_Y + 1.55 + Math.random() * 0.75,
        THREE.MathUtils.lerp(landSpot.z, bankTarget.z, 0.46)
      );

      const coin = new THREE.Mesh(this.coinGeo, isNpc ? this.npcCoinMat : this.coinMat);
      const coinScale = isNpc
        ? 0.65
        : THREE.MathUtils.clamp(0.92 + Math.log10(1 + totalReward) * 0.24, 0.94, 1.62);
      coin.scale.setScalar(coinScale);
      coin.position.copy(hitSpot);
      coin.position.y += 0.34;
      coin.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      coin.renderOrder = isNpc ? 20 : 32;

      let glintSprite: THREE.Sprite | undefined;
      if (!isNpc) {
        const glintMat = new THREE.SpriteMaterial({
          map: this.sparkleGlintTex,
          color: '#fef9c3',
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        glintSprite = new THREE.Sprite(glintMat);
        glintSprite.scale.setScalar(1.18);
        glintSprite.position.set(0, 0.12, 0);
        glintSprite.renderOrder = 33;
        coin.add(glintSprite);
      }

      this.scene.add(coin);

      this.coins3D.push({
        mesh: coin,
        glintSprite,
        hitOrigin: hitSpot.clone().setY(FISH_PLANE_Y + 0.34),
        landSpot,
        ctrlPoint,
        bankTarget,
        peakHeight: isNpc ? 1.0 : 1.95 + Math.random() * 2.25 + Math.min(1.8, totalReward / 350),
        age: -i * 0.022,
        scatterDur: isNpc ? 0.35 : 0.48 + Math.random() * 0.12,
        collectDur: isNpc ? 0.36 : 0.56 + Math.random() * 0.14,
        spinSpeedX: 12 + Math.random() * 9,
        spinSpeedZ: 9 + Math.random() * 8,
        glintPhase: Math.random() * Math.PI * 2,
        sparkleTimer: 0,
        isNpc
      });
    }
  }

  private projectToScreen(pos: THREE.Vector3): { x: number; y: number } {
    const v = pos.clone().project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return {
      x: (v.x + 1) * 0.5 * rect.width,
      y: (-v.y + 1) * 0.5 * rect.height
    };
  }

  private getHighestTierInBatch(fishes: ActiveFish[]): FishTier {
    const order: FishTier[] = ['small', 'medium', 'large', 'giant', 'bomb', 'boss'];
    let bestIdx = 0;
    for (const f of fishes) {
      const idx = order.indexOf(f.species.tier);
      if (idx > bestIdx) bestIdx = idx;
    }
    return order[bestIdx];
  }

  private resolveMultiKillDetonation(
    initialKilled: ActiveFish[],
    seatIndex: SeatIndex,
    impactX: number,
    impactZ: number,
    weapon: AmmoWeaponDef
  ): void {
    const seat = this.seats[seatIndex];
    const isNpc = !seat?.isHuman;
    const allKilled: ActiveFish[] = [];
    const queue = [...initialKilled];

    while (queue.length > 0) {
      const f = queue.shift()!;
      if (f.dying) continue;
      f.dying = true;
      f.dieTimer = 0;
      if (this.lockedFishId === f.id) {
        this.lockedFishId = null;
      }
      allKilled.push(f);

      const fp = f.rig.root.position;
      this.spawnWaterRipple(
        fp.x,
        fp.z,
        f.species.spriteWidth * (isNpc ? 0.55 : 0.95),
        '#fb923c',
        isNpc ? 0.18 : 0.52
      );

      // Every killed fish erupts in its own fiery red-yellow spark & smoke burst scaled to its body size!
      if (!isNpc) {
        const fishSizeMag = THREE.MathUtils.clamp(f.species.spriteWidth * 0.52, 0.65, 2.6);
        this.spawnScaledExplosionVisual(
          fp.x,
          fp.z,
          Math.max(0.85, f.species.spriteWidth * 0.72),
          '#ef4444',
          fishSizeMag,
          false
        );
      }

      if (!isNpc && f.species.tier === 'bomb') {
        this.spawnScaledExplosionVisual(fp.x, fp.z, 6.0, '#fb7185', 2.4, false);
        for (const other of this.fishes) {
          if (!other.dying && other.species.tier !== 'boss') {
            if (other.rig.root.position.distanceTo(fp) <= 6.0) {
              queue.push(other);
            }
          }
        }
      }
    }

    if (allKilled.length === 0) return;

    let totalReward = 0;
    let hasBoss = false;
    let hasBigOrSpecial = false;
    for (const f of allKilled) {
      totalReward += f.species.coinReward;
      if (f.species.tier === 'boss') hasBoss = true;
      if (
        f.species.tier === 'large' ||
        f.species.tier === 'giant' ||
        f.species.tier === 'bomb' ||
        f.species.tier === 'boss'
      ) {
        hasBigOrSpecial = true;
      }
    }

    if (!isNpc && allKilled.length >= 3) {
      totalReward = Math.round(totalReward * (1 + Math.min(0.45, (allKilled.length - 2) * 0.10)));
    }

    if (seat) {
      if (seat.isHuman) {
        // Reward flows straight into player's Normal Bullet & Score account!
        this.ammoCounts.normal += totalReward;
        seat.coins = this.getTotalEquivalentBullets();
      } else {
        seat.coins += totalReward;
      }
      seat.score += totalReward;
    }

    const blastMagnitude = isNpc
      ? 0.45
      : THREE.MathUtils.clamp(
          0.7 + Math.log2(1 + totalReward / 12) * 0.46 + (allKilled.length - 1) * 0.24,
          0.75,
          3.8
        );
    const blastRadius = isNpc
      ? 0.85
      : Math.max(weapon.aoeRadius, 0.95 + blastMagnitude * 1.12);
    const hitVec = new THREE.Vector3(impactX, FISH_PLANE_Y, impactZ);

    this.spawnScaledExplosionVisual(
      impactX,
      impactZ,
      blastRadius,
      hasBoss ? '#fde047' : weapon.color,
      blastMagnitude,
      isNpc
    );
    this.spawnExplodingGoldenCoinsAtHitSpot(hitVec, seatIndex, totalReward, allKilled.length);

    const pan = THREE.MathUtils.clamp(impactX / this.tankHalfW, -0.9, 0.9);
    const highestTier = this.getHighestTierInBatch(allKilled);

    if (seat?.isHuman) {
      this.skillEnergy = Math.min(100, this.skillEnergy + Math.min(45, 5 + Math.sqrt(totalReward) * 1.3));

      // Distinct fish-size explosion MIDI + enticing 2-stage coin drop & account flow MIDI + non-vocal celebratory fanfare!
      this.audio.playFishExplosionByTier(highestTier, pan, true);
      this.audio.playEnticingCoinDropAndFlow(totalReward, pan);
      if (hasBigOrSpecial) {
        this.audio.playCelebrationFanfare(hasBoss);
      }

      const fontSizePx = Math.round(
        THREE.MathUtils.clamp(
          22 + Math.log2(1 + totalReward / 5) * 7.8 + (allKilled.length - 1) * 3.5,
          22,
          76
        )
      );
      const subText = hasBoss
        ? '👑 NỔ BOSS ĐẠI DƯƠNG!'
        : allKilled.length >= 5
          ? `💥 SIÊU NỔ COMBO x${allKilled.length}!`
          : allKilled.length >= 2
            ? `✨ NỔ CHÙM x${allKilled.length}!`
            : hasBigOrSpecial
              ? '🎉 CÁ LỚN NỔ THƯỞNG!'
              : undefined;

      const scr = this.projectToScreen(hitVec);
      this.callbacks.onScorePopup({
        id: this.nextPopupId++,
        screenX: THREE.MathUtils.clamp(scr.x, 75, (this.container.clientWidth || window.innerWidth) - 75),
        screenY: THREE.MathUtils.clamp(scr.y, 90, (this.container.clientHeight || window.innerHeight) - 135),
        text: `+${totalReward.toLocaleString('vi-VN')}`,
        subText,
        fontSizePx,
        isBoss: hasBoss || hasBigOrSpecial || allKilled.length >= 3,
        color:
          hasBoss || totalReward >= 350
            ? '#fde047'
            : hasBigOrSpecial || allKilled.length >= 3
              ? '#fb923c'
              : '#67e8f9'
      });

      this.shakeIntensity = Math.max(
        this.shakeIntensity,
        hasBoss ? 0.72 : Math.min(0.62, (blastMagnitude - 0.7) * 0.22)
      );

      this.persisted = recordLeaderboardScore(this.persisted, seat.name, seat.score, seat.coins);
      this.syncPersistedCoins();
    } else {
      // Soft faint pop when an NPC occasionally pops a small fish
      this.audio.playFishExplosionByTier('small', pan, false);
    }
  }

  public triggerSpecialSkill(): boolean {
    if (this.skillEnergy < 100) return false;
    if (!this.roundStarted) this.roundStarted = true;
    this.skillEnergy = 0;
    this.shakeIntensity = 0.78;
    this.audio.playBombExplosion();
    this.audio.playCelebrationFanfare(true);

    const missileDef = getAmmoWeaponById('missile');
    const killedBatch: ActiveFish[] = [];
    for (const f of this.fishes) {
      if (!f.dying) {
        f.hp -= 260;
        this.triggerFishHitFlash(f, '#fde047');
        if (f.hp <= 0) {
          killedBatch.push(f);
        }
      }
    }
    if (killedBatch.length > 0) {
      this.resolveMultiKillDetonation(killedBatch, 0, 0, 0, missileDef);
    } else {
      this.spawnScaledExplosionVisual(0, 0, 10.5, '#fde047', 3.2, false);
    }
    this.emitHudSnapshot();
    return true;
  }

  public getTotalEquivalentBullets(): number {
    let total = 0;
    for (const w of AMMO_WEAPONS) {
      total += Math.max(0, this.ammoCounts[w.id]) * w.normalBulletRatio;
    }
    return total;
  }

  private syncPersistedCoins(): void {
    const eq = this.getTotalEquivalentBullets();
    this.seats[0].coins = eq;
    this.persisted.coins = eq;
    saveFishShooterData(this.persisted);
    this.callbacks.onCoinsChanged?.(eq);
  }

  private updateAimFromClient(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    if (this.raycaster.ray.intersectPlane(this.aimingPlane, this.aimWorldPoint)) {
      const seat = this.seats[0];
      const dx = this.aimWorldPoint.x - seat.posX;
      // Allow dz right down to 0.0 so the barrel rotates the FULL 180° (-90° left to +90° right)!
      const dz = Math.min(0.0, this.aimWorldPoint.z - seat.posZ);
      if (Math.hypot(dx, dz) > 0.05) {
        this.manualAimAngle = THREE.MathUtils.clamp(Math.atan2(-dx, -dz), -MAX_AIM_ARC, MAX_AIM_ARC);
      }
    }
  }

  private tryLockFishAtPointer(): boolean {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    let bestFish: ActiveFish | null = null;
    let bestDist = 2.4;
    for (const f of this.fishes) {
      if (f.dying) continue;
      const d = this.raycaster.ray.distanceToPoint(f.rig.root.position);
      if (d < f.species.hitRadius * 1.35 && d < bestDist) {
        bestDist = d;
        bestFish = f;
      }
    }
    if (bestFish) {
      this.lockedFishId = bestFish.id;
      this.emitHudSnapshot();
      return true;
    }
    return false;
  }

  private getHumanAimAngle(): number {
    const seat = this.seats[0];
    if (this.lockMode && this.lockedFishId !== null) {
      const locked = this.fishes.find((f) => f.id === this.lockedFishId && !f.dying);
      if (locked) {
        const dx = locked.rig.root.position.x - seat.posX;
        const dz = Math.min(0.0, locked.rig.root.position.z - seat.posZ);
        this.manualAimAngle = THREE.MathUtils.clamp(Math.atan2(-dx, -dz), -MAX_AIM_ARC, MAX_AIM_ARC);
        return this.manualAimAngle;
      } else {
        this.lockedFishId = null;
      }
    }
    return this.manualAimAngle;
  }

  private onPointerMove = (e: PointerEvent) => {
    if (this.isCanvasDragAiming && e.pointerId === this.canvasDragPointerId) {
      this.updateAimFromClient(e.clientX, e.clientY);
    } else if (!this.joyActive && e.pointerType === 'mouse') {
      this.updateAimFromClient(e.clientX, e.clientY);
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    this.isCanvasDragAiming = true;
    this.canvasDragPointerId = e.pointerId;
    this.updateAimFromClient(e.clientX, e.clientY);
    if (this.lockMode) {
      this.tryLockFishAtPointer();
    }
    // Tapping the table while round is active starts continuous firing toward that angle
    if (this.roundStarted && !this.roundFinished && !this.autoFire) {
      this.startContinuousFire();
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.canvasDragPointerId) {
      this.isCanvasDragAiming = false;
      this.canvasDragPointerId = null;
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keyLeft = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keyRight = true;
    if (e.code === 'Space') {
      this.audio.unlock();
      if (this.autoFire) this.stopContinuousFire();
      else this.startContinuousFire();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keyLeft = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keyRight = false;
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.adaptCameraForVerticalAspect(w / h);
    this.renderer.setSize(w, h);
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none';
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
  }

  // ---- Public Gameplay, Economy & HUD Controls ----
  public startRoundNow(): void {
    this.audio.unlock();
    if (!this.roundStarted && !this.roundFinished) {
      this.roundStarted = true;
      this.emitHudSnapshot();
    }
  }

  /**
   * Pressing "Bắn" latches continuous automatic firing ON ("khi bấm nút bắn là bắn tự động liên tục")!
   */
  public startContinuousFire(): void {
    this.audio.unlock();
    if (this.roundFinished) return;
    if (!this.roundStarted) {
      this.roundStarted = true;
    }
    this.autoFire = true;
    if (this.fireCooldown <= 0) {
      const weapon = getAmmoWeaponById(this.selectedWeaponId);
      const currentBarrelAngle = this.cannonVisuals[0]?.turret.rotation.y ?? this.getHumanAimAngle();
      this.fireFromSeat(0, currentBarrelAngle);
      this.fireCooldown = weapon.cooldown;
    }
    this.emitHudSnapshot();
  }

  /**
   * Dedicated "Dừng bắn" button ("có nút dừng bắn")!
   */
  public stopContinuousFire(): void {
    this.autoFire = false;
    this.emitHudSnapshot();
  }

  public toggleAutoFire(): void {
    if (this.autoFire) this.stopContinuousFire();
    else this.startContinuousFire();
  }

  /**
   * Full 180° Directional Joystick steering — works simultaneously while continuous firing is active!
   */
  public setJoystickAimInput(normX: number, normY: number, isActive: boolean): void {
    this.audio.unlock();
    this.joyNormX = normX;
    this.joyNormY = normY;
    this.joyActive = isActive;
    if (isActive && Math.hypot(normX, normY) > 0.20 && normY >= -0.04) {
      this.manualAimAngle = THREE.MathUtils.clamp(
        Math.atan2(-normX, Math.max(0.0, normY)),
        -MAX_AIM_ARC,
        MAX_AIM_ARC
      );
    }
  }

  public selectWeapon(weaponId: AmmoWeaponId): void {
    this.audio.unlock();
    this.selectedWeaponId = weaponId;
    const idx = AMMO_WEAPONS.findIndex((w) => w.id === weaponId);
    this.seats[0].weaponId = weaponId;
    this.seats[0].cannonLevel = Math.max(1, idx + 1);
    this.rebuildSeatCannonMesh(0);
    this.emitHudSnapshot();
  }

  /**
   * Converts Normal Bullets into Heavy Ammo at the exact proportional ratio
   * ("Đạn to hơn có nút quy đổi mua — tự trừ đạn nhỏ đi theo tỷ lệ tương ứng")!
   */
  public exchangeNormalForHeavyAmmo(
    weaponId: AmmoWeaponId
  ): { ok: boolean; gained: number; spentNormal: number } {
    this.audio.unlock();
    if (weaponId === 'normal') return { ok: false, gained: 0, spentNormal: 0 };
    const def = getAmmoWeaponById(weaponId);
    const availNormal = this.ammoCounts.normal;
    if (availNormal < def.normalBulletRatio) {
      return { ok: false, gained: 0, spentNormal: 0 };
    }

    const maxAffordable = Math.floor(availNormal / def.normalBulletRatio);
    const gained = Math.min(def.exchangePackQty, maxAffordable);
    const spentNormal = gained * def.normalBulletRatio;

    this.ammoCounts.normal -= spentNormal;
    this.ammoCounts[weaponId] += gained;
    this.selectWeapon(weaponId);
    this.audio.playCoinCascade(3, -0.35);
    this.syncPersistedCoins();
    this.emitHudSnapshot();
    return { ok: true, gained, spentNormal };
  }

  public changeCannonLevel(delta: number): void {
    const curIdx = AMMO_WEAPONS.findIndex((w) => w.id === this.selectedWeaponId);
    const nextIdx = THREE.MathUtils.clamp(curIdx + delta, 0, AMMO_WEAPONS.length - 1);
    this.selectWeapon(AMMO_WEAPONS[nextIdx].id);
  }

  public toggleLockMode(): void {
    this.lockMode = !this.lockMode;
    if (!this.lockMode) this.lockedFishId = null;
    this.emitHudSnapshot();
  }

  public toggleBotSeat(seatIndex: SeatIndex): void {
    if (seatIndex === 0) return;
    const s = this.seats[seatIndex];
    s.enabled = !s.enabled;
    this.cannonVisuals[seatIndex].root.visible = s.enabled;
    this.emitHudSnapshot();
  }

  public toggleSound(): void {
    this.audio.enabled = !this.audio.enabled;
    this.persisted.soundEnabled = this.audio.enabled;
    saveFishShooterData(this.persisted);
    this.emitHudSnapshot();
  }

  /**
   * Top up 1 or more Xèng (+1.000 Normal Bullets per Xèng) before OR continuously during live shooting!
   */
  public addCoinsFromToken(bulletsAdded: number): void {
    this.audio.unlock();
    this.ammoCounts.normal += bulletsAdded;
    if (this.roundFinished) {
      this.roundTimeLeft = 60.0;
      this.roundFinished = false;
      this.roundStarted = true;
      this.autoFire = false;
      this.tokensExchanged = false;
      for (const s of this.seats) {
        s.score = 0;
      }
      this.applyTableBackgroundUrl(pickRandomFishingBackground(this.activeBackgroundUrl));
    }
    this.audio.playCoinCascade(6, -0.35);
    this.syncPersistedCoins();
    this.emitHudSnapshot();
  }

  public computeClaimableTokens(): number {
    const humanScore = this.seats[0]?.score ?? 0;
    const sorted = [...this.seats].filter((s) => s.enabled).sort((a, b) => b.score - a.score);
    const rank1Bonus = sorted[0]?.isHuman && humanScore >= 400 ? 1 : 0;
    const scoreTokens = Math.floor(humanScore / 1500);
    return Math.max(0, rank1Bonus + scoreTokens);
  }

  public markTokensExchanged(): number {
    if (this.tokensExchanged) return 0;
    const earned = this.computeClaimableTokens();
    if (earned <= 0) return 0;
    this.tokensExchanged = true;
    this.audio.playCelebrationFanfare(true);
    this.emitHudSnapshot();
    return earned;
  }

  public claimDailyRelief(): { granted: boolean; waitSec: number } {
    const res = claimReliefCoins(this.persisted);
    this.persisted = res.nextData;
    if (res.granted) {
      this.ammoCounts.normal += 1000;
      this.audio.playCoinCascade(5);
      this.syncPersistedCoins();
      this.emitHudSnapshot();
    }
    return { granted: res.granted, waitSec: res.waitSec };
  }

  public resetTestData(): void {
    this.persisted = resetFishShooterData();
    this.ammoCounts = { normal: 1000, mortar: 0, laser: 0, grenade: 0, missile: 0 };
    this.seats[0].score = 0;
    this.syncPersistedCoins();
    this.emitHudSnapshot();
  }

  public getLeaderboard() {
    return this.persisted.leaderboard;
  }

  public getPlayerCoins(): number {
    return this.getTotalEquivalentBullets();
  }

  private emitHudSnapshot(): void {
    const lockedFish =
      this.lockedFishId !== null
        ? this.fishes.find((f) => f.id === this.lockedFishId && !f.dying)
        : null;
    const rawAimAngle = this.cannonVisuals[0]?.turret.rotation.y ?? 0;
    const humanAimNormX = THREE.MathUtils.clamp(-Math.sin(rawAimAngle), -1, 1);
    const humanAimNormY = THREE.MathUtils.clamp(-Math.cos(rawAimAngle), -1, 1);
    const totalEq = this.getTotalEquivalentBullets();
    this.seats[0].coins = totalEq;

    // Project exact viewport coordinate directly beneath the player's cannon ("dưới súng")
    const rect = this.renderer.domElement.getBoundingClientRect();
    const underGunWorld = new THREE.Vector3(
      this.seats[0].posX,
      FISH_PLANE_Y + 0.18,
      this.seats[0].posZ + 0.42
    );
    const proj = underGunWorld.project(this.camera);
    const cannonScreenX = rect.left + (proj.x + 1) * 0.5 * rect.width;
    const cannonScreenY = THREE.MathUtils.clamp(
      rect.top + (-proj.y + 1) * 0.5 * rect.height,
      rect.top + 48,
      rect.bottom - 18
    );

    this.callbacks.onHudUpdate({
      seats: this.seats.map((s) => ({ ...s })),
      playerCoins: totalEq,
      playerScore: this.seats[0].score,
      highScore: Math.max(this.persisted.highScore, this.seats[0].score),
      cannonLevel: this.seats[0].cannonLevel,
      selectedWeaponId: this.selectedWeaponId,
      ammoCounts: { ...this.ammoCounts },
      backgroundUrl: this.activeBackgroundUrl,
      roundStarted: this.roundStarted,
      autoFire: this.autoFire,
      lockMode: this.lockMode,
      lockedFishName: lockedFish ? lockedFish.species.name : null,
      skillEnergy: Math.round(this.skillEnergy),
      bossAlert: this.bossAlert,
      onlineMode: this.mp.mode,
      pingMs: this.mp.pingMs,
      soundEnabled: this.audio.enabled,
      roundTimeLeftSec: Math.max(0, Math.ceil(this.roundTimeLeft)),
      roundFinished: this.roundFinished,
      claimableTokens: this.tokensExchanged ? 0 : this.computeClaimableTokens(),
      tokensExchanged: this.tokensExchanged,
      humanAimNormX,
      humanAimNormY,
      humanFireSeq: this.humanFireSeq,
      cannonScreenX,
      cannonScreenY
    });
  }

  private loop = () => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.loop);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    // 1. Rise glossy specular aquarium bubbles
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.sprite.position.y += dt * b.speedY;
      b.sprite.position.x = b.baseX + Math.sin(elapsed * b.wobbleFreq + b.phase) * b.wobbleAmp;
      b.sprite.position.z =
        b.baseZ + Math.cos(elapsed * b.wobbleFreq * 0.8 + b.phase) * (b.wobbleAmp * 0.6);
      if (b.sprite.position.y > b.maxY) {
        if (b.temporary) {
          this.scene.remove(b.sprite);
          this.bubbles.splice(i, 1);
        } else {
          b.sprite.position.y = TABLE_BG_Y + 0.08;
          b.baseX = (Math.random() - 0.5) * this.tankHalfW * 1.92;
          b.baseZ = (Math.random() - 0.5) * TANK_HALF_D * 1.88;
        }
      }
    }

    // 2. Camera Shake decay
    if (this.shakeIntensity > 0.002) {
      this.camera.position.set(
        this.baseCamPos.x + (Math.random() - 0.5) * this.shakeIntensity,
        this.baseCamPos.y + (Math.random() - 0.5) * this.shakeIntensity * 0.6,
        this.baseCamPos.z + (Math.random() - 0.5) * this.shakeIntensity
      );
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.55);
    } else {
      this.camera.position.copy(this.baseCamPos);
    }

    // 3. Boss alert timer & 1-Minute (60s) Round Countdown (runs once roundStarted === true!)
    if (this.bossAlertTimer > 0) {
      this.bossAlertTimer -= dt;
      if (this.bossAlertTimer <= 0) this.bossAlert = null;
    }
    if (this.roundStarted && !this.roundFinished) {
      this.roundTimeLeft = Math.max(0, this.roundTimeLeft - dt);
      if (this.roundTimeLeft <= 0) {
        this.roundFinished = true;
        this.autoFire = false;
        this.audio.playCelebrationFanfare(true);
        this.emitHudSnapshot();
      }
    }

    // 4. Populate multi-row fish schools across all 10 rows
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnFishWave(false);
      this.spawnTimer = this.fishes.length < 56 ? 0.22 : 0.42 + Math.random() * 0.26;
    }

    // 5. Full 180° Cannon Rotation + Simultaneous Continuous Auto-Fire along the live barrel angle!
    let steerDelta = 0;
    if (this.joyActive) {
      if (Math.hypot(this.joyNormX, this.joyNormY) > 0.20 && this.joyNormY >= -0.04) {
        const targetAng = THREE.MathUtils.clamp(
          Math.atan2(-this.joyNormX, Math.max(0.0, this.joyNormY)),
          -MAX_AIM_ARC,
          MAX_AIM_ARC
        );
        this.manualAimAngle = THREE.MathUtils.lerp(this.manualAimAngle, targetAng, Math.min(1, dt * 16));
      } else if (Math.abs(this.joyNormX) > 0.07) {
        steerDelta -= this.joyNormX * 2.55 * dt;
      }
    }
    if (this.keyLeft) steerDelta += 2.35 * dt;
    if (this.keyRight) steerDelta -= 2.35 * dt;
    if (steerDelta !== 0) {
      this.manualAimAngle = THREE.MathUtils.clamp(
        this.manualAimAngle + steerDelta,
        -MAX_AIM_ARC,
        MAX_AIM_ARC
      );
    }

    const desiredAngle = this.getHumanAimAngle();
    this.cannonVisuals[0].turret.rotation.y = THREE.MathUtils.lerp(
      this.cannonVisuals[0].turret.rotation.y,
      desiredAngle,
      Math.min(1, dt * 20)
    );
    const liveBarrelAngle = this.cannonVisuals[0].turret.rotation.y;
    this.aimSightGroup.rotation.y = liveBarrelAngle;
    this.aimSightGroup.visible = !this.roundFinished;

    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (!this.roundFinished && this.autoFire && this.fireCooldown <= 0) {
      this.fireFromSeat(0, liveBarrelAngle);
      this.fireCooldown = getAmmoWeaponById(this.selectedWeaponId).cooldown;
    }

    // Golden LED pulse on player's cannon whenever sparkling coins flow into the gun!
    if (this.playerCannonCoinPulse > 0.001 && this.cannonVisuals[0]) {
      this.playerCannonCoinPulse = Math.max(0, this.playerCannonCoinPulse - dt * 3.5);
      const ringMat = this.cannonVisuals[0].ledRing.material as THREE.MeshBasicMaterial;
      const wCol = new THREE.Color(getAmmoWeaponById(this.selectedWeaponId).color);
      ringMat.color.copy(wCol).lerp(new THREE.Color('#fde047'), this.playerCannonCoinPulse);
      this.cannonVisuals[0].ledRing.scale.setScalar(1 + this.playerCannonCoinPulse * 0.34);
    }

    // 6. Seated NPC Tablemates: Shoot randomly/chaotically across 180° ("bắn loạn xạ")
    if (this.roundStarted && !this.roundFinished) {
      for (let si = 1; si <= 3; si++) {
        const seat = this.seats[si];
        const vis = this.cannonVisuals[si];
        if (!seat.enabled || !vis) continue;

        const baseNeutral = seat.aimSign === 1 ? 0 : Math.PI;
        vis.turret.rotation.y = THREE.MathUtils.lerp(
          vis.turret.rotation.y,
          this.botTargetAngles[si],
          Math.min(1, dt * 8)
        );

        this.botTimers[si] -= dt;
        if (this.botTimers[si] <= 0) {
          // Pick chaotic random angle across the NPC's 180° sweep (occasionally near a small fish)
          let nextAngle = baseNeutral + (Math.random() - 0.5) * Math.PI * 0.92;
          if (Math.random() < 0.38) {
            const smallAlive = this.fishes.filter((f) => !f.dying && f.species.tier === 'small');
            if (smallAlive.length > 0) {
              const pick = smallAlive[Math.floor(Math.random() * smallAlive.length)];
              const dx = pick.rig.root.position.x - seat.posX;
              const dz = pick.rig.root.position.z - seat.posZ;
              nextAngle = Math.atan2(-dx, -dz) + (Math.random() - 0.5) * 0.25;
            }
          }
          this.botTargetAngles[si] = nextAngle;
          this.fireFromSeat(si as SeatIndex, vis.turret.rotation.y);
          this.botTimers[si] = 0.24 + Math.random() * 0.34;
        }
      }
    }

    // 7. Recoil spring recovery along each cannon's local barrel axis
    for (const vis of this.cannonVisuals) {
      if (vis.recoil > 0.001) {
        vis.recoil = Math.max(0, vis.recoil - dt * 2.4);
        vis.barrelGroup.position.z = vis.recoil;
      }
    }

    // 8. Update Fish swimming along multi-row curves + upright PNG orientation + hit-flash decay
    for (let i = this.fishes.length - 1; i >= 0; i--) {
      const f = this.fishes[i];
      if (f.dying) {
        f.dieTimer += dt;
        const u = f.dieTimer / 0.34;
        f.rig.hitFlashUniform.value = 1.0;
        const pop = u < 0.32 ? 1 + u * 1.1 : Math.max(0.02, 1.35 * (1 - (u - 0.32) / 0.68));
        f.rig.spriteTiltGroup.scale.setScalar(pop);
        f.rig.spriteMesh.rotation.z += dt * 7.5;
        if (f.dieTimer >= 0.34) {
          this.scene.remove(f.rig.root);
          this.fishes.splice(i, 1);
        }
        continue;
      }

      f.t += dt / f.duration;
      if (f.t >= 1) {
        if (this.lockedFishId === f.id) this.lockedFishId = null;
        this.scene.remove(f.rig.root);
        this.fishes.splice(i, 1);
        continue;
      }

      const pos = f.curve.getPoint(f.t);
      const nextPos = f.curve.getPoint(Math.min(1, f.t + 0.008));
      f.rig.root.position.copy(pos);

      const vx = nextPos.x - pos.x;
      const vz = nextPos.z - pos.z;
      const phaseVal = elapsed * (5.2 + f.species.speed * 1.05) + f.swimPhase;
      f.rig.swimUniform.value = phaseVal;

      if (f.species.uprightSprite) {
        f.rig.flipUniform.value = vx >= -0.0001 ? 1 : -1;
        f.rig.spriteMesh.rotation.z = Math.sin(phaseVal * 0.55) * 0.13;
      } else {
        const goRight = vx >= -0.0001;
        f.rig.flipUniform.value = goRight ? 1 : -1;
        const pitchOnPlane = Math.atan2(-vz, Math.max(0.001, Math.abs(vx)));
        const clampedTilt = THREE.MathUtils.clamp(pitchOnPlane, -0.62, 0.62);
        f.rig.spriteMesh.rotation.z = goRight ? clampedTilt : -clampedTilt;
      }

      if (f.hitFlash > 0.001) {
        f.hitFlash = Math.max(0, f.hitFlash - dt * 4.6);
        f.rig.hitFlashUniform.value = f.hitFlash;
        const ringMat = f.rig.hitGlowRing.material as THREE.MeshBasicMaterial;
        ringMat.opacity = f.hitFlash * 0.85;
        f.rig.hitGlowRing.scale.setScalar(0.85 + (1 - f.hitFlash) * 0.55);
      } else {
        f.rig.hitFlashUniform.value = 0;
      }

      if (f.rig.auraRing) {
        f.rig.auraRing.rotation.z = elapsed * 1.9;
      }

      if (f.species.tier === 'boss' || f.species.tier === 'giant') {
        this.rippleSpawnTimer -= dt;
        if (this.rippleSpawnTimer <= 0) {
          this.rippleSpawnTimer = 0.28;
          this.spawnWaterRipple(pos.x, pos.z, f.species.tier === 'boss' ? 2.1 : 1.35);
        }
      }

      if (f.puffScale > 1.004) {
        f.puffScale = THREE.MathUtils.lerp(f.puffScale, 1, dt * 1.9);
        f.rig.spriteTiltGroup.scale.setScalar(f.puffScale);
      }
    }

    // Target Lock Reticle tracking
    if (this.lockMode && this.lockedFishId !== null) {
      const lf = this.fishes.find((f) => f.id === this.lockedFishId && !f.dying);
      if (lf) {
        this.lockReticle.visible = true;
        this.lockReticle.position.copy(lf.rig.root.position);
        this.lockReticle.position.y += 0.42;
        this.lockReticle.rotation.y = elapsed * 3.2;
      } else {
        this.lockReticle.visible = false;
      }
    } else {
      this.lockReticle.visible = false;
    }

    // 9. Update Projectiles & Hits
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.age += dt;
      if (b.age > (b.isNpc ? 2.8 : 4.6)) {
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
        continue;
      }

      if (b.lockedFishId !== null) {
        const lf = this.fishes.find((f) => f.id === b.lockedFishId && !f.dying);
        if (lf) {
          const dx = lf.rig.root.position.x - b.mesh.position.x;
          const dz = lf.rig.root.position.z - b.mesh.position.z;
          const spd = Math.hypot(b.vx, b.vz);
          const len = Math.max(0.01, Math.hypot(dx, dz));
          b.vx = (dx / len) * spd;
          b.vz = (dz / len) * spd;
        }
      }

      b.mesh.position.x += b.vx * dt;
      b.mesh.position.z += b.vz * dt;

      if (!b.isNpc) {
        // Flicker the red-orange-yellow flame tail attached behind every player bullet
        for (const ch of b.mesh.children) {
          if (ch.userData.isBulletFlame) {
            const flk = 0.84 + Math.random() * 0.44;
            ch.scale.set(0.88 + Math.random() * 0.28, 0.88 + Math.random() * 0.28, flk);
          }
        }

        if (b.weapon.id === 'grenade') {
          b.mesh.rotation.x += dt * 9.5;
          b.mesh.rotation.z += dt * 7.5;
        }

        // Continuous fiery red-yellow spark trail behind every fired bullet!
        b.trailTimer -= dt;
        if (b.trailTimer <= 0) {
          const calScale =
            b.weapon.id === 'missile'
              ? 0.95
              : b.weapon.id === 'grenade'
                ? 0.82
                : b.weapon.id === 'mortar'
                  ? 0.72
                  : 0.50;
          b.trailTimer = b.weapon.id === 'normal' ? 0.024 : 0.019;
          this.spawnBulletTrailRedYellowSparks(
            b.mesh.position.x,
            b.mesh.position.y,
            b.mesh.position.z,
            b.vx,
            b.vz,
            calScale,
            false
          );
        }
      }

      // Missed bullets exit the map silently — bullets ONLY explode when hitting an actual fish ("Đạn phải bay trúng cá mới nổ")!
      if (
        Math.abs(b.mesh.position.x) > this.tankHalfW + 0.85 ||
        Math.abs(b.mesh.position.z) > TANK_HALF_D + 0.85
      ) {
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
        continue;
      }

      if (b.weapon.id !== 'grenade') {
        b.mesh.rotation.y = Math.atan2(-b.vx, -b.vz);
      } else {
        b.mesh.rotation.y += dt * 7.5;
      }

      let directHitFish: ActiveFish | null = null;
      const triggerPad = b.isNpc
        ? 0.06
        : b.weapon.id === 'missile'
          ? 0.16
          : b.weapon.id === 'grenade'
            ? 0.13
            : 0.08;
      for (const f of this.fishes) {
        if (f.dying) continue;
        if (b.lockedFishId !== null && f.id !== b.lockedFishId) continue;
        const fx = f.rig.root.position.x;
        const fz = f.rig.root.position.z;
        // Only collide with fish visibly inside the table arena
        if (Math.abs(fx) > this.tankHalfW + 0.2 || Math.abs(fz) > TANK_HALF_D + 0.2) continue;
        const dx = fx - b.mesh.position.x;
        const dz = fz - b.mesh.position.z;
        const r = f.species.hitRadius * FISH_DISPLAY_SCALE + triggerPad;
        if (dx * dx + dz * dz <= r * r) {
          directHitFish = f;
          break;
        }
      }

      if (directHitFish) {
        const bx = b.mesh.position.x;
        const bz = b.mesh.position.z;
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);

        const panHit = THREE.MathUtils.clamp(bx / this.tankHalfW, -0.9, 0.9);
        const killedBatch: ActiveFish[] = [];

        if (b.isNpc) {
          // NPC impact: faint net burst & occasionally pops ONLY small fish ("thi thoảng ăn, nổ cá nhỏ, nổ nhạt hơn")!
          this.spawnScaledExplosionVisual(bx, bz, 0.65, '#bae6fd', 0.35, true);
          this.spawnWaterRipple(bx, bz, 0.72, '#bae6fd', 0.16);
          if (directHitFish) {
            this.triggerFishHitFlash(directHitFish, '#bae6fd', 0.35);
            if (directHitFish.species.tier === 'small') {
              directHitFish.hp -= 0.75;
              if (directHitFish.hp <= 0 || Math.random() < 0.08) {
                directHitFish.hp = 0;
                killedBatch.push(directHitFish);
              }
            } else {
              // NPCs never steal player's medium/large/giant/boss fish kills!
              directHitFish.hp = Math.max(1.5, directHitFish.hp - 0.15);
            }
          }
        } else if (b.weapon.id === 'normal') {
          this.audio.playWeaponImpact('normal', panHit, true);
          this.spawnScaledExplosionVisual(bx, bz, b.weapon.aoeRadius, b.weapon.color, 0.55, false);
          this.spawnWaterRipple(bx, bz, 1.05, b.weapon.color, 0.42);

          if (directHitFish) {
            directHitFish.hp -= b.weapon.damage;
            this.triggerFishHitFlash(directHitFish, '#fef08a', 1.0);
            if (directHitFish.hp <= 0) {
              killedBatch.push(directHitFish);
            }
          }
        } else {
          const aoeR = b.weapon.aoeRadius;
          const baseMag = b.weapon.id === 'missile' ? 2.4 : b.weapon.id === 'grenade' ? 1.65 : 1.15;
          this.audio.playWeaponImpact(b.weapon.id, panHit, true);
          this.spawnScaledExplosionVisual(bx, bz, aoeR, b.weapon.color, baseMag, false);
          this.spawnWaterRipple(bx, bz, aoeR * 1.18, b.weapon.glowColor, 0.52);

          if (b.weapon.id === 'grenade') {
            for (let k = 0; k < 5; k++) {
              const ca = (k / 5) * Math.PI * 2;
              this.spawnWaterRipple(
                bx + Math.cos(ca) * (aoeR * 0.55),
                bz + Math.sin(ca) * (aoeR * 0.55),
                1.6,
                '#86efac'
              );
            }
          }

          if (b.weapon.id === 'missile') {
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.55);
          }

          for (const f of this.fishes) {
            if (f.dying) continue;
            const dist = Math.hypot(f.rig.root.position.x - bx, f.rig.root.position.z - bz);
            if (dist <= aoeR + f.species.hitRadius * 0.65) {
              const falloff =
                f === directHitFish
                  ? 1.0
                  : THREE.MathUtils.lerp(1.0, 0.60, Math.min(1, dist / Math.max(0.5, aoeR)));
              f.hp -= b.weapon.damage * falloff;
              this.triggerFishHitFlash(f, b.weapon.glowColor, 1.0);
              if (f.hp <= 0) {
                killedBatch.push(f);
              }
            }
          }
        }

        if (killedBatch.length > 0) {
          this.resolveMultiKillDetonation(killedBatch, b.seatIndex, bx, bz, b.weapon);
        }
      }
    }

    // 10. Update Laser Beams, Explosion Nets, 2-Phase Golden Coins & Sparks
    for (let i = this.laserBeams.length - 1; i >= 0; i--) {
      const lb = this.laserBeams[i];
      lb.age += dt;
      const p = lb.age / lb.duration;
      if (p >= 1) {
        this.scene.remove(lb.mesh);
        this.laserBeams.splice(i, 1);
      } else {
        const pulse = 1 - p * 0.72;
        lb.mesh.scale.set(pulse, pulse, 1);
      }
    }

    for (let i = this.nets.length - 1; i >= 0; i--) {
      const n = this.nets[i];
      n.age += dt;
      const p = n.age / n.duration;
      if (p >= 1) {
        for (const ch of n.mesh.children) {
          const mat = (ch as THREE.Mesh).material as THREE.Material | undefined;
          mat?.dispose();
        }
        this.scene.remove(n.mesh);
        this.nets.splice(i, 1);
      } else {
        const ease = 1 - Math.pow(1 - p, 2.4);
        n.mesh.scale.setScalar(0.14 + ease * n.maxRadius);
        const fade = 1 - Math.pow(p, 1.45);
        for (const ch of n.mesh.children) {
          const mat = (ch as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
          if (mat) mat.opacity = fade * 0.96;
        }
      }
    }

    for (let i = this.coins3D.length - 1; i >= 0; i--) {
      const c = this.coins3D[i];
      c.age += dt;
      if (c.age < 0) continue;

      // Twinkle the 4-point starburst glint sprite on every golden coin!
      if (c.glintSprite) {
        const tw = 0.58 + 0.42 * Math.sin(elapsed * 20 + c.glintPhase);
        (c.glintSprite.material as THREE.SpriteMaterial).opacity = 0.48 + tw * 0.52;
        c.glintSprite.scale.setScalar(0.85 + tw * 0.65);
      }

      if (c.age <= c.scatterDur) {
        const u = c.age / c.scatterDur;
        c.mesh.position.x = THREE.MathUtils.lerp(c.hitOrigin.x, c.landSpot.x, u);
        c.mesh.position.z = THREE.MathUtils.lerp(c.hitOrigin.z, c.landSpot.z, u);
        const mainArc =
          u < 0.74
            ? Math.sin((u / 0.74) * Math.PI) * c.peakHeight
            : Math.abs(Math.sin(((u - 0.74) / 0.26) * Math.PI)) * (c.peakHeight * 0.24);
        c.mesh.position.y = FISH_PLANE_Y + 0.16 + mainArc;
      } else {
        const u2 = (c.age - c.scatterDur) / c.collectDur;
        if (u2 >= 1) {
          if (!c.isNpc) {
            this.playerCannonCoinPulse = 1.0;
          }
          if (c.glintSprite) {
            (c.glintSprite.material as THREE.SpriteMaterial).dispose();
          }
          this.scene.remove(c.mesh);
          this.coins3D.splice(i, 1);
          continue;
        }
        // Keep destination synced to live player cannon position in case of resize
        if (!c.isNpc) {
          c.bankTarget.set(this.seats[0].posX, FISH_PLANE_Y + 0.52, this.seats[0].posZ - 0.18);
        }
        const ease = u2 * u2 * (3 - 2 * u2);
        const omt = 1 - ease;
        // Quadratic Bezier golden stream flowing smoothly into the player's gun!
        c.mesh.position.x =
          omt * omt * c.landSpot.x + 2 * omt * ease * c.ctrlPoint.x + ease * ease * c.bankTarget.x;
        c.mesh.position.y =
          omt * omt * c.landSpot.y + 2 * omt * ease * c.ctrlPoint.y + ease * ease * c.bankTarget.y;
        c.mesh.position.z =
          omt * omt * c.landSpot.z + 2 * omt * ease * c.ctrlPoint.z + ease * ease * c.bankTarget.z;

        // Shed shimmering golden sparkle dust along the coin stream!
        if (!c.isNpc && this.particles.length < 220) {
          c.sparkleTimer -= dt;
          if (c.sparkleTimer <= 0) {
            c.sparkleTimer = 0.042;
            const dust = new THREE.Mesh(
              this.sparkGeo,
              new THREE.MeshBasicMaterial({
                color: Math.random() < 0.5 ? '#fef9c3' : '#facc15',
                transparent: true,
                opacity: 0.92,
                blending: THREE.AdditiveBlending,
                depthWrite: false
              })
            );
            dust.position.copy(c.mesh.position);
            dust.scale.setScalar(0.55);
            this.scene.add(dust);
            this.particles.push({
              mesh: dust,
              vx: (Math.random() - 0.5) * 0.9,
              vy: 0.4 + Math.random() * 0.8,
              vz: (Math.random() - 0.5) * 0.9,
              gravity: 1.5,
              age: 0,
              duration: 0.22
            });
          }
        }
      }

      c.mesh.rotation.x += dt * c.spinSpeedX;
      c.mesh.rotation.z += dt * c.spinSpeedZ;
    }

    for (let i = this.muzzleFlames.length - 1; i >= 0; i--) {
      const mf = this.muzzleFlames[i];
      mf.age += dt;
      const p = mf.age / mf.duration;
      if (p >= 1) {
        this.scene.remove(mf.mesh);
        this.muzzleFlames.splice(i, 1);
      } else {
        mf.mesh.scale.setScalar(1 + p * 0.65);
      }
    }

    for (let i = this.waterRipples.length - 1; i >= 0; i--) {
      const wr = this.waterRipples[i];
      wr.age += dt;
      const p = wr.age / wr.duration;
      if (p >= 1) {
        this.scene.remove(wr.mesh);
        this.waterRipples.splice(i, 1);
      } else {
        wr.mesh.scale.setScalar(0.25 + p * wr.maxScale);
        (wr.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * wr.baseOpacity;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.duration) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      } else {
        p.vy -= p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y = Math.max(FISH_PLANE_Y + 0.05, p.mesh.position.y + p.vy * dt);
        p.mesh.position.z += p.vz * dt;
        if (p.alignToVelocity) {
          p.mesh.rotation.x = Math.PI / 2;
          p.mesh.rotation.y = Math.atan2(p.vx, p.vz);
        }
        p.mesh.scale.setScalar(Math.max(0.05, 1 - p.age / p.duration));
      }
    }

    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const sp = this.smokePuffs[i];
      sp.age += dt;
      const u = sp.age / sp.duration;
      if (u >= 1) {
        this.scene.remove(sp.sprite);
        sp.mat.dispose();
        this.smokePuffs.splice(i, 1);
      } else {
        sp.sprite.position.x += sp.vx * dt * (1 - u * 0.65);
        sp.sprite.position.y += sp.vy * dt * (1 - u * 0.45);
        sp.sprite.position.z += sp.vz * dt * (1 - u * 0.65);
        sp.sprite.scale.setScalar(THREE.MathUtils.lerp(sp.startScale, sp.endScale, u));
        sp.mat.rotation += sp.rotSpeed * dt;
        sp.mat.opacity = sp.baseOpacity * Math.pow(1 - u, 1.35);
      }
    }

    // 11. Throttled HUD sync
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.09) {
      this.hudEmitTimer = 0;
      this.emitHudSnapshot();
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    this.mp.disconnect();
    this.audio.dispose();
    for (const tex of this.loadedBgTextures.values()) {
      tex.dispose();
    }
    this.loadedBgTextures.clear();
    this.cannonTurretTex.dispose();
    this.cannonPedestalTex.dispose();
    this.fxHitRingTex.dispose();
    this.fxHitSparkTex.dispose();
    this.fxBulletStreakTex.dispose();
    this.fxRocketTex.dispose();
    this.fxGrenadeTex.dispose();
    this.fxLaserBeamTex.dispose();
    this.fxLaserFlareTex.dispose();
    this.vfxExplosionBurstTex.dispose();
    this.vfxExplosionFireballTex.dispose();
    this.turretPivotGeo.dispose();
    this.pedestalGeo.dispose();
    this.tableBgMat.dispose();
    this.bubbleTex.dispose();
    this.bubbleMat.dispose();
    this.coinFaceTex.dispose();
    this.smokePuffTex.dispose();
    this.sparkleGlintTex.dispose();
    for (const st of this.spikyStarburstTexPool) {
      st.dispose();
    }
    this.starburstPlaneGeo.dispose();
    this.coinGeo.dispose();
    this.coinMat.dispose();
    this.npcCoinMat.dispose();
    this.sparkGeo.dispose();
    this.sparkStreakGeo.dispose();
    for (const sp of this.smokePuffs) {
      sp.mat.dispose();
    }
    this.smokePuffs.length = 0;
    this.renderer.dispose();
    if (dom.parentElement) {
      dom.parentElement.removeChild(dom);
    }
  }
}
