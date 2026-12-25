import { useCallback, useEffect, useRef, useState } from 'react';
import { useGameStore, type PlayableCharacterId } from '../store/useGameStore';
import { normalizeProfileKey, useCharacterProfileStore } from '../store/characterProfileStore';
import { soundManager } from '../audio/soundManager';
import { getProtagonistSpec, getSharedProtagonistController } from '../scene/ProtagonistController';
import { preloadSafeGLTF } from '../scene/safeTextureLoader';

export function RoyalCharacterSelectOverlay() {
  const setSelectedCharacterId = useGameStore((s) => s.setSelectedCharacterId);
  const confirmCharacterSelection = useGameStore((s) => s.confirmCharacterSelection);
  const profiles = useCharacterProfileStore((s) => s.profiles);
  const [entering, setEntering] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadLabel, setLoadLabel] = useState('Đang nạp nhân vật...');
  const rafRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);

  const activeId: PlayableCharacterId = 'kjj';
  const activeSpec = getProtagonistSpec(activeId);
  const activeVitals = profiles[normalizeProfileKey(activeId)].vitals;

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
    };
  }, []);

  const handleSelectCharacter = useCallback(
    (id: 'kjj') => {
      if (entering) return;
      soundManager.playPlateRollTick();
      setSelectedCharacterId(id);
      void getSharedProtagonistController().switchCharacter(id, { mountStandaloneModel: false });
    },
    [entering, setSelectedCharacterId]
  );

  const handleConfirmEnterGame = useCallback(() => {
    if (entering) return;
    setEntering(true);
    setLoadProgress(6);
    setLoadLabel(`Đang nạp ${activeSpec.displayName}...`);
    soundManager.ensureBgmStarted();
    soundManager.playSalonCompleteChime();

    let modelReady = false;
    void preloadSafeGLTF(activeSpec.modelUrl).finally(() => {
      modelReady = true;
    });

    const startMs = performance.now();
    const MIN_LOAD_MS = 1050;

    const tick = (nowMs: number) => {
      const elapsed = nowMs - startMs;
      const timePct = Math.min(100, (elapsed / MIN_LOAD_MS) * 100);
      const targetPct = modelReady ? timePct : Math.min(88, timePct);
      const rounded = Math.max(6, Math.round(targetPct));
      setLoadProgress(rounded);

      if (rounded < 42) {
        setLoadLabel(`Đang nạp ${activeSpec.displayName}...`);
      } else if (rounded < 84) {
        setLoadLabel('Đang khởi tạo không gian AEON Mall...');
      } else {
        setLoadLabel('Sẵn sàng vào game!');
      }

      if (rounded >= 100 && modelReady) {
        rafRef.current = null;
        finishTimerRef.current = window.setTimeout(() => {
          confirmCharacterSelection(activeId);
        }, 120);
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [activeId, activeSpec.displayName, activeSpec.modelUrl, confirmCharacterSelection, entering]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (entering) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleConfirmEnterGame();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [entering, handleConfirmEnterGame]);

  return (
    <div
      className="royal-select-overlay"
      role="dialog"
      aria-label="Chọn nhân vật"
    >
      {/* Top Centered Stylized Uppercase White Title with Pure White Glow */}
      <header className="royal-select-header">
        <h1 className="royal-select-title">CHỌN NHÂN VẬT</h1>
      </header>

      {/* Bottom Zone: Compact Character Names near feet + Wavy Wood-Grain Horizontal Banner + Tiny Translucent Status */}
      <footer className="royal-select-footer">
        {/* Compact character names lifted closer to the characters' feet */}
        <div className="royal-sparkle-names" role="radiogroup" aria-label="Chọn nhân vật">
          <button
            type="button"
            role="radio"
            aria-checked={activeId === 'kjj'}
            data-testid="royal-char-kjj"
            className={`royal-sparkle-name-btn is-kjjm ${activeId === 'kjj' ? 'is-selected' : ''}`}
            onClick={() => handleSelectCharacter('kjj')}
          >
            <span className="royal-sparkle-star is-left" aria-hidden="true">
              ✦
            </span>
            <span className="royal-sparkle-text">Kjjm</span>
            <span className="royal-sparkle-star is-right" aria-hidden="true">
              ✦
            </span>
          </button>
        </div>

        {/* Impressive Horizontal Wood-Grain Plaque with Subtle Wavy Texture, 3D Lighting & Shading */}
        <div className="royal-wood-banner">
          <div className="royal-wood-banner-sheen" aria-hidden="true" />
          <div className="royal-wood-banner-main">
            <div className="royal-wood-char-badge">
              <img
                src={activeSpec.avatarUrl}
                alt={activeSpec.displayName}
                className="royal-wood-char-thumb"
              />
              <div className="royal-wood-char-meta">
                <span className="royal-wood-char-name">{activeSpec.displayName}</span>
                <span className="royal-wood-char-sub">{activeSpec.subtitle}</span>
              </div>
            </div>

            <button
              type="button"
              className="royal-enter-game-btn"
              data-testid="royal-play-trial-btn"
              onClick={handleConfirmEnterGame}
              disabled={entering}
            >
              <span className="royal-enter-btn-shimmer" aria-hidden="true" />
              <span>{entering ? 'Loading...' : 'Play'}</span>
            </button>
          </div>

          {/* In-panel Loading Progress Bar shown right inside the bottom wood-grain panel on Play click */}
          {entering && (
            <div className="royal-banner-loading" role="progressbar" aria-valuenow={loadProgress} aria-valuemin={0} aria-valuemax={100}>
              <div className="royal-banner-loading-head">
                <span className="royal-banner-loading-label">{loadLabel}</span>
                <span className="royal-banner-loading-pct">{loadProgress}%</span>
              </div>
              <div className="royal-banner-loading-track">
                <div
                  className="royal-banner-loading-fill"
                  style={{ width: `${loadProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Tiny Translucent Last-Logout Stamina & Spirit Status Strip */}
        <div className="royal-logout-status-strip" aria-label="Trạng thái trước khi đăng xuất">
          <div className="royal-logout-stat">
            <span className="royal-logout-stat-label">Thể lực</span>
            <div className="royal-logout-bar-track">
              <div
                className="royal-logout-bar-fill is-stamina"
                style={{ width: `${Math.round(activeVitals.stamina)}%` }}
              />
            </div>
            <span className="royal-logout-stat-val">{Math.round(activeVitals.stamina)}%</span>
          </div>

          <span className="royal-logout-sep" aria-hidden="true">·</span>

          <div className="royal-logout-stat">
            <span className="royal-logout-stat-label">Tinh thần</span>
            <div className="royal-logout-bar-track">
              <div
                className="royal-logout-bar-fill is-spirit"
                style={{ width: `${Math.round(activeVitals.spirit)}%` }}
              />
            </div>
            <span className="royal-logout-stat-val">{Math.round(activeVitals.spirit)}%</span>
          </div>

          <span className="royal-logout-time" title="Lưu lần đăng xuất gần nhất">
            ({activeVitals.lastLogoutLabel})
          </span>
        </div>
      </footer>
    </div>
  );
}
