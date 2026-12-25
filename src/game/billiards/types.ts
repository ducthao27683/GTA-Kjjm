/**
 * International WPA (World Pool-Billiard Association) Equipment & 8-Ball Solo Match Types.
 * All assets reside in dedicated Billiards folders:
 *   - Models:   /models/shops/game/billiards/
 *   - Textures: /textures/gameshop/Billiards/
 */

export const BILLIARDS_MODELS = {
  tableGlb: '/models/shops/game/billiards/ban_bia_chuyen_nghiep.glb?v=3',
  ballsGlb: '/models/shops/game/billiards/bo_bi_bia_quoc_te.glb?v=4',
  cueGlb: '/models/shops/game/billiards/gay_bia_quoc_te.glb?v=4'
} as const;

export const BILLIARDS_TEXTURES = {
  feltGreen: '/textures/gameshop/Billiards/felt_baize_green.png',
  bronzeWood: '/textures/gameshop/Billiards/gilded_bronze_wood.png',
  cueSplice: '/textures/gameshop/Billiards/cue_ebony_maple_splice.png',
  ballTex: (num: number) =>
    num === 0
      ? '/textures/gameshop/Billiards/ball_00_cue.png'
      : `/textures/gameshop/Billiards/ball_${String(num).padStart(2, '0')}.png`
} as const;

export const BILLIARDS_TABLE_SCALE = 1.28;
export const BILLIARDS_BALL_SCALE = 1.18;
export const BILLIARDS_CUE_SCALE = 1.00;

/** Enlarged Realistic Tournament 9-Foot Regulation Constants (SI units: meters, kilograms, seconds) */
export const WPA_SPECS = {
  ballDiameterM: 0.05715 * BILLIARDS_BALL_SCALE, // ~64.0 mm crisp realistic visibility
  ballRadiusM: 0.028575 * BILLIARDS_BALL_SCALE, // ~32.0 mm
  ballMassKg: 0.170, // 6.0 oz (170 g) cast phenolic resin
  cueLengthM: 1.473 * BILLIARDS_CUE_SCALE, // 1.561 m (58-inch scaled tournament cue)
  cueMassKg: 0.5386, // 19.0 oz (538.6 g) Canadian maple & ebony splice
  cueTipDiameterMm: 12.75, // 12.75 mm multi-layer leather tip
  playLengthX: 2.54 * BILLIARDS_TABLE_SCALE, // 2.9972 m between end cushion noses
  playWidthZ: 1.27 * BILLIARDS_TABLE_SCALE, // 1.4986 m between side cushion noses
  halfLengthX: 1.27 * BILLIARDS_TABLE_SCALE, // 1.4986 m
  halfWidthZ: 0.635 * BILLIARDS_TABLE_SCALE, // 0.7493 m
  outerApronHalfX: 1.445 * BILLIARDS_TABLE_SCALE, // 1.7051 m outer cabinet half-length
  outerApronHalfZ: 0.810 * BILLIARDS_TABLE_SCALE, // 0.9558 m outer cabinet half-width
  bedTopY: 0.865, // Taller realistic tournament slate bed top height
  railTopY: 0.918, // Top of black wooden cushion rail
  headStringX: -0.635 * BILLIARDS_TABLE_SCALE, // Baulk / Kitchen line (-0.7493 m)
  footSpotX: 0.635 * BILLIARDS_TABLE_SCALE, // Foot spot apex (+0.7493 m)
  cornerPocketMouthM: 0.116 * BILLIARDS_TABLE_SCALE,
  sidePocketMouthM: 0.128 * BILLIARDS_TABLE_SCALE,
  gravity: 9.81
} as const;

export const BALL_REST_Y = WPA_SPECS.bedTopY + WPA_SPECS.ballRadiusM;

export type BallCategory = 'cue' | 'solid' | 'eight' | 'stripe';
export type AssignedGroup = 'unassigned' | 'solids' | 'stripes';
export type TurnOwner = 'player' | 'npc';
export type BilliardsViewMode = 'arena_3d' | 'top_down_aim';
export type BilliardsPlayerStance = 'walking' | 'entering_stance' | 'in_stance';

export type BilliardsPhase =
  | 'loading'
  | 'aiming'
  | 'striking'
  | 'simulating'
  | 'npc_thinking'
  | 'game_over';

export interface WpaBallDefinition {
  number: number;
  category: BallCategory;
  nameVi: string;
  colorHex: string;
}

