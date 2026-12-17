import { useMemo } from 'react';
import { useGameStore } from '../store/useGameStore';
import type { CatalogItem, OutfitSlot } from '../types/catalog';

const SLOT_LABELS: Record<OutfitSlot, string> = {
  top: 'Áo',
  bottom: 'Quần / Váy',
  shoes: 'Giày dép',
  hat: 'Mũ / Nón',
  glasses: 'Kính mắt',
  bag: 'Túi xách',
  accessory: 'Trang sức',
  hair: 'Kiểu tóc',
  nails: 'Sơn móng',
  skincare: 'Chăm sóc da'
};

function formatVnd(amount: number): string {
  return `${amount.toLocaleString('vi-VN')}₫`;
}

function formatSuggestedItemSpec(item: CatalogItem, pickedSize?: string): string {
  const slotName = SLOT_LABELS[item.slot];
  const isFreeSlot =
    item.slot === 'accessory' || item.slot === 'hat' || item.slot === 'glasses' || item.slot === 'bag';
  const sizes =
    item.sizes && item.sizes.length > 0
      ? item.sizes
      : item.slot === 'shoes'
        ? ['35', '36', '37', '38', '39']
        : isFreeSlot
          ? ['Freesize']
          : ['S', 'M', 'L'];
  const rec = pickedSize ?? item.defaultSize ?? sizes[0];

  if (item.slot === 'shoes') {
    return `${slotName} · Cỡ ${sizes[0]}–${sizes[sizes.length - 1]} (Gợi ý: ${rec})`;
  }
  if (isFreeSlot || rec === 'Freesize') {
    return `${slotName} · Freesize`;
  }
  return `${slotName} · Size ${sizes.join('/')} (Gợi ý: ${rec})`;
}

