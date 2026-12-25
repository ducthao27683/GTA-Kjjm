import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGameStore } from '../store/useGameStore';
import { getGunCabinetById, type GunCabinetMode } from '../scene/gameCenterState';
import { ArcadePovArms3D, type ArcadePovVariant } from './ArcadePovArms3D';

interface FruitSpeciesDef {
  id: string;
  wholeUrl: string;
  halfUrl: string;
  juiceColor: string;
  juiceLight: string;
  radius: number;
  points: number;
}

const FRUIT_SPECIES: readonly FruitSpeciesDef[] = [
  {
    id: 'watermelon',
    wholeUrl: '/textures/gameshop/Shooting/watermelon.png',
    halfUrl: '/textures/gameshop/Shooting/watermelon_half.png',
    juiceColor: '#ef4444',
    juiceLight: '#fca5a5',
    radius: 0.064,
    points: 35
  },
  {
    id: 'pineapple',
    wholeUrl: '/textures/gameshop/Shooting/pineapple.png',
    halfUrl: '/textures/gameshop/Shooting/pineapple_half.png',
    juiceColor: '#facc15',
    juiceLight: '#fef08a',
    radius: 0.066,
    points: 40
  },
  {
    id: 'dragon_fruit',
    wholeUrl: '/textures/gameshop/Shooting/dragon_fruit.png',
    halfUrl: '/textures/gameshop/Shooting/pomegranate_half.png',
    juiceColor: '#ec4899',
    juiceLight: '#fbcfe8',
    radius: 0.060,
    points: 45
  },
  {
    id: 'orange',
    wholeUrl: '/textures/gameshop/Shooting/orange.png',
    halfUrl: '/textures/gameshop/Shooting/orange_half.png',
    juiceColor: '#f97316',
    juiceLight: '#fed7aa',
    radius: 0.052,
    points: 25
  },
  {
    id: 'red_apple',
    wholeUrl: '/textures/gameshop/Shooting/red_apple.png',
    halfUrl: '/textures/gameshop/Shooting/red_apple_half.png',
    juiceColor: '#dc2626',
    juiceLight: '#fecaca',
    radius: 0.052,
    points: 25
  },
  {
    id: 'green_apple',
    wholeUrl: '/textures/gameshop/Shooting/green_apple.png',
    halfUrl: '/textures/gameshop/Shooting/green_apple_half.png',
    juiceColor: '#84cc16',
    juiceLight: '#d9f99d',
    radius: 0.050,
    points: 25
  },
  {
    id: 'banana',
    wholeUrl: '/textures/gameshop/Shooting/banana.png',
    halfUrl: '/textures/gameshop/Shooting/banana_half.png',
    juiceColor: '#fde047',
    juiceLight: '#fef9c3',
    radius: 0.056,
    points: 30
  },
  {
    id: 'kiwi',
    wholeUrl: '/textures/gameshop/Shooting/kiwi.png',
    halfUrl: '/textures/gameshop/Shooting/kiwi_half.png',
    juiceColor: '#65a30d',
    juiceLight: '#bef264',
    radius: 0.046,
    points: 30
  },
  {
    id: 'lemon',
    wholeUrl: '/textures/gameshop/Shooting/lemon.png',
    halfUrl: '/textures/gameshop/Shooting/lemon_half.png',
    juiceColor: '#eab308',
    juiceLight: '#fef08a',
    radius: 0.048,
    points: 25
  },
  {
    id: 'lime',
    wholeUrl: '/textures/gameshop/Shooting/lime.png',
    halfUrl: '/textures/gameshop/Shooting/lime_half.png',
    juiceColor: '#22c55e',
    juiceLight: '#bbf7d0',
    radius: 0.047,
    points: 25
  },
  {
    id: 'pomegranate',
    wholeUrl: '/textures/gameshop/Shooting/pomegranate.png',
    halfUrl: '/textures/gameshop/Shooting/pomegranate_half.png',
    juiceColor: '#be123c',
    juiceLight: '#fda4af',
    radius: 0.050,
    points: 35
  },
  {
    id: 'pear',
    wholeUrl: '/textures/gameshop/Shooting/pear.png',
    halfUrl: '/textures/gameshop/Shooting/pear_half.png',
    juiceColor: '#a3e635',
    juiceLight: '#ecfccb',
    radius: 0.050,
    points: 25
  },
  {
    id: 'strawberry',
    wholeUrl: '/textures/gameshop/Shooting/strawberry.png',
    halfUrl: '/textures/gameshop/Shooting/peach_half.png',
    juiceColor: '#f43f5e',
    juiceLight: '#fecdd3',
    radius: 0.044,
    points: 35
  },
  {
    id: 'bell_pepper',
    wholeUrl: '/textures/gameshop/Shooting/bell_pepper.png',
    halfUrl: '/textures/gameshop/Shooting/coconut_half.png',
    juiceColor: '#fb923c',
    juiceLight: '#ffedd5',
    radius: 0.054,
    points: 30
  }
];

const BLACK_BOMB_URL = '/textures/gameshop/Shooting/black_bomb.png';
const VFX_EXPLOSION_BURST_URL = '/vfx/explosion_burst.webp';
const VFX_EXPLOSION_FIREBALL_URL = '/vfx/explosion_fireball.webp';

