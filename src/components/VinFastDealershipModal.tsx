import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../store/useGameStore';
import {
  VINFAST_PRICE_VND,
  VINFAST_SCOOTER_SPECS,
  type VinFastColorId
} from '../scene/vinfastState';
import { soundManager } from '../audio/soundManager';

function randomFiveDigits(): string {
  const num = Math.floor(10000 + Math.random() * 90000);
  return String(num);
}

function formatPlateDisplay(digitsRaw: string): string {
  const clean = digitsRaw.replace(/[^0-9]/g, '').slice(0, 5);
  if (clean.length === 0) return '---.--';
  const padded = clean.padEnd(5, '-');
  return `${padded.slice(0, 3)}.${padded.slice(3, 5)}`;
}

export function VinFastDealershipModal() {
  const isOpen = useGameStore((s) => s.isVinFastModalOpen);
  const closeModal = useGameStore((s) => s.closeVinFastModal);
  const walletBalance = useGameStore((s) => s.walletBalance);
  const selectedColor = useGameStore((s) => s.vinFastSelectedColor);
  const selectColor = useGameStore((s) => s.selectVinFastColor);
  const purchasedColor = useGameStore((s) => s.vinFastPurchasedColor);
  const payScooter = useGameStore((s) => s.payVinFastScooter);
  const plateNumber = useGameStore((s) => s.vinFastPlateNumber);
  const setPlateNumber = useGameStore((s) => s.setVinFastPlateNumber);
  const hasKey = useGameStore((s) => s.hasVinFastKey);
  const claimKey = useGameStore((s) => s.claimVinFastKey);

  const [isRollingPlate, setIsRollingPlate] = useState(false);
  const [rollingDigits, setRollingDigits] = useState('00000');
  const [customDigits, setCustomDigits] = useState('');
  const rollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, closeModal]);

  useEffect(() => {
    return () => {
      if (rollTimerRef.current !== null) {
        window.clearInterval(rollTimerRef.current);
      }
    };
  }, []);

  if (!isOpen) return null;

  const activeColorId: VinFastColorId = purchasedColor ?? selectedColor;
  const activeSpec =
    VINFAST_SCOOTER_SPECS.find((s) => s.id === activeColorId) ?? VINFAST_SCOOTER_SPECS[2];
  const isPaid = Boolean(purchasedColor);
  const hasPlate = Boolean(plateNumber);
  const canPay = !isPaid && walletBalance >= VINFAST_PRICE_VND;
  const cleanCustomDigits = customDigits.replace(/[^0-9]/g, '').slice(0, 5);
  const canConfirmCustom = isPaid && !isRollingPlate && cleanCustomDigits.length === 5;

  const handlePay = () => {
    if (isPaid) return;
    const ok = payScooter();
    if (ok) {
      soundManager.playMoneyInsert();
    }
  };

  const handleCustomInputChange = (rawVal: string) => {
    const digits = rawVal.replace(/[^0-9]/g, '').slice(0, 5);
    setCustomDigits(digits);
    // Live-update plate number as soon as user finishes typing 5 digits!
    if (isPaid && digits.length === 5) {
      setPlateNumber(`29A - ${formatPlateDisplay(digits)}`);
    }
  };

  const handleConfirmCustomPlate = () => {
    if (!canConfirmCustom) return;
    soundManager.playPlateRollWin();
    setPlateNumber(`29A - ${formatPlateDisplay(cleanCustomDigits)}`);
  };

  const handleRollPlate = () => {
    if (!isPaid || isRollingPlate) return;
    setIsRollingPlate(true);
    let ticks = 0;
    const totalTicks = 14;
    rollTimerRef.current = window.setInterval(() => {
      ticks += 1;
      const d = randomFiveDigits();
      setRollingDigits(d);
      soundManager.playPlateRollTick();
      if (ticks >= totalTicks) {
        if (rollTimerRef.current !== null) {
          window.clearInterval(rollTimerRef.current);
          rollTimerRef.current = null;
        }
        const finalDigits = randomFiveDigits();
        setRollingDigits(finalDigits);
        setCustomDigits(finalDigits);
        setIsRollingPlate(false);
        soundManager.playPlateRollWin();
        setPlateNumber(`29A - ${formatPlateDisplay(finalDigits)}`);
      }
    }, 68);
  };

  const handleClaimKey = () => {
    if (!isPaid || !hasPlate) return;
    soundManager.playKeyPickup();
    claimKey();
  };

  const displayDigits = isRollingPlate
    ? formatPlateDisplay(rollingDigits)
    : cleanCustomDigits.length > 0
      ? formatPlateDisplay(cleanCustomDigits)
      : plateNumber
        ? plateNumber.replace(/^29A\s*-\s*/i, '')
        : '---.--';

  return (
    <div
      className="vf-modal-backdrop"
      data-testid="vinfast-dealership-modal"
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) {
          closeModal();
        }
      }}
    >
      <div className="vf-modal-card" onPointerDown={(e) => e.stopPropagation()}>
        {/* Top VinFast Brand Header */}
        <div className="vf-modal-header">
          <div>
            <div className="vf-modal-kicker">Showroom VinFast AEON Mall</div>
            <h2 className="vf-modal-title">Mua Xe Máy Điện VinFast</h2>
          </div>
          <button
            type="button"
            onClick={closeModal}
            className="vf-modal-close"
            aria-label="Đóng cửa sổ mua xe VinFast"
          >
            ✕
          </button>
        </div>

        <div className="vf-modal-body">
          {/* Wallet Balance Summary */}
          <div className="vf-wallet-row">
            <span className="vf-wallet-label">Số dư ví hiện tại:</span>
            <span className="vf-wallet-amount">
              {walletBalance.toLocaleString('vi-VN')} đ
            </span>
          </div>

          {/* Step 1: Choose Scooter Color */}
          <div>
            <div className="vf-step-header">
              <span>1. Chọn màu xe ({activeSpec.nameVi})</span>
              <span className="vf-price-tag">20.000.000 đ</span>
            </div>
            <div className="vf-color-grid">
              {VINFAST_SCOOTER_SPECS.map((sp) => {
                const selected = activeColorId === sp.id;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    disabled={isPaid}
                    onClick={() => selectColor(sp.id)}
                    data-testid={`vinfast-color-${sp.id}`}
                    className={`vf-color-btn ${selected ? 'selected' : ''}`}
                  >
                    <img
                      src={`/assets/Tang1/shops/vinfast/vf-${sp.id}.jpg`}
                      alt={sp.modelName}
                      loading="lazy"
                      className="w-11 h-11 rounded-lg object-cover border border-white/25 shrink-0"
                    />
                    <span className="vf-color-name flex items-center gap-1.5">
                      <span
                        className="vf-color-swatch"
                        style={{ backgroundColor: sp.bodyHex, width: 10, height: 10 }}
                      />
                      {sp.nameVi}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Payment 20.000.000 */}
          <div className="vf-step-box">
            <div className="vf-step-header">
              <span>2. Thanh toán mua xe</span>
              {isPaid && <span className="vf-done-tag">Đã thanh toán ✓</span>}
            </div>
            <button
              type="button"
              disabled={isPaid || !canPay}
              onClick={handlePay}
              data-testid="vinfast-pay-btn"
              className={`vf-btn ${
                isPaid ? 'vf-btn-done' : canPay ? 'vf-btn-pay' : 'vf-btn-disabled'
              }`}
            >
              {isPaid
                ? `Đã mua ${activeSpec.modelName} ✓`
                : 'Thanh toán 20.000.000 đ'}
            </button>
          </div>

          {/* Step 3: Custom Type-In OR Random 5-Digit License Plate 29A */}
          <div className="vf-step-box">
            <div className="vf-step-header">
              <span>3. Nhập hoặc bấm biển số (29A)</span>
              {hasPlate && <span className="vf-done-tag">Đã cấp biển ✓</span>}
            </div>
            <div className="vf-plate-row">
              <div className="vf-plate-card" data-testid="vinfast-plate-preview">
                <span className="vf-plate-top">29A</span>
                <div className="vf-plate-divider" />
                <span className="vf-plate-bottom">{displayDigits}</span>
              </div>

              <div className="vf-plate-controls">
                <div className="vf-plate-input-wrap">
                  <span className="vf-plate-prefix">29A -</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    disabled={!isPaid || isRollingPlate}
                    value={customDigits}
                    onChange={(e) => handleCustomInputChange(e.target.value)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter' && canConfirmCustom) {
                        handleConfirmCustomPlate();
                      }
                    }}
                    onKeyUp={(e) => e.stopPropagation()}
                    placeholder="Gõ 5 số (VD: 88888)"
                    className="vf-plate-input"
                    data-testid="vinfast-plate-input"
                    aria-label="Nhập 5 số biển số xe máy 29A"
                  />
                </div>
                <div className="vf-plate-btn-group">
                  <button
                    type="button"
                    disabled={!canConfirmCustom}
                    onClick={handleConfirmCustomPlate}
                    data-testid="vinfast-confirm-plate-btn"
                    className={`vf-btn vf-btn-sm ${
                      canConfirmCustom ? 'vf-btn-confirm' : 'vf-btn-disabled'
                    }`}
                  >
                    Xác nhận
                  </button>
                  <button
                    type="button"
                    disabled={!isPaid || isRollingPlate}
                    onClick={handleRollPlate}
                    data-testid="vinfast-roll-plate-btn"
                    className={`vf-btn vf-btn-sm ${
                      isPaid ? 'vf-btn-plate' : 'vf-btn-disabled'
                    }`}
                  >
                    {isRollingPlate ? 'Đang quay...' : 'Ngẫu nhiên'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Step 4: Claim Smart Key */}
          <button
            type="button"
            disabled={!isPaid || !hasPlate || hasKey}
            onClick={handleClaimKey}
            data-testid="vinfast-claim-key-btn"
            className={`vf-btn ${
              hasKey
                ? 'vf-btn-done'
                : isPaid && hasPlate
                  ? 'vf-btn-key'
                  : 'vf-btn-disabled'
            }`}
          >
            {hasKey
              ? 'Đã nhận chìa khóa — Hãy ra mở khóa xe!'
              : 'Nhận chìa khóa'}
          </button>
        </div>
      </div>
    </div>
  );
}
