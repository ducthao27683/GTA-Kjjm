import { useState } from 'react';
import { useGameStore } from '../store/useGameStore';
import {
  ARCADE_TOKEN_PRICE_VND,
  FISH_COINS_PER_TOKEN,
  MAX_TOKEN_PURCHASE_QTY,
  MIN_TOKEN_PURCHASE_QTY
} from '../scene/gameCenterState';

const TOKEN_PACKAGES = [
  { qty: 50, label: '50 Xèng', bonus: '50.000 Đạn' },
  { qty: 100, label: '100 Xèng', bonus: '100.000 Đạn' },
  { qty: 500, label: '500 Xèng', bonus: '500.000 Đạn' },
  { qty: 1000, label: '1.000 Xèng', bonus: '1.000.000 Đạn' },
  { qty: 2000, label: '2.000 Xèng', bonus: '2.000.000 Đạn' },
  { qty: 5000, label: '5.000 Xèng', bonus: '5.000.000 Đạn' }
] as const;

export function TokenBarModal() {
  const isOpen = useGameStore((s) => s.tokenBarModalOpen);
  const closeTokenBarModal = useGameStore((s) => s.closeTokenBarModal);
  const buyArcadeTokens = useGameStore((s) => s.buyArcadeTokens);
  const arcadeTokens = useGameStore((s) => s.arcadeTokens);
  const walletBalance = useGameStore((s) => s.walletBalance);

  const [customQty, setCustomQty] = useState<number>(100);

  if (!isOpen) return null;

  const clampedQty = Math.min(
    MAX_TOKEN_PURCHASE_QTY,
    Math.max(MIN_TOKEN_PURCHASE_QTY, Math.floor(customQty || MIN_TOKEN_PURCHASE_QTY))
  );
  const customCostVnd = clampedQty * ARCADE_TOKEN_PRICE_VND;
  const canAffordCustom = walletBalance >= customCostVnd;

  return (
    <div
      className="token-bar-backdrop"
      role="dialog"
      aria-label="Quầy bán Xèng Game Center"
      data-testid="token-bar-modal"
    >
      <div className="token-bar-card" style={{ width: 'min(480px, 94vw)' }}>
        <div className="token-bar-head">
          <div>
            <div className="token-bar-kicker">GAME CENTER · QUẦY BÁN XÈNG (50 – 5.000 XÈNG)</div>
            <h3 className="token-bar-title">Mua Xèng Chơi Game</h3>
          </div>
          <button
            type="button"
            className="token-bar-close"
            onClick={closeTokenBarModal}
            aria-label="Đóng"
          >
            ✕
          </button>
        </div>

        <div className="token-bar-stats">
          <span>
            💰 Ví: <strong>{walletBalance.toLocaleString('vi-VN')}đ</strong>
          </span>
          <span>
            🪙 Đang có: <strong>{arcadeTokens.toLocaleString('vi-VN')} Xèng</strong>
          </span>
        </div>

        <div className="token-bar-rate">
          Đơn giá: <strong>{ARCADE_TOKEN_PRICE_VND.toLocaleString('vi-VN')}đ / 1 Xèng</strong> (
          {FISH_COINS_PER_TOKEN.toLocaleString('vi-VN')} đạn Bắn Cá · Mỗi lần mua từ{' '}
          <strong>50 – 5.000 Xèng</strong>)
        </div>

        <div
          className="token-bar-grid"
          style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginBottom: 12 }}
        >
          {TOKEN_PACKAGES.map((pkg) => {
            const totalVnd = pkg.qty * ARCADE_TOKEN_PRICE_VND;
            const canAfford = walletBalance >= totalVnd;
            return (
              <button
                key={pkg.qty}
                type="button"
                className="token-pkg-btn"
                style={{ padding: '10px 6px' }}
                disabled={!canAfford}
                data-testid={`buy-token-${pkg.qty}`}
                onClick={() => {
                  setCustomQty(pkg.qty);
                  buyArcadeTokens(pkg.qty);
                }}
              >
                <span className="token-pkg-qty" style={{ fontSize: 13.5 }}>
                  🪙 {pkg.label}
                </span>
                <span className="token-pkg-bonus" style={{ fontSize: 10.5 }}>
                  {pkg.bonus}
                </span>
                <strong className="token-pkg-price" style={{ fontSize: 12.5 }}>
                  {totalVnd.toLocaleString('vi-VN')}đ
                </strong>
              </button>
            );
          })}
        </div>

        {/* Custom Slider & Number Input (50 .. 5.000 Xèng) */}
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 14,
            background: '#f8fafc',
            border: '1.5px solid #cbd5e1',
            display: 'flex',
            flexDirection: 'column',
            gap: 8
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12.5, fontWeight: 800, color: '#334155' }}>
              Số lượng tùy chọn (50 – 5.000):
            </span>
            <input
              type="number"
              min={MIN_TOKEN_PURCHASE_QTY}
              max={MAX_TOKEN_PURCHASE_QTY}
              step={10}
              value={customQty}
              aria-label="Số lượng Xèng mua"
              data-testid="custom-token-qty-input"
              onChange={(e) => setCustomQty(Number(e.target.value))}
              onBlur={() => setCustomQty(clampedQty)}
              style={{
                width: 86,
                padding: '4px 8px',
                borderRadius: 8,
                border: '1.5px solid #94a3b8',
                fontWeight: 900,
                fontSize: 13.5,
                textAlign: 'right',
                color: '#0f172a'
              }}
            />
          </div>

          <input
            type="range"
            min={MIN_TOKEN_PURCHASE_QTY}
            max={MAX_TOKEN_PURCHASE_QTY}
            step={10}
            value={clampedQty}
            aria-label="Thanh trượt chọn Xèng"
            onChange={(e) => setCustomQty(Number(e.target.value))}
            style={{ width: '100%', accentColor: '#0284c7', cursor: 'pointer' }}
          />

          <button
            type="button"
            disabled={!canAffordCustom}
            data-testid="buy-token-custom-btn"
            onClick={() => buyArcadeTokens(clampedQty)}
            style={{
              border: 'none',
              borderRadius: 12,
              padding: '11px 12px',
              background: canAffordCustom
                ? 'linear-gradient(135deg, #0284c7, #ec4899)'
                : '#cbd5e1',
              color: '#ffffff',
              fontWeight: 900,
              fontSize: 14,
              cursor: canAffordCustom ? 'pointer' : 'not-allowed'
            }}
          >
            🪙 Mua {clampedQty.toLocaleString('vi-VN')} Xèng · {customCostVnd.toLocaleString('vi-VN')}đ
          </button>
        </div>
      </div>
    </div>
  );
}