export function NpcStylistModal() {
  const catalog = useGameStore((s) => s.catalog);
  const activeNpc = useGameStore((s) => s.activeNpcDialog);
  const carBoardingState = useGameStore((s) => s.carBoardingState);
  const setActiveNpcDialog = useGameStore((s) => s.setActiveNpcDialog);
  const applySuggestedOutfit = useGameStore((s) => s.applySuggestedOutfit);
  const openShopCatalog = useGameStore((s) => s.openShopCatalog);
  const selectItem = useGameStore((s) => s.selectItem);
  const selectedSizes = useGameStore((s) => s.selectedSizes);
  const setInspectedProductItem = useGameStore((s) => s.setInspectedProductItem);

  const shopInfo = useMemo(() => {
    if (!activeNpc || !catalog) return null;
    return catalog.shops.find((s) => s.id === activeNpc.shopId) ?? null;
  }, [activeNpc, catalog]);

  const suggestedItems: CatalogItem[] = useMemo(() => {
    if (!activeNpc?.outfitSuggestion || !catalog) return [];
    return activeNpc.outfitSuggestion.itemIds
      .map((id) => catalog.items.find((item) => item.id === id))
      .filter((item): item is CatalogItem => Boolean(item));
  }, [activeNpc, catalog]);

  if (carBoardingState !== 'outside' || !activeNpc || !activeNpc.outfitSuggestion) {
    return null;
  }

  const shopName = shopInfo?.name ?? 'AEON MALL';
  const accentColor = shopInfo?.accentColor ?? '#b81d6f';
  const totalPrice = suggestedItems.reduce((sum, item) => sum + item.price, 0);

  const handleTrySet = () => {
    applySuggestedOutfit(activeNpc.outfitSuggestion!.itemIds, true);
  };

  const isHighlandsBarista = activeNpc.shopId === 'accessories';

  const handleOpenShopCatalog = () => {
    const targetShopId = isHighlandsBarista
      ? (suggestedItems[0]?.shopId ?? 'clothing')
      : activeNpc.shopId;
    const shopCatalogItems = (catalog?.items ?? []).filter((i) => i.shopId === targetShopId);
    const firstInShop =
      suggestedItems.find((i) => i.shopId === targetShopId) ?? shopCatalogItems[0] ?? null;

    openShopCatalog(targetShopId, null);
    if (firstInShop) {
      selectItem(firstInShop.id);
    }
  };

  return (
    <div className="npc-stylist-backdrop" role="dialog" aria-modal="true" data-testid="npc-stylist-modal">
      <aside className="npc-stylist-card" aria-label={`Tư vấn phối đồ từ ${activeNpc.name}`}>
        <div className="npc-stylist-header">
          <div className="npc-stylist-identity">
            <div className="npc-stylist-name-row">
              <strong>{`NV ${activeNpc.name}`}</strong>
              {shopInfo?.badgeLogoUrl ? (
                <span className="npc-stylist-logo-wrap">
                  <img
                    src={shopInfo.badgeLogoUrl}
                    alt={shopName}
                    className="npc-stylist-logo"
                  />
                  <span className="npc-stylist-lifewear">LifeWear</span>
                </span>
              ) : (
                <span
                  className="npc-stylist-shop-badge"
                  style={{ backgroundColor: accentColor }}
                >
                  {isHighlandsBarista ? shopName : `Shop ${shopName}`}
                </span>
              )}
            </div>
            <span className="npc-stylist-sub">
              {isHighlandsBarista ? 'Barista Highlands Coffee · AEON MALL' : 'Chuyên viên tư vấn AEON MALL'}
            </span>
          </div>

          <button
            type="button"
            className="npc-modal-close-btn"
            data-testid="close-npc-modal-btn"
            onClick={() => setActiveNpcDialog(null)}
            aria-label="Đóng hộp thoại tư vấn"
          >
            ×
          </button>
        </div>

        {activeNpc.greeting && (
          <p className="npc-stylist-greeting">{`“${activeNpc.greeting}”`}</p>
        )}

        <div className="npc-outfit-box">
          <div className="npc-outfit-head">
            <span className="npc-outfit-title">{activeNpc.outfitSuggestion.title}</span>
            {totalPrice > 0 && (
              <span className="npc-outfit-total">{`Trọn bộ: ${formatVnd(totalPrice)}`}</span>
            )}
          </div>
          <p className="npc-outfit-desc">{activeNpc.outfitSuggestion.description}</p>

          {/* Studio Detailed Product Showcase Gallery introduced by Sales Staff NPC */}
          <div className="npc-visual-gallery" data-testid="npc-product-gallery">
            {suggestedItems.map((item) => (
              <button
                key={`gal-${item.id}`}
                type="button"
                className="npc-gallery-card"
                data-testid={`npc-gallery-img-${item.id}`}
                onClick={() =>
                  setInspectedProductItem({
                    ...item,
                    chosenSize: selectedSizes[item.id] ?? item.defaultSize ?? 'M'
                  })
                }
              >
                <img
                  src={item.detailImage ?? item.thumbnail}
                  alt={item.name}
                  className="npc-gallery-img"
                />
                <span className="npc-gallery-caption">{item.name}</span>
              </button>
            ))}
          </div>

          <ul className="npc-outfit-item-list">
            {suggestedItems.map((item) => (
              <li key={item.id} className="npc-outfit-item-row">
                <img
                  src={item.thumbnail}
                  alt={item.name}
                  className="npc-outfit-thumb"
                />
                <div className="npc-outfit-item-meta">
                  <span className="npc-outfit-item-name">{item.name}</span>
                  <span className="npc-outfit-item-slot">
                    {formatSuggestedItemSpec(item, selectedSizes[item.id])}
                  </span>
                </div>
                <span className="npc-outfit-item-price">{formatVnd(item.price)}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="npc-stylist-actions">
          <button
            type="button"
            className="npc-btn-secondary"
            data-testid="modal-open-shop-btn"
            onClick={handleOpenShopCatalog}
          >
            {isHighlandsBarista ? 'Xem set đồ gợi ý' : `Xem Full đồ ${shopName}`}
          </button>
          <button
            type="button"
            className="npc-btn-primary"
            data-testid="try-set-btn"
            style={{ backgroundColor: accentColor }}
            onClick={handleTrySet}
          >
            Mặc thử set đồ
          </button>
        </div>
      </aside>
    </div>
  );
}
