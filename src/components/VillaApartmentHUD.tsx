import React, { useState, useSyncExternalStore } from 'react';
import {
  getHouseInfo,
  HOUSE_CATALOG,
  ROOM_LABELS_VI,
  worldToMinimapPercent
} from '../villa/buildingRules';
import {
  exitApartmentToFloor4Corridor,
  FLOOR4_APARTMENTS,
  getApartmentSpecByCode,
  getVillaUIVersion,
  liveVillaState,
  openAndEnterFloor4Apartment,
  subscribeVillaUI,
  toggleKjjmVillaHandClench
} from '../scene/villaApartmentState';

/**
 * Detailed 0%–100% Luxury Villa Apartment Loading Panel (matching & enhancing App Villa's loader):
 * Displays Apartment number (401..406), mapped Villa House (`House 01..04`), architectural floorplan preview,
 * animated 24K gold percentage progress bar, and progressive room-loading stages.
 */
function VillaApartmentLoadingOverlay() {
  const pct = Math.max(4, Math.min(100, Math.round(liveVillaState.loadingPercent)));

  return (
    <div
      data-testid="villa-apartment-loading-overlay"
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 120,
        background:
          'radial-gradient(circle at 50% 42%, rgba(24, 30, 42, 0.96) 0%, rgba(7, 10, 16, 0.98) 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        pointerEvents: 'auto',
        userSelect: 'none'
      }}
    >
      <div
        style={{
          width: 'min(340px, 86vw)',
          borderRadius: 20,
          background: 'linear-gradient(160deg, rgba(20, 25, 34, 0.98), rgba(11, 14, 20, 0.98))',
          border: '1.5px solid rgba(245, 208, 122, 0.52)',
          boxShadow: '0 22px 56px rgba(0, 0, 0, 0.7), 0 0 28px rgba(217, 183, 117, 0.14)',
          padding: '26px 26px 24px',
          color: '#f8f2e4',
          textAlign: 'center'
        }}
      >
        <div
          data-testid="villa-loading-percent"
          style={{
            fontSize: 20,
            fontWeight: 800,
            letterSpacing: '0.04em',
            color: '#fef3c7'
          }}
        >
          Loading ...
        </div>

        <div
          style={{
            marginTop: 14,
            width: '100%',
            height: 9,
            borderRadius: 999,
            background: 'rgba(255, 255, 255, 0.09)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            overflow: 'hidden'
          }}
        >
          <div
            style={{
              width: `${pct}%`,
              height: '100%',
              borderRadius: 999,
              background: 'linear-gradient(90deg, #b88938 0%, #e8c474 55%, #fef08a 100%)',
              boxShadow: '0 0 14px rgba(245, 208, 122, 0.65)',
              transition: 'width 130ms ease-out'
            }}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * Overlay HUD active whenever Kjjm is opening or inside one of the Floor 4 Luxury Villa Apartments (401..406).
 */
