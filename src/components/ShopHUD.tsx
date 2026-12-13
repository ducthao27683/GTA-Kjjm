import { useEffect, useMemo, useState } from 'react';
import { useGameStore } from '../store/useGameStore';
import { soundManager } from '../audio/soundManager';
import { SHOPS_LAYOUT } from '../scene/mallLayout';
import { triggerPlayerCombatMove } from '../scene/combatState';
import { liveCarState } from '../scene/carState';
import type { CatalogItem, OutfitSlot, ShopId } from '../types/catalog';

const SLOT_LABELS: Record<OutfitSlot, string> = {
  top: 'Áo',
  bottom: 'Quần / Váy',
  shoes: 'Giày dép',
  accessory: 'Phụ kiện'
};

function formatVnd(amount: number): string {
  return `${amount.toLocaleString('vi-VN')}₫`;
}

function buildFallbackProductThumb(item: CatalogItem): string {
  const hex = encodeURIComponent(item.colorHex || '#c99b3b');
  const title = encodeURIComponent(item.name.slice(0, 26));
  return `data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 240'%3E%3Crect width='320' height='240' fill='%23f5f2ec'/%3E%3Ccircle cx='160' cy='102' r='48' fill='${hex}'/%3E%3Ctext x='160' y='198' fill='%2323262e' font-family='sans-serif' font-size='13' font-weight='bold' text-anchor='middle'%3E${title}%3C/text%3E%3C/svg%3E`;
}

function formatCardSizeRange(item: CatalogItem): string {
  const sizes =
    item.sizes && item.sizes.length > 0
      ? item.sizes
      : item.slot === 'shoes'
        ? ['35', '36', '37', '38', '39']
        : item.slot === 'accessory'
          ? ['Freesize']
          : ['S', 'M', 'L'];

  if (item.slot === 'shoes') {
    return `Cỡ: ${sizes.join(' · ')}`;
  }
  if (item.slot === 'accessory' || (sizes.length === 1 && sizes[0] === 'Freesize')) {
    return 'Kích cỡ: Freesize';
  }
  return `Size: ${sizes.join(' · ')}`;
}

function formatChosenSizeChip(item: CatalogItem, chosenSize?: string): string {
  const sz = chosenSize ?? item.chosenSize ?? item.defaultSize ?? (item.slot === 'shoes' ? '37' : 'M');
  if (item.slot === 'shoes') return `Cỡ ${sz}`;
  if (item.slot === 'accessory' || sz === 'Freesize') return 'Freesize';
  return `Size ${sz}`;
}

