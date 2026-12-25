import { useEffect, useMemo, useRef, useState } from 'react';
import { BilliardsEngine } from '../game/billiards/BilliardsEngine';
import {
  BILLIARDS_CHALLENGER_ROSTER,
  WPA_BALL_CATALOG,
  type BilliardsHudSnapshot
} from '../game/billiards/types';
import { setFocusedMinigameVramMode } from '../scene/MallLodEngine';
import { useGameStore } from '../store/useGameStore';

/** Glossy 3D-shaded mini pool ball icon inside the 7 HUD target slots */
function MiniPoolBallBadge({
  ballNumber,
  size = 22
}: {
  ballNumber: number;
  size?: number;
}) {
  const meta = WPA_BALL_CATALOG[ballNumber] ?? WPA_BALL_CATALOG[1];
  const isStripe = meta.category === 'stripe';
  const bg = isStripe
    ? `linear-gradient(180deg, #faf5e6 0%, #faf5e6 22%, ${meta.colorHex} 24%, ${meta.colorHex} 76%, #faf5e6 78%, #faf5e6 100%)`
    : meta.colorHex;

  return (
    <div
      title={meta.nameVi}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: bg,
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow:
          'inset -2px -3px 5px rgba(0,0,0,0.5), inset 1.5px 2px 4px rgba(255,255,255,0.55), 0 1px 4px rgba(0,0,0,0.55)',
        flexShrink: 0,
        userSelect: 'none'
      }}
    >
      <span
        style={{
          width: Math.round(size * 0.54),
          height: Math.round(size * 0.54),
          borderRadius: '50%',
          background: '#faf5e6',
          color: '#0f172a',
          fontSize: Math.max(8, Math.round(size * 0.36)),
          fontWeight: 900,
          lineHeight: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textDecoration: ballNumber === 6 || ballNumber === 9 ? 'underline' : 'none'
        }}
      >
        {ballNumber}
      </span>
    </div>
  );
}

/** Custom SVG Icon: Billiard Player Leaning Forward Cueing a Shot ("hình nghiêng người chọc gậy" — borderless!) */
function LeaningCueistIcon({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      {/* Head */}
      <circle cx="19.5" cy="9.5" r="3.2" fill="#fffbeb" />
      {/* Leaning torso & staggered legs */}
      <path
        d="M9.5 16.5L17.5 13.5L22.5 17.5"
        stroke="#fffbeb"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.8 16.8L7.2 27.5M12.2 17.2L15.4 27.5"
        stroke="#fde68a"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {/* Rear 90-deg bent elbow holding cue butt */}
      <path
        d="M14.2 14.5L12.0 10.2L10.8 17.4"
        stroke="#fffbeb"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Pool cue stick extending across bridge hand toward white cue ball */}
      <line
        x1="7.5"
        y1="17.6"
        x2="28.6"
        y2="18.6"
        stroke="#facc15"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* White cue ball */}
      <circle cx="31.5" cy="18.8" r="2.3" fill="#ffffff" />
    </svg>
  );
}

/** Custom SVG Icon: Crisp Eye Icon for "Ngắm" ("hình con mắt" — borderless!) */
function EyeAimIcon({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path
        d="M3.2 16C6.1 10.3 10.7 7.5 16 7.5C21.3 7.5 25.9 10.3 28.8 16C25.9 21.7 21.3 24.5 16 24.5C10.7 24.5 6.1 21.7 3.2 16Z"
        stroke="#ffffff"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="16" r="4.4" fill="#fde047" />
      <circle cx="16" cy="16" r="1.9" fill="#0f172a" />
      <circle cx="17.4" cy="14.6" r="0.9" fill="#ffffff" />
    </svg>
  );
}

