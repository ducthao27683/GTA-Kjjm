import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore
} from 'react';
import { useGameStore } from '../store/useGameStore';
import { getClawZoneById } from '../scene/gameCenterState';
import {
  claimTrayPlushie,
  clawSidePipScreenRect,
  clawTopPipScreenRect,
  getClawRuntime,
  getClawUIVersion,
  playClawSfx,
  setClawJoystickInput,
  startClawRound,
  subscribeClawUI,
  triggerClawDrop,
  triggerClawRelease
} from '../scene/clawLiveState';
import { ArcadePovArms3D } from './ArcadePovArms3D';

/**
 * Full-Vertical 3D Claw Machine Gameplay Screen:
 * - Main background = live full-height front view of the 3D Claw Machine cabinet
 * - Upper-left = Vertical Side-Depth Mini-Screen ("màn hình dọc nhỏ chiếu chiều sâu tủ kính")
 *   powered by zero-copy 2nd WebGL pass from 90° side-glass camera!
 * - Bottom foreground = Kjjm's 2 3D POV arms inserting Xèng, gripping & tilting joystick,
 *   slapping drop/release button, and pulling won 3D plushies out of Prize Out bay!
 * - Exit rule: ONLY "🚶 Đứng lên" stops playing and stands Kjjm up from the blue round stool!
 */