interface FlyingObject {
  id: number;
  isBomb: boolean;
  species: FruitSpeciesDef;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  radius: number;
  angle: number;
  spin: number;
}

interface SlicedFruitPiece {
  imgUrl: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  radius: number;
  age: number;
  maxAge: number;
  flipX: boolean;
}

interface JuiceDroplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  age: number;
  maxAge: number;
  isSpark?: boolean;
}

interface JuiceStain {
  x: number;
  y: number;
  radius: number;
  color: string;
  blobs: Array<{ dx: number; dy: number; r: number }>;
  age: number;
  maxAge: number;
}

interface StarHitPopup {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  color: string;
  label: string;
  spikes: Array<{ ang: number; outer: number; inner: number; isRed: boolean }>;
  isBombBlast?: boolean;
}

const POINTS_PER_EARNED_TOKEN = 260;
const ROUND_DURATION_SEC = 60;

type GameRoundPhase = 'playing' | 'bomb_exploding' | 'bomb_lost' | 'finished';

function playShootingSfx(
  kind: 'pistol' | 'sniper' | 'splat' | 'bomb_fuse' | 'bomb_kaboom' | 'reload' | 'token'
) {
  try {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const now = ctx.currentTime;

    if (kind === 'pistol' || kind === 'sniper') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'sniper' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(kind === 'sniper' ? 360 : 560, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + (kind === 'sniper' ? 0.16 : 0.09));
      gain.gain.setValueAtTime(kind === 'sniper' ? 0.16 : 0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
      window.setTimeout(() => void ctx.close(), 260);
    } else if (kind === 'splat') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.11);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
      window.setTimeout(() => void ctx.close(), 220);
    } else if (kind === 'bomb_kaboom') {
      // Deep catastrophic bomb detonation rumble + shock crack!
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(155, now);
      osc.frequency.exponentialRampToValueAtTime(24, now + 0.65);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.70);

      const bufSize = Math.floor(ctx.sampleRate * 0.55);
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.18));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(680, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.28, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      window.setTimeout(() => void ctx.close(), 800);
    } else if (kind === 'bomb_fuse') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.08);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.10);
      window.setTimeout(() => void ctx.close(), 180);
    } else if (kind === 'reload') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.setValueAtTime(940, now + 0.06);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
      window.setTimeout(() => void ctx.close(), 240);
    } else {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.setValueAtTime(1580, now + 0.07);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
      window.setTimeout(() => void ctx.close(), 340);
    }
  } catch {
    // Ignore WebAudio restrictions
  }
}

function makeSpikyRing(count = 14): Array<{ ang: number; outer: number; inner: number; isRed: boolean }> {
  const arr: Array<{ ang: number; outer: number; inner: number; isRed: boolean }> = [];
  for (let i = 0; i < count; i++) {
    const base = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.18;
    arr.push({
      ang: base,
      outer: 0.65 + Math.random() * 0.55,
      inner: 0.20 + Math.random() * 0.18,
      isRed: i % 2 === 0
    });
  }
  return arr;
}

function resolveDefaultPovGun(mode: GunCabinetMode): ArcadePovVariant {
  if (mode === 'ar_sniper') return 'gun_ar_sniper';
  return 'gun_pink_pistol';
}