/** Custom SVG Icon: Interactive Hand Gripping Pool Cue Shaft (Open Hand on hover/idle, Closed Fist when aiming/pulling!) */
function CueGripHandSvg({
  closed,
  size = 34
}: {
  closed: boolean;
  size?: number;
}) {
  if (closed) {
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        {/* Curled fingers wrapping tightly around the cue shaft */}
        <rect x="9" y="10" width="18" height="15" rx="6.5" fill="#fde68a" stroke="#78350f" strokeWidth="1.8" />
        <line x1="13.5" y1="10.5" x2="13.5" y2="18.5" stroke="#92400e" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="18" y1="10.2" x2="18" y2="18.5" stroke="#92400e" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="22.5" y1="10.5" x2="22.5" y2="18.5" stroke="#92400e" strokeWidth="1.5" strokeLinecap="round" />
        {/* Thumb locking across fingers */}
        <path
          d="M9.5 18.5C9.5 16.2 12 15.2 16.5 15.5L23.5 16C25.4 16.2 26.2 17.8 25.5 19.4C24.8 21 22.8 21.5 20.5 21.4L12 21C10.2 20.8 9.5 19.8 9.5 18.5Z"
          fill="#fef3c7"
          stroke="#78350f"
          strokeWidth="1.6"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <path
        d="M12.5 16.5V9.5C12.5 8.4 13.4 7.5 14.5 7.5C15.6 7.5 16.5 8.4 16.5 9.5V15M16.5 15V7.8C16.5 6.7 17.4 5.8 18.5 5.8C19.6 5.8 20.5 6.7 20.5 7.8V15M20.5 15V8.8C20.5 7.7 21.4 6.8 22.5 6.8C23.6 6.8 24.5 7.7 24.5 8.8V16.5M24.5 14.5C24.5 13.4 25.4 12.5 26.5 12.5C27.6 12.5 28.5 13.4 28.5 14.5V21.5C28.5 26.2 24.8 29.5 20 29.5H17.5C13.6 29.5 10.6 27.1 9.2 23.6L7.4 19.2C6.9 18.0 7.5 16.7 8.7 16.3C9.8 15.9 11.0 16.4 11.6 17.5L12.5 19.2V16.5Z"
        fill="#fef3c7"
        stroke="#78350f"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BilliardsModal() {
  const isBilliardsOpen = useGameStore((s) => s.isBilliardsOpen);
  const activeBilliardsNpcIndex = useGameStore((s) => s.activeBilliardsNpcIndex);
  const closeBilliardsGame = useGameStore((s) => s.closeBilliardsGame);
  const awardArcadeTokens = useGameStore((s) => s.awardArcadeTokens);
  const activeCharacterProfile = useGameStore((s) => s.activeCharacterProfile);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BilliardsEngine | null>(null);

  const [hud, setHud] = useState<BilliardsHudSnapshot | null>(null);

  // Bottom Control Bar States (Reference Image Style: Roller + Cue-Ball Hit-Spot + Horizontal Cue Power Pull)
  const [rollerOffsetPx, setRollerOffsetPx] = useState(0);
  const rollerPtrIdRef = useRef<number | null>(null);
  const rollerLastXRef = useRef(0);

  const spinCircleRef = useRef<HTMLDivElement | null>(null);
  const spinPtrIdRef = useRef<number | null>(null);

  const cuePullBoxRef = useRef<HTMLDivElement | null>(null);
  const cuePullPtrIdRef = useRef<number | null>(null);
  const cuePullStartXRef = useRef(0);
  const pulledAmountRef = useRef(0);
  const [isPullingCue, setIsPullingCue] = useState(false);

  // 3D Arena Virtual Walk Joystick & WASD/Arrow Keys
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPtrIdRef = useRef<number | null>(null);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const keysPressedRef = useRef<Set<string>>(new Set());

  const playerName = activeCharacterProfile?.name || 'Kjjm';

  const challengerNpc = useMemo(() => {
    const idx = Math.abs(activeBilliardsNpcIndex) % BILLIARDS_CHALLENGER_ROSTER.length;
    return BILLIARDS_CHALLENGER_ROSTER[idx];
  }, [activeBilliardsNpcIndex]);

  // Activate VRAM offloading for distant mall zones while inside focused Billiards 3D screen
  useEffect(() => {
    if (!isBilliardsOpen) {
      setFocusedMinigameVramMode(false);
      return;
    }
    setFocusedMinigameVramMode(true);
    return () => {
      setFocusedMinigameVramMode(false);
    };
  }, [isBilliardsOpen]);

  // Mount BilliardsEngine
  useEffect(() => {
    if (!isBilliardsOpen || !canvasHostRef.current) return;
    const engine = new BilliardsEngine(
      canvasHostRef.current,
      playerName,
      challengerNpc,
      {
        onHudUpdate: (snap) => setHud(snap),
        onMatchWinReward: (tokensWon) => {
          awardArcadeTokens(tokensWon);
        }
      }
    );
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBilliardsOpen, challengerNpc.id]);

  // Keyboard WASD / Arrow movement while walking around the Billiards table in 3D Arena
  useEffect(() => {
    if (!isBilliardsOpen) return;

    const syncKeysToEngine = () => {
      if (joyPtrIdRef.current !== null) return;
      const keys = keysPressedRef.current;
      let kx = 0;
      let ky = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) ky += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) ky -= 1;
      engineRef.current?.setPlayerMoveInput(kx, ky);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'KeyW' ||
        e.code === 'KeyA' ||
        e.code === 'KeyS' ||
        e.code === 'KeyD' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        keysPressedRef.current.add(e.code);
        syncKeysToEngine();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (keysPressedRef.current.delete(e.code)) {
        syncKeysToEngine();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      keysPressedRef.current.clear();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [isBilliardsOpen]);

  if (!isBilliardsOpen) return null;

  const isTopDownAim = hud?.viewMode === 'top_down_aim';
  const canPlayerAimAndShoot =
    isTopDownAim && hud?.phase === 'aiming' && hud?.turn === 'player';
  const livePull = isPullingCue ? pulledAmountRef.current : hud?.power ?? 0;

  // ── 1. Left Control: Fluted Bronze Fine-Aim Roller Handlers ──
  const handleRollerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canPlayerAimAndShoot) return;
    e.stopPropagation();
    rollerPtrIdRef.current = e.pointerId;
    rollerLastXRef.current = e.clientX;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleRollerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== rollerPtrIdRef.current || !canPlayerAimAndShoot) return;
    e.stopPropagation();
    const dx = e.clientX - rollerLastXRef.current;
    rollerLastXRef.current = e.clientX;
    setRollerOffsetPx((prev) => (prev + dx) % 48);
    engineRef.current?.nudgeAim(dx * 0.0024);
  };

  const handleRollerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== rollerPtrIdRef.current) return;
    e.stopPropagation();
    rollerPtrIdRef.current = null;
  };

  // ── 2. Center Control: White Cue-Ball Hit-Spot Circle Handlers ──
  const updateSpinFromPointer = (clientX: number, clientY: number) => {
    const el = spinCircleRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const radius = Math.max(12, rect.width * 0.42);
    const dx = (clientX - (rect.left + rect.width * 0.5)) / radius;
    const dy = -(clientY - (rect.top + rect.height * 0.5)) / radius;
    engineRef.current?.setTipSpin(dx, dy);
  };

  const handleSpinDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canPlayerAimAndShoot) return;
    e.stopPropagation();
    spinPtrIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    updateSpinFromPointer(e.clientX, e.clientY);
  };

  const handleSpinMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== spinPtrIdRef.current || !canPlayerAimAndShoot) return;
    e.stopPropagation();
    updateSpinFromPointer(e.clientX, e.clientY);
  };

  const handleSpinUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== spinPtrIdRef.current) return;
    e.stopPropagation();
    spinPtrIdRef.current = null;
  };

  // ── 3. Right Control: Horizontal 3D Cue-Stick Pull-Back Power Track Handlers ──
  const computeHorizontalCuePull = (clientX: number): number => {
    const el = cuePullBoxRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const maxTravel = Math.max(60, rect.width * 0.66);
    const deltaLeft = cuePullStartXRef.current - clientX;
    // Primary natural pull is leftward (pulling cue back away from right-hand blue tip),
    // while also gracefully supporting rightward drag if user grabbed the far-left butt end!
    const raw =
      deltaLeft >= -6
        ? Math.max(0, deltaLeft) / maxTravel
        : Math.max(0, clientX - cuePullStartXRef.current) / maxTravel;
    return Math.max(0, Math.min(1, raw));
  };

  const handleCuePullDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canPlayerAimAndShoot) return;
    e.stopPropagation();
    cuePullPtrIdRef.current = e.pointerId;
    cuePullStartXRef.current = e.clientX;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setIsPullingCue(true);
    pulledAmountRef.current = 0;
    engineRef.current?.setPullBackPower(0);
  };

  const handleCuePullMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== cuePullPtrIdRef.current || !canPlayerAimAndShoot) return;
    e.stopPropagation();
    const p = computeHorizontalCuePull(e.clientX);
    pulledAmountRef.current = p;
    engineRef.current?.setPullBackPower(p);
  };

  const handleCuePullRelease = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== cuePullPtrIdRef.current) return;
    e.stopPropagation();
    cuePullPtrIdRef.current = null;
    const finalP = pulledAmountRef.current;
    pulledAmountRef.current = 0;
    setIsPullingCue(false);
    if (finalP >= 0.05) {
      engineRef.current?.releasePullAndStrike(finalP);
    } else {
      engineRef.current?.setPullBackPower(0);
    }
  };

  // ── 4. 3D Arena Virtual Walk Joystick Handlers ──
  const updateJoystickFromPointer = (clientX: number, clientY: number) => {
    const base = joyBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    engineRef.current?.setPlayerMoveInput(dx / maxR, -dy / maxR);
  };

  const renderTargetBallDots = (balls: number[]) => {
    const slots = [0, 1, 2, 3, 4, 5, 6];
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
        {slots.map((idx) => {
          const bNum = balls[idx];
          return (
            <div
              key={idx}
              style={{
                width: 21,
                height: 21,
                borderRadius: '50%',
                background: 'rgba(10, 8, 6, 0.72)',
                border: '1px solid rgba(212, 175, 55, 0.28)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              {bNum !== undefined ? <MiniPoolBallBadge ballNumber={bNum} size={19} /> : null}
            </div>
          );
        })}
      </div>
    );
  };

  const showWalkJoystick =
    !isTopDownAim &&
    hud?.phase !== 'loading' &&
    hud?.phase !== 'game_over' &&
    hud?.playerStance === 'walking';

  const showVaoTheBtn =
    !isTopDownAim &&
    hud?.turn === 'player' &&
    hud?.phase === 'aiming' &&
    hud?.playerStance === 'walking' &&
    hud?.nearCueBall;

  const showNgamBtn =
    !isTopDownAim &&
    hud?.turn === 'player' &&
    hud?.phase === 'aiming' &&
    hud?.playerStance === 'in_stance';

  return (
    <div
      role="dialog"
      aria-label="Game Bi-a 8 Bi Chuyên Nghiệp"
      data-testid="billiards-game-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 92,
        background: '#04060b',
        overflow: 'hidden',
        userSelect: 'none',
        fontFamily: "'Roboto', system-ui, sans-serif"
      }}
    >
      {/* 1. Full-Screen WebGL Stage (3D Dark Arena Walk-Around OR Vertical Portrait Top-Down Aim) */}
      <div
        ref={canvasHostRef}
        style={{
          position: 'absolute',
          inset: 0,
          overflow: 'hidden'
        }}
      />

      {/* Loading Overlay while GLBs decompress */}
      {(!hud || hud.phase === 'loading') && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 98,
            background: 'rgba(4, 6, 11, 0.92)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            color: '#fef3c7'
          }}
        >
          <div style={{ fontSize: 38 }}>🎱</div>
          <div style={{ fontSize: 15, fontWeight: 800 }}>
            Đang dựng bàn Bi-a chuyên nghiệp & giải phóng dữ liệu xung quanh...
          </div>
        </div>
      )}

      {/* 2. Top Compact Bronze-Trimmed 2-Player Scoreboard (Reference Screenshot Style!) */}
      <div
        style={{
          position: 'fixed',
          top: 'max(8px, env(safe-area-inset-top))',
          left: 10,
          right: 54,
          zIndex: 94,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          pointerEvents: 'none'
        }}
      >
        {/* Left: Player Capsule */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            padding: '5px 10px',
            borderRadius: 10,
            background: 'rgba(26, 16, 9, 0.82)',
            backdropFilter: 'blur(10px)',
            border:
              hud?.turn === 'player'
                ? '1.5px solid rgba(250, 204, 21, 0.92)'
                : '1px solid rgba(161, 118, 62, 0.42)',
            boxShadow:
              hud?.turn === 'player'
                ? '0 0 14px rgba(250, 204, 21, 0.35)'
                : '0 4px 12px rgba(0,0,0,0.45)',
            maxWidth: '44vw',
            overflow: 'hidden'
          }}
        >
          <span
            style={{
              color: '#fef3c7',
              fontSize: 12,
              fontWeight: 900,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: 68
            }}
          >
            {playerName}
          </span>
          {renderTargetBallDots(hud?.playerTargetBalls ?? [])}
          <span style={{ color: '#facc15', fontSize: 14, fontWeight: 900, marginLeft: 2 }}>
            {hud?.playerPottedCount ?? 0}
          </span>
        </div>

        {/* Center Stake Pill */}
        <div
          style={{
            padding: '4px 8px',
            borderRadius: 8,
            background: 'rgba(15, 23, 42, 0.68)',
            border: '1px solid rgba(250, 204, 21, 0.35)',
            color: '#fde68a',
            fontSize: 10.5,
            fontWeight: 900,
            whiteSpace: 'nowrap'
          }}
        >
          🪙 {challengerNpc.potStakeTokens}
        </div>

        {/* Right: Challenger NPC Capsule */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            padding: '5px 10px',
            borderRadius: 10,
            background: 'rgba(26, 16, 9, 0.82)',
            backdropFilter: 'blur(10px)',
            border:
              hud?.turn === 'npc'
                ? '1.5px solid rgba(250, 204, 21, 0.92)'
                : '1px solid rgba(161, 118, 62, 0.42)',
            boxShadow:
              hud?.turn === 'npc'
                ? '0 0 14px rgba(250, 204, 21, 0.35)'
                : '0 4px 12px rgba(0,0,0,0.45)',
            maxWidth: '44vw',
            overflow: 'hidden'
          }}
        >
          <span style={{ color: '#facc15', fontSize: 14, fontWeight: 900, marginRight: 2 }}>
            {hud?.npcPottedCount ?? 0}
          </span>
          {renderTargetBallDots(hud?.npcTargetBalls ?? [])}
          <span
            style={{
              color: '#fef3c7',
              fontSize: 12,
              fontWeight: 900,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: 74
            }}
          >
            {challengerNpc.name}
          </span>
        </div>
      </div>

      {/* 3. Top-Right Button:
             - In `top_down_aim` ("Ngắm"): "X" exits Aiming Mode back to Full 3D Arena (staying in game!)
             - In `arena_3d`: exits Billiards minigame back to Game Center */}
      {isTopDownAim ? (
        <button
          type="button"
          data-testid="billiards-exit-aim-x-btn"
          aria-label="Thoát chế độ ngắm về khung cảnh 3D"
          title="Thoát chế độ ngắm (trở lại khung cảnh 3D)"
          onClick={() => engineRef.current?.exitTopDownAimView()}
          style={{
            position: 'fixed',
            top: 'max(10px, env(safe-area-inset-top))',
            right: 12,
            zIndex: 96,
            width: 38,
            height: 38,
            borderRadius: '50%',
            border: 'none',
            background: 'rgba(255, 255, 255, 0.22)',
            backdropFilter: 'blur(10px)',
            color: '#ffffff',
            fontSize: 18,
            fontWeight: 900,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 14px rgba(0,0,0,0.45)'
          }}
        >
          ✕
        </button>
      ) : (
        <button
          type="button"
          className="fish-corner-close-x"
          data-testid="billiards-exit-btn"
          aria-label="Rời bàn Bi-a"
          title="Rời bàn Bi-a về Game Center"
          onClick={closeBilliardsGame}
        >
          ✕
        </button>
      )}

      {/* 4. Subtle Floating Status Hint Pill */}
      {hud && hud.phase !== 'game_over' && (
        <div
          style={{
            position: 'fixed',
            top: 'calc(max(8px, env(safe-area-inset-top)) + 44px)',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 93,
            padding: '3px 12px',
            borderRadius: 999,
            background: 'rgba(255, 255, 255, 0.14)',
            backdropFilter: 'blur(8px)',
            color: '#f8fafc',
            fontSize: 11.5,
            fontWeight: 600,
            whiteSpace: 'nowrap',
            maxWidth: '90vw',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            pointerEvents: 'none'
          }}
        >
          {hud.bannerText}
        </div>
      )}

      {/* 4B. Interactive Hand-on-Cue Overlay ("bàn tay nắm vào cần gậy để chỉnh hướng ngắm, sau đó kéo lực đánh cần") */}
      {hud?.cueHand?.visible && hud.phase === 'aiming' && hud.turn === 'player' && hud.cueHand.x > 0 && (
        <div
          data-testid="billiards-cue-hand-indicator"
          style={{
            position: 'fixed',
            left: hud.cueHand.x,
            top: hud.cueHand.y,
            transform: 'translate(-50%, -50%)',
            zIndex: 93,
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          <div
            style={{
              width: hud.cueHand.mode === 'idle' ? 38 : 44,
              height: hud.cueHand.mode === 'idle' ? 38 : 44,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background:
                hud.cueHand.mode === 'pull'
                  ? 'radial-gradient(circle, rgba(245, 158, 11, 0.52) 0%, rgba(239, 68, 68, 0.18) 72%, transparent 100%)'
                  : hud.cueHand.mode === 'aim'
                    ? 'radial-gradient(circle, rgba(56, 189, 248, 0.48) 0%, rgba(250, 204, 21, 0.16) 72%, transparent 100%)'
                    : 'radial-gradient(circle, rgba(255, 255, 255, 0.28) 0%, rgba(250, 204, 21, 0.08) 72%, transparent 100%)',
              opacity: hud.cueHand.mode === 'idle' ? 0.66 : 0.98,
              filter: 'drop-shadow(0 3px 8px rgba(0, 0, 0, 0.65))',
              transform: `rotate(${(hud.cueHand.angleDeg + 90).toFixed(1)}deg)`
            }}
          >
            <CueGripHandSvg
              closed={hud.cueHand.mode === 'aim' || hud.cueHand.mode === 'pull'}
              size={hud.cueHand.mode === 'idle' ? 28 : 33}
            />
          </div>

          {hud.cueHand.mode === 'pull' && hud.power > 0.03 && (
            <div
              style={{
                padding: '2px 8px',
                borderRadius: 999,
                background: 'rgba(15, 23, 42, 0.78)',
                backdropFilter: 'blur(6px)',
                color: '#fde047',
                fontSize: 11.5,
                fontWeight: 900,
                whiteSpace: 'nowrap',
                boxShadow: '0 2px 8px rgba(0,0,0,0.5)'
              }}
            >
              {Math.round(hud.power * 100)}%
            </div>
          )}
        </div>
      )}

      {/* ========================================================================
          5. FULL 3D ARENA CONTROLS: Walk-Around Joystick + "Vào Thế" + "Ngắm"
          ======================================================================== */}
      {showWalkJoystick && (
        <div
          ref={joyBaseRef}
          data-testid="billiards-walk-joystick"
          onPointerDown={(e) => {
            e.stopPropagation();
            joyPtrIdRef.current = e.pointerId;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            updateJoystickFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (e.pointerId !== joyPtrIdRef.current) return;
            e.stopPropagation();
            updateJoystickFromPointer(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (e.pointerId !== joyPtrIdRef.current) return;
            e.stopPropagation();
            joyPtrIdRef.current = null;
            setJoyKnob({ x: 0, y: 0 });
            engineRef.current?.setPlayerMoveInput(0, 0);
          }}
          onPointerCancel={(e) => {
            if (e.pointerId !== joyPtrIdRef.current) return;
            joyPtrIdRef.current = null;
            setJoyKnob({ x: 0, y: 0 });
            engineRef.current?.setPlayerMoveInput(0, 0);
          }}
          style={{
            position: 'fixed',
            left: 22,
            bottom: 'max(24px, env(safe-area-inset-bottom))',
            zIndex: 95,
            width: 106,
            height: 106,
            borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.12)',
            backdropFilter: 'blur(8px)',
            boxShadow: 'inset 0 0 18px rgba(255,255,255,0.08), 0 6px 20px rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            touchAction: 'none',
            cursor: 'grab'
          }}
        >
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: '50%',
              background: 'rgba(255, 255, 255, 0.42)',
              boxShadow: '0 3px 10px rgba(0,0,0,0.4)',
              transform: `translate3d(${joyKnob.x}px, ${joyKnob.y}px, 0)`,
              pointerEvents: 'none'
            }}
          />
        </div>
      )}

      {/* Contextual "Vào Thế" Button (Leaning Cueist Icon inside borderless translucent halo!) */}
      {showVaoTheBtn && (
        <button
          type="button"
          data-testid="billiards-vao-the-btn"
          onClick={() => engineRef.current?.enterPlayerStance()}
          style={{
            position: 'fixed',
            right: 26,
            bottom: 'max(28px, env(safe-area-inset-bottom))',
            zIndex: 95,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            width: 82,
            height: 82,
            borderRadius: '50%',
            border: 'none',
            background:
              'radial-gradient(circle, rgba(250, 204, 21, 0.34) 0%, rgba(255, 255, 255, 0.16) 72%, rgba(255, 255, 255, 0.06) 100%)',
            backdropFilter: 'blur(10px)',
            boxShadow: '0 0 24px rgba(250, 204, 21, 0.38), 0 8px 20px rgba(0,0,0,0.48)',
            color: '#ffffff',
            cursor: 'pointer',
            padding: 0
          }}
        >
          <LeaningCueistIcon size={34} />
          <span
            style={{
              fontSize: 11.5,
              fontWeight: 800,
              letterSpacing: 0.2,
              textShadow: '0 1px 4px rgba(0,0,0,0.85)'
            }}
          >
            Vào Thế
          </span>
        </button>
      )}

      {/* Contextual "Ngắm" Button (Eye Icon inside borderless translucent halo!) + optional step-back pill */}
      {showNgamBtn && (
        <div
          style={{
            position: 'fixed',
            right: 24,
            bottom: 'max(28px, env(safe-area-inset-bottom))',
            zIndex: 95,
            display: 'flex',
            alignItems: 'center',
            gap: 12
          }}
        >
          <button
            type="button"
            data-testid="billiards-stand-up-btn"
            onClick={() => engineRef.current?.exitPlayerStance()}
            style={{
              border: 'none',
              borderRadius: 999,
              padding: '7px 13px',
              background: 'rgba(255, 255, 255, 0.16)',
              backdropFilter: 'blur(8px)',
              color: '#f8fafc',
              fontSize: 11.5,
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            Đi lại
          </button>

          <button
            type="button"
            data-testid="billiards-ngam-btn"
            onClick={() => engineRef.current?.enterTopDownAimView()}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 3,
              width: 82,
              height: 82,
              borderRadius: '50%',
              border: 'none',
              background:
                'radial-gradient(circle, rgba(56, 189, 248, 0.36) 0%, rgba(255, 255, 255, 0.18) 72%, rgba(255, 255, 255, 0.06) 100%)',
              backdropFilter: 'blur(10px)',
              boxShadow: '0 0 24px rgba(56, 189, 248, 0.42), 0 8px 20px rgba(0,0,0,0.48)',
              color: '#ffffff',
              cursor: 'pointer',
              padding: 0
            }}
          >
            <EyeAimIcon size={30} />
            <span
              style={{
                fontSize: 12,
                fontWeight: 800,
                textShadow: '0 1px 4px rgba(0,0,0,0.85)'
              }}
            >
              Ngắm
            </span>
          </button>
        </div>
      )}

      {/* ========================================================================
          6. VERTICAL TOP-DOWN AIMING BOTTOM CONTROL BAR
             (Exact Layout from Attached Reference Screenshot:
              [Fluted Fine-Aim Roller]  (Cue-Ball Red Hit-Spot Circle)  [Horizontal Cue Power Pull])
          ======================================================================== */}
      {/* 6. VERTICAL TOP-DOWN AIMING BOTTOM CONTROL BAR (Hidden while balls are rolling so view is 100% unobstructed!) */}
      {isTopDownAim && hud?.phase === 'simulating' && (
        <button
          type="button"
          data-testid="billiards-switch-3d-chase-btn"
          onClick={() => engineRef.current?.exitTopDownAimView()}
          style={{
            position: 'fixed',
            right: 18,
            bottom: 'max(22px, env(safe-area-inset-bottom))',
            zIndex: 96,
            border: 'none',
            borderRadius: 999,
            padding: '9px 16px',
            background: 'rgba(255, 255, 255, 0.20)',
            backdropFilter: 'blur(10px)',
            boxShadow: '0 6px 18px rgba(0, 0, 0, 0.48)',
            color: '#ffffff',
            fontSize: 12.5,
            fontWeight: 800,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          <span>🎥</span>
          <span>View 3D gần</span>
        </button>
      )}

      {isTopDownAim && hud?.phase !== 'game_over' && hud?.phase !== 'simulating' && (
        <div
          data-testid="billiards-bottom-control-bar"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            left: '50%',
            bottom: 0,
            transform: 'translateX(-50%)',
            width: 'min(560px, 100vw)',
            height: 'calc(78px + env(safe-area-inset-bottom))',
            padding: '6px 12px calc(6px + env(safe-area-inset-bottom))',
            zIndex: 95,
            background:
              'linear-gradient(180deg, rgba(36, 20, 11, 0.94) 0%, rgba(15, 8, 4, 0.98) 100%)',
            borderTop: '1.5px solid rgba(176, 128, 66, 0.52)',
            boxShadow: '0 -8px 24px rgba(0, 0, 0, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10
          }}
        >
          {/* 6A. Left: Bronze-Trimmed Fluted Fine-Aim Roller Wheel */}
          <div
            data-testid="billiards-fine-aim-roller"
            title="Kéo ngang để tinh chỉnh góc ngắm chính xác"
            onPointerDown={handleRollerDown}
            onPointerMove={handleRollerMove}
            onPointerUp={handleRollerUp}
            onPointerCancel={handleRollerUp}
            style={{
              flex: '0 1 146px',
              minWidth: 92,
              height: 54,
              borderRadius: 27,
              border: '2.5px solid #8c6639',
              background: '#0e0b09',
              boxShadow: 'inset 0 0 14px rgba(0,0,0,0.95), 0 2px 6px rgba(0,0,0,0.65)',
              position: 'relative',
              overflow: 'hidden',
              cursor: canPlayerAimAndShoot ? 'ew-resize' : 'not-allowed',
              opacity: canPlayerAimAndShoot ? 1 : 0.5,
              touchAction: 'none'
            }}
          >
            {/* Moving fluted vertical tactile ridges */}
            <div
              style={{
                position: 'absolute',
                inset: 3,
                borderRadius: 23,
                backgroundImage:
                  'repeating-linear-gradient(90deg, #2d231b 0px, #3b2e23 5px, #16110d 6px, #120e0b 12px)',
                backgroundPositionX: `${rollerOffsetPx}px`
              }}
            />
            {/* Cylindrical edge shading */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(90deg, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.12) 26%, rgba(255,255,255,0.05) 50%, rgba(0,0,0,0.12) 74%, rgba(0,0,0,0.88) 100%)',
                pointerEvents: 'none'
              }}
            />
          </div>

          {/* 6B. Center: Double-Gold-Ring White Cue-Ball Circle with Red Hit-Spot Dot */}
          <div
            style={{
              width: 66,
              height: 66,
              borderRadius: '50%',
              padding: 4,
              background:
                'linear-gradient(145deg, #ebd082 0%, #9b7031 52%, #cfa558 100%)',
              boxShadow: '0 4px 12px rgba(0,0,0,0.75), inset 0 1px 2px rgba(255,255,255,0.55)',
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <div
              ref={spinCircleRef}
              data-testid="billiards-cueball-hitspot"
              title="Chạm/kéo để chọn vị trí mũi gậy chọc vào Bi Cái (nháy đúp để về tâm)"
              onPointerDown={handleSpinDown}
              onPointerMove={handleSpinMove}
              onPointerUp={handleSpinUp}
              onPointerCancel={handleSpinUp}
              onDoubleClick={() => engineRef.current?.setTipSpin(0, 0)}
              style={{
                width: '100%',
                height: '100%',
                borderRadius: '50%',
                border: '2px solid #2b1d0e',
                background:
                  'radial-gradient(circle at 38% 34%, #ffffff 0%, #f6f4ef 58%, #cec8bd 100%)',
                boxShadow: 'inset -4px -5px 10px rgba(0,0,0,0.24)',
                position: 'relative',
                cursor: canPlayerAimAndShoot ? 'crosshair' : 'not-allowed',
                touchAction: 'none'
              }}
            >
              {/* Subtle + Crosshairs */}
              <div
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: 7,
                  bottom: 7,
                  width: 1,
                  background: 'rgba(15, 23, 42, 0.18)',
                  transform: 'translateX(-50%)',
                  pointerEvents: 'none'
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: '50%',
                  left: 7,
                  right: 7,
                  height: 1,
                  background: 'rgba(15, 23, 42, 0.18)',
                  transform: 'translateY(-50%)',
                  pointerEvents: 'none'
                }}
              />
              {/* Vivid Red Contact Spot Dot */}
              <div
                style={{
                  position: 'absolute',
                  width: 14,
                  height: 14,
                  borderRadius: '50%',
                  background:
                    'radial-gradient(circle at 35% 35%, #ff5464 0%, #e11d48 68%, #9f1239 100%)',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.42)',
                  left: `${50 + (hud?.spinX ?? 0) * 34}%`,
                  top: `${50 - (hud?.spinY ?? 0) * 34}%`,
                  transform: 'translate(-50%, -50%)',
                  pointerEvents: 'none'
                }}
              />
            </div>
          </div>

          {/* 6C. Right: Bronze-Trimmed Horizontal 3D Pool-Cue Power Pull Bar */}
          <div
            ref={cuePullBoxRef}
            data-testid="billiards-horizontal-cue-power-bar"
            title="Kéo thanh gậy sang trái để lên lực và thả tay để đánh!"
            onPointerDown={handleCuePullDown}
            onPointerMove={handleCuePullMove}
            onPointerUp={handleCuePullRelease}
            onPointerCancel={handleCuePullRelease}
            style={{
              flex: '1 1 218px',
              height: 54,
              borderRadius: 14,
              border: '2.5px solid #8c6639',
              background: '#0c0907',
              boxShadow: 'inset 0 4px 12px rgba(0,0,0,0.95), 0 2px 6px rgba(0,0,0,0.65)',
              position: 'relative',
              overflow: 'hidden',
              cursor: canPlayerAimAndShoot ? 'ew-resize' : 'not-allowed',
              opacity: canPlayerAimAndShoot ? 1 : 0.5,
              touchAction: 'none'
            }}
          >
            {/* Inner dark cue channel recess */}
            <div
              style={{
                position: 'absolute',
                left: 8,
                right: 8,
                top: '50%',
                height: 22,
                transform: 'translateY(-50%)',
                borderRadius: 6,
                background: '#050403',
                boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.95)'
              }}
            />

            {/* Force Glow Gauge revealed as cue pulls back */}
            {livePull > 0.02 && (
              <div
                style={{
                  position: 'absolute',
                  right: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: `${Math.round(livePull * 46)}%`,
                  height: 18,
                  borderRadius: 5,
                  background:
                    'linear-gradient(90deg, rgba(34,197,94,0.35) 0%, rgba(250,204,21,0.55) 55%, rgba(239,68,68,0.75) 100%)',
                  pointerEvents: 'none'
                }}
              />
            )}

            {/* Horizontal 3D-Shaded Pool Cue Stick (Black Butt -> Brown Splice -> Maple Shaft -> White Ferrule -> Blue Tip) */}
            <div
              style={{
                position: 'absolute',
                left: 10,
                right: 10,
                top: '50%',
                height: 16,
                transform: `translate3d(-${(livePull * 48).toFixed(1)}%, -50%, 0)`,
                transition: isPullingCue ? 'none' : 'transform 0.09s cubic-bezier(0.2, 0.9, 0.3, 1)',
                borderRadius: '4px 8px 8px 4px',
                background:
                  'linear-gradient(90deg, #1b1b1d 0%, #1b1b1d 18%, #6d3618 18.5%, #6d3618 36%, #efe0c1 36.5%, #ead6b1 92.5%, #ffffff 93%, #ffffff 96.2%, #2563eb 96.5%, #1d4ed8 100%)',
                boxShadow:
                  'inset 0 3px 3px rgba(255,255,255,0.35), inset 0 -4px 4px rgba(0,0,0,0.55), 0 2px 6px rgba(0,0,0,0.8)',
                pointerEvents: 'none'
              }}
            />

            {/* Live Pull Percentage Indicator when pulling */}
            {livePull > 0.04 && (
              <span
                style={{
                  position: 'absolute',
                  right: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: '#fef08a',
                  fontSize: 11,
                  fontWeight: 900,
                  textShadow: '0 1px 4px rgba(0,0,0,0.95)',
                  pointerEvents: 'none'
                }}
              >
                {Math.round(livePull * 100)}%
              </span>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================
          7. RADIANT TRANSLUCENT END-OF-MATCH MODAL ("Thắng rồi !" / "Thua !")
          ======================================================================== */}
      {hud?.phase === 'game_over' && (
        <div
          data-testid="billiards-gameover-modal"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99,
            background: 'rgba(4, 6, 12, 0.58)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20
          }}
        >
          {(() => {
            const isWin = hud.winner === 'player';
            return (
              <div
                style={{
                  width: 'min(420px, 92vw)',
                  padding: '28px 24px 24px',
                  borderRadius: 28,
                  background: isWin
                    ? 'linear-gradient(155deg, rgba(255, 251, 235, 0.24) 0%, rgba(250, 204, 21, 0.18) 48%, rgba(16, 185, 129, 0.22) 100%)'
                    : 'linear-gradient(155deg, rgba(255, 241, 242, 0.20) 0%, rgba(225, 29, 72, 0.22) 52%, rgba(88, 28, 135, 0.26) 100%)',
                  backdropFilter: 'blur(20px)',
                  border: isWin
                    ? '1.5px solid rgba(253, 224, 71, 0.65)'
                    : '1.5px solid rgba(251, 113, 133, 0.58)',
                  boxShadow: isWin
                    ? '0 0 48px rgba(250, 204, 21, 0.42), inset 0 1px 2px rgba(255,255,255,0.45)'
                    : '0 0 44px rgba(225, 29, 72, 0.38), inset 0 1px 2px rgba(255,255,255,0.3)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  color: '#ffffff'
                }}
              >
                {/* Expressive Radiant Emblem */}
                <div
                  style={{
                    width: 84,
                    height: 84,
                    borderRadius: '50%',
                    marginBottom: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: isWin
                      ? 'radial-gradient(circle, rgba(253, 224, 71, 0.45) 0%, rgba(245, 158, 11, 0.12) 72%, transparent 100%)'
                      : 'radial-gradient(circle, rgba(244, 63, 94, 0.42) 0%, rgba(159, 18, 57, 0.12) 72%, transparent 100%)',
                    boxShadow: isWin
                      ? '0 0 28px rgba(250, 204, 21, 0.55)'
                      : '0 0 26px rgba(244, 63, 94, 0.48)'
                  }}
                >
                  {isWin ? (
                    <svg width="56" height="56" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                      <path
                        d="M12 22L22 30L32 14L42 30L52 22L47 46H17L12 22Z"
                        fill="url(#winCrownGrad)"
                        stroke="#fef08a"
                        strokeWidth="2.2"
                        strokeLinejoin="round"
                      />
                      <circle cx="32" cy="12" r="3.2" fill="#fef9c3" />
                      <circle cx="11" cy="20" r="2.6" fill="#fde047" />
                      <circle cx="53" cy="20" r="2.6" fill="#fde047" />
                      <rect x="17" y="49" width="30" height="5" rx="2.5" fill="#facc15" />
                      <defs>
                        <linearGradient id="winCrownGrad" x1="12" y1="14" x2="52" y2="48" gradientUnits="userSpaceOnUse">
                          <stop stopColor="#fef08a" />
                          <stop offset="0.5" stopColor="#facc15" />
                          <stop offset="1" stopColor="#d97706" />
                        </linearGradient>
                      </defs>
                    </svg>
                  ) : (
                    <svg width="54" height="54" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                      <line x1="12" y1="52" x2="52" y2="12" stroke="#fda4af" strokeWidth="3.2" strokeLinecap="round" />
                      <line x1="52" y1="52" x2="12" y2="12" stroke="#fda4af" strokeWidth="3.2" strokeLinecap="round" />
                      <circle cx="32" cy="32" r="14" fill="#111827" stroke="#fb7185" strokeWidth="2.4" />
                      <circle cx="32" cy="32" r="6.5" fill="#f8fafc" />
                      <text x="32" y="35.5" textAnchor="middle" fill="#0f172a" fontSize="9.5" fontWeight="900">
                        8
                      </text>
                    </svg>
                  )}
                </div>

                {/* Bold Luminous Headline: "Thắng rồi !" or "Thua !" */}
                <div
                  style={{
                    fontSize: 34,
                    fontWeight: 900,
                    letterSpacing: 0.6,
                    lineHeight: 1.15,
                    marginBottom: 8,
                    background: isWin
                      ? 'linear-gradient(180deg, #ffffff 0%, #fef08a 45%, #f59e0b 100%)'
                      : 'linear-gradient(180deg, #fff1f2 0%, #fda4af 45%, #e11d48 100%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    filter: isWin
                      ? 'drop-shadow(0 0 14px rgba(250, 204, 21, 0.72))'
                      : 'drop-shadow(0 0 14px rgba(244, 63, 94, 0.72))'
                  }}
                >
                  {isWin ? 'Thắng rồi !' : 'Thua !'}
                </div>

                {isWin && (
                  <div
                    style={{
                      padding: '4px 14px',
                      borderRadius: 999,
                      background: 'rgba(250, 204, 21, 0.24)',
                      border: '1px solid rgba(253, 224, 71, 0.6)',
                      color: '#fef08a',
                      fontSize: 13.5,
                      fontWeight: 900,
                      marginBottom: 8
                    }}
                  >
                    🪙 +{challengerNpc.potStakeTokens} Xèng thưởng
                  </div>
                )}

                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'rgba(248, 250, 252, 0.92)',
                    marginBottom: 6,
                    lineHeight: 1.4
                  }}
                >
                  {hud.winReason}
                </div>

                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: 'rgba(226, 232, 240, 0.8)',
                    marginBottom: 20
                  }}
                >
                  {playerName}: {hud.playerScore} đ ({hud.playerPottedCount}/7) · {challengerNpc.name}:{' '}
                  {hud.npcScore} đ ({hud.npcPottedCount}/7)
                </div>

                {/* Action Buttons: "Chơi tiếp" & "Thôi" */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 12,
                    width: '100%'
                  }}
                >
                  <button
                    type="button"
                    data-testid="billiards-play-again-btn"
                    onClick={() => engineRef.current?.restartMatch()}
                    style={{
                      flex: 1,
                      padding: '11px 16px',
                      borderRadius: 999,
                      border: '1px solid rgba(255,255,255,0.45)',
                      background: isWin
                        ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.88), rgba(5, 150, 105, 0.92))'
                        : 'linear-gradient(135deg, rgba(37, 99, 235, 0.88), rgba(29, 78, 216, 0.92))',
                      boxShadow: '0 6px 18px rgba(0, 0, 0, 0.38)',
                      color: '#ffffff',
                      fontSize: 14,
                      fontWeight: 900,
                      cursor: 'pointer'
                    }}
                  >
                    Chơi tiếp
                  </button>

                  <button
                    type="button"
                    data-testid="billiards-quit-btn"
                    onClick={closeBilliardsGame}
                    style={{
                      flex: 1,
                      padding: '11px 16px',
                      borderRadius: 999,
                      border: '1px solid rgba(255,255,255,0.32)',
                      background: 'rgba(255, 255, 255, 0.16)',
                      backdropFilter: 'blur(8px)',
                      color: '#f8fafc',
                      fontSize: 14,
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    Thôi
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
