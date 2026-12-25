import { useEffect, useState } from 'react';
import { useGameStore } from '../store/useGameStore';
import { ATM_BAY_SPECS } from '../scene/atmState';

const QUICK_MILLIONS = [0.5, 1, 2, 5, 10, 20];

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}₫`;
}

export function AtmWithdrawModal() {
  const atmModalOpen = useGameStore((s) => s.atmModalOpen);
  const atmModalBayIndex = useGameStore((s) => s.atmModalBayIndex);
  const walletBalance = useGameStore((s) => s.walletBalance);
  const closeAtmModal = useGameStore((s) => s.closeAtmModal);
  const confirmAtmWithdraw = useGameStore((s) => s.confirmAtmWithdraw);

  const [inputText, setInputText] = useState('2');

  useEffect(() => {
    if (atmModalOpen) {
      setInputText('2');
    }
  }, [atmModalOpen]);

  if (!atmModalOpen) return null;

  const baySpec =
    atmModalBayIndex !== null ? ATM_BAY_SPECS[atmModalBayIndex] : ATM_BAY_SPECS[0];
  const parsedMillions = Number.parseFloat(inputText.replace(',', '.'));
  const validMillions =
    Number.isFinite(parsedMillions) && parsedMillions >= 0.5
      ? Math.min(50, Math.round(parsedMillions * 2) / 2)
      : 0;
  const amountVnd = Math.round(validMillions * 1_000_000);
  const billCount = Math.round(amountVnd / 500_000);

  const bankAccent =
    baySpec?.bank === 'vietinbank'
      ? '#006bb8'
      : baySpec?.bank === 'vietcombank'
        ? '#0d8a4b'
        : '#d61922';

  const handleDigit = (d: string) => {
    setInputText((prev) => {
      if (d === '.') {
        if (prev.includes('.')) return prev;
        return prev === '' ? '0.' : `${prev}.`;
      }
      if (prev === '0') return d;
      if (prev.length >= 4) return prev;
      return `${prev}${d}`;
    });
  };

  const handleBackspace = () => setInputText((prev) => prev.slice(0, -1));
  const handleClear = () => setInputText('');
  const handleSubmit = () => {
    if (validMillions < 0.5) return;
    confirmAtmWithdraw(validMillions);
  };

  return (
    <div
      data-testid="atm-withdraw-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Rút tiền mặt tại cây ATM"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={closeAtmModal}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(226, 232, 240, 0.36)',
        backdropFilter: 'blur(8px)',
        padding: '14px',
        pointerEvents: 'auto'
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '396px',
          borderRadius: '18px',
          border: '1px solid rgba(255, 255, 255, 0.84)',
          background: 'linear-gradient(160deg, rgba(255, 255, 255, 0.84) 0%, rgba(241, 247, 255, 0.78) 100%)',
          backdropFilter: 'blur(16px) saturate(1.2)',
          color: '#0f172a',
          boxShadow: '0 20px 48px rgba(15, 23, 42, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.9)',
          overflow: 'hidden'
        }}
      >
        {/* Bank Header Strip */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            background: `linear-gradient(135deg, ${bankAccent}, #0f172a)`,
            color: '#ffffff'
          }}
        >
          <div>
            <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em', opacity: 0.85, textTransform: 'uppercase' }}>
              Rút tiền mặt · ATM 24/7
            </div>
            <div style={{ fontSize: '16px', fontWeight: 800, marginTop: '2px' }}>
              {baySpec?.bankLabel ?? 'ATM Cash Corner'}
            </div>
          </div>
          <button
            type="button"
            onClick={closeAtmModal}
            aria-label="Đóng cây ATM"
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '10px',
              border: 'none',
              background: 'rgba(255, 255, 255, 0.16)',
              color: '#ffffff',
              fontSize: '20px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            ×
          </button>
        </div>

        <div style={{ padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: '11px' }}>
          {/* Shared Player App-Wide Wallet Balance */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderRadius: '12px',
              background: 'rgba(255, 255, 255, 0.72)',
              border: '1px solid rgba(148, 163, 184, 0.28)',
              padding: '9px 13px'
            }}
          >
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>
              Số dư tiền hiện có (toàn App)
            </span>
            <strong style={{ fontSize: '14px', fontWeight: 800, color: '#059669', fontVariantNumeric: 'tabular-nums' }}>
              {formatVnd(walletBalance)}
            </strong>
          </div>

          {/* Withdrawal Amount Display (Triệu VNĐ) */}
          <div
            style={{
              borderRadius: '12px',
              background: 'rgba(240, 249, 255, 0.76)',
              border: '1px solid rgba(14, 165, 233, 0.34)',
              padding: '11px 13px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#0369a1' }}>
                Nhập số tiền rút (Triệu VNĐ)
              </span>
              <span style={{ fontSize: '11px', color: '#64748b' }}>Bội số 0.5 Triệu</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: '6px' }}>
              <div style={{ fontSize: '24px', fontWeight: 900, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
                {inputText || '0'}{' '}
                <span style={{ fontSize: '13px', fontWeight: 700, color: '#0284c7' }}>Triệu VNĐ</span>
              </div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155', fontVariantNumeric: 'tabular-nums' }}>
                = {formatVnd(amountVnd)}
              </div>
            </div>

            {/* Realistic 500,000 VND Banknote Preview */}
            <div
              style={{
                marginTop: '9px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.72)',
                border: '1px solid rgba(148, 163, 184, 0.32)',
                padding: '7px 10px'
              }}
            >
              <img
                src="/assets/Tang1/images/textures/vnd_500k.svg"
                alt="Tờ tiền 500.000 VNĐ"
                style={{
                  height: '36px',
                  width: 'auto',
                  borderRadius: '4px',
                  border: '1px solid rgba(14, 165, 233, 0.38)',
                  flexShrink: 0
                }}
              />
              <div style={{ fontSize: '12px', lineHeight: 1.35, color: '#334155' }}>
                {billCount > 0 ? (
                  <>
                    Máy sẽ nhả{' '}
                    <strong style={{ color: '#0284c7' }}>{billCount} tờ 500.000₫</strong> lên
                    thành gờ khe tiền.
                  </>
                ) : (
                  <span style={{ color: '#fbbf24' }}>
                    Nhập tối thiểu 0.5 Triệu (1 tờ 500.000₫)
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Quick Amount Chips */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '6px' }}>
            {QUICK_MILLIONS.map((m) => {
              const active = Number(inputText) === m;
              return (
                <button
                  key={`quick-${m}`}
                  type="button"
                  onClick={() => setInputText(String(m))}
                  style={{
                    height: '32px',
                    borderRadius: '8px',
                    border: active ? '1px solid #67e8f9' : '1px solid rgba(71, 85, 105, 0.8)',
                    background: active ? '#06b6d4' : 'rgba(30, 41, 59, 0.92)',
                    color: active ? '#020617' : '#e2e8f0',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  {m}Tr
                </button>
              );
            })}
          </div>

          {/* Numeric Banking Keypad */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map((key) => (
              <button
                key={`pad-${key}`}
                type="button"
                onClick={() => (key === '⌫' ? handleBackspace() : handleDigit(key))}
                style={{
                  height: '40px',
                  borderRadius: '10px',
                  border: '1px solid rgba(71, 85, 105, 0.75)',
                  background: 'rgba(30, 41, 59, 0.96)',
                  color: '#ffffff',
                  fontSize: '16px',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                {key}
              </button>
            ))}
          </div>

          {/* Bottom Action Row: Hủy / Xóa / OK */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', paddingTop: '2px' }}>
            <button
              type="button"
              onClick={closeAtmModal}
              style={{
                height: '44px',
                borderRadius: '12px',
                border: '1px solid rgba(100, 116, 139, 0.7)',
                background: 'rgba(30, 41, 59, 0.95)',
                color: '#e2e8f0',
                fontSize: '14px',
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleClear}
              style={{
                height: '44px',
                borderRadius: '12px',
                border: 'none',
                background: '#d97706',
                color: '#ffffff',
                fontSize: '14px',
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              Xóa
            </button>
            <button
              type="button"
              data-testid="atm-withdraw-ok-btn"
              disabled={validMillions < 0.5}
              onClick={handleSubmit}
              style={{
                height: '44px',
                borderRadius: '12px',
                border: 'none',
                background: validMillions < 0.5 ? 'rgba(16, 185, 129, 0.4)' : '#10b981',
                color: '#022c22',
                fontSize: '15px',
                fontWeight: 900,
                cursor: validMillions < 0.5 ? 'not-allowed' : 'pointer',
                boxShadow: '0 8px 20px rgba(16, 185, 129, 0.35)'
              }}
            >
              OK
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