export function GunStrikeModal() {
  const activeGunCabinetId = useGameStore((s) => s.activeGunCabinetId);
  const standUpFromArcadeSeat = useGameStore((s) => s.standUpFromArcadeSeat);
  const arcadeTokens = useGameStore((s) => s.arcadeTokens);
  const spendArcadeToken = useGameStore((s) => s.spendArcadeToken);
  const awardArcadeTokens = useGameStore((s) => s.awardArcadeTokens);

  const cabinet = getGunCabinetById(activeGunCabinetId);
  const mode: GunCabinetMode = cabinet?.mode ?? 'xshot_pink_pistol';

  const [gunVariant, setGunVariant] = useState<ArcadePovVariant>(() => resolveDefaultPovGun(mode));
  const isSniper = gunVariant === 'gun_ar_sniper';

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<GameRoundPhase>('playing');
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [earnedTokens, setEarnedTokens] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_DURATION_SEC);
  const [ammo, setAmmo] = useState(isSniper ? 12 : 36);
  const [scopeZoom, setScopeZoom] = useState(mode === 'ar_sniper');
  const [aimUi, setAimUi] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [shotSeq, setShotSeq] = useState(0);
  const [coinSeq, setCoinSeq] = useState(1);
  const [winTokenSeq, setWinTokenSeq] = useState(0);

  // Preload all 28 extracted fruit, sliced-half, black-bomb & shared /vfx/ explosion sprites once
  const imageCache = useMemo(() => {
    const map = new Map<string, HTMLImageElement>();
    const urls = new Set<string>([
      BLACK_BOMB_URL,
      VFX_EXPLOSION_BURST_URL,
      VFX_EXPLOSION_FIREBALL_URL
    ]);
    for (const sp of FRUIT_SPECIES) {
      urls.add(sp.wholeUrl);
      urls.add(sp.halfUrl);
    }
    urls.forEach((url) => {
      const img = new Image();
      img.src = url;
      map.set(url, img);
    });
    return map;
  }, []);

  const stateRef = useRef({
    phase: 'playing' as GameRoundPhase,
    aimX: 0.5,
    aimY: 0.42,
    muzzleFlash: 0,
    bombWhiteFlash: 0,
    shake: 0,
    score: 0,
    nextTokenMilestone: POINTS_PER_EARNED_TOKEN,
    earnedTokens: 0,
    ammo: isSniper ? 12 : 36,
    maxAmmo: isSniper ? 12 : 36,
    combo: 0,
    lastHitAt: 0,
    objects: [] as FlyingObject[],
    halves: [] as SlicedFruitPiece[],
    droplets: [] as JuiceDroplet[],
    stains: [] as JuiceStain[],
    popups: [] as StarHitPopup[],
    nextId: 1,
    waveTimer: 0.25,
    holdingFire: false,
    fireCooldown: 0,
    scopeZoom: mode === 'ar_sniper',
    bombExplodeTimer: 0
  });

  const resetRoundState = useCallback(
    (nextVariant: ArcadePovVariant, zoomDefault: boolean) => {
      const maxA = nextVariant === 'gun_ar_sniper' ? 12 : 36;
      stateRef.current = {
        phase: 'playing',
        aimX: 0.5,
        aimY: 0.42,
        muzzleFlash: 0,
        bombWhiteFlash: 0,
        shake: 0,
        score: 0,
        nextTokenMilestone: POINTS_PER_EARNED_TOKEN,
        earnedTokens: 0,
        ammo: maxA,
        maxAmmo: maxA,
        combo: 0,
        lastHitAt: 0,
        objects: [],
        halves: [],
        droplets: [],
        stains: [],
        popups: [],
        nextId: 1,
        waveTimer: 0.2,
        holdingFire: false,
        fireCooldown: 0,
        scopeZoom: zoomDefault,
        bombExplodeTimer: 0
      };
      setPhase('playing');
      setScore(0);
      setEarnedTokens(0);
      setTimeLeft(ROUND_DURATION_SEC);
      setAmmo(maxA);
      setScopeZoom(zoomDefault);
    },
    []
  );

  useEffect(() => {
    if (!activeGunCabinetId) return;
    const defGun = resolveDefaultPovGun(mode);
    setGunVariant(defGun);
    resetRoundState(defGun, mode === 'ar_sniper');
    setCoinSeq((c) => c + 1);
  }, [activeGunCabinetId, mode, resetRoundState]);

  const addScoreAndCheckTokens = useCallback(
    (pts: number, ex: number, ey: number, col: string, comboCount: number) => {
      const s = stateRef.current;
      s.score += pts;
      setScore(s.score);
      setBestScore((prev) => Math.max(prev, s.score));

      s.popups.push({
        x: ex,
        y: ey,
        age: 0,
        maxAge: 0.48,
        color: col,
        label: comboCount >= 3 ? `COMBO x${comboCount}  +${pts}` : `+${pts}`,
        spikes: makeSpikyRing(15)
      });

      while (s.score >= s.nextTokenMilestone) {
        s.nextTokenMilestone += POINTS_PER_EARNED_TOKEN;
        s.earnedTokens += 1;
        setEarnedTokens(s.earnedTokens);
        setWinTokenSeq((w) => w + 1);
        playShootingSfx('token');
        awardArcadeTokens(1, '🍉 Bắn hoa quả siêu hạng! +1 Xèng!');
        s.popups.push({
          x: ex,
          y: Math.max(0.14, ey - 0.07),
          age: 0,
          maxAge: 0.72,
          color: '#fde047',
          label: '+1 XÈNG!',
          spikes: makeSpikyRing(17)
        });
      }
    },
    [awardArcadeTokens]
  );

  const triggerBlackBombCatastrophe = useCallback((bx: number, by: number) => {
    const s = stateRef.current;
    s.phase = 'bomb_exploding';
    s.holdingFire = false;
    s.bombExplodeTimer = 0.62;
    s.bombWhiteFlash = 1.0;
    s.shake = 28;
    setPhase('bomb_exploding');
    playShootingSfx('bomb_kaboom');

    s.popups.push({
      x: bx,
      y: by,
      age: 0,
      maxAge: 0.65,
      color: '#ef4444',
      label: '💥 BOOM!',
      spikes: makeSpikyRing(21),
      isBombBlast: true
    });

    // Blast 36 fiery red-yellow embers & dark smoke particles radially from the exploded black bomb
    for (let k = 0; k < 36; k++) {
      const ang = (k / 36) * Math.PI * 2 + Math.random() * 0.2;
      const spd = 0.22 + Math.random() * 0.68;
      const isSmoke = k % 3 === 0;
      s.droplets.push({
        x: bx,
        y: by,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: isSmoke ? 14 + Math.random() * 16 : 4 + Math.random() * 6,
        color: isSmoke ? 'rgba(30, 41, 59, 0.85)' : k % 2 === 0 ? '#ff2626' : '#fde047',
        age: 0,
        maxAge: 0.52 + Math.random() * 0.35,
        isSpark: !isSmoke
      });
    }
    s.objects = [];
  }, []);

  const fireShot = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== 'playing') return;
    if (s.ammo <= 0) {
      playShootingSfx('reload');
      s.ammo = s.maxAmmo;
      setAmmo(s.ammo);
      return;
    }

    s.ammo -= 1;
    setAmmo(s.ammo);
    s.muzzleFlash = 1;
    s.shake = isSniper ? 6.5 : 3.5;
    setShotSeq((q) => q + 1);
    playShootingSfx(isSniper ? 'sniper' : 'pistol');

    // Check hit against flying objects (check bombs & fruits near aim reticle!)
    const hitPad = isSniper && s.scopeZoom ? 1.24 : 1.16;
    let hitTarget: FlyingObject | null = null;
    let hitIndex = -1;
    let bestDist = Infinity;

    for (let i = s.objects.length - 1; i >= 0; i--) {
      const obj = s.objects[i];
      const dist = Math.hypot(obj.x - s.aimX, obj.y - s.aimY);
      if (dist <= obj.radius * hitPad && dist < bestDist) {
        bestDist = dist;
        hitTarget = obj;
        hitIndex = i;
      }
    }

    if (!hitTarget) {
      // Missed shot: NO explosion in empty air (only subtle tiny tracer glint at crosshair)
      s.combo = 0;
      return;
    }

    if (hitTarget.isBomb) {
      // Shot the forbidden Black Bomb -> Explodes & Immediate Loss!
      triggerBlackBombCatastrophe(hitTarget.x, hitTarget.y);
      return;
    }

    // Sliced & blasted a delicious fruit!
    playShootingSfx('splat');
    const nowSec = performance.now() * 0.001;
    if (nowSec - s.lastHitAt < 0.95) {
      s.combo += 1;
    } else {
      s.combo = 1;
    }
    s.lastHitAt = nowSec;

    const sp = hitTarget.species;
    const bonusPts = Math.round(sp.points * (1 + Math.min(1.2, (s.combo - 1) * 0.15)));
    addScoreAndCheckTokens(bonusPts, hitTarget.x, hitTarget.y, sp.juiceLight, s.combo);

    // Background juice splatter stain (fades cleanly)
    const blobs: Array<{ dx: number; dy: number; r: number }> = [];
    for (let b = 0; b < 6; b++) {
      const ba = (b / 6) * Math.PI * 2 + Math.random() * 0.6;
      const bd = (0.3 + Math.random() * 0.7) * sp.radius;
      blobs.push({
        dx: Math.cos(ba) * bd,
        dy: Math.sin(ba) * bd,
        r: (0.22 + Math.random() * 0.35) * sp.radius
      });
    }
    if (s.stains.length > 14) s.stains.shift();
    s.stains.push({
      x: hitTarget.x,
      y: hitTarget.y,
      radius: sp.radius * 0.78,
      color: sp.juiceColor,
      blobs,
      age: 0,
      maxAge: 2.2
    });

    // Spawn 2 rotating sliced fruit halves flying apart!
    for (const dir of [-1, 1] as const) {
      s.halves.push({
        imgUrl: sp.halfUrl,
        x: hitTarget.x + dir * 0.014,
        y: hitTarget.y,
        vx: hitTarget.vx * 0.5 + dir * (0.11 + Math.random() * 0.08),
        vy: Math.min(-0.08, hitTarget.vy * 0.4) - Math.random() * 0.09,
        angle: hitTarget.angle + dir * 0.25,
        spin: dir * (4.2 + Math.random() * 3.5),
        radius: hitTarget.radius * 0.88,
        age: 0,
        maxAge: 1.35,
        flipX: dir < 0
      });
    }

    // Spawn juicy droplets + golden/red spark glints
    for (let d = 0; d < 14; d++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.09 + Math.random() * 0.34;
      const isSpark = d < 4;
      s.droplets.push({
        x: hitTarget.x,
        y: hitTarget.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.06,
        size: isSpark ? 3.2 : 3.5 + Math.random() * 4.8,
        color: isSpark ? (d % 2 === 0 ? '#fde047' : '#ff2626') : d % 2 === 0 ? sp.juiceColor : sp.juiceLight,
        age: 0,
        maxAge: 0.34 + Math.random() * 0.28,
        isSpark
      });
    }

    s.objects.splice(hitIndex, 1);
  }, [addScoreAndCheckTokens, isSniper, triggerBlackBombCatastrophe]);

  const handleReload = () => {
    const s = stateRef.current;
    if (s.phase !== 'playing') return;
    playShootingSfx('reload');
    s.ammo = s.maxAmmo;
    setAmmo(s.ammo);
  };

  const toggleWeaponVariant = () => {
    const next: ArcadePovVariant =
      gunVariant === 'gun_pink_pistol' ? 'gun_ar_sniper' : 'gun_pink_pistol';
    setGunVariant(next);
    const maxA = next === 'gun_ar_sniper' ? 12 : 36;
    stateRef.current.maxAmmo = maxA;
    stateRef.current.ammo = maxA;
    setAmmo(maxA);
    const nextZoom = next === 'gun_ar_sniper';
    stateRef.current.scopeZoom = nextZoom;
    setScopeZoom(nextZoom);
    playShootingSfx('reload');
  };

  const startNextTokenRound = () => {
    if (!spendArcadeToken(1)) return;
    setCoinSeq((c) => c + 1);
    resetRoundState(gunVariant, scopeZoom);
  };

  // Round 60s countdown timer (only runs while playing)
  useEffect(() => {
    if (!activeGunCabinetId || phase !== 'playing') return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          stateRef.current.phase = 'finished';
          setPhase('finished');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeGunCabinetId, phase]);

  // 60/120Hz Arcade Fruit & Black-Bomb Physics + Canvas Renderer
  useEffect(() => {
    if (!activeGunCabinetId) return;
    let raf = 0;
    let last = performance.now();

    const spawnFruitAndBombWave = () => {
      const s = stateRef.current;
      const count = 2 + Math.floor(Math.random() * 3); // 2..4 flying fruits per wave
      const activeBombs = s.objects.filter((o) => o.isBomb).length;
      const includeBomb = activeBombs < 2 && Math.random() < 0.34;
      const bombSlot = includeBomb ? Math.floor(Math.random() * count) : -1;

      for (let i = 0; i < count; i++) {
        if (s.objects.length >= 13) break;
        const isBomb = i === bombSlot;
        const sp = FRUIT_SPECIES[Math.floor(Math.random() * FRUIT_SPECIES.length)];

        // Varied trajectories: bottom parabolic toss (65%), side high-arc glide (25%), top-angled drop (10%)
        const pattern = Math.random();
        let x = 0.5;
        let y = 0.92;
        let vx = 0;
        let vy = -0.65;
        let gravity = 0.54;

        if (pattern < 0.64) {
          // Classic Fruit Ninja upward arc from bottom!
          x = 0.14 + Math.random() * 0.72;
          y = 0.88 + i * 0.04;
          const targetPeakX = 0.24 + Math.random() * 0.52;
          vx = (targetPeakX - x) * (0.65 + Math.random() * 0.25);
          vy = -(0.62 + Math.random() * 0.22);
          gravity = 0.50;
        } else if (pattern < 0.88) {
          // Side-to-side sweeping arc across upper/mid screen
          const fromLeft = Math.random() < 0.5;
          x = fromLeft ? -0.05 : 1.05;
          y = 0.26 + Math.random() * 0.36;
          vx = (fromLeft ? 1 : -1) * (0.28 + Math.random() * 0.18);
          vy = -(0.22 + Math.random() * 0.14);
          gravity = 0.34;
        } else {
          // Falling fruit cascade from upper canopy
          x = 0.16 + Math.random() * 0.68;
          y = -0.06;
          vx = (Math.random() - 0.5) * 0.22;
          vy = 0.08 + Math.random() * 0.12;
          gravity = 0.30;
        }

        s.objects.push({
          id: s.nextId++,
          isBomb,
          species: sp,
          x,
          y,
          vx,
          vy,
          gravity,
          radius: isBomb ? 0.058 : sp.radius,
          angle: (Math.random() - 0.5) * 0.8,
          spin: (Math.random() < 0.5 ? -1 : 1) * (1.4 + Math.random() * 2.4)
        });

        if (isBomb) {
          playShootingSfx('bomb_fuse');
        }
      }
    };

    const tick = (now: number) => {
      raf = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const s = stateRef.current;

      if (s.phase === 'bomb_exploding') {
        s.bombExplodeTimer -= dt;
        if (s.bombExplodeTimer <= 0) {
          s.phase = 'bomb_lost';
          setPhase('bomb_lost');
        }
      }

      if (s.phase === 'playing') {
        s.waveTimer -= dt;
        if (s.waveTimer <= 0) {
          spawnFruitAndBombWave();
          s.waveTimer = 1.15 + Math.random() * 0.55;
        }

        if (s.holdingFire) {
          s.fireCooldown -= dt;
          if (s.fireCooldown <= 0) {
            fireShot();
            s.fireCooldown = isSniper ? 0.36 : 0.14;
          }
        }

        for (let i = s.objects.length - 1; i >= 0; i--) {
          const obj = s.objects[i];
          obj.x += obj.vx * dt;
          obj.y += obj.vy * dt;
          obj.vy += obj.gravity * dt;
          obj.angle += obj.spin * dt;

          // Emit live sizzling fuse sparks & smoke trail on every flying Black Bomb!
          if (obj.isBomb && Math.random() < 0.65) {
            const fuseDirA = obj.angle + Math.PI * 0.78;
            const fx = obj.x + Math.cos(fuseDirA) * obj.radius * 0.86;
            const fy = obj.y + Math.sin(fuseDirA) * obj.radius * 0.86;
            s.droplets.push({
              x: fx,
              y: fy,
              vx: (Math.random() - 0.5) * 0.12,
              vy: -0.05 + (Math.random() - 0.5) * 0.10,
              size: Math.random() < 0.5 ? 3.2 : 6.0,
              color: Math.random() < 0.6 ? '#fde047' : 'rgba(226, 232, 240, 0.55)',
              age: 0,
              maxAge: 0.24,
              isSpark: true
            });
          }

          if (obj.x < -0.16 || obj.x > 1.16 || (obj.y > 1.05 && obj.vy > 0)) {
            s.objects.splice(i, 1);
          }
        }
      }

      // Update sliced fruit halves
      for (let i = s.halves.length - 1; i >= 0; i--) {
        const hf = s.halves[i];
        hf.age += dt;
        hf.x += hf.vx * dt;
        hf.y += hf.vy * dt;
        hf.vy += 0.62 * dt;
        hf.angle += hf.spin * dt;
        if (hf.age >= hf.maxAge || hf.y > 1.15) {
          s.halves.splice(i, 1);
        }
      }

      // Update juice droplets & bomb embers
      for (let i = s.droplets.length - 1; i >= 0; i--) {
        const dp = s.droplets[i];
        dp.age += dt;
        dp.x += dp.vx * dt;
        dp.y += dp.vy * dt;
        if (!dp.isSpark) dp.vy += 0.45 * dt;
        if (dp.age >= dp.maxAge) {
          s.droplets.splice(i, 1);
        }
      }

      // Update background juice stains
      for (let i = s.stains.length - 1; i >= 0; i--) {
        s.stains[i].age += dt;
        if (s.stains[i].age >= s.stains[i].maxAge) {
          s.stains.splice(i, 1);
        }
      }

      // Update spiky starburst hit popups
      for (let i = s.popups.length - 1; i >= 0; i--) {
        s.popups[i].age += dt;
        if (s.popups[i].age >= s.popups[i].maxAge) {
          s.popups.splice(i, 1);
        }
      }

      s.muzzleFlash = Math.max(0, s.muzzleFlash - dt * 11);
      s.bombWhiteFlash = Math.max(0, s.bombWhiteFlash - dt * 2.4);
      s.shake = Math.max(0, s.shake - dt * 36);

      ctx.save();
      if (s.shake > 0.25) {
        ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);
      }

      // Vibrant Arcade Fruit-Dojo / Neon Shooting Arena Backdrop
      const bgGrad = ctx.createRadialGradient(
        w * 0.5,
        h * 0.38,
        30,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.85
      );
      if (mode === 'ar_sniper') {
        bgGrad.addColorStop(0, '#0f385a');
        bgGrad.addColorStop(0.55, '#082038');
        bgGrad.addColorStop(1, '#030b17');
      } else if (mode === 'gun_strike_turret') {
        bgGrad.addColorStop(0, '#4a2c12');
        bgGrad.addColorStop(0.55, '#291809');
        bgGrad.addColorStop(1, '#120a04');
      } else {
        bgGrad.addColorStop(0, '#124e78');
        bgGrad.addColorStop(0.55, '#0b2545');
        bgGrad.addColorStop(1, '#061124');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle dynamic starburst rays (like "Chém Hoa Quả 2" Image 1 & Dojo Image 3!)
      ctx.save();
      ctx.translate(w * 0.5, h * 0.42);
      const raySpin = now * 0.00008;
      for (let r = 0; r < 18; r++) {
        ctx.save();
        ctx.rotate(raySpin + (r * Math.PI * 2) / 18);
        ctx.fillStyle = r % 2 === 0 ? 'rgba(255, 255, 255, 0.035)' : 'rgba(56, 189, 248, 0.025)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-36, Math.max(w, h));
        ctx.lineTo(36, Math.max(w, h));
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      const minDim = Math.min(w, h);

      // 1. Fading colorful fruit juice splatters on the backdrop
      for (const st of s.stains) {
        const alpha = (1 - st.age / st.maxAge) * 0.46;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = st.color;
        ctx.beginPath();
        ctx.arc(st.x * w, st.y * h, st.radius * minDim, 0, Math.PI * 2);
        ctx.fill();
        for (const bl of st.blobs) {
          ctx.beginPath();
          ctx.arc((st.x + bl.dx) * w, (st.y + bl.dy) * h, bl.r * minDim, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 2. Tumbling sliced fruit halves
      for (const hf of s.halves) {
        const img = imageCache.get(hf.imgUrl);
        const px = hf.x * w;
        const py = hf.y * h;
        const pr = hf.radius * minDim;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - (hf.age / hf.maxAge) * 0.85);
        ctx.translate(px, py);
        ctx.rotate(hf.angle);
        if (hf.flipX) ctx.scale(-1, 1);
        if (img && img.complete && img.naturalWidth > 0) {
          const aspect = img.naturalHeight / img.naturalWidth;
          const dw = pr * 2.1;
          const dh = dw * aspect;
          ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
        }
        ctx.restore();
      }

      // 3. Active flying Whole Fruits & Forbidden Black Bombs
      for (const obj of s.objects) {
        const px = obj.x * w;
        const py = obj.y * h;
        const pr = obj.radius * minDim;
        const imgUrl = obj.isBomb ? BLACK_BOMB_URL : obj.species.wholeUrl;
        const img = imageCache.get(imgUrl);

        ctx.save();
        ctx.translate(px, py);

        if (obj.isBomb) {
          // Pulsing red warning aura around the Black Bomb!
          const pulse = 0.88 + Math.sin(now * 0.016) * 0.16;
          const aura = ctx.createRadialGradient(0, 0, pr * 0.35, 0, 0, pr * 1.45 * pulse);
          aura.addColorStop(0, 'rgba(239, 68, 68, 0.38)');
          aura.addColorStop(1, 'rgba(239, 68, 68, 0)');
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(0, 0, pr * 1.45 * pulse, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.rotate(obj.angle);
        if (img && img.complete && img.naturalWidth > 0) {
          const aspect = img.naturalHeight / img.naturalWidth;
          const maxSide = pr * 2.25;
          const dw = aspect >= 1 ? maxSide / aspect : maxSide;
          const dh = aspect >= 1 ? maxSide : maxSide * aspect;
          ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
        } else {
          ctx.fillStyle = obj.isBomb ? '#111827' : obj.species.juiceColor;
          ctx.beginPath();
          ctx.arc(0, 0, pr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 4. Juice droplets, fuse sparks & bomb embers
      for (const dp of s.droplets) {
        const p = dp.age / dp.maxAge;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - p);
        ctx.fillStyle = dp.color;
        ctx.beginPath();
        ctx.arc(dp.x * w, dp.y * h, dp.size * (1 - p * 0.35), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 5. Shared /vfx/ Explosion Sprite Bursts (explosion_burst.webp + explosion_fireball.webp on bomb blast!)
      const vfxBurstImg = imageCache.get(VFX_EXPLOSION_BURST_URL);
      const vfxFireballImg = imageCache.get(VFX_EXPLOSION_FIREBALL_URL);
      for (const fx of s.popups) {
        const p = fx.age / fx.maxAge;
        const ex = fx.x * w;
        const ey = fx.y * h;
        const baseR = fx.isBombBlast ? 76 + p * 190 : 28 + p * 44;

        ctx.save();
        ctx.translate(ex, ey);
        ctx.globalAlpha = Math.max(0, 1 - p * 0.92);
        ctx.globalCompositeOperation = 'lighter';

        if (fx.isBombBlast && vfxFireballImg && vfxFireballImg.complete && vfxFireballImg.naturalWidth > 0) {
          ctx.save();
          ctx.rotate(p * 1.1);
          const dFire = baseR * 2.25;
          ctx.drawImage(vfxFireballImg, -dFire * 0.5, -dFire * 0.5, dFire, dFire);
          ctx.restore();
        }
        if (vfxBurstImg && vfxBurstImg.complete && vfxBurstImg.naturalWidth > 0) {
          ctx.save();
          ctx.rotate(-p * 0.75 + (fx.spikes[0]?.ang ?? 0));
          const dBurst = baseR * (fx.isBombBlast ? 1.85 : 1.75);
          ctx.drawImage(vfxBurstImg, -dBurst * 0.5, -dBurst * 0.5, dBurst, dBurst);
          ctx.restore();
        }
        ctx.restore();

        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - p * 0.92);
        ctx.font = fx.isBombBlast
          ? '900 34px "Arial Black", sans-serif'
          : '900 20px "Arial Black", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(9, 9, 11, 0.85)';
        ctx.strokeText(fx.label, ex, ey - 10 - p * 34);
        ctx.fillStyle = fx.color;
        ctx.fillText(fx.label, ex, ey - 10 - p * 34);
        ctx.restore();
      }

      // 6. Blinding red-white screen flash when a Black Bomb explodes
      if (s.bombWhiteFlash > 0.01) {
        ctx.fillStyle = `rgba(255, 80, 50, ${s.bombWhiteFlash * 0.58})`;
        ctx.fillRect(0, 0, w, h);
      }

      // 7. Precision Crosshair / Optical Sniper Scope Reticle
      const cx = s.aimX * w;
      const cy = s.aimY * h;
      if (s.muzzleFlash > 0.1) {
        ctx.fillStyle = `rgba(254, 240, 138, ${s.muzzleFlash * 0.65})`;
        ctx.beginPath();
        ctx.arc(cx, cy, 12 * s.muzzleFlash, 0, Math.PI * 2);
        ctx.fill();
      }

      if (s.scopeZoom) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.92)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 58, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx - 66, cy);
        ctx.lineTo(cx + 66, cy);
        ctx.moveTo(cx, cy - 66);
        ctx.lineTo(cx, cy + 66);
        ctx.stroke();
        for (const tickOff of [-36, -18, 18, 36]) {
          ctx.beginPath();
          ctx.moveTo(cx + tickOff, cy - 4);
          ctx.lineTo(cx + tickOff, cy + 4);
          ctx.moveTo(cx - 4, cy + tickOff);
          ctx.lineTo(cx + 4, cy + tickOff);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.strokeStyle = gunVariant === 'gun_pink_pistol' ? '#f472b6' : '#38bdf8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.moveTo(cx - 25, cy);
      ctx.lineTo(cx - 7, cy);
      ctx.moveTo(cx + 7, cy);
      ctx.lineTo(cx + 25, cy);
      ctx.moveTo(cx, cy - 25);
      ctx.lineTo(cx, cy - 7);
      ctx.moveTo(cx, cy + 7);
      ctx.lineTo(cx, cy + 25);
      ctx.stroke();

      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(cx, cy, 2.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [activeGunCabinetId, fireShot, gunVariant, imageCache, isSniper, mode]);

  if (!activeGunCabinetId || !cabinet) return null;

  const updatePointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0.03, Math.min(0.97, (clientX - rect.left) / rect.width));
    const ny = Math.max(0.05, Math.min(0.86, (clientY - rect.top) / rect.height));
    stateRef.current.aimX = nx;
    stateRef.current.aimY = ny;
    setAimUi({ x: (nx - 0.5) * 2, y: (ny - 0.45) * 2 });
  };

  return (
    <div
      className="gun-arcade-overlay"
      role="dialog"
      aria-label={cabinet.label}
      data-testid="gun-arcade-modal"
    >
      {/* Full-Bleed 100vw × 100dvh Fruit-Shooting Canvas */}
      <canvas
        ref={canvasRef}
        className="gun-canvas-full"
        onPointerMove={(e) => updatePointer(e.clientX, e.clientY)}
        onPointerDown={(e) => {
          updatePointer(e.clientX, e.clientY);
          if (phase === 'playing') {
            stateRef.current.holdingFire = true;
            fireShot();
          }
        }}
        onPointerUp={() => {
          stateRef.current.holdingFire = false;
        }}
        onPointerCancel={() => {
          stateRef.current.holdingFire = false;
        }}
      />

      {/* Top-Left Boxless Fruit Score & Timer (exact Fruit Ninja / Arcade style!) */}
      <div className="gun-hud-topleft">
        <div className="gun-fruit-score-line">
          <span className="gun-fruit-icon">🍉</span>
          <span className="gun-fruit-score-num">{score}</span>
        </div>
        <div className="gun-fruit-sub-line">
          <span>⏱ {timeLeft}s</span>
          <span>🪙 {arcadeTokens}</span>
          {bestScore > 0 && <span>★ {bestScore}</span>}
        </div>
      </div>

      {/* Top-Right Circular Exit / Stand-Up Icon Button ("X") */}
      <button
        type="button"
        className="gun-corner-x-btn"
        data-testid="gun-arcade-standup-btn"
        title="Đứng lên (Dừng chơi)"
        onClick={standUpFromArcadeSeat}
      >
        ✕
      </button>

      {/* First-Person 3D Kjjm Arms & Hands Gripping Pink Pistol or Scoped AR Sniper Rifle! */}
      <ArcadePovArms3D
        variant={gunVariant}
        accentColor={gunVariant === 'gun_pink_pistol' ? '#ec4899' : '#38bdf8'}
        joyX={aimUi.x}
        joyY={aimUi.y}
        pressSeq={shotSeq}
        coinSeq={coinSeq}
        winTokenSeq={winTokenSeq}
      />

      {/* Clean Boxless Remaining Ammo Count Floating Directly Below Gun */}
      <div className="gun-under-ammo-num">{ammo}</div>

      {/* Bottom-Left Floating Icon Controls: Switch Gun (Pink Pistol <-> Sniper Rifle) & Scope Zoom */}
      <div className="gun-side-icons is-left">
        <button
          type="button"
          className={`gun-round-icon-btn${gunVariant === 'gun_pink_pistol' ? ' is-pink' : ' is-sniper'}`}
          title={
            gunVariant === 'gun_pink_pistol'
              ? 'Đổi sang Súng trường ngắm'
              : 'Đổi sang Súng lục hồng'
          }
          disabled={phase !== 'playing'}
          onClick={toggleWeaponVariant}
        >
          {gunVariant === 'gun_pink_pistol' ? '🔫' : '🎯'}
        </button>
        <button
          type="button"
          className={`gun-round-icon-btn${scopeZoom ? ' is-active' : ''}`}
          title="Ống ngắm chuẩn xác"
          disabled={phase !== 'playing'}
          onClick={() => {
            const next = !scopeZoom;
            setScopeZoom(next);
            stateRef.current.scopeZoom = next;
          }}
        >
          🔍
        </button>
      </div>

      {/* Bottom-Right Floating Icon Controls: Reload & Rapid Fire */}
      <div className="gun-side-icons is-right">
        <button
          type="button"
          className="gun-round-icon-btn"
          title="Nạp đạn"
          disabled={phase !== 'playing'}
          onClick={handleReload}
        >
          🔄
        </button>
        <button
          type="button"
          className="gun-round-icon-btn is-fire"
          title="Bắn"
          disabled={phase !== 'playing'}
          onPointerDown={() => {
            stateRef.current.holdingFire = true;
            fireShot();
          }}
          onPointerUp={() => {
            stateRef.current.holdingFire = false;
          }}
          onPointerLeave={() => {
            stateRef.current.holdingFire = false;
          }}
        >
          🔥
        </button>
      </div>

      {/* End-of-Round OR Black-Bomb Explosion Defeat Modal -> Must Insert 1 Xèng to Play Again! */}
      {(phase === 'bomb_lost' || phase === 'finished') && (
        <div className="gun-center-card" style={{ zIndex: 96 }}>
          {phase === 'bomb_lost' ? (
            <>
              <h2 className="is-danger">💣 TRÚNG BOM ĐEN — NỔ THUA!</h2>
              <p>
                Điểm đạt được: <strong>{score}</strong> · Xèng thưởng: <strong>+{earnedTokens}</strong>
              </p>
            </>
          ) : (
            <>
              <h2>🏆 HẾT GIỜ LƯỢT XÈNG!</h2>
              <p>
                Điểm đạt được: <strong>{score}</strong> · Xèng thưởng: <strong>+{earnedTokens}</strong>
              </p>
            </>
          )}
          <div className="gun-start-btns">
            <button
              type="button"
              className="gc-btn is-gold"
              disabled={arcadeTokens < 1}
              onClick={startNextTokenRound}
            >
              {arcadeTokens >= 1
                ? `🪙 +1 (${arcadeTokens})`
                : '🪙 0'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