export function VillaApartmentHUD() {
  useSyncExternalStore(subscribeVillaUI, getVillaUIVersion, getVillaUIVersion);
  const [suiteMenuOpen, setSuiteMenuOpen] = useState(false);

  if (liveVillaState.isLoadingApartment) {
    return <VillaApartmentLoadingOverlay />;
  }

  const activeCode = liveVillaState.activeApartmentCode;
  if (!activeCode) return null;

  const aptSpec = getApartmentSpecByCode(activeCode);
  const houseInfo = getHouseInfo(liveVillaState.activeHouseId);
  const mapCoord = worldToMinimapPercent(
    liveVillaState.localX,
    liveVillaState.localZ,
    liveVillaState.activeHouseId
  );
  const headingDeg = (-liveVillaState.localYaw * 180) / Math.PI;
  const roomLabel = ROOM_LABELS_VI[liveVillaState.currentRoom] ?? 'Phòng khách';

  return (
    <div
      data-testid="villa-apartment-hud"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 75,
        pointerEvents: 'none',
        userSelect: 'none'
      }}
    >
      {/* Top-Left: Apartment Badge + Exit to Floor 4 Corridor + Hand Pose Toggle + Background Room Stream Pill */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 14,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 8,
          pointerEvents: 'auto'
        }}
      >
        <button
          type="button"
          data-testid="villa-exit-corridor-btn"
          onClick={() => exitApartmentToFloor4Corridor()}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 13px',
            borderRadius: 12,
            border: '1.5px solid rgba(245, 208, 122, 0.75)',
            background: 'linear-gradient(135deg, rgba(44, 18, 12, 0.92), rgba(24, 16, 14, 0.92))',
            color: '#fef3c7',
            fontSize: 12.5,
            fontWeight: 800,
            cursor: 'pointer',
            boxShadow: '0 6px 18px rgba(0,0,0,0.35)'
          }}
        >
          <span>🚪 Ra hành lang Tầng 4</span>
        </button>

        <button
          type="button"
          onClick={() => setSuiteMenuOpen((v) => !v)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 12px',
            borderRadius: 12,
            border: '1px solid rgba(217, 183, 117, 0.55)',
            background: 'rgba(15, 20, 28, 0.86)',
            color: '#f8f2e4',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 6px 16px rgba(0,0,0,0.28)'
          }}
        >
          <span style={{ color: '#f5d07a' }}>
            ✦ Căn {activeCode} ({aptSpec?.houseCodeLabel ?? houseInfo.code})
          </span>
          <span style={{ opacity: 0.82 }}>· {roomLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => toggleKjjmVillaHandClench()}
          style={{
            padding: '8px 11px',
            borderRadius: 12,
            border: liveVillaState.handClenched
              ? '1px solid #549964'
              : '1px solid rgba(255,255,255,0.22)',
            background: liveVillaState.handClenched
              ? 'rgba(36, 76, 46, 0.92)'
              : 'rgba(15, 20, 28, 0.82)',
            color: '#f8fafc',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer'
          }}
          title="Đổi tư thế bàn tay Kjjm"
        >
          ✋ {liveVillaState.handClenched ? 'Duỗi tay' : 'Nắm tay'}
        </button>
      </div>

      {/* Top-Right: Live Translucent Architectural Floorplan Minimap */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          right: 14,
          pointerEvents: 'auto'
        }}
      >
        <div
          style={{
            width: 114,
            borderRadius: 12,
            overflow: 'hidden',
            background: 'rgba(13, 18, 24, 0.68)',
            border: '1.5px solid rgba(245, 208, 122, 0.45)',
            boxShadow: '0 8px 24px rgba(0,0,0,0.35)'
          }}
        >
          <div style={{ position: 'relative', width: '100%', aspectRatio: '9 / 10', overflow: 'hidden' }}>
            <img
              src={houseInfo.floorplanImage}
              alt={aptSpec?.title ?? houseInfo.code}
              draggable={false}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: 0.62,
                pointerEvents: 'none'
              }}
            />
            <div
              style={{
                position: 'absolute',
                left: `${mapCoord.u}%`,
                top: `${mapCoord.v}%`,
                transform: 'translate(-50%, -50%)',
                pointerEvents: 'none'
              }}
            >
              <div style={{ position: 'relative', width: 0, height: 0, transform: `rotate(${headingDeg}deg)` }}>
                <div
                  style={{
                    position: 'absolute',
                    left: '50%',
                    bottom: 0,
                    transform: 'translateX(-50%)',
                    width: 20,
                    height: 24,
                    transformOrigin: 'bottom center',
                    background:
                      'conic-gradient(from -30deg at 50% 100%, rgba(217,183,117,0.7) 0deg, rgba(118,255,122,0.6) 30deg, rgba(217,183,117,0.7) 60deg, transparent 61deg)',
                    clipPath: 'polygon(50% 100%, 6% 0%, 94% 0%)'
                  }}
                />
              </div>
              <div
                style={{
                  position: 'relative',
                  width: 9,
                  height: 9,
                  borderRadius: '50%',
                  background: '#22c55e',
                  border: '1.5px solid #ffffff',
                  boxShadow: '0 0 6px rgba(34,197,94,0.9)'
                }}
              />
            </div>
          </div>
          <div
            style={{
              padding: '4px 7px',
              background: 'rgba(13, 18, 24, 0.88)',
              borderTop: '1px solid rgba(255,255,255,0.12)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 10,
              color: '#f8fafc',
              fontWeight: 700
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {roomLabel}
            </span>
            <span style={{ color: '#f5d07a', marginLeft: 4 }}>{activeCode}</span>
          </div>
        </div>
      </div>

      {/* Quick Apartment Suite Switcher Modal (401..406) */}
      {suiteMenuOpen && (
        <div
          onClick={() => setSuiteMenuOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 90,
            background: 'rgba(0,0,0,0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            pointerEvents: 'auto'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 'min(660px, 95vw)',
              borderRadius: 20,
              background: 'rgba(16, 20, 28, 0.96)',
              border: '1.5px solid rgba(245, 208, 122, 0.5)',
              padding: 18,
              color: '#f8f2e4',
              boxShadow: '0 20px 50px rgba(0,0,0,0.55)'
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: 10,
                borderBottom: '1px solid rgba(255,255,255,0.14)'
              }}
            >
              <strong style={{ fontSize: 15, color: '#fde68a' }}>
                ✦ Chuyển Căn hộ Tầng 4 (401 — 406 · House 01 — 04)
              </strong>
              <button
                type="button"
                onClick={() => setSuiteMenuOpen(false)}
                style={{
                  border: 'none',
                  borderRadius: 8,
                  padding: '4px 10px',
                  background: 'rgba(255,255,255,0.12)',
                  color: '#fff',
                  cursor: 'pointer',
                  fontWeight: 800
                }}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                marginTop: 14,
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))',
                gap: 10
              }}
            >
              {FLOOR4_APARTMENTS.map((apt) => {
                const hInfo = HOUSE_CATALOG.find((h) => h.id === apt.houseId) ?? HOUSE_CATALOG[0];
                const isCur = apt.code === activeCode;
                return (
                  <button
                    key={apt.code}
                    type="button"
                    onClick={() => {
                      openAndEnterFloor4Apartment(apt.code);
                      setSuiteMenuOpen(false);
                    }}
                    style={{
                      textAlign: 'left',
                      padding: 10,
                      borderRadius: 14,
                      border: isCur
                        ? '2px solid #f5d07a'
                        : '1px solid rgba(255,255,255,0.16)',
                      background: isCur ? 'rgba(60, 44, 20, 0.55)' : 'rgba(255,255,255,0.05)',
                      color: '#f8fafc',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ fontSize: 13.5, fontWeight: 900, color: '#fde68a' }}>
                      🚪 Căn {apt.code} · {apt.houseCodeLabel}
                    </div>
                    <div style={{ fontSize: 11.5, fontWeight: 700, marginTop: 2 }}>
                      {hInfo.name}
                    </div>
                    <div style={{ fontSize: 10.5, opacity: 0.72, marginTop: 4, lineHeight: 1.3 }}>
                      {apt.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Ephemeral Villa Toast */}
      {liveVillaState.toastMessage && (
        <div
          style={{
            position: 'absolute',
            top: 56,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '7px 15px',
            borderRadius: 999,
            background: 'rgba(15, 20, 28, 0.92)',
            border: '1px solid rgba(245, 208, 122, 0.55)',
            color: '#fef3c7',
            fontSize: 12.5,
            fontWeight: 700,
            boxShadow: '0 8px 22px rgba(0,0,0,0.35)',
            whiteSpace: 'nowrap'
          }}
        >
          {liveVillaState.toastMessage}
        </div>
      )}

      {/* Bottom-Right: Kjjm Hand Interaction Buttons (Verb + Prompt, Held Item Actions, Stand Up) */}
      <div
        style={{
          position: 'absolute',
          bottom: 20,
          right: 18,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-end',
          gap: 9,
          maxWidth: 'min(440px, calc(100vw - 140px))',
          pointerEvents: 'none'
        }}
      >
        {liveVillaState.posture && (
          <button
            type="button"
            data-testid="villa-standup-btn"
            onClick={() => liveVillaState.standUpFn?.()}
            style={{
              pointerEvents: 'auto',
              padding: '10px 16px',
              borderRadius: 14,
              border: 'none',
              background: 'linear-gradient(135deg, #f5d07a, #d9a441)',
              color: '#1a140e',
              fontSize: 13,
              fontWeight: 900,
              cursor: 'pointer',
              boxShadow: '0 8px 20px rgba(0,0,0,0.35)'
            }}
          >
            ⬆ Đứng dậy ({liveVillaState.posture.label})
          </button>
        )}

        {liveVillaState.hoveredPrompt && liveVillaState.hoveredVerb && (
          <button
            type="button"
            data-testid="villa-interact-btn"
            onClick={() => liveVillaState.triggerInteractFn?.()}
            style={{
              pointerEvents: 'auto',
              display: 'flex',
              alignItems: 'center',
              gap: 9,
              padding: '11px 16px',
              borderRadius: 15,
              border: '1.5px solid #fef08a',
              background: 'linear-gradient(135deg, #e8c474, #c9963b)',
              color: '#17120c',
              fontSize: 13.5,
              fontWeight: 900,
              cursor: 'pointer',
              boxShadow: '0 10px 26px rgba(201, 150, 59, 0.42)'
            }}
          >
            <span>🤚 {liveVillaState.hoveredVerb}</span>
            <span
              style={{
                fontWeight: 700,
                fontSize: 12.5,
                paddingLeft: 9,
                borderLeft: '1.5px solid rgba(23,18,12,0.28)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                maxWidth: 250
              }}
            >
              {liveVillaState.hoveredPrompt} [E]
            </span>
          </button>
        )}

        {liveVillaState.heldItemHud && (
          <div
            style={{
              pointerEvents: 'auto',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'flex-end',
              gap: 7
            }}
          >
            {liveVillaState.heldItemHud.actions.map((act) => {
              const isDrop = act.id === 'drop';
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => liveVillaState.executeHeldActionFn?.(act.id)}
                  style={{
                    padding: '9px 13px',
                    borderRadius: 12,
                    border: isDrop
                      ? '1px solid rgba(255,255,255,0.25)'
                      : '1px solid #6ee7b7',
                    background: isDrop
                      ? 'rgba(22, 28, 36, 0.92)'
                      : 'linear-gradient(135deg, #15803d, #059669)',
                    color: '#ffffff',
                    fontSize: 12.5,
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: '0 6px 16px rgba(0,0,0,0.3)'
                  }}
                >
                  {isDrop ? `⬇ ${act.label} [Q]` : `✨ ${act.label}`}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