export function ClawMachineModal() {
  const activeClawZoneId = useGameStore((s) => s.activeClawZoneId);
  const arcadeTokens = useGameStore((s) => s.arcadeTokens);
  const wonPlushies = useGameStore((s) => s.wonPlushies);
  const spendArcadeToken = useGameStore((s) => s.spendArcadeToken);
  const collectWonPlushie = useGameStore((s) => s.collectWonPlushie);
  const standUpFromArcadeSeat = useGameStore((s) => s.standUpFromArcadeSeat);

  useSyncExternalStore(subscribeClawUI, getClawUIVersion, getClawUIVersion);

  const [knobPos, setKnobPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [pressSeq, setPressSeq] = useState(0);
  const [coinSeq, setCoinSeq] = useState(1);
  const [winPlushieSeq, setWinPlushieSeq] = useState(0);
  const [winPlushieColor, setWinPlushieColor] = useState('#ec4899');

  const draggingRef = useRef(false);
  const padRef = useRef<HTMLDivElement | null>(null);
  const sidePipBoxRef = useRef<HTMLDivElement | null>(null);
  const topPipBoxRef = useRef<HTMLDivElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());

  const zone = getClawZoneById(activeClawZoneId);
  const runtime = activeClawZoneId ? getClawRuntime(activeClawZoneId) : null;
  const isJoyEnabled = runtime?.phase === 'aiming' || runtime?.phase === 'carrying';

  // Auto-start the 1-Xèng round right when entering from the seated "Đút Xèng" button!
  useEffect(() => {
    if (!activeClawZoneId) return;
    playClawSfx('coin');
    setCoinSeq((c) => c + 1);
    startClawRound(activeClawZoneId);
  }, [activeClawZoneId]);

  // Keep `clawSidePipScreenRect` and `clawTopPipScreenRect` synced with their DOM viewport cutouts!
  useLayoutEffect(() => {
    if (!activeClawZoneId) {
      clawSidePipScreenRect.visible = false;
      clawTopPipScreenRect.visible = false;
      return;
    }
    const syncPipRect = () => {
      const el = sidePipBoxRef.current;
      if (!el) {
        clawSidePipScreenRect.visible = false;
      } else {
        const r = el.getBoundingClientRect();
        clawSidePipScreenRect.visible = r.width > 20 && r.height > 20;
        clawSidePipScreenRect.left = r.left;
        clawSidePipScreenRect.top = r.top;
        clawSidePipScreenRect.width = r.width;
        clawSidePipScreenRect.height = r.height;
      }
      const topEl = topPipBoxRef.current;
      if (!topEl) {
        clawTopPipScreenRect.visible = false;
      } else {
        const tr = topEl.getBoundingClientRect();
        clawTopPipScreenRect.visible = tr.width > 20 && tr.height > 20;
        clawTopPipScreenRect.left = tr.left;
        clawTopPipScreenRect.top = tr.top;
        clawTopPipScreenRect.width = tr.width;
        clawTopPipScreenRect.height = tr.height;
      }
    };
    syncPipRect();
    const raf = window.requestAnimationFrame(syncPipRect);
    window.addEventListener('resize', syncPipRect);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncPipRect);
      clawSidePipScreenRect.visible = false;
      clawTopPipScreenRect.visible = false;
    };
  }, [activeClawZoneId]);

  const applyKnobVector = useCallback(
    (nx: number, ny: number) => {
      if (!activeClawZoneId) return;
      const len = Math.hypot(nx, ny);
      const cx = len > 1 ? nx / len : nx;
      const cy = len > 1 ? ny / len : ny;
      setKnobPos({ x: cx, y: cy });
      setClawJoystickInput(activeClawZoneId, cx, cy);
    },
    [activeClawZoneId]
  );

  const resetKnob = useCallback(() => {
    draggingRef.current = false;
    setKnobPos({ x: 0, y: 0 });
    if (activeClawZoneId) {
      setClawJoystickInput(activeClawZoneId, 0, 0);
    }
  }, [activeClawZoneId]);

  useEffect(() => {
    if (!isJoyEnabled) {
      resetKnob();
    }
  }, [isJoyEnabled, resetKnob]);

  // Keyboard arrows / WASD control ONLY the 3D claw gantry (character is seated and cannot walk!)
  useEffect(() => {
    if (!activeClawZoneId) return;
    const syncFromKeys = () => {
      const k = keysRef.current;
      let kx = 0;
      let kz = 0;
      if (k.has('ArrowLeft') || k.has('KeyA')) kx -= 1;
      if (k.has('ArrowRight') || k.has('KeyD')) kx += 1;
      if (k.has('ArrowUp') || k.has('KeyW')) kz -= 1;
      if (k.has('ArrowDown') || k.has('KeyS')) kz += 1;
      if (kx !== 0 || kz !== 0 || !draggingRef.current) {
        applyKnobVector(kx, kz);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        [
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
          'KeyA',
          'KeyD',
          'KeyW',
          'KeyS'
        ].includes(e.code)
      ) {
        e.preventDefault();
        keysRef.current.add(e.code);
        syncFromKeys();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (keysRef.current.has(e.code)) {
        keysRef.current.delete(e.code);
        syncFromKeys();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      keysRef.current.clear();
    };
  }, [activeClawZoneId, applyKnobVector]);

  if (!activeClawZoneId || !zone || !runtime) return null;

  const isPink = zone.theme === 'ahoo_pink';
  const accentHex = isPink ? '#ec4899' : '#06b6d4';

  const handlePointerToKnob = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad || !isJoyEnabled) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    applyKnobVector((clientX - cx) / maxR, (clientY - cy) / maxR);
  };

  const handleInsertNextToken = () => {
    if (!spendArcadeToken(1)) return;
    playClawSfx('coin');
    setCoinSeq((c) => c + 1);
    startClawRound(zone.id);
  };

  const handlePickup = () => {
    const item = claimTrayPlushie(zone.id);
    if (!item) return;
    playClawSfx('pickup');
    setWinPlushieColor(item.color);
    setWinPlushieSeq((s) => s + 1);
    collectWonPlushie({ name: item.name, emoji: item.emoji, color: item.color });
  };

  const holdDir = (dx: number, dz: number) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      if (!isJoyEnabled) return;
      draggingRef.current = true;
      applyKnobVector(dx, dz);
    },
    onPointerUp: resetKnob,
    onPointerLeave: resetKnob,
    onPointerCancel: resetKnob
  });

  const gripPercent = Math.max(0, Math.min(100, Math.round((1 - runtime.slipProgress) * 100)));

  return (
    <div
      data-testid="claw-machine-hud"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100dvh',
        zIndex: 88,
        pointerEvents: 'none',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding:
          'max(10px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom))'
      }}
    >
      {/* TOP BAR: Compact Side-Depth Viewport (Left) + Tokens/Prizes Count & Circular "X" Stand-Up Button (Top-Right) */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 10,
          zIndex: 94
        }}
      >
        {/* DUAL PRECISION CAMERAS (Left): Side-Depth View + Top-Down Overhead View */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
            pointerEvents: 'none'
          }}
        >
          {/* 1. VERTICAL SIDE-DEPTH MINI-SCREEN */}
          <div
            style={{
              pointerEvents: 'auto',
              borderRadius: 14,
              overflow: 'hidden',
              border: `2px solid ${accentHex}`,
              boxShadow: `0 10px 26px rgba(0,0,0,0.52), 0 0 14px ${accentHex}44`,
              background: 'transparent',
              position: 'relative'
            }}
          >
            <div
              ref={sidePipBoxRef}
              data-testid="claw-side-depth-pip"
              style={{
                width: 'clamp(96px, 22vw, 136px)',
                height: 'clamp(152px, 24dvh, 214px)',
                background: 'transparent',
                position: 'relative'
              }}
            />
            <span
              style={{
                position: 'absolute',
                left: 6,
                bottom: 5,
                fontSize: 9,
                fontWeight: 800,
                letterSpacing: '0.04em',
                color: '#f8fafc',
                background: 'rgba(15, 23, 42, 0.58)',
                padding: '2px 6px',
                borderRadius: 999,
                pointerEvents: 'none'
              }}
            >
              GÓC NGANG
            </span>
          </div>

          {/* 2. TOP-DOWN OVERHEAD MINI-SCREEN ("màn hình nhìn từ trên xuống") */}
          <div
            style={{
              pointerEvents: 'auto',
              borderRadius: 14,
              overflow: 'hidden',
              border: `2px solid ${accentHex}`,
              boxShadow: `0 10px 26px rgba(0,0,0,0.52), 0 0 14px ${accentHex}44`,
              background: 'transparent',
              position: 'relative'
            }}
          >
            <div
              ref={topPipBoxRef}
              data-testid="claw-top-down-pip"
              style={{
                width: 'clamp(124px, 28vw, 174px)',
                height: 'clamp(112px, 20dvh, 152px)',
                background: 'transparent',
                position: 'relative'
              }}
            />
            <span
              style={{
                position: 'absolute',
                left: 6,
                bottom: 5,
                fontSize: 9,
                fontWeight: 800,
                letterSpacing: '0.04em',
                color: '#fef08a',
                background: 'rgba(15, 23, 42, 0.62)',
                padding: '2px 6px',
                borderRadius: 999,
                pointerEvents: 'none'
              }}
            >
              ▼ TRÊN XUỐNG
            </span>
          </div>
        </div>

        {/* Top-Right Compact Counters (ONLY remaining tokens & won prizes) + Circular "X" Stand-Up Button */}
        <div
          style={{
            pointerEvents: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '6px 12px',
              borderRadius: 999,
              background: 'rgba(15, 23, 42, 0.72)',
              backdropFilter: 'blur(8px)',
              border: `1.5px solid ${accentHex}77`,
              color: '#f8fafc',
              fontSize: 13,
              fontWeight: 900
            }}
          >
            <span style={{ color: '#fde047' }}>🪙 {arcadeTokens}</span>
            <span style={{ color: '#f9a8d4' }}>🧸 {wonPlushies.length}</span>
          </div>
          <button
            type="button"
            data-testid="claw-standup-btn"
            aria-label="Đứng lên"
            title="Đứng lên (Dừng chơi)"
            onClick={() => {
              resetKnob();
              standUpFromArcadeSeat();
            }}
            style={{
              width: 40,
              height: 40,
              borderRadius: '50%',
              border: '1.5px solid #fda4af',
              background: 'linear-gradient(135deg, #e11d48, #be123c)',
              color: '#ffffff',
              fontWeight: 900,
              fontSize: 18,
              lineHeight: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              boxShadow: '0 6px 18px rgba(225, 29, 72, 0.45)'
            }}
          >
            ✕
          </button>
        </div>
      </div>

      {/* Live First-Person 3D Arms, Tilting 3D Joystick, Coin Slot & Prize Pickup! */}
      <ArcadePovArms3D
        variant="joystick_console"
        accentColor={accentHex}
        joyX={knobPos.x}
        joyY={knobPos.y}
        pressSeq={pressSeq}
        coinSeq={coinSeq}
        winPlushieSeq={winPlushieSeq}
        winPlushieColor={winPlushieColor}
      />

      {/* BOTTOM TRANSPARENT FOREGROUND CONTROLS (NO background panel! Left = Joystick, Right = Compact Round Action Buttons) */}
      <div
        style={{
          pointerEvents: 'none',
          zIndex: 95,
          width: '100%',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          padding: '0 6px 4px',
          gap: 12
        }}
      >
        {/* Bottom-Left: Circular 360° Joystick */}
        <div
          ref={padRef}
          onPointerDown={(e) => {
            if (!isJoyEnabled) return;
            draggingRef.current = true;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            handlePointerToKnob(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            handlePointerToKnob(e.clientX, e.clientY);
          }}
          onPointerUp={resetKnob}
          onPointerCancel={resetKnob}
          style={{
            pointerEvents: 'auto',
            position: 'relative',
            width: 104,
            height: 104,
            borderRadius: '50%',
            flexShrink: 0,
            background: isJoyEnabled
              ? 'radial-gradient(circle at 35% 30%, rgba(255,255,255,0.24), rgba(15,23,42,0.58))'
              : 'rgba(15,23,42,0.36)',
            border: `2.5px solid ${isJoyEnabled ? accentHex : 'rgba(148,163,184,0.35)'}`,
            touchAction: 'none',
            cursor: isJoyEnabled ? 'grab' : 'not-allowed',
            opacity: isJoyEnabled ? 1 : 0.45,
            userSelect: 'none'
          }}
        >
          <button
            type="button"
            aria-label="Lên"
            {...holdDir(0, -0.45)}
            style={{
              position: 'absolute',
              top: 2,
              left: '50%',
              transform: 'translateX(-50%)',
              border: 'none',
              background: 'transparent',
              color: '#ffffff',
              fontSize: 12,
              fontWeight: 900,
              cursor: 'pointer'
            }}
          >
            ▲
          </button>
          <button
            type="button"
            aria-label="Xuống"
            {...holdDir(0, 0.45)}
            style={{
              position: 'absolute',
              bottom: 2,
              left: '50%',
              transform: 'translateX(-50%)',
              border: 'none',
              background: 'transparent',
              color: '#ffffff',
              fontSize: 12,
              fontWeight: 900,
              cursor: 'pointer'
            }}
          >
            ▼
          </button>
          <button
            type="button"
            aria-label="Trái"
            {...holdDir(-0.45, 0)}
            style={{
              position: 'absolute',
              left: 3,
              top: '50%',
              transform: 'translateY(-50%)',
              border: 'none',
              background: 'transparent',
              color: '#ffffff',
              fontSize: 12,
              fontWeight: 900,
              cursor: 'pointer'
            }}
          >
            ◀
          </button>
          <button
            type="button"
            aria-label="Phải"
            {...holdDir(0.45, 0)}
            style={{
              position: 'absolute',
              right: 3,
              top: '50%',
              transform: 'translateY(-50%)',
              border: 'none',
              background: 'transparent',
              color: '#ffffff',
              fontSize: 12,
              fontWeight: 900,
              cursor: 'pointer'
            }}
          >
            ▶
          </button>
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              width: 38,
              height: 38,
              borderRadius: '50%',
              transform: `translate(calc(-50% + ${knobPos.x * 26}px), calc(-50% + ${knobPos.y * 26}px))`,
              background: `radial-gradient(circle at 32% 28%, #ffffff, ${accentHex})`,
              boxShadow: `0 4px 12px ${accentHex}88`,
              pointerEvents: 'none'
            }}
          />
        </div>

        {/* Bottom-Right: Compact Floating Round Action Buttons (Insert Token / Drop / Release / Pickup) */}
        <div
          style={{
            pointerEvents: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: 10
          }}
        >
          {runtime.trayPlushie && (
            <button
              type="button"
              data-testid="claw-pickup-btn"
              aria-label="Nhặt thú"
              title="Nhặt thú bông"
              onClick={handlePickup}
              style={{
                width: 60,
                height: 60,
                borderRadius: '50%',
                border: '2px solid #fde047',
                background: 'linear-gradient(135deg, #f59e0b, #ec4899)',
                color: '#ffffff',
                fontSize: 24,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 6px 18px rgba(236, 72, 153, 0.5)'
              }}
            >
              {runtime.trayPlushie.emoji}
            </button>
          )}

          {runtime.phase === 'aiming' && (
            <button
              type="button"
              data-testid="claw-drop-btn"
              aria-label="Thả móc"
              title="Thả móc gắp"
              onClick={() => {
                setPressSeq((s) => s + 1);
                triggerClawDrop(zone.id);
              }}
              style={{
                width: 62,
                height: 62,
                borderRadius: '50%',
                border: '2px solid #fde047',
                background: 'linear-gradient(135deg, #f43f5e, #f59e0b)',
                color: '#ffffff',
                fontWeight: 900,
                fontSize: 24,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 6px 18px rgba(244, 63, 94, 0.52)'
              }}
            >
              ⬇
            </button>
          )}

          {runtime.phase === 'carrying' && (
            <button
              type="button"
              data-testid="claw-release-btn"
              aria-label="Thả thú"
              title="Mở móc thả thú"
              onClick={() => {
                setPressSeq((s) => s + 1);
                triggerClawRelease(zone.id);
              }}
              style={{
                width: 62,
                height: 62,
                borderRadius: '50%',
                border: '2px solid #bbf7d0',
                background: runtime.overChute
                  ? 'linear-gradient(135deg, #10b981, #22c55e)'
                  : 'linear-gradient(135deg, #f59e0b, #eab308)',
                color: '#ffffff',
                fontWeight: 900,
                fontSize: 24,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 6px 18px rgba(16, 185, 129, 0.5)'
              }}
            >
              {runtime.overChute ? '✓' : '🎯'}
            </button>
          )}

          {runtime.phase === 'idle' && (
            <button
              type="button"
              data-testid="claw-insert-token-btn"
              aria-label="Đút 1 Xèng"
              title="Đút 1 Xèng"
              onClick={handleInsertNextToken}
              style={{
                width: 62,
                height: 62,
                borderRadius: '50%',
                border: '2px solid #fde047',
                background: `linear-gradient(135deg, ${accentHex}, #7e22ce)`,
                color: '#ffffff',
                fontWeight: 900,
                fontSize: 24,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: `0 6px 18px ${accentHex}66`
              }}
            >
              🪙
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
