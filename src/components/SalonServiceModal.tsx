import { useEffect, useMemo, useState } from 'react';
import { useGameStore } from '../store/useGameStore';
import {
  getSalonStationById,
  SALON_DYE_CATALOG,
  SALON_HAIRCUT_CATALOG,
  SALON_MAKEUP_CATALOG,
  SALON_MANICURE_CATALOG,
  SALON_PEDICURE_CATALOG,
  type SalonCatalogOption
} from '../scene/salonState';

const SERVICE_DURATION_SEC: Record<string, number> = {
  haircut_active: 10,
  dye_active: 8,
  shampoo_active: 20,
  blowdry_active: 10,
  makeup_active: 8,
  manicure_active: 8,
  pedicure_active: 8
};

function formatVnd(v: number): string {
  return `${v.toLocaleString('vi-VN')}đ`;
}

export function SalonServiceModal() {
  const seatedSalonStationId = useGameStore((s) => s.seatedSalonStationId);
  const salonServicePhase = useGameStore((s) => s.salonServicePhase);
  const salonServiceStartedAt = useGameStore((s) => s.salonServiceStartedAt);
  const salonCatalogOpen = useGameStore((s) => s.salonCatalogOpen);
  const salonCatalogTab = useGameStore((s) => s.salonCatalogTab);
  const salonGuidedZone = useGameStore((s) => s.salonGuidedZone);
  const salonHasWashedHair = useGameStore((s) => s.salonHasWashedHair);
  const walletBalance = useGameStore((s) => s.walletBalance);
  const isMirrorMode = useGameStore((s) => s.isMirrorMode);
  const isCharacterView = useGameStore((s) => s.isCharacterView);

  const setSalonCatalogOpen = useGameStore((s) => s.setSalonCatalogOpen);
  const setSalonPreviewHair = useGameStore((s) => s.setSalonPreviewHair);
  const payAndStartSalonOption = useGameStore((s) => s.payAndStartSalonOption);
  const transitionSalonToNextZone = useGameStore((s) => s.transitionSalonToNextZone);
  const standUpFromSalonStation = useGameStore((s) => s.standUpFromSalonStation);

  const station = getSalonStationById(seatedSalonStationId);

  const options = useMemo<SalonCatalogOption[]>(() => {
    if (salonCatalogTab === 'dye') return SALON_DYE_CATALOG;
    if (salonCatalogTab === 'makeup') return SALON_MAKEUP_CATALOG;
    if (salonCatalogTab === 'manicure') return SALON_MANICURE_CATALOG;
    if (salonCatalogTab === 'pedicure') return SALON_PEDICURE_CATALOG;
    return SALON_HAIRCUT_CATALOG;
  }, [salonCatalogTab]);

  const [selectedId, setSelectedId] = useState<string>(options[0]?.id ?? '');
  const [elapsedSec, setElapsedSec] = useState(0);

  // Sync default selection whenever tab changes
  useEffect(() => {
    if (options.length > 0 && !options.some((o) => o.id === selectedId)) {
      setSelectedId(options[0].id);
    }
  }, [options, selectedId]);

  const selectedOption = options.find((o) => o.id === selectedId) ?? options[0] ?? null;

  // Live 3D preview on the player's head whenever browsing Haircut or Dye Catalog!
  useEffect(() => {
    if (!salonCatalogOpen || !selectedOption) return;
    if (selectedOption.stationGroup === 'haircut') {
      setSalonPreviewHair(selectedOption.hairStyle3D ?? 'long_wave', null);
    } else if (selectedOption.stationGroup === 'dye') {
      setSalonPreviewHair(null, selectedOption.colorHex);
    } else {
      setSalonPreviewHair(null, null);
    }
  }, [salonCatalogOpen, selectedOption, setSalonPreviewHair]);

  // Smooth live countdown ticker while an active salon treatment is running
  const activeDuration = SERVICE_DURATION_SEC[salonServicePhase] ?? 0;
  useEffect(() => {
    if (activeDuration <= 0 || !salonServiceStartedAt) {
      setElapsedSec(0);
      return;
    }
    const tick = () => {
      setElapsedSec(Math.min(activeDuration, (Date.now() - salonServiceStartedAt) / 1000));
    };
    tick();
    const timer = window.setInterval(tick, 180);
    return () => window.clearInterval(timer);
  }, [activeDuration, salonServiceStartedAt]);

  if (isMirrorMode || isCharacterView) return null;

  const isActiveService = activeDuration > 0;
  const remainingSec = Math.max(0, Math.ceil(activeDuration - elapsedSec));
  const progressPct = activeDuration > 0 ? Math.min(100, Math.round((elapsedSec / activeDuration) * 100)) : 0;

  const getActiveStatusText = (): string => {
    if (salonServicePhase === 'haircut_active') {
      return `Thợ Tay Kéo Vàng đang trùm khăn lam thẫm & cắt tóc (${remainingSec}s)...`;
    }
    if (salonServicePhase === 'dye_active') {
      return `Thợ Tay Kéo Vàng đang phủ màu nhuộm tóc (${remainingSec}s)...`;
    }
    if (salonServicePhase === 'shampoo_active') {
      if (elapsedSec < 5) return `KTV Lan Chi đang xịt vòi nước làm ướt tóc (${remainingSec}s)...`;
      if (elapsedSec < 11) return `KTV Lan Chi đang xoa tóc tạo bọt dưỡng sinh (${remainingSec}s)...`;
      if (elapsedSec < 16) return `KTV Lan Chi đang lấy dầu mát xa trong chai & xoa lên mặt (${remainingSec}s)...`;
      return `KTV Lan Chi đang xịt nước xả sạch tóc (${remainingSec}s)...`;
    }
    if (salonServicePhase === 'blowdry_active') {
      if (elapsedSec < 6) return `KTV Ngọc Mai đang xì tóc & sấy tóc khô (${remainingSec}s)...`;
      return `KTV Ngọc Mai đang lấy khăn lau tóc mềm mượt (${remainingSec}s)...`;
    }
    if (salonServicePhase === 'makeup_active') {
      return `Chuyên viên đang trang điểm tỉ mỉ cho bạn (${remainingSec}s)...`;
    }
    if (salonServicePhase === 'manicure_active') {
      return `KTV Bảo Trâm đang chăm sóc & sơn móng tay (${remainingSec}s)...`;
    }
    if (salonServicePhase === 'pedicure_active') {
      return `KTV Thảo Nguyên đang ngồi dưới sàn làm móng chân (${remainingSec}s)...`;
    }
    return '';
  };

  const specialistTitle =
    salonCatalogTab === 'haircut'
      ? 'Thợ Tay Kéo Vàng · Catalog Kiểu Tóc'
      : salonCatalogTab === 'dye'
        ? 'Thợ Tay Kéo Vàng · Bảng Màu Nhuộm'
        : salonCatalogTab === 'makeup'
          ? 'Chuyên Viên Trang Điểm · Menu Makeup'
          : salonCatalogTab === 'manicure'
            ? 'KTV Nail Bảo Trâm · Menu Móng Tay'
            : 'KTV Móng Chân · Menu Làm Móng Chân';

  const canSwitchHairTabs = station && (station.kind === 'haircut' || station.kind === 'dye');

  return (
    <>
      {/* Guided Next-Zone Banner when walking to Shampoo Beds / Blow-Dry Chairs / Dye Chairs */}
      {!seatedSalonStationId && salonGuidedZone && (
        <div
          data-testid="salon-guided-banner"
          style={{
            position: 'fixed',
            top: '74px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 42,
            background: 'rgba(255, 255, 255, 0.78)',
            backdropFilter: 'blur(12px)',
            border: '1px solid rgba(255, 255, 255, 0.85)',
            borderRadius: '14px',
            padding: '10px 18px',
            color: '#1e293b',
            fontSize: '13px',
            fontWeight: 700,
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)',
            maxWidth: '90vw',
            textAlign: 'center',
            pointerEvents: 'none'
          }}
        >
          {salonGuidedZone === 'shampoo'
            ? 'Đi tới Khu Giường Gội Đầu (SHAMPOO ROOM): Giường trống bấm "Nằm" · Có khách bấm "Đánh" cướp giường!'
            : salonGuidedZone === 'blowdry'
              ? 'Đi tới Khu Ghế Sấy Tóc: Ghế trống bấm "Ngồi" · Có khách bấm "Đánh" cướp ghế!'
              : 'Đi tới Khu Ghế Nhuộm Tóc ở đảo gương giữa: Ghế trống bấm "Ngồi" · Có khách bấm "Đánh"!'}
        </div>
      )}

      {/* Right-Side Compact Luxury Catalog Panel (leaves 3D mirror & character completely visible!) */}
      {seatedSalonStationId && station && salonCatalogOpen && (
        <div
          data-testid="salon-catalog-drawer"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            top: '78px',
            right: '14px',
            width: 'min(330px, 88vw)',
            maxHeight: 'calc(100vh - 165px)',
            display: 'flex',
            flexDirection: 'column',
            zIndex: 48,
            background: 'linear-gradient(160deg, rgba(255, 255, 255, 0.82) 0%, rgba(248, 250, 252, 0.76) 100%)',
            backdropFilter: 'blur(16px) saturate(1.2)',
            border: '1px solid rgba(255, 255, 255, 0.82)',
            borderRadius: '16px',
            color: '#0f172a',
            boxShadow: '0 16px 38px rgba(15, 23, 42, 0.16)',
            overflow: 'hidden'
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: '12px 14px',
              background: 'linear-gradient(135deg, rgba(254, 243, 199, 0.65), rgba(255, 255, 255, 0.68))',
              borderBottom: '1px solid rgba(217, 119, 6, 0.22)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px'
            }}
          >
            <div>
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#92400e' }}>{specialistTitle}</div>
              <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>
                {station.label} · Ví: {formatVnd(walletBalance)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSalonCatalogOpen(false)}
              style={{
                border: '1px solid rgba(148, 163, 184, 0.35)',
                background: 'rgba(255, 255, 255, 0.72)',
                color: '#1e293b',
                borderRadius: '8px',
                padding: '4px 9px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Ẩn
            </button>
          </div>

          {/* Haircut / Dye quick switcher when seated at styling island */}
          {canSwitchHairTabs && (
            <div style={{ display: 'flex', gap: '6px', padding: '8px 12px 4px' }}>
              <button
                type="button"
                onClick={() => setSalonCatalogOpen(true, 'haircut')}
                style={{
                  flex: 1,
                  padding: '7px 8px',
                  borderRadius: '9px',
                  border:
                    salonCatalogTab === 'haircut'
                      ? '1px solid #f59e0b'
                      : '1px solid rgba(148,163,184,0.28)',
                  background:
                    salonCatalogTab === 'haircut'
                      ? 'rgba(245, 158, 11, 0.24)'
                      : 'rgba(30, 41, 59, 0.7)',
                  color: salonCatalogTab === 'haircut' ? '#fef3c7' : '#cbd5e1',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Cắt & Tạo Kiểu
              </button>
              <button
                type="button"
                onClick={() => setSalonCatalogOpen(true, 'dye')}
                style={{
                  flex: 1,
                  padding: '7px 8px',
                  borderRadius: '9px',
                  border:
                    salonCatalogTab === 'dye'
                      ? '1px solid #c084fc'
                      : '1px solid rgba(148,163,184,0.28)',
                  background:
                    salonCatalogTab === 'dye'
                      ? 'rgba(168, 85, 247, 0.26)'
                      : 'rgba(30, 41, 59, 0.7)',
                  color: salonCatalogTab === 'dye' ? '#f3e8ff' : '#cbd5e1',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Nhuộm Tóc
              </button>
            </div>
          )}

          {/* Scrollable Catalog Options */}
          <div style={{ padding: '8px 12px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '7px' }}>
            {options.map((opt) => {
              const isSelected = selectedOption?.id === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedId(opt.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    width: '100%',
                    textAlign: 'left',
                    padding: '9px 10px',
                    borderRadius: '11px',
                    border: isSelected
                      ? '1.5px solid #f59e0b'
                      : '1px solid rgba(148, 163, 184, 0.22)',
                    background: isSelected
                      ? 'rgba(245, 158, 11, 0.16)'
                      : 'rgba(30, 41, 59, 0.68)',
                    color: '#f8fafc',
                    cursor: 'pointer'
                  }}
                >
                  {opt.photoUrl ? (
                    <span
                      style={{
                        position: 'relative',
                        width: '40px',
                        height: '40px',
                        borderRadius: '10px',
                        overflow: 'hidden',
                        border: `2px solid ${opt.colorHex}`,
                        flexShrink: 0,
                        background: opt.colorHex
                      }}
                    >
                      <img
                        src={opt.photoUrl}
                        alt={opt.name}
                        loading="lazy"
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                    </span>
                  ) : (
                    <span
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '8px',
                        background: opt.colorHex,
                        border: '2px solid rgba(255,255,255,0.65)',
                        flexShrink: 0
                      }}
                    />
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#fffbeb' }}>{opt.name}</div>
                    <div style={{ fontSize: '11px', color: '#cbd5e1', marginTop: '2px', lineHeight: 1.25 }}>
                      {opt.description}
                    </div>
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#fbbf24', flexShrink: 0 }}>
                    {formatVnd(opt.priceVnd)}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Payment & Stand-up Footer */}
          <div
            style={{
              padding: '10px 12px 12px',
              borderTop: '1px solid rgba(148, 163, 184, 0.2)',
              display: 'flex',
              gap: '8px'
            }}
          >
            <button
              type="button"
              data-testid="salon-pay-btn"
              disabled={!selectedOption}
              onClick={() => {
                if (selectedOption) payAndStartSalonOption(selectedOption);
              }}
              style={{
                flex: 1,
                padding: '10px 12px',
                borderRadius: '11px',
                border: 'none',
                background: 'linear-gradient(135deg, #d97706, #f59e0b)',
                color: '#111827',
                fontSize: '13px',
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              Thanh toán {selectedOption ? formatVnd(selectedOption.priceVnd) : ''}
            </button>
            <button
              type="button"
              onClick={() => standUpFromSalonStation()}
              style={{
                padding: '10px 12px',
                borderRadius: '11px',
                border: '1px solid rgba(248, 113, 113, 0.5)',
                background: 'rgba(185, 28, 28, 0.25)',
                color: '#fecaca',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Đứng dậy
            </button>
          </div>
        </div>
      )}

      {/* Bottom Dock when Seated/Lying at ANY Beauty Salon Station */}
      {seatedSalonStationId && station && !salonCatalogOpen && (
        <div
          data-testid="salon-seated-dock"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            bottom: '22px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 46,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px',
            maxWidth: '94vw'
          }}
        >
          {/* Active treatment progress bar */}
          {isActiveService && (
            <div
              style={{
                background: 'rgba(15, 23, 42, 0.92)',
                border: '1px solid rgba(212, 175, 55, 0.55)',
                borderRadius: '14px',
                padding: '10px 16px',
                minWidth: '280px',
                maxWidth: '90vw',
                color: '#fef3c7',
                boxShadow: '0 10px 26px rgba(0,0,0,0.5)'
              }}
            >
              <div style={{ fontSize: '13px', fontWeight: 700, textAlign: 'center' }}>
                {getActiveStatusText()}
              </div>
              <div
                style={{
                  marginTop: '7px',
                  height: '6px',
                  borderRadius: '999px',
                  background: 'rgba(148, 163, 184, 0.25)',
                  overflow: 'hidden'
                }}
              >
                <div
                  style={{
                    width: `${progressPct}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #f59e0b, #fde68a)',
                    transition: 'width 180ms linear'
                  }}
                />
              </div>
            </div>
          )}

          {/* Action Buttons Row */}
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '8px' }}>
            {/* Re-open Menu/Catalog when browsing or finished */}
            {(salonServicePhase === 'browsing' ||
              salonServicePhase === 'makeup_done' ||
              salonServicePhase === 'manicure_done' ||
              salonServicePhase === 'pedicure_done') && (
              <button
                type="button"
                onClick={() => setSalonCatalogOpen(true)}
                style={{
                  padding: '10px 16px',
                  borderRadius: '12px',
                  border: '1px solid rgba(251, 191, 36, 0.6)',
                  background: 'rgba(217, 119, 6, 0.9)',
                  color: '#fffbeb',
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                Mở Menu dịch vụ
              </button>
            )}

            {/* After 10s Haircut: Show "Gội đầu" AND optional "Nhuộm tóc" (before going to Shampoo!) */}
            {salonServicePhase === 'haircut_done' && (
              <>
                <button
                  type="button"
                  data-testid="salon-go-shampoo-btn"
                  onClick={() => transitionSalonToNextZone('shampoo')}
                  style={{
                    padding: '11px 18px',
                    borderRadius: '12px',
                    border: '1px solid rgba(56, 189, 248, 0.7)',
                    background: 'linear-gradient(135deg, #0284c7, #0ea5e9)',
                    color: '#ffffff',
                    fontSize: '13.5px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: '0 6px 18px rgba(2, 132, 199, 0.45)'
                  }}
                >
                  Gội đầu
                </button>
                <button
                  type="button"
                  data-testid="salon-choose-dye-btn"
                  onClick={() => transitionSalonToNextZone('dye')}
                  style={{
                    padding: '11px 18px',
                    borderRadius: '12px',
                    border: '1px solid rgba(192, 132, 252, 0.7)',
                    background: 'linear-gradient(135deg, #7e22ce, #a855f7)',
                    color: '#ffffff',
                    fontSize: '13.5px',
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  Nhuộm tóc
                </button>
              </>
            )}

            {/* After 20s Shampoo Bed: Show "Sấy tóc" AND "Nhuộm tóc" */}
            {salonServicePhase === 'shampoo_done' && (
              <>
                <button
                  type="button"
                  data-testid="salon-go-blowdry-btn"
                  onClick={() => transitionSalonToNextZone('blowdry')}
                  style={{
                    padding: '11px 18px',
                    borderRadius: '12px',
                    border: '1px solid rgba(251, 191, 36, 0.75)',
                    background: 'linear-gradient(135deg, #d97706, #f59e0b)',
                    color: '#111827',
                    fontSize: '13.5px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: '0 6px 18px rgba(217, 119, 6, 0.45)'
                  }}
                >
                  Sấy tóc
                </button>
                <button
                  type="button"
                  data-testid="salon-after-wash-dye-btn"
                  onClick={() => transitionSalonToNextZone('dye')}
                  style={{
                    padding: '11px 18px',
                    borderRadius: '12px',
                    border: '1px solid rgba(192, 132, 252, 0.7)',
                    background: 'linear-gradient(135deg, #7e22ce, #a855f7)',
                    color: '#ffffff',
                    fontSize: '13.5px',
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  Nhuộm tóc
                </button>
              </>
            )}

            {/* After Dyeing: Show "Sấy tóc" (and "Gội đầu" if player dyed before washing!) */}
            {salonServicePhase === 'dye_done' && (
              <>
                {!salonHasWashedHair && (
                  <button
                    type="button"
                    data-testid="salon-dye-to-shampoo-btn"
                    onClick={() => transitionSalonToNextZone('shampoo')}
                    style={{
                      padding: '11px 18px',
                      borderRadius: '12px',
                      border: '1px solid rgba(56, 189, 248, 0.7)',
                      background: 'linear-gradient(135deg, #0284c7, #0ea5e9)',
                      color: '#ffffff',
                      fontSize: '13.5px',
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    Gội đầu
                  </button>
                )}
                <button
                  type="button"
                  data-testid="salon-dye-to-blowdry-btn"
                  onClick={() => transitionSalonToNextZone('blowdry')}
                  style={{
                    padding: '11px 18px',
                    borderRadius: '12px',
                    border: '1px solid rgba(251, 191, 36, 0.75)',
                    background: 'linear-gradient(135deg, #d97706, #f59e0b)',
                    color: '#111827',
                    fontSize: '13.5px',
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  Sấy tóc
                </button>
              </>
            )}

            {/* Stand Up button always accessible */}
            <button
              type="button"
              data-testid="salon-stand-up-btn"
              onClick={() => standUpFromSalonStation()}
              style={{
                padding: '11px 16px',
                borderRadius: '12px',
                border: '1px solid rgba(248, 113, 113, 0.65)',
                background: 'rgba(153, 27, 27, 0.9)',
                color: '#fef2f2',
                fontSize: '13px',
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              Đứng dậy
            </button>
          </div>
        </div>
      )}
    </>
  );
}