export function ShopHUD() {
  const catalog = useGameStore((s) => s.catalog);
  const currentShopId = useGameStore((s) => s.currentShopId);
  const isShopDrawerOpen = useGameStore((s) => s.isShopDrawerOpen);
  const setShopDrawerOpen = useGameStore((s) => s.setShopDrawerOpen);
  const activeShopGroupFilter = useGameStore((s) => s.activeShopGroupFilter);
  const openShopCatalog = useGameStore((s) => s.openShopCatalog);
  const clearShopGroupFilter = useGameStore((s) => s.clearShopGroupFilter);
  const selectedItemId = useGameStore((s) => s.selectedItemId);
  const selectItem = useGameStore((s) => s.selectItem);
  const selectedSizes = useGameStore((s) => s.selectedSizes);
  const setSelectedSize = useGameStore((s) => s.setSelectedSize);
  const equippedOutfit = useGameStore((s) => s.equippedOutfit);
  const inspectedProductItem = useGameStore((s) => s.inspectedProductItem);
  const setInspectedProductItem = useGameStore((s) => s.setInspectedProductItem);
  const tryOnBasket = useGameStore((s) => s.tryOnBasket);
  const addToTryOnBasket = useGameStore((s) => s.addToTryOnBasket);
  const removeFromTryOnBasket = useGameStore((s) => s.removeFromTryOnBasket);
  const cartItems = useGameStore((s) => s.cartItems);
  const addToCart = useGameStore((s) => s.addToCart);
  const addEquippedToCart = useGameStore((s) => s.addEquippedToCart);
  const removeFromCart = useGameStore((s) => s.removeFromCart);
  const checkoutCart = useGameStore((s) => s.checkoutCart);
  const tryOnItem = useGameStore((s) => s.tryOnItem);
  const isMirrorMode = useGameStore((s) => s.isMirrorMode);
  const mirrorShopId = useGameStore((s) => s.mirrorShopId);
  const isClearMirrorView = useGameStore((s) => s.isClearMirrorView);
  const setMirrorMode = useGameStore((s) => s.setMirrorMode);
  const stepMirrorCameraElevation = useGameStore((s) => s.stepMirrorCameraElevation);
  const rotateMirrorCharacterQuarter = useGameStore((s) => s.rotateMirrorCharacterQuarter);
  const isAudioMuted = useGameStore((s) => s.isAudioMuted);
  const toggleAudioMuted = useGameStore((s) => s.toggleAudioMuted);
  const isCharacterView = useGameStore((s) => s.isCharacterView);
  const setCharacterView = useGameStore((s) => s.setCharacterView);
  const walletBalance = useGameStore((s) => s.walletBalance);
  const purchasedBagItems = useGameStore((s) => s.purchasedBagItems);
  const lastToast = useGameStore((s) => s.lastToast);
  const setToast = useGameStore((s) => s.setToast);
  const nearbyNpc = useGameStore((s) => s.nearbyNpc);
  const activeNpcDialog = useGameStore((s) => s.activeNpcDialog);
  const setActiveNpcDialog = useGameStore((s) => s.setActiveNpcDialog);
  const playerPosition = useGameStore((s) => s.playerPosition);
  const activeAngryNpcId = useGameStore((s) => s.activeAngryNpcId);
  const nearbyMassageChairId = useGameStore((s) => s.nearbyMassageChairId);
  const seatedMassageChairId = useGameStore((s) => s.seatedMassageChairId);
  const massagePaymentOpen = useGameStore((s) => s.massagePaymentOpen);
  const massageActiveUntil = useGameStore((s) => s.massageActiveUntil);
  const sitOnMassageChair = useGameStore((s) => s.sitOnMassageChair);
  const standUpFromMassageChair = useGameStore((s) => s.standUpFromMassageChair);
  const setMassagePaymentOpen = useGameStore((s) => s.setMassagePaymentOpen);
  const insertMassageMoney = useGameStore((s) => s.insertMassageMoney);
  const nearbyCarDoor = useGameStore((s) => s.nearbyCarDoor);
  const hasCarKey = useGameStore((s) => s.hasCarKey);
  const carKeyDropped = useGameStore((s) => s.carKeyDropped);
  const nearbyDroppedCarKey = useGameStore((s) => s.nearbyDroppedCarKey);
  const pickupCarKey = useGameStore((s) => s.pickupCarKey);
  const carBoardingState = useGameStore((s) => s.carBoardingState);
  const isCarEngineOn = useGameStore((s) => s.isCarEngineOn);
  const isCarStopped = useGameStore((s) => s.isCarStopped);
  const startCarBoarding = useGameStore((s) => s.startCarBoarding);
  const toggleCarEngine = useGameStore((s) => s.toggleCarEngine);
  const startCarExit = useGameStore((s) => s.startCarExit);

  const [showBagModal, setShowBagModal] = useState(false);
  const [zoomShowcase, setZoomShowcase] = useState(false);
  const [massageRemainingSec, setMassageRemainingSec] = useState(0);
  const [pedalForwardDown, setPedalForwardDown] = useState(false);
  const [pedalReverseDown, setPedalReverseDown] = useState(false);
  const [hornDown, setHornDown] = useState(false);

  // Release vehicle pedals/horn cleanly whenever engine turns off or player exits car
  useEffect(() => {
    if (!isCarEngineOn || carBoardingState !== 'seated') {
      liveCarState.throttleForward = false;
      liveCarState.throttleReverse = false;
      liveCarState.hornActive = false;
      soundManager.setCarHornActive(false);
      setPedalForwardDown(false);
      setPedalReverseDown(false);
      setHornDown(false);
    }
    return () => {
      liveCarState.throttleForward = false;
      liveCarState.throttleReverse = false;
      liveCarState.hornActive = false;
      soundManager.setCarHornActive(false);
    };
  }, [isCarEngineOn, carBoardingState]);

  useEffect(() => {
    if (!seatedMassageChairId || massageActiveUntil <= Date.now()) {
      setMassageRemainingSec(0);
      return;
    }
    const updateSec = () => {
      const rem = Math.max(0, Math.ceil((massageActiveUntil - Date.now()) / 1000));
      setMassageRemainingSec(rem);
    };
    updateSec();
    const timer = window.setInterval(updateSec, 500);
    return () => window.clearInterval(timer);
  }, [seatedMassageChairId, massageActiveUntil]);

  useEffect(() => {
    if (!lastToast) return;
    const timer = window.setTimeout(() => setToast(null), 2900);
    return () => window.clearTimeout(timer);
  }, [lastToast, setToast]);

  useEffect(() => {
    if (!activeAngryNpcId || isMirrorMode || isCharacterView) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyJ' || e.code === 'Digit1') {
        triggerPlayerCombatMove('punch', activeAngryNpcId);
      } else if (e.code === 'KeyK' || e.code === 'Digit2') {
        triggerPlayerCombatMove('kick', activeAngryNpcId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeAngryNpcId, isMirrorMode, isCharacterView]);

  const isDrivingCar = carBoardingState !== 'outside';

  useEffect(() => {
    if (isMirrorMode || isDrivingCar) {
      setShowBagModal(false);
      setZoomShowcase(false);
    }
  }, [isMirrorMode, isDrivingCar]);

  const activeShopId: ShopId | null = isMirrorMode
    ? (mirrorShopId ?? currentShopId)
    : (currentShopId ?? nearbyNpc?.shopId ?? null);

  const currentShop = useMemo(
    () => catalog?.shops.find((s) => s.id === activeShopId) ?? null,
    [catalog, activeShopId]
  );

  // Only show the "Soi gương" button when the player is near a boutique mirror AND has items in the try-on basket!
  const nearbyMirrorShop = useMemo(() => {
    if (tryOnBasket.length === 0) return null;
    const [px, , pz] = playerPosition;
    let closestShop: (typeof SHOPS_LAYOUT)[number] | null = null;
    let bestDist = Infinity;
    for (const shop of SHOPS_LAYOUT) {
      if (shop.id === 'accessories') continue;
      const distMirror = Math.hypot(px - shop.mirrorPosition[0], pz - shop.mirrorPosition[2]);
      const distStand = Math.hypot(
        px - shop.mirrorStandPosition[0],
        pz - shop.mirrorStandPosition[2]
      );
      if (distMirror <= 2.65 || distStand <= 1.75) {
        const d = Math.min(distMirror, distStand);
        if (d < bestDist) {
          bestDist = d;
          closestShop = shop;
        }
      }
    }
    return closestShop;
  }, [playerPosition, tryOnBasket.length]);

  const isFilteredByGroup = Boolean(
    activeShopGroupFilter && activeShopGroupFilter.shopId === activeShopId
  );

  const shopItems = useMemo(() => {
    const allInShop = (catalog?.items ?? []).filter((item) => item.shopId === activeShopId);
    if (activeShopGroupFilter && activeShopGroupFilter.shopId === activeShopId) {
      const grouped = allInShop.filter((item) => item.groupId === activeShopGroupFilter.groupId);
      return grouped.length > 0 ? grouped : allInShop;
    }
    return allInShop;
  }, [catalog, activeShopId, activeShopGroupFilter]);

  const activeItem: CatalogItem | null = useMemo(() => {
    if (!shopItems.length) return null;
    return shopItems.find((i) => i.id === selectedItemId) ?? shopItems[0];
  }, [shopItems, selectedItemId]);

  const activeItemSizes: string[] = useMemo(() => {
    if (!activeItem) return [];
    if (activeItem.sizes && activeItem.sizes.length > 0) return activeItem.sizes;
    if (activeItem.slot === 'shoes') return ['35', '36', '37', '38', '39'];
    if (activeItem.slot === 'accessory') return ['Freesize'];
    return ['S', 'M', 'L'];
  }, [activeItem]);

  const activeChosenSize: string = useMemo(() => {
    if (!activeItem) return 'M';
    return selectedSizes[activeItem.id] ?? activeItem.defaultSize ?? activeItemSizes[0] ?? 'M';
  }, [activeItem, activeItemSizes, selectedSizes]);

  const handleOpenShopDrawerFor = (targetShopId?: ShopId | null) => {
    const resolvedShopId = targetShopId ?? activeShopId;
    if (!resolvedShopId) return;
    openShopCatalog(resolvedShopId, null);
    const itemsInShop = (catalog?.items ?? []).filter((i) => i.shopId === resolvedShopId);
    if (itemsInShop.length > 0 && !itemsInShop.some((i) => i.id === selectedItemId)) {
      selectItem(itemsInShop[0].id);
    }
    setCharacterView(false);
  };

  const handleTryOnBasketAdd = (item: CatalogItem) => {
    setShowBagModal(false);
    setZoomShowcase(false);
    addToTryOnBasket(item);
  };

  const isOwned = (itemId: string) => purchasedBagItems.some((p) => p.id === itemId);
  const isInCart = (itemId: string) => cartItems.some((c) => c.id === itemId);
  const isInTryOn = (itemId: string) => tryOnBasket.some((b) => b.id === itemId);
  const isEquipped = (item: CatalogItem) =>
    equippedOutfit.top?.id === item.id ||
    equippedOutfit.bottom?.id === item.id ||
    equippedOutfit.shoes?.id === item.id ||
    equippedOutfit.accessory?.id === item.id;

  const cartTotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.price, 0),
    [cartItems]
  );
  const carriedBagCount = Math.ceil(purchasedBagItems.length / 2);

  return (
    <>
      {/* Compact Top Header */}
      <header className="hud-header">
        <div className="hud-pill hud-brand" data-testid="location-pill">
          {!isCharacterView && currentShop?.badgeLogoUrl ? (
            <img
              src={currentShop.badgeLogoUrl}
              alt={currentShop.name}
              className="hud-brand-logo"
              data-testid="hud-brand-logo"
            />
          ) : (
            <span
              className="hud-dot"
              style={{
                backgroundColor:
                  !currentShop && playerPosition[2] > 20.15
                    ? '#e31837'
                    : (currentShop?.accentColor ?? '#b81d6f')
              }}
            />
          )}
          <span>
            {isCharacterView
              ? 'Góc nhìn nhân vật 360°'
              : currentShop
                ? currentShop.id === 'accessories'
                  ? 'Highlands Coffee'
                  : `Shop ${currentShop.name}`
                : playerPosition[2] > 20.15
                  ? 'Siêu thị WinMart'
                  : 'Sảnh AEON MALL'}
          </span>
        </div>

        <div className="hud-stats">
          <button
            type="button"
            className="hud-pill hud-sound-btn"
            data-testid="audio-toggle-btn"
            aria-label={isAudioMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            onClick={() => {
              const nextMuted = !isAudioMuted;
              soundManager.setMuted(nextMuted);
              toggleAudioMuted();
            }}
          >
            {isAudioMuted ? '🔇' : '🔊'}
          </button>
          {!isDrivingCar && (
            <>
              <div className="hud-pill" data-testid="wallet-balance">
                {formatVnd(walletBalance)}
              </div>
              <button
                type="button"
                className="hud-pill hud-bag"
                data-testid="bag-count"
                onClick={() => setShowBagModal((v) => !v)}
              >
                {cartItems.length > 0
                  ? `Giỏ: ${cartItems.length}`
                  : tryOnBasket.length > 0 && purchasedBagItems.length === 0
                    ? `Thử: ${tryOnBasket.length}`
                    : `Túi: ${purchasedBagItems.length}`}
              </button>
            </>
          )}
        </div>
      </header>

      {/* Toast Notification */}
      {lastToast && (
        <div className="hud-toast" role="status" data-testid="hud-toast">
          {lastToast}
        </div>
      )}

      {/* Floating Detailed Product Image Showcase Card (hidden during Mirror view or while driving car) */}
      {!isDrivingCar && inspectedProductItem && !isMirrorMode && (!isShopDrawerOpen || zoomShowcase) && (
        <aside
          className={`product-showcase-card ${isMirrorMode || isCharacterView ? 'dock-low' : 'dock-above-joy'} ${zoomShowcase ? 'expanded' : ''}`}
          data-testid="product-detail-showcase"
          aria-label={`Chi tiết sản phẩm ${inspectedProductItem.name}`}
        >
          <div className="product-showcase-head">
            <span className="product-showcase-badge">
              {isOwned(inspectedProductItem.id)
                ? 'Đã mua vào túi'
                : isInCart(inspectedProductItem.id)
                  ? 'Trong giỏ chờ thanh toán'
                  : isInTryOn(inspectedProductItem.id)
                    ? 'Trong túi đồ Thử'
                    : 'Ảnh chi tiết sản phẩm'}
            </span>
            <div className="product-showcase-controls">
              <button
                type="button"
                className="showcase-icon-btn"
                onClick={() => setZoomShowcase((v) => !v)}
                aria-label={zoomShowcase ? 'Thu gọn ảnh' : 'Phóng to ảnh'}
              >
                {zoomShowcase ? '−' : '+'}
              </button>
              <button
                type="button"
                className="showcase-icon-btn"
                data-testid="close-showcase-btn"
                onClick={() => {
                  setZoomShowcase(false);
                  setInspectedProductItem(null);
                }}
                aria-label="Đóng ảnh chi tiết"
              >
                ×
              </button>
            </div>
          </div>

          <button
            type="button"
            className="product-showcase-img-wrap"
            onClick={() => setZoomShowcase((v) => !v)}
          >
            <img
              src={inspectedProductItem.detailImage ?? inspectedProductItem.thumbnail}
              alt={inspectedProductItem.name}
              referrerPolicy="no-referrer"
              className="product-showcase-img"
              data-testid="showcase-detail-img"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = buildFallbackProductThumb(inspectedProductItem);
              }}
            />
          </button>

          <div className="product-showcase-meta">
            <strong className="product-showcase-title">{inspectedProductItem.name}</strong>
            <div className="product-showcase-row">
              <span className="product-showcase-size">
                {formatChosenSizeChip(
                  inspectedProductItem,
                  selectedSizes[inspectedProductItem.id] ?? inspectedProductItem.chosenSize
                )}
              </span>
              <span className="product-showcase-price">{formatVnd(inspectedProductItem.price)}</span>
            </div>
            {inspectedProductItem.materialInfo && (
              <p className="product-showcase-desc">{inspectedProductItem.materialInfo}</p>
            )}
          </div>
        </aside>
      )}

      {/* Mirror Mode Controls: Switch between items in Try-On Basket, "Cho vào giỏ" when satisfied, & "Thôi" */}
      {isMirrorMode && (
        <div className="hud-mirror-controls" data-testid="mirror-controls">
          {tryOnBasket.length > 0 && (
            <div className="mirror-tryon-tray" role="list" aria-label="Túi đồ thử tạm">
              {tryOnBasket.map((item) => {
                const worn = isEquipped(item);
                const inCart = isInCart(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="listitem"
                    className={`mirror-tryon-chip ${worn ? 'active' : ''}`}
                    onClick={() => tryOnItem(item)}
                  >
                    <span
                      className="mirror-tryon-swatch"
                      style={{ backgroundColor: item.colorHex }}
                    />
                    <span className="mirror-tryon-name">
                      {item.isFullSet ? `Set: ${item.name}` : item.name}
                    </span>
                    {inCart && <span className="mirror-tryon-tick">✓</span>}
                  </button>
                );
              })}
            </div>
          )}
          <div className="mirror-action-row">
            <button
              type="button"
              className="hud-mirror-cart-btn"
              data-testid="mirror-add-to-cart-btn"
              onClick={() => addEquippedToCart()}
            >
              Cho vào giỏ{cartItems.length > 0 ? ` (${cartItems.length})` : ''}
            </button>
            <button
              type="button"
              className="hud-mirror-exit-inline"
              data-testid="exit-mirror-btn"
              onClick={() => setMirrorMode(false)}
            >
              Thôi
            </button>
          </div>
        </div>
      )}

      {/* 4 Translucent Arrows around the character in Mirror View */}
      {isMirrorMode && isClearMirrorView && (
        <div className="mirror-turn-arrows" data-testid="mirror-turn-arrows" aria-label="Điều khiển góc ngắm và xoay dáng">
          <button
            type="button"
            className="mirror-turn-arrow arrow-up"
            data-testid="mirror-turn-up"
            aria-label="Nâng góc camera lên cao chiếu xuống"
            onClick={() => stepMirrorCameraElevation('up')}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 15 12 9 18 15" />
            </svg>
          </button>
          <button
            type="button"
            className="mirror-turn-arrow arrow-down"
            data-testid="mirror-turn-down"
            aria-label="Hạ thấp camera chiếu lên"
            onClick={() => stepMirrorCameraElevation('down')}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
          <button
            type="button"
            className="mirror-turn-arrow arrow-left"
            data-testid="mirror-turn-left"
            aria-label="Xoay dáng sang trái 1/4 vòng"
            onClick={() => rotateMirrorCharacterQuarter('left')}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 6 9 12 15 18" />
            </svg>
          </button>
          <button
            type="button"
            className="mirror-turn-arrow arrow-right"
            data-testid="mirror-turn-right"
            aria-label="Xoay dáng sang phải 1/4 vòng"
            onClick={() => rotateMirrorCharacterQuarter('right')}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 6 15 12 9 18" />
            </svg>
          </button>
        </div>
      )}

      {/* 360° Sharp Character View Controls */}
      {isCharacterView && (
        <>
          <button
            type="button"
            className="hud-mirror-exit"
            data-testid="exit-character-view-btn"
            onClick={() => setCharacterView(false)}
          >
            Thoát góc nhìn nhân vật
          </button>
          <div className="charview-bottom-bar" data-testid="character-view-bar">
            <span className="charview-hint">Vuốt ngang trên màn hình để xoay 360° ngắm dáng</span>
            {currentShop && currentShop.id !== 'accessories' && (
              <button
                type="button"
                className="thumb-quick-btn secondary"
                data-testid="charview-open-shop-btn"
                onClick={() => handleOpenShopDrawerFor(currentShop.id)}
              >
                Mở danh sách đồ
              </button>
            )}
          </div>
        </>
      )}

      {/* Unified Shopping Cart, Try-On Basket & Purchased Bags Popover */}
      {!isDrivingCar && showBagModal && !isMirrorMode && (
        <aside className="bag-popover" aria-label="Giỏ hàng & Túi xách">
          <div className="bag-popover-header">
            <strong>Giỏ hàng & Túi đồ</strong>
            <button
              type="button"
              className="icon-close-btn"
              onClick={() => setShowBagModal(false)}
              aria-label="Đóng giỏ hàng"
            >
              ×
            </button>
          </div>

          {/* 1. Shopping Cart ("Giỏ hàng chờ thanh toán") */}
          <div className="bag-section">
            <div className="bag-section-title">
              <span>Giỏ hàng chờ thanh toán ({cartItems.length})</span>
              {cartTotal > 0 && <strong>{formatVnd(cartTotal)}</strong>}
            </div>
            {cartItems.length === 0 ? (
              <p className="bag-empty">
                Chưa có đồ trong giỏ. Hãy thử đồ ở gương rồi bấm &ldquo;Cho vào giỏ&rdquo; nhé!
              </p>
            ) : (
              <>
                <ul className="bag-list">
                  {cartItems.map((item) => (
                    <li key={`cart-${item.id}`} className="bag-list-item">
                      <span className="bag-dot" style={{ backgroundColor: item.colorHex }} />
                      <span className="bag-name">{item.name}</span>
                      <span className="bag-size-chip">{formatChosenSizeChip(item)}</span>
                      <span className="bag-price">{formatVnd(item.price)}</span>
                      <button
                        type="button"
                        className="bag-remove-btn"
                        aria-label={`Bỏ ${item.name} khỏi giỏ`}
                        onClick={() => removeFromCart(item.id)}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="bag-checkout-all-btn"
                  data-testid="checkout-cart-btn"
                  onClick={() => {
                    const res = checkoutCart();
                    if (res.ok) setShowBagModal(false);
                  }}
                >
                  Thanh toán ({formatVnd(cartTotal)})
                </button>
              </>
            )}
          </div>

          {/* 2. Temporary Try-On Basket ("Túi đồ Thử") */}
          {tryOnBasket.length > 0 && (
            <div className="bag-section">
              <div className="bag-section-title">
                <span>Túi đồ Thử tạm ({tryOnBasket.length})</span>
              </div>
              <ul className="bag-list">
                {tryOnBasket.map((item) => (
                  <li key={`try-${item.id}`} className="bag-list-item">
                    <span className="bag-dot" style={{ backgroundColor: item.colorHex }} />
                    <span className="bag-name">{item.name}</span>
                    <button
                      type="button"
                      className="bag-remove-btn"
                      aria-label={`Bỏ ${item.name} khỏi túi thử`}
                      onClick={() => removeFromTryOnBasket(item.id)}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* 3. Purchased Items & Carried Bags (2 items = 1 shopping bag) */}
          <div className="bag-section">
            <div className="bag-section-title">
              <span>
                Đã thanh toán ({purchasedBagItems.length} món · {carriedBagCount} túi xách)
              </span>
            </div>
            {purchasedBagItems.length === 0 ? (
              <p className="bag-empty">Chưa mua món đồ nào.</p>
            ) : (
              <ul className="bag-list">
                {purchasedBagItems.map((item) => (
                  <li key={`owned-${item.id}`} className="bag-list-item">
                    <span className="bag-dot" style={{ backgroundColor: item.colorHex }} />
                    <span className="bag-name">{item.name}</span>
                    <span className="bag-size-chip">{formatChosenSizeChip(item)}</span>
                    <span className="bag-price">{formatVnd(item.price)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      )}

      {/* Ergonomic Bottom Thumb Quick-Action Cluster when near Staff NPC or Mirror (strictly hidden while in car) */}
      {!isDrivingCar && !activeNpcDialog && !isShopDrawerOpen && !isMirrorMode && !isCharacterView && (
        <>
          {nearbyNpc ? (
            <div
              className="nearby-thumb-cluster"
              data-testid="nearby-npc-actions"
              aria-label="Tương tác nhanh với nhân viên bán hàng"
            >
              {nearbyMirrorShop && (
                <button
                  type="button"
                  className="thumb-quick-btn primary"
                  data-testid="enter-mirror-btn"
                  onClick={() => setMirrorMode(true, nearbyMirrorShop.id)}
                >
                  Soi gương ({tryOnBasket.length})
                </button>
              )}
              <button
                type="button"
                className={`thumb-quick-btn ${nearbyMirrorShop ? 'secondary' : 'primary'}`}
                data-testid="receive-suggestion-btn"
                onClick={() => {
                  soundManager.speakFemaleStaffGreeting(nearbyNpc.name, nearbyNpc.greeting);
                  setActiveNpcDialog(nearbyNpc);
                }}
              >
                {nearbyNpc.shopId === 'accessories' ? 'Trò chuyện cùng Barista' : 'Tư vấn cùng nhân viên'}
              </button>
              {nearbyNpc.shopId !== 'accessories' && (
                <button
                  type="button"
                  className="thumb-quick-btn secondary"
                  data-testid="open-shop-btn"
                  onClick={() => handleOpenShopDrawerFor(nearbyNpc.shopId)}
                >
                  {nearbyNpc.shopId === 'clothing' ? 'Full đồ UNIQLO' : 'Mở danh sách đồ'}
                </button>
              )}
            </div>
          ) : nearbyMirrorShop ? (
            <div
              className="nearby-thumb-cluster"
              data-testid="nearby-mirror-actions"
              aria-label="Tương tác gần gương soi"
            >
              <button
                type="button"
                className="thumb-quick-btn primary"
                data-testid="enter-mirror-btn"
                onClick={() => setMirrorMode(true, nearbyMirrorShop.id)}
              >
                Soi gương ({tryOnBasket.length})
              </button>
            </div>
          ) : currentShop && currentShop.id !== 'accessories' && currentShop.id !== 'clothing' ? (
            <button
              type="button"
              className="shop-entry-fab"
              data-testid="open-shop-btn"
              style={{ borderColor: currentShop.accentColor }}
              onClick={() => handleOpenShopDrawerFor(currentShop.id)}
            >
              {currentShop.badgeLogoUrl ? (
                <img
                  src={currentShop.badgeLogoUrl}
                  alt={currentShop.name}
                  className="shop-entry-logo"
                />
              ) : (
                <span
                  className="shop-entry-dot"
                  style={{ backgroundColor: currentShop.accentColor }}
                />
              )}
              <span>Mở danh sách đồ</span>
            </button>
          ) : null}
        </>
      )}

      {/* Horizontal Swipeable Shop / Group Product Drawer */}
      {!isDrivingCar && currentShop && isShopDrawerOpen && !isMirrorMode && activeItem && (
        <section
          className="shop-drawer"
          aria-label={`Sản phẩm ${currentShop.name}`}
          data-testid="shop-drawer"
        >
          <div className="shop-drawer-head">
            <div className="shop-drawer-title">
              {currentShop.badgeLogoUrl ? (
                <span className="shop-brand-lockup" data-testid="drawer-uniqlo-logo">
                  <img
                    src={currentShop.badgeLogoUrl}
                    alt={currentShop.name}
                    className="shop-drawer-logo"
                  />
                  <strong className="shop-brand-word">
                    {isFilteredByGroup && activeShopGroupFilter
                      ? activeShopGroupFilter.groupLabel
                      : `${currentShop.name} · Full Shop`}
                  </strong>
                </span>
              ) : (
                <span
                  className="shop-title-tag"
                  style={{ backgroundColor: currentShop.accentColor }}
                >
                  {currentShop.name}
                </span>
              )}
              <span className="shop-drawer-sub">{shopItems.length} mẫu</span>
              {isFilteredByGroup && (
                <button
                  type="button"
                  className="shop-clear-group-btn"
                  onClick={() => clearShopGroupFilter()}
                >
                  Xem Full Shop
                </button>
              )}
            </div>
            <button
              type="button"
              className="icon-close-btn"
              data-testid="close-shop-btn"
              onClick={() => setShopDrawerOpen(false)}
              aria-label="Đóng danh sách sản phẩm"
            >
              ×
            </button>
          </div>

          <div className="shop-carousel" role="list">
            {shopItems.map((item) => {
              const selected = activeItem.id === item.id;
              const owned = isOwned(item.id);
              const inCart = isInCart(item.id);
              const inTryOn = isInTryOn(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="listitem"
                  className={`shop-card ${selected ? 'selected' : ''}`}
                  style={selected ? { borderColor: currentShop.accentColor } : undefined}
                  data-testid={`product-card-${item.id}`}
                  onClick={() => selectItem(item.id)}
                >
                  <div className="shop-card-top">
                    <img
                      src={item.thumbnail}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="shop-card-thumb"
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = buildFallbackProductThumb(item);
                      }}
                    />
                    <span className="shop-card-slot">
                      {item.isFullSet ? 'Full Set' : SLOT_LABELS[item.slot]}
                    </span>
                  </div>
                  <div className="shop-card-name">{item.name}</div>
                  <div className="shop-card-sizes" data-testid={`card-sizes-${item.id}`}>
                    {formatCardSizeRange(item)}
                  </div>
                  <div className="shop-card-foot">
                    <span className="shop-card-price">{formatVnd(item.price)}</span>
                    {owned ? (
                      <span className="chip-owned">Đã mua</span>
                    ) : inCart ? (
                      <span className="chip-owned">Trong giỏ</span>
                    ) : inTryOn ? (
                      <span className="chip-equipped">Túi Thử</span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Product Specification, Detailed Image Preview & Interactive Size Selector */}
          <div className="shop-detail-bar" data-testid="shop-size-panel">
            <div className="shop-detail-top-row">
              <button
                type="button"
                className="shop-detail-thumb-btn"
                data-testid="open-detail-image-btn"
                onClick={() => {
                  setInspectedProductItem({
                    ...activeItem,
                    chosenSize: activeChosenSize
                  });
                  setZoomShowcase(true);
                }}
                aria-label={`Xem ảnh chi tiết ${activeItem.name}`}
              >
                <img
                  src={activeItem.thumbnail}
                  alt={activeItem.name}
                  referrerPolicy="no-referrer"
                  className="shop-detail-thumb-img"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = buildFallbackProductThumb(activeItem);
                  }}
                />
                <span className="shop-detail-zoom-tag">Ảnh chi tiết</span>
              </button>

              {(activeItem.materialInfo || activeItem.fitNote) && (
                <div className="shop-detail-meta" data-testid="active-item-spec">
                  {activeItem.materialInfo && <strong>{activeItem.materialInfo}</strong>}
                  {activeItem.materialInfo && activeItem.fitNote && ' · '}
                  {activeItem.fitNote && <span>{activeItem.fitNote}</span>}
                </div>
              )}
            </div>
            <div className="size-picker-row">
              <span className="size-picker-label">
                {activeItem.slot === 'shoes'
                  ? 'Chọn số cỡ giày:'
                  : activeItem.slot === 'accessory'
                    ? 'Kích thước:'
                    : 'Chọn size quần áo:'}
              </span>
              <div className="size-pill-group" role="radiogroup" aria-label="Chọn kích cỡ sản phẩm">
                {activeItemSizes.map((sz) => {
                  const isPicked = activeChosenSize === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      role="radio"
                      aria-checked={isPicked}
                      className={`size-pill-btn ${isPicked ? 'active' : ''}`}
                      data-testid={`size-btn-${sz}`}
                      style={
                        isPicked
                          ? {
                              backgroundColor: currentShop.accentColor,
                              borderColor: currentShop.accentColor
                            }
                          : undefined
                      }
                      onClick={() => setSelectedSize(activeItem.id, sz)}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="shop-actions">
            <button
              type="button"
              className="btn-secondary"
              data-testid="try-on-btn"
              onClick={() => handleTryOnBasketAdd(activeItem)}
            >
              {isInTryOn(activeItem.id)
                ? `Đã vào túi Thử (${tryOnBasket.length})`
                : 'Thử đồ'}
            </button>
            <button
              type="button"
              className="btn-primary"
              data-testid="checkout-btn"
              disabled={isOwned(activeItem.id) || isInCart(activeItem.id)}
              style={
                !isOwned(activeItem.id) && !isInCart(activeItem.id)
                  ? { backgroundColor: currentShop.accentColor }
                  : undefined
              }
              onClick={() => addToCart(activeItem)}
            >
              {isOwned(activeItem.id)
                ? 'Đã mua'
                : isInCart(activeItem.id)
                  ? 'Đã có trong giỏ ✓'
                  : `Cho vào giỏ (${formatChosenSizeChip(activeItem, activeChosenSize)})`}
            </button>
          </div>
        </section>
      )}

      {/* Interactive Massage Chair Sit Prompt when approaching a massage chair */}
      {nearbyMassageChairId &&
        carBoardingState === 'outside' &&
        !seatedMassageChairId &&
        !isMirrorMode &&
        !isCharacterView &&
        !isShopDrawerOpen &&
        !activeNpcDialog &&
        !activeAngryNpcId && (
          <div className="massage-prompt-bar" data-testid="massage-sit-prompt">
            <button
              type="button"
              className="massage-btn-primary"
              data-testid="massage-sit-btn"
              onClick={() => sitOnMassageChair(nearbyMassageChairId)}
            >
              Ngồi ghế mát xa
            </button>
          </div>
        )}

      {/* Interactive Dropped Hyundai Smart Key Round Translucent "Nhặt" Button */}
      {carKeyDropped &&
        !hasCarKey &&
        nearbyDroppedCarKey &&
        carBoardingState === 'outside' &&
        !seatedMassageChairId &&
        !isMirrorMode &&
        !isCharacterView &&
        !isShopDrawerOpen &&
        !activeNpcDialog && (
          <div className="car-pickup-dock" data-testid="car-key-pickup-prompt">
            <button
              type="button"
              className="car-pickup-round-btn"
              data-testid="car-key-pickup-btn"
              aria-label="Nhặt chìa khóa xe Hyundai Tucson"
              onPointerDown={(e) => {
                e.stopPropagation();
              }}
              onClick={() => {
                liveCarState.keyCollected = true;
                liveCarState.keyDropped = false;
                soundManager.playKeyPickup();
                pickupCarKey();
              }}
            >
              Nhặt
            </button>
          </div>
        )}

      {/* Interactive Hyundai Tucson Driver Door Round Translucent "Mở" Button (strictly requires key!) */}
      {nearbyCarDoor &&
        hasCarKey &&
        carBoardingState === 'outside' &&
        !seatedMassageChairId &&
        !isMirrorMode &&
        !isCharacterView &&
        !isShopDrawerOpen &&
        !activeNpcDialog && (
          <div className="car-open-dock" data-testid="car-open-prompt">
            <button
              type="button"
              className="car-open-round-btn"
              data-testid="car-open-btn"
              aria-label="Mở cửa xe Hyundai Tucson"
              onPointerDown={(e) => {
                e.stopPropagation();
              }}
              onClick={() => {
                startCarBoarding();
              }}
            >
              Mở
            </button>
          </div>
        )}

      {/* Interactive Hyundai Tucson Seated Driving Controls */}
      {carBoardingState === 'seated' && !isMirrorMode && !isCharacterView && (
        <div
          className="car-drive-dock"
          data-testid="car-drive-dock"
          role="group"
          aria-label="Điều khiển xe Hyundai Tucson"
        >
          {/* Top utility row: Nổ máy / Tắt máy, Thoát (strictly only when stopped & engine off), Còi (when started) */}
          <div className="car-drive-row">
            {!isCarEngineOn && isCarStopped && (
              <button
                type="button"
                className="car-drive-btn car-drive-btn-exit"
                data-testid="car-exit-btn"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => startCarExit()}
              >
                Thoát
              </button>
            )}

            <button
              type="button"
              className={`car-drive-btn car-drive-btn-engine ${isCarEngineOn ? 'engine-on' : ''}`}
              data-testid="car-engine-btn"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => toggleCarEngine()}
            >
              {isCarEngineOn ? 'Tắt máy' : 'Nổ máy'}
            </button>

            {isCarEngineOn && (
              <button
                type="button"
                className={`car-drive-btn car-drive-btn-horn ${hornDown ? 'pressed' : ''}`}
                data-testid="car-horn-btn"
                aria-label="Bấm còi xe"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // Ignore synthetic pointer capture fallback
                  }
                  setHornDown(true);
                  liveCarState.hornActive = true;
                  liveCarState.hornUntilMs = performance.now() + 950;
                  soundManager.setCarHornActive(true);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  setHornDown(false);
                  liveCarState.hornActive = false;
                  soundManager.setCarHornActive(false);
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  setHornDown(false);
                  liveCarState.hornActive = false;
                  soundManager.setCarHornActive(false);
                }}
                onPointerLeave={() => {
                  if (hornDown) {
                    setHornDown(false);
                    liveCarState.hornActive = false;
                    soundManager.setCarHornActive(false);
                  }
                }}
              >
                Còi
              </button>
            )}
          </div>

          {/* Bottom pedal row: Lùi & Tiến (strictly shown only after Nổ máy / Start) */}
          {isCarEngineOn && (
            <div className="car-drive-row car-pedal-row">
              <button
                type="button"
                className={`car-drive-btn car-drive-btn-rev ${pedalReverseDown ? 'pressed' : ''}`}
                data-testid="car-reverse-btn"
                aria-label="Lùi xe"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // Ignore synthetic pointer capture fallback
                  }
                  setPedalReverseDown(true);
                  liveCarState.throttleReverse = true;
                  liveCarState.throttleForward = false;
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  setPedalReverseDown(false);
                  liveCarState.throttleReverse = false;
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  setPedalReverseDown(false);
                  liveCarState.throttleReverse = false;
                }}
                onPointerLeave={() => {
                  if (pedalReverseDown) {
                    setPedalReverseDown(false);
                    liveCarState.throttleReverse = false;
                  }
                }}
              >
                Lùi
              </button>

              <button
                type="button"
                className={`car-drive-btn car-drive-btn-fwd ${pedalForwardDown ? 'pressed' : ''}`}
                data-testid="car-forward-btn"
                aria-label="Đạp ga tiến về phía trước"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // Ignore synthetic pointer capture fallback
                  }
                  setPedalForwardDown(true);
                  liveCarState.throttleForward = true;
                  liveCarState.throttleReverse = false;
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  setPedalForwardDown(false);
                  liveCarState.throttleForward = false;
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  setPedalForwardDown(false);
                  liveCarState.throttleForward = false;
                }}
                onPointerLeave={() => {
                  if (pedalForwardDown) {
                    setPedalForwardDown(false);
                    liveCarState.throttleForward = false;
                  }
                }}
              >
                Tiến
              </button>
            </div>
          )}
        </div>
      )}

      {/* Interactive Massage Chair Controls when seated: "Đút tiền" (50k / 100k / 200k) + "Đứng dậy" */}
      {seatedMassageChairId && !isMirrorMode && !isCharacterView && (
        <div
          className="massage-control-dock"
          data-testid="massage-control-dock"
          aria-label="Điều khiển ghế mát xa"
        >
          {massageRemainingSec > 0 && (
            <div className="massage-status-tag" data-testid="massage-countdown">
              Đang mát xa · còn {massageRemainingSec}s
            </div>
          )}

          {massagePaymentOpen && (
            <div className="massage-denom-row" role="group" aria-label="Chọn mệnh giá tiền">
              {(
                [
                  { label: '50k', amount: 50_000 as const },
                  { label: '100k', amount: 100_000 as const },
                  { label: '200k', amount: 200_000 as const }
                ] as const
              ).map(({ label, amount }) => (
                <button
                  key={label}
                  type="button"
                  className="massage-denom-btn"
                  data-testid={`massage-pay-${label}`}
                  onClick={() => {
                    if (insertMassageMoney(amount)) {
                      soundManager.playMoneyInsert();
                    }
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <div className="massage-action-row">
            <button
              type="button"
              className="massage-btn-primary"
              data-testid="massage-insert-money-btn"
              onClick={() => setMassagePaymentOpen(!massagePaymentOpen)}
            >
              {massagePaymentOpen ? 'Đóng mệnh giá' : 'Đút tiền'}
            </button>
            <button
              type="button"
              className="massage-btn-secondary"
              data-testid="massage-stand-up-btn"
              onClick={() => {
                soundManager.setMassageHumActive(false);
                standUpFromMassageChair();
              }}
            >
              Đứng dậy
            </button>
          </div>
        </div>
      )}

      {/* Interactive "Đấm" & "Đá" Combat Buttons — translucent like the movement control & aligned on the same row */}
      {activeAngryNpcId &&
        carBoardingState === 'outside' &&
        !seatedMassageChairId &&
        !isMirrorMode &&
        !isCharacterView &&
        !isShopDrawerOpen && (
          <div className="combat-action-bar" role="group" aria-label="Tự vệ phản đòn">
            <button
              type="button"
              className="combat-btn combat-btn-punch"
              data-testid="combat-punch-btn"
              onPointerDown={(e) => {
                e.stopPropagation();
              }}
              onClick={() => {
                triggerPlayerCombatMove('punch', activeAngryNpcId);
              }}
            >
              <span className="combat-btn-title">Đấm</span>
            </button>
            <button
              type="button"
              className="combat-btn combat-btn-kick"
              data-testid="combat-kick-btn"
              onPointerDown={(e) => {
                e.stopPropagation();
              }}
              onClick={() => {
                triggerPlayerCombatMove('kick', activeAngryNpcId);
              }}
            >
              <span className="combat-btn-title">Đá</span>
            </button>
          </div>
        )}
    </>
  );
}
