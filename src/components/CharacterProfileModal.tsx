import { useMemo, useState } from 'react';
import { useGameStore } from '../store/useGameStore';
import {
  normalizeProfileKey,
  useCharacterProfileStore
} from '../store/characterProfileStore';

type ProfileTab = 'overview' | 'precious' | 'wardrobe' | 'skills';

interface CharacterProfileModalProps {
  onClose: () => void;
  onOpenShoppingBag?: () => void;
}

function formatVnd(amount: number): string {
  return `${Math.max(0, Math.round(amount)).toLocaleString('vi-VN')} đ`;
}

export function CharacterProfileModal({
  onClose,
  onOpenShoppingBag
}: CharacterProfileModalProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');

  const selectedCharacterId = useGameStore((s) => s.selectedCharacterId);
  const walletBalance = useGameStore((s) => s.walletBalance);
  const purchasedItems = useGameStore((s) => s.purchasedItems);
  const purchasedBagItems = useGameStore((s) => s.purchasedBagItems);
  const ownedSportItems = useGameStore((s) => s.ownedSportItems);
  const ownedPatinColors = useGameStore((s) => s.ownedPatinColors);
  const ownedKickScooterColors = useGameStore((s) => s.ownedKickScooterColors);
  const vinFastPurchasedColor = useGameStore((s) => s.vinFastPurchasedColor);
  const selectedOutfitPreset = useGameStore((s) => s.selectedOutfitPreset);
  const setSelectedOutfitPreset = useGameStore((s) => s.setSelectedOutfitPreset);
  const logoutToCharacterSelect = useGameStore((s) => s.logoutToCharacterSelect);

  const profiles = useCharacterProfileStore((s) => s.profiles);
  const recordLogoutSnapshot = useCharacterProfileStore((s) => s.recordLogoutSnapshot);
  const charKey = normalizeProfileKey(selectedCharacterId);
  const profile = profiles[charKey];
  const { vitals, skills } = profile;

  const charName = 'Kjjm';
  const charRole = 'Tiểu Thư · Khách VIP Mall';
  const avatarSrc = '/textures/kjjm-avatar.jpg?v=3';

  const sleepNeeded = Math.max(0, Math.round((vitals.sleepTarget - vitals.hoursSlept) * 10) / 10);
  const sleepPct = Math.min(100, Math.round((vitals.hoursSlept / Math.max(1, vitals.sleepTarget)) * 100));

  // Categorize owned items into Precious Items vs Wardrobe Items
  const { preciousList, wardrobeList } = useMemo(() => {
    const seen = new Set<string>();
    const allPurchased = [...purchasedItems, ...purchasedBagItems].filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });

    const precious: Array<{ id: string; name: string; tag: string; icon: string }> = [];
    const wardrobe: Array<{ id: string; name: string; tag: string; icon: string }> = [];

    if (vinFastPurchasedColor) {
      precious.push({
        id: 'asset-vinfast',
        name: `Ô tô VinFast (${vinFastPurchasedColor})`,
        tag: 'Siêu xe riêng',
        icon: '🚗'
      });
    }
    ownedKickScooterColors.forEach((c) => {
      precious.push({
        id: `asset-scooter-${c}`,
        name: `Xe trượt Scooter (${c})`,
        tag: 'Phương tiện',
        icon: '🛴'
      });
    });
    ownedPatinColors.forEach((c) => {
      precious.push({
        id: `asset-patin-${c}`,
        name: `Giày trượt Patin (${c})`,
        tag: 'Thể thao',
        icon: '🛼'
      });
    });
    ownedSportItems.forEach((sid) => {
      precious.push({
        id: `asset-sport-${sid}`,
        name: sid,
        tag: 'Dụng cụ Sport',
        icon: '🏅'
      });
    });

    allPurchased.forEach((item) => {
      const cat = String(item.slot ?? '').toLowerCase();
      const shop = String(item.shopId ?? '').toLowerCase();
      const isClothing =
        shop === 'clothing' ||
        shop === 'shoes' ||
        cat.includes('top') ||
        cat.includes('bottom') ||
        cat.includes('dress') ||
        cat.includes('shoe') ||
        cat.includes('outfit') ||
        cat.includes('hat') ||
        cat.includes('glass');
      if (isClothing) {
        wardrobe.push({
          id: item.id,
          name: item.name,
          tag: item.shopId || 'Thời trang',
          icon: '👗'
        });
      } else {
        precious.push({
          id: item.id,
          name: item.name,
          tag: item.shopId || 'Đồ quý',
          icon: shop === 'jewelry' ? '💎' : shop === 'bags' ? '👜' : '🎁'
        });
      }
    });

    return { preciousList: precious, wardrobeList: wardrobe };
  }, [
    ownedKickScooterColors,
    ownedPatinColors,
    ownedSportItems,
    purchasedBagItems,
    purchasedItems,
    vinFastPurchasedColor
  ]);

  return (
    <div
      className="char-profile-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Thông tin nhân vật ${charName}`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onClose}
    >
      <div
        className="char-profile-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: Avatar + Name on left, Logout + Close on right */}
        <div className="char-profile-header">
          <div className="char-profile-id">
            <img src={avatarSrc} alt={charName} className="char-profile-avatar-lg" />
            <div>
              <h2 className="char-profile-name">{charName}</h2>
              <div className="char-profile-role">{charRole}</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="char-profile-logout-btn"
              data-testid="char-profile-logout-btn"
              aria-label="Đăng xuất về màn hình chọn nhân vật"
              title="Đăng xuất về màn hình chọn nhân vật"
              style={{ padding: '6px 12px', fontSize: 12 }}
              onClick={() => {
                recordLogoutSnapshot(selectedCharacterId);
                onClose();
                logoutToCharacterSelect();
              }}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span>Đăng xuất</span>
            </button>
            <button
              type="button"
              className="char-profile-close"
              onClick={onClose}
              aria-label="Đóng bảng nhân vật"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Navigation Breadcrumb / Tabs */}
        <div className="char-profile-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'overview'}
            className={`char-profile-tab${activeTab === 'overview' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            Sức khỏe & Tài sản
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'precious'}
            className={`char-profile-tab${activeTab === 'precious' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('precious')}
          >
            Túi đồ quý ({preciousList.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'wardrobe'}
            className={`char-profile-tab${activeTab === 'wardrobe' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('wardrobe')}
          >
            Tủ trang phục ({wardrobeList.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'skills'}
            className={`char-profile-tab${activeTab === 'skills' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('skills')}
          >
            Kỹ năng ({skills.length})
          </button>
        </div>

        {/* Body Content */}
        <div className="char-profile-body">
          {activeTab === 'overview' && (
            <>
              {/* Section 1: Health & Vitals */}
              <section className="char-profile-section">
                <h3 className="char-profile-section-title">Chỉ số sức khỏe</h3>
                <div className="char-vitals-grid">
                  <div className="char-vital-row">
                    <div className="char-vital-head">
                      <span>💪 Thể trạng / Thể lực</span>
                      <strong>{Math.round(vitals.stamina)}/100</strong>
                    </div>
                    <div className="char-vital-track">
                      <div className="char-vital-fill is-stamina" style={{ width: `${vitals.stamina}%` }} />
                    </div>
                  </div>

                  <div className="char-vital-row">
                    <div className="char-vital-head">
                      <span>✨ Hưng phấn / Tinh thần</span>
                      <strong>{Math.round(vitals.spirit)}/100</strong>
                    </div>
                    <div className="char-vital-track">
                      <div className="char-vital-fill is-spirit" style={{ width: `${vitals.spirit}%` }} />
                    </div>
                  </div>

                  <div className="char-vital-row">
                    <div className="char-vital-head">
                      <span>🌙 Giờ đã ngủ / Cần ngủ</span>
                      <strong>
                        {vitals.hoursSlept}h / {vitals.sleepTarget}h
                        {sleepNeeded > 0 ? ` (thiếu ${sleepNeeded}h)` : ' (đủ giấc)'}
                      </strong>
                    </div>
                    <div className="char-vital-track">
                      <div className="char-vital-fill is-sleep" style={{ width: `${sleepPct}%` }} />
                    </div>
                  </div>

                  <div className="char-vital-row">
                    <div className="char-vital-head">
                      <span>🍽️ Chỉ số Đói</span>
                      <strong>{Math.round(vitals.hunger)}%</strong>
                    </div>
                    <div className="char-vital-track">
                      <div className="char-vital-fill is-hunger" style={{ width: `${vitals.hunger}%` }} />
                    </div>
                  </div>

                  <div className="char-vital-row">
                    <div className="char-vital-head">
                      <span>💧 Chỉ số Khát</span>
                      <strong>{Math.round(vitals.thirst)}%</strong>
                    </div>
                    <div className="char-vital-track">
                      <div className="char-vital-fill is-thirst" style={{ width: `${vitals.thirst}%` }} />
                    </div>
                  </div>

                  <div className="char-vital-row">
                    <div className="char-vital-head">
                      <span>🚻 Chỉ số buồn Vệ sinh</span>
                      <strong>{Math.round(vitals.bladder)}%</strong>
                    </div>
                    <div className="char-vital-track">
                      <div className="char-vital-fill is-bladder" style={{ width: `${vitals.bladder}%` }} />
                    </div>
                  </div>
                </div>
              </section>

              {/* Section 2: Assets & Quick Action Buttons */}
              <section className="char-profile-section">
                <h3 className="char-profile-section-title">Tài sản & Hành trang</h3>

                <div className="char-wallet-banner">
                  <span className="char-wallet-label">💰 Số tiền đang có</span>
                  <strong className="char-wallet-value">{formatVnd(walletBalance)}</strong>
                </div>

                <div className="char-asset-actions">
                  <button
                    type="button"
                    className="char-asset-btn is-precious"
                    onClick={() => setActiveTab('precious')}
                  >
                    <span className="char-asset-btn-ico">💎</span>
                    <span className="char-asset-btn-txt">
                      <strong>Túi đồ quý</strong>
                      <small>{preciousList.length} vật phẩm</small>
                    </span>
                  </button>

                  <button
                    type="button"
                    className="char-asset-btn is-wardrobe"
                    onClick={() => setActiveTab('wardrobe')}
                  >
                    <span className="char-asset-btn-ico">👗</span>
                    <span className="char-asset-btn-txt">
                      <strong>Tủ trang phục</strong>
                      <small>{wardrobeList.length + 1} bộ đồ</small>
                    </span>
                  </button>

                  <button
                    type="button"
                    className="char-asset-btn is-skills"
                    onClick={() => setActiveTab('skills')}
                  >
                    <span className="char-asset-btn-ico">⚡</span>
                    <span className="char-asset-btn-txt">
                      <strong>Bảng chỉ số kỹ năng</strong>
                      <small>{skills.length} kỹ năng</small>
                    </span>
                  </button>
                </div>
              </section>
            </>
          )}

          {activeTab === 'precious' && (
            <section className="char-profile-section">
              <div className="char-subhead-row">
                <h3 className="char-profile-section-title">💎 Túi đồ quý</h3>
                {onOpenShoppingBag && (
                  <button
                    type="button"
                    className="char-mini-link-btn"
                    onClick={() => {
                      onClose();
                      onOpenShoppingBag();
                    }}
                  >
                    Mở túi mua sắm →
                  </button>
                )}
              </div>
              {preciousList.length === 0 ? (
                <div className="char-empty-note">
                  Chưa có vật phẩm quý nào. Hãy ghé các Shop Trang sức, Túi xách, Showroom VinFast hoặc Sport để sưu tầm!
                </div>
              ) : (
                <div className="char-item-list">
                  {preciousList.map((it) => (
                    <div key={it.id} className="char-item-card">
                      <span className="char-item-ico">{it.icon}</span>
                      <div className="char-item-info">
                        <strong>{it.name}</strong>
                        <small>{it.tag}</small>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {activeTab === 'wardrobe' && (
            <section className="char-profile-section">
              <h3 className="char-profile-section-title">👗 Tủ trang phục</h3>
              <div className="char-outfit-presets">
                <button
                  type="button"
                  className={`char-preset-chip${selectedOutfitPreset === 'default' ? ' is-active' : ''}`}
                  onClick={() => setSelectedOutfitPreset('default')}
                >
                  Trang phục mặc định
                </button>
                <button
                  type="button"
                  className={`char-preset-chip${selectedOutfitPreset === 'elegant' ? ' is-active' : ''}`}
                  onClick={() => setSelectedOutfitPreset('elegant')}
                >
                  Phong cách Dạo phố
                </button>
              </div>
              {wardrobeList.length === 0 ? (
                <div className="char-empty-note">
                  Trang phục mua tại các Shop Thời trang & Giày dép sẽ được lưu tự động vào tủ đồ này.
                </div>
              ) : (
                <div className="char-item-list">
                  {wardrobeList.map((it) => (
                    <div key={it.id} className="char-item-card">
                      <span className="char-item-ico">{it.icon}</span>
                      <div className="char-item-info">
                        <strong>{it.name}</strong>
                        <small>{it.tag}</small>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {activeTab === 'skills' && (
            <section className="char-profile-section">
              <h3 className="char-profile-section-title">⚡ Bảng chỉ số kỹ năng</h3>
              <div className="char-skills-list">
                {skills.map((sk) => (
                  <div key={sk.id} className="char-skill-row">
                    <div className="char-skill-head">
                      <span className="char-skill-name">
                        <span className="char-skill-ico">{sk.icon}</span>
                        {sk.name}
                      </span>
                      <span className="char-skill-lv">
                        Lv.{sk.level}/{sk.maxLevel} · {sk.xpPercent}%
                      </span>
                    </div>
                    <div className="char-vital-track">
                      <div
                        className="char-vital-fill"
                        style={{ width: `${sk.xpPercent}%`, background: sk.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
