import { useEffect, useMemo, useRef, useState } from 'react';
import { FishShooterEngine } from '../game/fishShooter/FishShooterEngine';
import {
  AMMO_WEAPONS,
  getAmmoWeaponById,
  type AmmoWeaponId,
  type FishShooterHudSnapshot,
  type ScorePopupEvent
} from '../game/fishShooter/types';
import { useGameStore } from '../store/useGameStore';
import {
  FISH_COINS_PER_TOKEN,
  FISH_TOPUP_TOKENS_STEP,
  getArcadeMachineSeatById,
  getSeatedNpcsForFishTable
} from '../scene/gameCenterState';
import { ArcadePovArms3D } from './ArcadePovArms3D';

const AIM_STICK_RADIUS = 28;
const AIM_DEADZONE = 0.06;

export function FishShooterModal() {
  const isFishShooterOpen = useGameStore((s) => s.isFishShooterOpen);
  const seatedArcadeSeatId = useGameStore((s) => s.seatedArcadeSeatId);
  const seatedFishSeatId = useGameStore((s) => s.seatedFishSeatId);
  const fishInsertedCoins = useGameStore((s) => s.fishInsertedCoins);
  const arcadeTokens = useGameStore((s) => s.arcadeTokens);
  const insertTokenToFishMachine = useGameStore((s) => s.insertTokenToFishMachine);
  const closeFishShooterGame = useGameStore((s) => s.closeFishShooterGame);
  const standUpFromArcadeSeat = useGameStore((s) => s.standUpFromArcadeSeat);
  const awardArcadeTokens = useGameStore((s) => s.awardArcadeTokens);
  const activeCharacterProfile = useGameStore((s) => s.activeCharacterProfile);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FishShooterEngine | null>(null);

  const aimStickBaseRef = useRef<HTMLDivElement | null>(null);
  const aimPointerIdRef = useRef<number | null>(null);
  const [aimKnob, setAimKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isAimStickActive, setIsAimStickActive] = useState(false);

  const [hud, setHud] = useState<FishShooterHudSnapshot | null>(null);
  const [popups, setPopups] = useState<ScorePopupEvent[]>([]);
  const [coinSeq, setCoinSeq] = useState(1);
  const [winTokenSeq, setWinTokenSeq] = useState(0);

  const playerName = activeCharacterProfile?.name || 'Kjjm';

  const tableNpcs = useMemo(() => {
    const seat = getArcadeMachineSeatById(seatedArcadeSeatId ?? seatedFishSeatId);
    const tableId =
      seat?.machineId === 'fish-table-2' ? 'fish-table-2' : 'fish-table-1';
    return getSeatedNpcsForFishTable(tableId);
  }, [seatedArcadeSeatId, seatedFishSeatId]);

  useEffect(() => {
    if (!isFishShooterOpen || !canvasHostRef.current) return;
    setCoinSeq((c) => c + 1);
    const engine = new FishShooterEngine(
      canvasHostRef.current,
      playerName,
      fishInsertedCoins,
      {
        onHudUpdate: (snap) => setHud(snap),
        onScorePopup: (popup) => {
          setPopups((prev) => [...prev.slice(-14), popup]);
          window.setTimeout(() => {
            setPopups((prev) => prev.filter((p) => p.id !== popup.id));
          }, 950);
        }
      },
      tableNpcs
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFishShooterOpen]);

  if (!isFishShooterOpen) return null;

  const selectedWeaponId: AmmoWeaponId = hud?.selectedWeaponId ?? 'normal';
  const activeWeapon = getAmmoWeaponById(selectedWeaponId);
  const ammoCounts = hud?.ammoCounts ?? {
    normal: Math.max(1000, fishInsertedCoins),
    mortar: 0,
    laser: 0,
    grenade: 0,
    missile: 0
  };
  const normalBullets = ammoCounts.normal;
  const selectedRemainingBullets = ammoCounts[selectedWeaponId] ?? 0;
  const isFiring = Boolean(hud?.autoFire);
  const activeSeats = (hud?.seats ?? []).filter((s) => s.enabled);
  const rankedSeats = [...activeSeats].sort((a, b) => b.score - a.score);

  const handleSelectWeapon = (wId: AmmoWeaponId) => {
    if (wId !== 'normal' && (ammoCounts[wId] <= 0 || wId === selectedWeaponId)) {
      const def = getAmmoWeaponById(wId);
      if (normalBullets >= def.normalBulletRatio) {
        engineRef.current?.exchangeNormalForHeavyAmmo(wId);
        return;
      }
      if (ammoCounts[wId] <= 0) {
        return;
      }
    }
    engineRef.current?.selectWeapon(wId);
  };

  const updateAimJoystickFromClient = (clientX: number, clientY: number) => {
    const base = aimStickBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > AIM_STICK_RADIUS) {
      dx = (dx / dist) * AIM_STICK_RADIUS;
      dy = (dy / dist) * AIM_STICK_RADIUS;
    }
    setAimKnob({ x: dx, y: dy });

    const normX = dx / AIM_STICK_RADIUS;
    const normY = -dy / AIM_STICK_RADIUS;
    const mag = Math.hypot(normX, normY);
    if (mag < AIM_DEADZONE) {
      engineRef.current?.setJoystickAimInput(0, 0, true);
    } else {
      engineRef.current?.setJoystickAimInput(normX, normY, true);
    }
  };

  const handleAimStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aimPointerIdRef.current !== null) return;
    e.stopPropagation();
    aimPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointer fallback
    }
    setIsAimStickActive(true);
    updateAimJoystickFromClient(e.clientX, e.clientY);
  };

  const handleAimStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== aimPointerIdRef.current) return;
    e.stopPropagation();
    updateAimJoystickFromClient(e.clientX, e.clientY);
  };

  const handleAimStickEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== aimPointerIdRef.current) return;
    e.stopPropagation();
    aimPointerIdRef.current = null;
    setIsAimStickActive(false);
    setAimKnob({ x: 0, y: 0 });
    engineRef.current?.setJoystickAimInput(0, 0, false);
  };

  /** Top-Left Circular +10 Xèng Icon Button */
  const handleTopUpTenTokens = () => {
    const qty = FISH_TOPUP_TOKENS_STEP;
    if (arcadeTokens < qty) return;
    if (insertTokenToFishMachine(qty)) {
      const addedBullets = qty * FISH_COINS_PER_TOKEN;
      setCoinSeq((c) => c + 1);
      engineRef.current?.addCoinsFromToken(addedBullets);
    }
  };

  const handleExchangeScoreForTokens = () => {
    const earned = engineRef.current?.markTokensExchanged() ?? 0;
    if (earned <= 0) return;
    setWinTokenSeq((s) => s + 1);
    awardArcadeTokens(earned);
  };

  /** Top-Right Circular "X" Stop-Playing Icon Button */
  const handleStandUpStop = () => {
    const remaining = engineRef.current?.getPlayerCoins() ?? 0;
    closeFishShooterGame(remaining);
    standUpFromArcadeSeat();
  };

  return (
    <div
      className="fish-arcade-overlay"
      role="dialog"
      aria-label="Game Bắn Cá Siêu Thị 3D"
      data-testid="fish-shooter-overlay"
    >
      {/* Full Upper-Area Fish Shooting Map Stage */}
      <div ref={canvasHostRef} className="fish-arcade-canvas-host" />

      {/* Clean Boxless Floating +Coin Numbers (zero text banners / zero dark pill boxes) */}
      <div className="fish-arcade-popups" aria-hidden="true">
        {popups.map((p) => (
          <div
            key={p.id}
            className="fish-score-popup"
            style={{
              left: `${p.screenX}px`,
              top: `${p.screenY}px`,
              color: p.color,
              fontSize: `${Math.min(34, p.fontSizePx)}px`
            }}
          >
            {p.text}
          </div>
        ))}
      </div>

      {/* Top-Left: Circular +10 Xèng Icon Button */}
      <button
        type="button"
        className="fish-corner-topup-btn"
        data-testid="fish-live-topup-token-btn"
        aria-label="Nạp 10 Xèng"
        disabled={arcadeTokens < FISH_TOPUP_TOKENS_STEP}
        onClick={handleTopUpTenTokens}
      >
        <span className="fish-corner-coin-ico">🪙</span>
        <span className="fish-corner-coin-badge">+10</span>
      </button>

      {/* Top-Right: Circular "X" Stop-Playing Icon Button */}
      <button
        type="button"
        className="fish-corner-close-x"
        data-testid="fish-shooter-standup-btn"
        aria-label="Dừng chơi"
        onClick={handleStandUpStop}
      >
        ✕
      </button>

      {/* Boxless Compact Remaining Ammo Number Directly Beneath the Player's Gun ("chỉ hiện số đạn còn dưới súng") */}
      {hud && (
        <div
          className="fish-under-gun-ammo-num"
          data-testid="fish-under-gun-ammo"
          style={{
            left: `${hud.cannonScreenX}px`,
            top: `${hud.cannonScreenY}px`,
            color: activeWeapon.glowColor
          }}
        >
          {selectedRemainingBullets.toLocaleString('vi-VN')}
        </div>
      )}

      {/* Lower Arcade Console Deck & Authentic .GLB Rigged 3D Character Hands */}
      <ArcadePovArms3D
        variant="joystick_console"
        accentColor={activeWeapon.color}
        joyX={isAimStickActive ? aimKnob.x / AIM_STICK_RADIUS : (hud?.humanAimNormX ?? 0)}
        joyY={isAimStickActive ? -aimKnob.y / AIM_STICK_RADIUS : (hud?.humanAimNormY ?? 0.25)}
        pressSeq={hud?.humanFireSeq ?? 0}
        coinSeq={coinSeq}
        winTokenSeq={winTokenSeq}
      />

      {/* End-of-1-Minute Round Summary (Compact Icon Actions) */}
      {hud?.roundFinished && (
        <div
          data-testid="fish-round-ranking-modal"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 96,
            background: 'rgba(6, 15, 32, 0.72)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            pointerEvents: 'auto'
          }}
        >
          <div
            style={{
              width: 'min(320px, 88vw)',
              borderRadius: 20,
              padding: '16px 14px',
              background: 'rgba(15, 23, 42, 0.92)',
              border: '1.5px solid #facc15',
              color: '#f8fafc',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              position: 'relative'
            }}
          >
            <button
              type="button"
              onClick={handleStandUpStop}
              aria-label="Dừng chơi"
              style={{
                position: 'absolute',
                top: 8,
                right: 8,
                width: 32,
                height: 32,
                borderRadius: '50%',
                border: '1.5px solid #fda4af',
                background: '#e11d48',
                color: '#ffffff',
                fontWeight: 900,
                fontSize: 15,
                cursor: 'pointer'
              }}
            >
              ✕
            </button>

            <div style={{ fontSize: 18, textAlign: 'center', color: '#fde047', fontWeight: 900 }}>
              🏆
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {rankedSeats.map((s, idx) => (
                <div
                  key={s.seatIndex}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '5px 10px',
                    borderRadius: 9,
                    background: s.isHuman ? 'rgba(14,165,233,0.28)' : 'rgba(255,255,255,0.06)',
                    fontWeight: 800,
                    fontSize: 12.5
                  }}
                >
                  <span>
                    #{idx + 1} {s.name}
                  </span>
                  <strong style={{ color: '#fde047' }}>{s.score.toLocaleString('vi-VN')}</strong>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 4 }}>
              {(hud.claimableTokens ?? 0) > 0 && (
                <button
                  type="button"
                  data-testid="fish-exchange-tokens-btn"
                  onClick={handleExchangeScoreForTokens}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: '50%',
                    border: '1.8px solid #fef08a',
                    background: 'linear-gradient(135deg, #f59e0b, #eab308)',
                    fontSize: 19,
                    cursor: 'pointer'
                  }}
                >
                  🤚
                </button>
              )}

              <button
                type="button"
                onClick={handleTopUpTenTokens}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: '50%',
                  border: '1.8px solid #67e8f9',
                  background: 'linear-gradient(135deg, #0284c7, #2563eb)',
                  color: '#ffffff',
                  fontSize: 19,
                  cursor: 'pointer'
                }}
              >
                ▶
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Minimal Floating Icon-Only Controls (Zero Wrapper Boxes, Zero Text) */}
      <div className="fish-icon-control-dock">
        {/* Left: Pure Icon Circular Joystick */}
        <div
          ref={aimStickBaseRef}
          className={`fish-aim-joystick-base${isAimStickActive ? ' active' : ''}`}
          data-testid="fish-aim-joystick"
          aria-label="Xoay súng"
          onPointerDown={handleAimStickDown}
          onPointerMove={handleAimStickMove}
          onPointerUp={handleAimStickEnd}
          onPointerCancel={handleAimStickEnd}
        >
          <div className="fish-aim-joystick-ring" />
          <span className="fish-aim-arrow is-left">◀</span>
          <span className="fish-aim-arrow is-up">▲</span>
          <span className="fish-aim-arrow is-right">▶</span>
          <div
            className="fish-aim-joystick-knob"
            style={{
              transform: `translate3d(${aimKnob.x}px, ${aimKnob.y}px, 0)`,
              borderColor: activeWeapon.glowColor
            }}
          />
        </div>

        {/* Center: 5 Floating Circular Weapon Icons (No Box Bar, No Numbers, No Text) */}
        <div className="fish-ammo-icons-row" role="radiogroup" aria-label="Loại đạn">
          {AMMO_WEAPONS.map((w) => {
            const isSelected = w.id === selectedWeaponId;
            const canAffordOrHas =
              w.id === 'normal' || ammoCounts[w.id] > 0 || normalBullets >= w.normalBulletRatio;
            return (
              <button
                key={w.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={w.icon}
                data-testid={`fish-weapon-icon-${w.id}`}
                className={`fish-ammo-icon-btn${isSelected ? ' is-selected' : ''}${
                  !canAffordOrHas ? ' is-dim' : ''
                }`}
                style={
                  isSelected
                    ? {
                        borderColor: w.glowColor,
                        boxShadow: `0 0 12px ${w.color}bb`
                      }
                    : undefined
                }
                onClick={() => handleSelectWeapon(w.id)}
              >
                {w.icon}
              </button>
            );
          })}
        </div>

        {/* Right: Single Circular Fire / Stop Icon */}
        <button
          type="button"
          className={`fish-fire-icon-trigger${isFiring ? ' is-firing-active' : ''}`}
          data-testid={isFiring ? 'fish-stop-fire-btn' : 'fish-fire-btn'}
          aria-label={isFiring ? 'Dừng' : 'Bắn'}
          style={{
            borderColor: isFiring ? '#fda4af' : activeWeapon.glowColor,
            boxShadow: isFiring
              ? '0 0 18px rgba(244, 63, 94, 0.8)'
              : `0 0 16px ${activeWeapon.color}88`
          }}
          onClick={() => {
            if (isFiring) {
              engineRef.current?.stopContinuousFire();
            } else {
              engineRef.current?.startContinuousFire();
            }
          }}
        >
          {isFiring ? '⏹' : '🔥'}
        </button>
      </div>
    </div>
  );
}