export const WPA_BALL_CATALOG: readonly WpaBallDefinition[] = [
  { number: 0, category: 'cue', nameVi: 'Bi Cái Trắng', colorHex: '#fcfbf8' },
  { number: 1, category: 'solid', nameVi: 'Bi 1 Vàng', colorHex: '#f5b800' },
  { number: 2, category: 'solid', nameVi: 'Bi 2 Xanh Lam', colorHex: '#0e58d1' },
  { number: 3, category: 'solid', nameVi: 'Bi 3 Đỏ', colorHex: '#e12222' },
  { number: 4, category: 'solid', nameVi: 'Bi 4 Tím', colorHex: '#521d9e' },
  { number: 5, category: 'solid', nameVi: 'Bi 5 Cam', colorHex: '#f96412' },
  { number: 6, category: 'solid', nameVi: 'Bi 6 Lục', colorHex: '#0c7e4b' },
  { number: 7, category: 'solid', nameVi: 'Bi 7 Đỏ Đô', colorHex: '#74161e' },
  { number: 8, category: 'eight', nameVi: 'Bi 8 Đen', colorHex: '#111318' },
  { number: 9, category: 'stripe', nameVi: 'Bi 9 Sọc Vàng', colorHex: '#f5b800' },
  { number: 10, category: 'stripe', nameVi: 'Bi 10 Sọc Lam', colorHex: '#0e58d1' },
  { number: 11, category: 'stripe', nameVi: 'Bi 11 Sọc Đỏ', colorHex: '#e12222' },
  { number: 12, category: 'stripe', nameVi: 'Bi 12 Sọc Tím', colorHex: '#521d9e' },
  { number: 13, category: 'stripe', nameVi: 'Bi 13 Sọc Cam', colorHex: '#f96412' },
  { number: 14, category: 'stripe', nameVi: 'Bi 14 Sọc Lục', colorHex: '#0c7e4b' },
  { number: 15, category: 'stripe', nameVi: 'Bi 15 Sọc Đỏ Đô', colorHex: '#74161e' }
];

export interface BilliardsChallengerNpcSpec {
  id: string;
  name: string;
  level: number;
  avatarEmoji: string;
  accentColor: string;
  modelUrl: string;
  skillAccuracy: number; // 0..1
  potStakeTokens: number;
}

export const BILLIARDS_CHALLENGER_ROSTER: readonly BilliardsChallengerNpcSpec[] = [
  {
    id: 'challenger-minh',
    name: 'Minh Cơ Thủ',
    level: 47,
    avatarEmoji: '🎱',
    accentColor: '#3b82f6',
    modelUrl: '/models/npcs/npc3.glb',
    skillAccuracy: 0.84,
    potStakeTokens: 20
  },
  {
    id: 'challenger-linh',
    name: 'Linh Kate',
    level: 56,
    avatarEmoji: '✨',
    accentColor: '#10b981',
    modelUrl: '/models/npcs/npc5.glb',
    skillAccuracy: 0.88,
    potStakeTokens: 30
  },
  {
    id: 'challenger-hoang',
    name: 'Hoàng Pro',
    level: 62,
    avatarEmoji: '🔥',
    accentColor: '#f59e0b',
    modelUrl: '/models/npcs/npc7.glb',
    skillAccuracy: 0.91,
    potStakeTokens: 40
  },
  {
    id: 'challenger-vy',
    name: 'Thảo Vy',
    level: 43,
    avatarEmoji: '💎',
    accentColor: '#ec4899',
    modelUrl: '/models/npcs/npc4.glb',
    skillAccuracy: 0.80,
    potStakeTokens: 20
  }
];

export type CueHandControlMode = 'idle' | 'hover' | 'aim' | 'pull';

export interface CueHandOverlayState {
  visible: boolean;
  mode: CueHandControlMode;
  x: number;
  y: number;
  angleDeg: number;
}

export interface BilliardsHudSnapshot {
  phase: BilliardsPhase;
  turn: TurnOwner;
  viewMode: BilliardsViewMode;
  playerStance: BilliardsPlayerStance;
  /** True when the player is walking near the white cue ball (`balls[0]`) and can tap "Vào Thế" */
  nearCueBall: boolean;
  /** Interactive Hand-on-Cue aiming & pulling state */
  cueHand: CueHandOverlayState;
  isBreakShot: boolean;
  ballInHand: boolean;
  playerName: string;
  playerLevel: number;
  npc: BilliardsChallengerNpcSpec;
  playerGroup: AssignedGroup;
  npcGroup: AssignedGroup;
  /** Remaining target ball numbers on table for Player's 7 HUD slots */
  playerTargetBalls: number[];
  /** Remaining target ball numbers on table for NPC's 7 HUD slots */
  npcTargetBalls: number[];
  /** Balls potted by Player */
  playerPottedCount: number;
  /** Balls potted by NPC */
  npcPottedCount: number;
  /** Match points (100 per legal ball + 300 for 8-ball win) */
  playerScore: number;
  npcScore: number;
  /** Ordered list of all pocketed non-cue balls (1..15) */
  collectorRailBalls: number[];
  /** Normalized tip contact offset on cue ball face: spinX (left/right -1..1), spinY (bottom/top -1..1) */
  spinX: number;
  spinY: number;
  /** Cue elevation angle in degrees (3° standard level stroke .. 28° jump/masse chop stroke) */
  elevationDeg: number;
  /** Current pull-back power 0..1 */
  power: number;
  /** Cue ball world XZ coordinates */
  cueBallX: number;
  cueBallZ: number;
  /** Active player posture label from BILLIARDS_PLAYER_POSTURE_DICTIONARY */
  postureLabelVi: string;
  /** Status banner text */
  bannerText: string;
  foulReason: string | null;
  winner: TurnOwner | null;
  winReason: string | null;
}
