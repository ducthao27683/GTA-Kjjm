import { useEffect, useState } from 'react';
import { isMockAuthMode } from '../auth/firebaseConfig';
import {
  consumePendingRedirectError,
  formatAuthErrorMessage,
  loginWithGmail
} from '../auth/authService';
import { soundManager } from '../audio/soundManager';
import { useGameStore } from '../store/useGameStore';

function GoogleGLogoSvg() {
  return (
    <svg
      className="auth-google-icon"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.45c-.24 1.26-.96 2.32-2.04 3.04l3.3 2.56c1.92-1.77 3.03-4.38 3.03-7.48 0-.72-.06-1.41-.19-2.02H12z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.75 0 5.06-.91 6.74-2.46l-3.3-2.56c-.91.61-2.08.98-3.44.98-2.64 0-4.88-1.78-5.68-4.18l-3.4 2.62C4.59 19.73 8.03 22 12 22z"
      />
      <path
        fill="#FBBC05"
        d="M6.32 13.78A6.03 6.03 0 0 1 6 12c0-.62.11-1.22.32-1.78L2.92 7.6A9.98 9.98 0 0 0 2 12c0 1.61.39 3.13 1.08 4.4l3.24-2.62z"
      />
      <path
        fill="#4285F4"
        d="M12 6.04c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 2.99 14.75 2 12 2 8.03 2 4.59 4.27 2.92 7.6l3.4 2.62c.8-2.4 3.04-4.18 5.68-4.18z"
      />
    </svg>
  );
}

export function AuthModuleOverlay() {
  const authUser = useGameStore((s) => s.authUser);
  const authHydrated = useGameStore((s) => s.authHydrated);
  const authBusy = useGameStore((s) => s.authBusy);
  const startGuestTrialMode = useGameStore((s) => s.startGuestTrialMode);

  const [loginLoading, setLoginLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mockEmail, setMockEmail] = useState('kjjm.player@gmail.com');
  const [showMockTools, setShowMockTools] = useState(false);

  useEffect(() => {
    const redirectErr = consumePendingRedirectError();
    if (redirectErr) {
      setErrorMsg(formatAuthErrorMessage(redirectErr));
    }
  }, [authHydrated]);

  const handleGmailLogin = async (simulateError: 'cancel' | 'network' | null = null) => {
    if (loginLoading) return;
    setErrorMsg(null);
    setLoginLoading(true);
    try {
      await loginWithGmail({
        mockEmail,
        simulateError
      });
    } catch (err) {
      setErrorMsg(formatAuthErrorMessage(err));
    } finally {
      setLoginLoading(false);
    }
  };

  const handleGuestTrial = () => {
    soundManager.playPlateRollTick();
    soundManager.ensureBgmStarted();
    startGuestTrialMode();
  };

  if (authUser) {
    return null;
  }

  const isCheckingAuth = !authHydrated || authBusy || loginLoading;

  return (
    <div className="auth-login-overlay" data-testid="auth-login-screen">
      <div className="auth-bokeh-veil" aria-hidden="true" />

      <main className="auth-login-card" aria-label="Đăng nhập AEON MALL 3D">
        <div className="auth-logo-block">
          <div className="auth-logo-emblem" aria-hidden="true">
            <span className="auth-logo-diamond">✦</span>
          </div>
          <h1 className="auth-logo-title">AEON MALL</h1>
        </div>

        {errorMsg && (
          <div className="auth-error-banner" role="alert" data-testid="auth-error-banner">
            <span className="auth-error-icon" aria-hidden="true">
              !
            </span>
            <span className="auth-error-text">{errorMsg}</span>
            <button
              type="button"
              className="auth-error-close"
              aria-label="Đóng"
              onClick={() => setErrorMsg(null)}
            >
              ×
            </button>
          </div>
        )}

        {isMockAuthMode && (
          <div className="auth-mock-box" data-testid="auth-mock-panel">
            <div className="auth-mock-head">
              <span className="auth-mock-badge">MOCK AUTH</span>
              <button
                type="button"
                className="auth-mock-tools-toggle"
                data-testid="toggle-mock-error-tools"
                onClick={() => setShowMockTools((v) => !v)}
              >
                {showMockTools ? 'Ẩn' : 'Test lỗi ▾'}
              </button>
            </div>
            <input
              id="mock-gmail-input"
              type="email"
              aria-label="Email Gmail giả lập"
              className="auth-mock-input"
              data-testid="mock-email-input"
              value={mockEmail}
              disabled={isCheckingAuth}
              onChange={(e) => setMockEmail(e.target.value)}
              placeholder="tenban@gmail.com"
              autoComplete="email"
            />
            {showMockTools && (
              <div className="auth-mock-sim-row">
                <button
                  type="button"
                  className="auth-mock-sim-btn"
                  data-testid="simulate-cancel-btn"
                  disabled={isCheckingAuth}
                  onClick={() => handleGmailLogin('cancel')}
                >
                  Hủy Popup
                </button>
                <button
                  type="button"
                  className="auth-mock-sim-btn"
                  data-testid="simulate-offline-btn"
                  disabled={isCheckingAuth}
                  onClick={() => handleGmailLogin('network')}
                >
                  Mất Mạng
                </button>
              </div>
            )}
          </div>
        )}

        <div className="auth-btn-stack">
          <button
            type="button"
            className={`auth-gmail-btn ${isCheckingAuth ? 'is-loading' : ''}`}
            data-testid="gmail-login-btn"
            disabled={isCheckingAuth}
            onClick={() => handleGmailLogin(null)}
          >
            {isCheckingAuth ? (
              <>
                <span className="auth-btn-spinner" aria-hidden="true" />
                <span>Đang xác thực...</span>
              </>
            ) : (
              <>
                <span className="auth-google-icon-wrap">
                  <GoogleGLogoSvg />
                </span>
                <span>Đăng nhập bằng Gmail</span>
              </>
            )}
          </button>

          <button
            type="button"
            className="auth-trial-btn"
            data-testid="guest-trial-btn"
            disabled={isCheckingAuth}
            onClick={handleGuestTrial}
          >
            Chơi thử
          </button>
        </div>
      </main>
    </div>
  );
}
