import { create } from 'zustand';
import type { CatalogData, CatalogItem, OutfitSlot, ShopId } from '../types/catalog';
import type { NpcDataFile, NpcMetadata } from '../types/npc';
import type { CarBoardingState } from '../scene/carState';

export type FacialExpression =
  | 'neutral'
  | 'smile'
  | 'serious'
  | 'surprised'
  | 'shy'
  | 'thinking'
  | 'puzzled'
  | 'sad'
  | 'calm';

export interface Vec2 {
  x: number;
  y: number;
}

export interface CheckoutResult {
  ok: boolean;
  reason?: 'already_owned' | 'insufficient_funds' | 'empty_cart';
  count?: number;
  bagCount?: number;
}

export interface ShopGroupFilter {
  shopId: ShopId;
  groupId: string;
  groupLabel: string;
}

export interface GameState {
  // Catalog & NPCs
  catalog: CatalogData | null;
  catalogLoading: boolean;
  catalogError: string | null;
  loadCatalog: () => Promise<void>;
  npcs: NpcMetadata[];
  loadNpcs: () => Promise<void>;

  // Staff NPC proximity & consultation dialog
  nearbyNpc: NpcMetadata | null;
  setNearbyNpc: (npc: NpcMetadata | null) => void;
  activeNpcDialog: NpcMetadata | null;
  setActiveNpcDialog: (npc: NpcMetadata | null) => void;
  applySuggestedOutfit: (itemIds: string[], openCharacterView?: boolean) => void;

  // Player transform & movement input
  playerPosition: [number, number, number];
  playerRotationY: number;
  isMoving: boolean;
  moveInput: Vec2;
  setPlayerTransform: (pos: [number, number, number], rotY: number, isMoving: boolean) => void;
  setMoveInput: (x: number, y: number) => void;

  // Camera, Zoom (mouse wheel + 2-finger pinch) & 360° sharp Character View
  cameraYaw: number;
  cameraPitch: number;
  cameraZoom: number;
  adjustCamera: (deltaYaw: number, deltaPitch: number) => void;
  setCameraZoom: (zoom: number) => void;
  adjustCameraZoom: (delta: number) => void;
  isCharacterView: boolean;
  characterViewYaw: number;
  characterViewPitch: number;
  setCharacterView: (active: boolean) => void;
  adjustCharacterViewCamera: (deltaYaw: number, deltaPitch: number) => void;

  // Shopping, zone-group filtering & try-on state
  currentShopId: ShopId | null;
  setCurrentShopId: (shopId: ShopId | null) => void;
  isShopDrawerOpen: boolean;
  setShopDrawerOpen: (open: boolean) => void;
  activeShopGroupFilter: ShopGroupFilter | null;
  openShopCatalog: (shopId: ShopId, groupFilter?: { groupId: string; groupLabel: string } | null) => void;
  clearShopGroupFilter: () => void;
  selectedItemId: string | null;
  selectItem: (itemId: string | null) => void;

  // Selected size per item (S/M/L for clothing, 35..39 for shoes, Freesize for accessories)
  selectedSizes: Record<string, string>;
  setSelectedSize: (itemId: string, size: string) => void;

  // Temporary try-on basket ("giỏ tạm thử đồ") & Shopping cart ("giỏ hàng chờ thanh toán")
  tryOnBasket: CatalogItem[];
  addToTryOnBasket: (item: CatalogItem) => void;
  removeFromTryOnBasket: (itemId: string) => void;
  clearTryOnBasket: () => void;
  cartItems: CatalogItem[];
  addToCart: (item: CatalogItem) => void;
  addEquippedToCart: () => void;
  removeFromCart: (itemId: string) => void;
  checkoutCart: () => CheckoutResult;

  // Equipped try-on outfit slots, shop-entry outfit snapshot & active detailed product image showcase card
  equippedOutfit: Record<OutfitSlot, CatalogItem | null>;
  shopEntryOutfit: Record<OutfitSlot, CatalogItem | null>;
  inspectedProductItem: CatalogItem | null;
  setInspectedProductItem: (item: CatalogItem | null) => void;
  tryOnItem: (item: CatalogItem) => void;
  clearOutfitSlot: (slot: OutfitSlot) => void;
  resetOutfit: () => void;

  // Mirror camera mode & HD clear direct mirror view ("Xem nét như thật")
  isMirrorMode: boolean;
  mirrorShopId: ShopId | null;
  isClearMirrorView: boolean;
  mirrorViewYaw: number;
  mirrorViewPitch: number;
  mirrorCharYawOffset: number;
  setMirrorMode: (active: boolean, shopId?: ShopId | null) => void;
  setClearMirrorView: (clear: boolean) => void;
  adjustMirrorViewCamera: (deltaYaw: number, deltaPitch: number) => void;
  stepMirrorCameraElevation: (dir: 'up' | 'down') => void;
  rotateMirrorCharacterQuarter: (dir: 'left' | 'right' | 'up' | 'down') => void;

  // Audio mute state
  isAudioMuted: boolean;
  toggleAudioMuted: () => void;

  // Wallet & purchased bag items
  walletBalance: number;
  purchasedItems: CatalogItem[];
  purchasedBagItems: CatalogItem[];
  checkoutItem: (item: CatalogItem) => CheckoutResult;

  // Short feedback toast & reactive facial expression cue
  lastToast: string | null;
  setToast: (msg: string | null) => void;
  expressionCue: { expression: FacialExpression; until: number } | null;
  triggerExpression: (expression: FacialExpression, durationMs?: number) => void;

  // Active angry male NPC confronting the player (displays "Đấm" & "Đá" combat buttons)
  activeAngryNpcId: string | null;
  setActiveAngryNpcId: (npcId: string | null) => void;

  // Interactive Atrium Massage Chair state ("Ngồi ghế mát xa" -> "Đút tiền" 50k / 100k / 200k)
  nearbyMassageChairId: string | null;
  seatedMassageChairId: string | null;
  massagePaymentOpen: boolean;
  massageActiveUntil: number;
  massageDenomination: 50_000 | 100_000 | 200_000 | null;
  setNearbyMassageChairId: (chairId: string | null) => void;
  sitOnMassageChair: (chairId: string) => void;
  standUpFromMassageChair: () => void;
  setMassagePaymentOpen: (open: boolean) => void;
  insertMassageMoney: (amount: 50_000 | 100_000 | 200_000) => boolean;

  // Interactive Drivable Hyundai Tucson state ("Nhặt" chìa khóa -> "Mở" -> "Nổ máy" / "Tắt máy" / "Thoát" / "Tiến" / "Lùi" / "Còi")
  hasCarKey: boolean;
  carKeyDropped: boolean;
  nearbyDroppedCarKey: boolean;
  setCarKeyDropped: (dropped: boolean) => void;
  setNearbyDroppedCarKey: (near: boolean) => void;
  pickupCarKey: () => void;
  nearbyCarDoor: boolean;
  carBoardingState: CarBoardingState;
  isCarEngineOn: boolean;
  isCarStopped: boolean;
  setNearbyCarDoor: (near: boolean) => void;
  startCarBoarding: () => void;
  setCarBoardingState: (state: CarBoardingState) => void;
  toggleCarEngine: () => void;
  startCarExit: () => void;
  setIsCarStopped: (stopped: boolean) => void;
}

const INITIAL_OUTFIT: Record<OutfitSlot, CatalogItem | null> = {
  top: null,
  bottom: null,
  shoes: null,
  accessory: null
};

/**
 * Applies a single garment OR a full outfit set cleanly onto the character outfit slots.
 * When trying on a full set (`isFullSet: true`), BOTH top and bottom are replaced completely
 * so no stale top/skirt/pants remain from a previous outfit!
 */
function applyItemToOutfit(
  prev: Record<OutfitSlot, CatalogItem | null>,
  item: CatalogItem
): Record<OutfitSlot, CatalogItem | null> {
  if (item.isFullSet && item.setItems) {
    const nextTop: CatalogItem | null = item.setItems.top
      ? {
          ...item,
          slot: 'top',
          colorHex: item.setItems.top.colorHex,
          collarColorHex: item.setItems.top.collarColorHex,
          garmentStyle: item.setItems.top.garmentStyle,
          garmentTexture: item.setItems.top.garmentTexture
        }
      : null;
    const nextBottom: CatalogItem | null = item.setItems.bottom
      ? {
          ...item,
          slot: 'bottom',
          colorHex: item.setItems.bottom.colorHex,
          garmentStyle: item.setItems.bottom.garmentStyle,
          garmentTexture: item.setItems.bottom.garmentTexture
        }
      : null;
    return {
      ...prev,
      top: nextTop,
      bottom: nextBottom
    };
  }
  return {
    ...prev,
    [item.slot]: item
  };
}

function buildOutfitFromBasket(basket: CatalogItem[]): Record<OutfitSlot, CatalogItem | null> {
  let outfit: Record<OutfitSlot, CatalogItem | null> = { ...INITIAL_OUTFIT };
  for (const item of basket) {
    outfit = applyItemToOutfit(outfit, item);
  }
  return outfit;
}

export const useGameStore = create<GameState>((set, get) => ({
  catalog: null,
  catalogLoading: false,
  catalogError: null,

  loadCatalog: async () => {
    if (get().catalog || get().catalogLoading) return;
    set({ catalogLoading: true, catalogError: null });
    try {
      const res = await fetch('/data/catalog.json');
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as CatalogData;
      set({ catalog: data, catalogLoading: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể tải catalog.json';
      set({ catalogError: message, catalogLoading: false });
    }
  },

  npcs: [],
  loadNpcs: async () => {
    if (get().npcs.length > 0) return;
    try {
      const res = await fetch('/data/npcs.json');
      if (!res.ok) return;
      const data = (await res.json()) as NpcDataFile;
      if (Array.isArray(data.npcs)) {
        set({ npcs: data.npcs });
      }
    } catch {
      // Keep scene running gracefully if npcs.json is unavailable
    }
  },

  nearbyNpc: null,
  setNearbyNpc: (npc) =>
    set((state) => {
      const sameNearby = state.nearbyNpc?.id === npc?.id;
      const shouldCloseDialog =
        !npc || (state.activeNpcDialog !== null && state.activeNpcDialog.id !== npc.id);
      if (sameNearby && !shouldCloseDialog) {
        return state;
      }
      return {
        nearbyNpc: npc,
        activeNpcDialog: shouldCloseDialog ? null : state.activeNpcDialog
      };
    }),

  activeNpcDialog: null,
  setActiveNpcDialog: (npc) =>
    set((state) => ({
      activeNpcDialog: npc,
      isShopDrawerOpen: npc ? false : state.isShopDrawerOpen
    })),

  applySuggestedOutfit: (itemIds, _openCharacterView = false) =>
    set((state) => {
      const allItems = state.catalog?.items ?? [];
      const matchedItems: CatalogItem[] = [];
      for (const id of itemIds) {
        const found = allItems.find((i) => i.id === id);
        if (found) {
          const pickedSize = state.selectedSizes[found.id] ?? found.defaultSize ?? 'M';
          matchedItems.push({ ...found, chosenSize: pickedSize });
        }
      }
      // Replace full set cleanly if the suggestion includes both top & bottom or a full set!
      const replacesSet =
        matchedItems.some((m) => m.isFullSet) ||
        (matchedItems.some((m) => m.slot === 'top') && matchedItems.some((m) => m.slot === 'bottom'));
      let nextOutfit: Record<OutfitSlot, CatalogItem | null> = replacesSet
        ? { ...state.equippedOutfit, top: null, bottom: null }
        : { ...state.equippedOutfit };
      const nextBasket = [...state.tryOnBasket];
      for (const m of matchedItems) {
        nextOutfit = applyItemToOutfit(nextOutfit, m);
        const idx = nextBasket.findIndex((b) => b.id === m.id);
        if (idx >= 0) nextBasket[idx] = m;
        else nextBasket.push(m);
      }

      const firstMatched = matchedItems[0] ?? null;
      const rawShop =
        state.activeNpcDialog?.shopId ??
        state.nearbyNpc?.shopId ??
        firstMatched?.shopId ??
        state.currentShopId;
      const activeShop = rawShop === 'accessories' ? (firstMatched?.shopId ?? 'clothing') : rawShop;
      const nextShop = activeShop ?? state.currentShopId ?? 'clothing';
      const shouldSnapshotEntry = state.currentShopId !== nextShop && !state.isMirrorMode;
      return {
        equippedOutfit: nextOutfit,
        tryOnBasket: nextBasket,
        shopEntryOutfit: shouldSnapshotEntry ? { ...state.equippedOutfit } : state.shopEntryOutfit,
        inspectedProductItem: null,
        currentShopId: nextShop,
        selectedItemId: firstMatched ? firstMatched.id : state.selectedItemId,
        activeNpcDialog: null,
        isShopDrawerOpen: false,
        isMirrorMode: true,
        isClearMirrorView: true,
        mirrorViewYaw: 0,
        mirrorViewPitch: 0,
        mirrorCharYawOffset: 0,
        cameraZoom: 0.96,
        mirrorShopId: nextShop,
        isCharacterView: false,
        lastToast: null,
        expressionCue: { expression: 'smile', until: performance.now() + 3600 }
      };
    }),

  playerPosition: [0, 0, 5.2],
  playerRotationY: Math.PI,
  isMoving: false,
  moveInput: { x: 0, y: 0 },

  setPlayerTransform: (pos, rotY, isMoving) =>
    set({
      playerPosition: pos,
      playerRotationY: rotY,
      isMoving
    }),

  setMoveInput: (x, y) => set({ moveInput: { x, y } }),

  cameraYaw: 0,
  cameraPitch: 0.28,
  cameraZoom: 1.0,
  adjustCamera: (deltaYaw, deltaPitch) =>
    set((state) => ({
      cameraYaw: state.cameraYaw + deltaYaw,
      cameraPitch: Math.max(0.08, Math.min(0.68, state.cameraPitch + deltaPitch))
    })),
  setCameraZoom: (zoom) =>
    set((state) => {
      // Clamp Mirror Mode max zoom-out strictly so the camera NEVER backs behind the mirror glass!
      const minZ = state.isMirrorMode ? 0.50 : 0.42;
      const maxZ = state.isMirrorMode ? 1.08 : 1.85;
      return {
        cameraZoom: Math.max(minZ, Math.min(maxZ, zoom))
      };
    }),
  adjustCameraZoom: (delta) =>
    set((state) => {
      const minZ = state.isMirrorMode ? 0.50 : 0.42;
      const maxZ = state.isMirrorMode ? 1.08 : 1.85;
      return {
        cameraZoom: Math.max(minZ, Math.min(maxZ, state.cameraZoom + delta))
      };
    }),

  isCharacterView: false,
  characterViewYaw: Math.PI,
  characterViewPitch: 0.12,
  setCharacterView: (active) =>
    set((state) => ({
      isCharacterView: active,
      isMirrorMode: active ? false : state.isMirrorMode,
      characterViewYaw: active ? state.playerRotationY : state.characterViewYaw,
      characterViewPitch: 0.12
    })),

  adjustCharacterViewCamera: (deltaYaw, deltaPitch) =>
    set((state) => ({
      characterViewYaw: state.characterViewYaw + deltaYaw,
      characterViewPitch: Math.max(-0.08, Math.min(0.45, state.characterViewPitch + deltaPitch))
    })),

  currentShopId: null,
  setCurrentShopId: (shopId) =>
    set((state) => {
      if (state.currentShopId === shopId) return state;
      return {
        currentShopId: shopId,
        shopEntryOutfit:
          shopId !== null && !state.isMirrorMode
            ? { ...state.equippedOutfit }
            : state.shopEntryOutfit,
        isShopDrawerOpen: shopId === null ? false : state.isShopDrawerOpen,
        activeShopGroupFilter: shopId === null ? null : state.activeShopGroupFilter
      };
    }),

  isShopDrawerOpen: false,
  setShopDrawerOpen: (open) =>
    set((state) => {
      if (open && state.carBoardingState !== 'outside') return state;
      return {
        isShopDrawerOpen: open,
        activeNpcDialog: open ? null : state.activeNpcDialog,
        activeShopGroupFilter: open ? state.activeShopGroupFilter : null
      };
    }),

  activeShopGroupFilter: null,
  openShopCatalog: (shopId, groupFilter = null) =>
    set((state) => {
      if (state.carBoardingState !== 'outside') return state;
      return {
        currentShopId: shopId,
        isShopDrawerOpen: true,
        activeNpcDialog: null,
        inspectedProductItem: null,
        activeShopGroupFilter: groupFilter
          ? { shopId, groupId: groupFilter.groupId, groupLabel: groupFilter.groupLabel }
          : null,
        lastToast: groupFilter
          ? `Đang xem khu ${groupFilter.groupLabel} — bấm "Thử đồ" để cho vào túi đồ Thử.`
          : state.lastToast
      };
    }),
  clearShopGroupFilter: () => set({ activeShopGroupFilter: null }),

  selectedItemId: null,
  selectItem: (itemId) =>
    set((state) => {
      if (!itemId || itemId === state.selectedItemId) {
        return { selectedItemId: itemId };
      }
      const item = state.catalog?.items.find((i) => i.id === itemId);
      const pool: FacialExpression[] =
        item && item.price >= 680_000
          ? ['thinking', 'puzzled', 'surprised']
          : ['thinking', 'surprised', 'shy', 'smile'];
      const picked = pool[Math.floor(Math.random() * pool.length)];
      return {
        selectedItemId: itemId,
        expressionCue: { expression: picked, until: performance.now() + 2800 }
      };
    }),

  selectedSizes: {},
  setSelectedSize: (itemId, size) =>
    set((state) => ({
      selectedSizes: {
        ...state.selectedSizes,
        [itemId]: size
      }
    })),

  tryOnBasket: [],
  addToTryOnBasket: (item) =>
    set((state) => {
      const chosenSize = state.selectedSizes[item.id] ?? item.defaultSize ?? 'M';
      const itemWithSize: CatalogItem = { ...item, chosenSize };
      const nextBasket = [...state.tryOnBasket];
      const existingIdx = nextBasket.findIndex((b) => b.id === item.id);
      if (existingIdx >= 0) nextBasket[existingIdx] = itemWithSize;
      else nextBasket.push(itemWithSize);

      const nextOutfit = applyItemToOutfit(state.equippedOutfit, itemWithSize);
      const tryPool: FacialExpression[] = ['smile', 'thinking', 'shy', 'surprised'];
      const picked = tryPool[Math.floor(Math.random() * tryPool.length)];
      return {
        tryOnBasket: nextBasket,
        selectedItemId: item.id,
        equippedOutfit: nextOutfit,
        lastToast: `Đã cho "${item.name}" vào túi đồ Thử (${nextBasket.length} món) — lại gần gương để Soi gương!`,
        expressionCue: { expression: picked, until: performance.now() + 3000 }
      };
    }),
  removeFromTryOnBasket: (itemId) =>
    set((state) => {
      const nextBasket = state.tryOnBasket.filter((b) => b.id !== itemId);
      const nextOutfit = { ...state.equippedOutfit };
      (['top', 'bottom', 'shoes', 'accessory'] as OutfitSlot[]).forEach((slot) => {
        if (nextOutfit[slot]?.id === itemId) {
          nextOutfit[slot] = null;
        }
      });
      return {
        tryOnBasket: nextBasket,
        equippedOutfit: nextOutfit,
        isMirrorMode: nextBasket.length === 0 ? false : state.isMirrorMode
      };
    }),
  clearTryOnBasket: () =>
    set({
      tryOnBasket: [],
      equippedOutfit: { ...INITIAL_OUTFIT }
    }),

  cartItems: [],
  addToCart: (item) =>
    set((state) => {
      const chosenSize = state.selectedSizes[item.id] ?? item.chosenSize ?? item.defaultSize ?? 'M';
      const itemWithSize: CatalogItem = { ...item, chosenSize };
      if (state.purchasedBagItems.some((p) => p.id === item.id)) {
        return { lastToast: `"${item.name}" bạn đã mua rồi.` };
      }
      if (state.cartItems.some((c) => c.id === item.id)) {
        return { lastToast: `"${item.name}" đã có sẵn trong giỏ hàng.` };
      }
      const nextCart = [...state.cartItems, itemWithSize];
      return {
        cartItems: nextCart,
        lastToast: `Đã cho "${item.name}" vào giỏ hàng (${nextCart.length} món chờ thanh toán).`,
        expressionCue: { expression: 'smile', until: performance.now() + 2600 }
      };
    }),
  addEquippedToCart: () =>
    set((state) => {
      const seen = new Set<string>();
      const wornOriginals: CatalogItem[] = [];
      (['top', 'bottom', 'shoes', 'accessory'] as OutfitSlot[]).forEach((slot) => {
        const worn = state.equippedOutfit[slot];
        if (!worn || seen.has(worn.id)) return;
        seen.add(worn.id);
        const orig =
          state.tryOnBasket.find((b) => b.id === worn.id) ??
          state.catalog?.items.find((c) => c.id === worn.id) ??
          worn;
        wornOriginals.push({
          ...orig,
          chosenSize: worn.chosenSize ?? state.selectedSizes[orig.id] ?? orig.defaultSize ?? 'M'
        });
      });

      if (wornOriginals.length === 0) {
        return { lastToast: 'Chưa có đồ đang mặc thử để cho vào giỏ hàng.' };
      }

      const nextCart = [...state.cartItems];
      let addedCount = 0;
      for (const item of wornOriginals) {
        if (state.purchasedBagItems.some((p) => p.id === item.id)) continue;
        if (nextCart.some((c) => c.id === item.id)) continue;
        nextCart.push(item);
        addedCount++;
      }

      if (addedCount === 0) {
        return { lastToast: 'Đồ đang mặc thử đã có sẵn trong giỏ hàng rồi!' };
      }
      return {
        cartItems: nextCart,
        lastToast: `Đã cho ${addedCount} món đang mặc thử vào giỏ hàng! Mở Giỏ hàng để Thanh toán.`,
        expressionCue: { expression: 'smile', until: performance.now() + 3000 }
      };
    }),
  removeFromCart: (itemId) =>
    set((state) => ({
      cartItems: state.cartItems.filter((c) => c.id !== itemId)
    })),

  checkoutCart: () => {
    const state = get();
    if (state.cartItems.length === 0) {
      set({ lastToast: 'Giỏ hàng đang trống — hãy thử đồ và bấm "Cho vào giỏ" trước nhé.' });
      return { ok: false, reason: 'empty_cart' };
    }
    const itemsToBuy = state.cartItems.filter(
      (c) => !state.purchasedBagItems.some((p) => p.id === c.id)
    );
    if (itemsToBuy.length === 0) {
      set({ cartItems: [], lastToast: 'Các món trong giỏ đã được mua trước đó.' });
      return { ok: false, reason: 'already_owned' };
    }
    const totalPrice = itemsToBuy.reduce((sum, i) => sum + i.price, 0);
    if (state.walletBalance < totalPrice) {
      set({
        lastToast: 'Số dư ví không đủ để thanh toán toàn bộ giỏ hàng.',
        expressionCue: { expression: 'sad', until: performance.now() + 3000 }
      });
      return { ok: false, reason: 'insufficient_funds' };
    }
    const nextPurchased = [...state.purchasedBagItems, ...itemsToBuy];
    const boughtIds = new Set(itemsToBuy.map((i) => i.id));
    const remainingTryOn = state.tryOnBasket.filter((b) => !boughtIds.has(b.id));
    const totalBags = Math.ceil(nextPurchased.length / 2);

    set({
      walletBalance: state.walletBalance - totalPrice,
      purchasedItems: nextPurchased,
      purchasedBagItems: nextPurchased,
      cartItems: [],
      tryOnBasket: remainingTryOn,
      isMirrorMode: remainingTryOn.length === 0 ? false : state.isMirrorMode,
      lastToast: `Thanh toán thành công ${itemsToBuy.length} món! Đã đựng trong ${totalBags} túi xách tay (2 món/túi).`,
      expressionCue: { expression: 'smile', until: performance.now() + 3800 }
    });
    return { ok: true, count: itemsToBuy.length, bagCount: totalBags };
  },

  equippedOutfit: { ...INITIAL_OUTFIT },
  shopEntryOutfit: { ...INITIAL_OUTFIT },
  inspectedProductItem: null,
  setInspectedProductItem: (item) => set({ inspectedProductItem: item }),

  tryOnItem: (item) =>
    set((state) => {
      const tryPool: FacialExpression[] = ['smile', 'thinking', 'shy', 'surprised'];
      const picked = tryPool[Math.floor(Math.random() * tryPool.length)];
      const chosenSize = state.selectedSizes[item.id] ?? item.defaultSize ?? 'M';
      const sizeLabel =
        item.slot === 'shoes'
          ? `Cỡ ${chosenSize}`
          : chosenSize === 'Freesize'
            ? 'Freesize'
            : `Size ${chosenSize}`;
      const itemWithSize: CatalogItem = { ...item, chosenSize };
      const nextBasket = [...state.tryOnBasket];
      const idx = nextBasket.findIndex((b) => b.id === item.id);
      if (idx >= 0) nextBasket[idx] = itemWithSize;
      else nextBasket.push(itemWithSize);
      const nextOutfit = applyItemToOutfit(state.equippedOutfit, itemWithSize);
      return {
        selectedItemId: item.id,
        tryOnBasket: nextBasket,
        equippedOutfit: nextOutfit,
        lastToast: `Đã cho "${item.name}" (${sizeLabel}) vào túi đồ Thử — Lại gần gương và bấm Soi gương để ngắm dáng.`,
        expressionCue: { expression: picked, until: performance.now() + 3200 }
      };
    }),

  clearOutfitSlot: (slot) =>
    set((state) => ({
      equippedOutfit: {
        ...state.equippedOutfit,
        [slot]: null
      }
    })),

  resetOutfit: () => set({ equippedOutfit: { ...INITIAL_OUTFIT } }),

  isMirrorMode: false,
  mirrorShopId: null,
  isClearMirrorView: false,
  mirrorViewYaw: 0,
  mirrorViewPitch: 0,
  mirrorCharYawOffset: 0,
  setMirrorMode: (active, shopId) =>
    set((state) => {
      if (active) {
        if (state.tryOnBasket.length === 0) {
          return {
            lastToast: 'Túi đồ Thử đang trống — hãy chọn "Thử đồ" ở kệ hàng trước khi soi gương!'
          };
        }
        const hasAnyEquipped = Boolean(
          state.equippedOutfit.top ||
            state.equippedOutfit.bottom ||
            state.equippedOutfit.shoes ||
            state.equippedOutfit.accessory
        );
        const restoredOutfit = hasAnyEquipped
          ? state.equippedOutfit
          : buildOutfitFromBasket(state.tryOnBasket);

        return {
          isMirrorMode: true,
          isClearMirrorView: true,
          equippedOutfit: restoredOutfit,
          isCharacterView: false,
          isShopDrawerOpen: false,
          inspectedProductItem: null,
          activeNpcDialog: null,
          lastToast: null,
          mirrorViewYaw: 0,
          mirrorViewPitch: 0,
          mirrorCharYawOffset: 0,
          cameraZoom: 0.96,
          mirrorShopId: shopId ?? state.currentShopId ?? state.mirrorShopId ?? 'clothing'
        };
      }
      return {
        isMirrorMode: false,
        isClearMirrorView: false,
        // Walking in the mall always uses the default outfit while keeping tryOnBasket intact
        equippedOutfit: { ...INITIAL_OUTFIT },
        isCharacterView: state.isCharacterView,
        isShopDrawerOpen: state.isShopDrawerOpen,
        inspectedProductItem: state.inspectedProductItem,
        activeNpcDialog: state.activeNpcDialog,
        lastToast: state.lastToast,
        mirrorViewYaw: 0,
        mirrorViewPitch: 0,
        mirrorCharYawOffset: 0,
        cameraZoom: state.cameraZoom,
        mirrorShopId: null
      };
    }),
  setClearMirrorView: (clear) =>
    set((state) => ({
      isClearMirrorView: clear,
      isShopDrawerOpen: clear ? false : state.isShopDrawerOpen,
      inspectedProductItem: clear ? null : state.inspectedProductItem,
      activeNpcDialog: clear ? null : state.activeNpcDialog,
      lastToast: clear ? null : state.lastToast,
      mirrorViewYaw: 0,
      mirrorViewPitch: 0,
      mirrorCharYawOffset: 0,
      cameraZoom: 0.96
    })),
  adjustMirrorViewCamera: (deltaYaw, deltaPitch) =>
    set((state) => ({
      mirrorViewYaw: state.mirrorViewYaw + deltaYaw,
      mirrorViewPitch: Math.max(-0.36, Math.min(0.48, state.mirrorViewPitch + deltaPitch))
    })),
  stepMirrorCameraElevation: (dir) =>
    set((state) => {
      const step = 0.16;
      const nextPitch = state.mirrorViewPitch + (dir === 'up' ? step : -step);
      return {
        mirrorViewPitch: Math.max(-0.36, Math.min(0.48, nextPitch))
      };
    }),
  rotateMirrorCharacterQuarter: (dir) =>
    set((state) => {
      const step = Math.PI / 2;
      const cur = state.mirrorCharYawOffset;
      const q = ((Math.round(cur / step) % 4) + 4) % 4;
      let delta = 0;
      if (dir === 'left') {
        delta = -step;
      } else if (dir === 'right') {
        delta = step;
      } else if (dir === 'up') {
        delta = q === 3 ? -step : step;
      } else {
        delta = q === 1 ? -step : step;
      }
      return { mirrorCharYawOffset: cur + delta };
    }),

  isAudioMuted: false,
  toggleAudioMuted: () =>
    set((state) => ({
      isAudioMuted: !state.isAudioMuted
    })),

  walletBalance: 50_000_000,
  purchasedItems: [],
  purchasedBagItems: [],

  checkoutItem: (item) => {
    const state = get();
    const chosenSize = state.selectedSizes[item.id] ?? item.defaultSize ?? 'M';
    const sizeLabel =
      item.slot === 'shoes'
        ? `Cỡ ${chosenSize}`
        : chosenSize === 'Freesize'
          ? 'Freesize'
          : `Size ${chosenSize}`;

    if (state.purchasedBagItems.some((p) => p.id === item.id)) {
      set({ lastToast: `Bạn đã mua "${item.name}" trong túi xách rồi.` });
      return { ok: false, reason: 'already_owned' };
    }
    if (state.walletBalance < item.price) {
      set({
        lastToast: 'Số dư ví không đủ để thanh toán món đồ này.',
        expressionCue: { expression: 'sad', until: performance.now() + 3000 }
      });
      return { ok: false, reason: 'insufficient_funds' };
    }
    const purchasedWithSize: CatalogItem = { ...item, chosenSize };
    const nextBag = [...state.purchasedBagItems, purchasedWithSize];
    const remainingCart = state.cartItems.filter((c) => c.id !== item.id);
    const totalBags = Math.ceil(nextBag.length / 2);
    set({
      walletBalance: state.walletBalance - item.price,
      purchasedItems: nextBag,
      purchasedBagItems: nextBag,
      cartItems: remainingCart,
      inspectedProductItem: purchasedWithSize,
      lastToast: `Mua thành công "${item.name}" (${sizeLabel})! Đã xếp vào ${totalBags} túi xách tay.`,
      expressionCue: { expression: 'smile', until: performance.now() + 3400 }
    });
    return { ok: true };
  },

  lastToast: null,
  setToast: (msg) => set({ lastToast: msg }),

  expressionCue: null,
  triggerExpression: (expression, durationMs = 2600) =>
    set({ expressionCue: { expression, until: performance.now() + durationMs } }),

  activeAngryNpcId: null,
  setActiveAngryNpcId: (npcId) =>
    set((state) => (state.activeAngryNpcId === npcId ? state : { activeAngryNpcId: npcId })),

  nearbyMassageChairId: null,
  seatedMassageChairId: null,
  massagePaymentOpen: false,
  massageActiveUntil: 0,
  massageDenomination: null,
  setNearbyMassageChairId: (chairId) =>
    set((state) => (state.nearbyMassageChairId === chairId ? state : { nearbyMassageChairId: chairId })),
  sitOnMassageChair: (chairId) =>
    set({
      seatedMassageChairId: chairId,
      massagePaymentOpen: false,
      isShopDrawerOpen: false,
      activeNpcDialog: null,
      moveInput: { x: 0, y: 0 },
      isMoving: false,
      lastToast: 'Bạn đã ngồi lên ghế mát xa. Bấm "Đút tiền" để chọn gói thư giãn!',
      expressionCue: { expression: 'smile', until: performance.now() + 2600 }
    }),
  standUpFromMassageChair: () =>
    set({
      seatedMassageChairId: null,
      massagePaymentOpen: false,
      massageActiveUntil: 0,
      massageDenomination: null,
      lastToast: 'Đã đứng dậy khỏi ghế mát xa.',
      expressionCue: { expression: 'smile', until: performance.now() + 2200 }
    }),
  setMassagePaymentOpen: (open) => set({ massagePaymentOpen: open }),
  insertMassageMoney: (amount) => {
    const state = get();
    if (!state.seatedMassageChairId) return false;
    if (state.walletBalance < amount) {
      set({
        lastToast: 'Số dư ví không đủ để đút tiền vào ghế mát xa.',
        massagePaymentOpen: false,
        expressionCue: { expression: 'sad', until: performance.now() + 2600 }
      });
      return false;
    }
    const durationSec = amount === 50_000 ? 35 : amount === 100_000 ? 70 : 140;
    const label = amount === 50_000 ? '50k' : amount === 100_000 ? '100k' : '200k';
    set({
      walletBalance: state.walletBalance - amount,
      massageDenomination: amount,
      massageActiveUntil: Date.now() + durationSec * 1000,
      massagePaymentOpen: false,
      lastToast: `Đã đút ${label} — Ghế mát xa đang ngả lưng & rung thư giãn (${durationSec}s)!`,
      expressionCue: { expression: 'calm', until: performance.now() + durationSec * 1000 }
    });
    return true;
  },

  hasCarKey: false,
  carKeyDropped: false,
  nearbyDroppedCarKey: false,
  setCarKeyDropped: (dropped) =>
    set((state) => (state.carKeyDropped === dropped ? state : { carKeyDropped: dropped })),
  setNearbyDroppedCarKey: (near) =>
    set((state) => (state.nearbyDroppedCarKey === near ? state : { nearbyDroppedCarKey: near })),
  pickupCarKey: () =>
    set({
      hasCarKey: true,
      carKeyDropped: false,
      nearbyDroppedCarKey: false,
      lastToast: 'Đã nhặt chìa khóa xe Hyundai Tucson! Tiến lại gần cửa ghế lái để bấm "Mở".',
      expressionCue: { expression: 'smile', until: performance.now() + 3000 }
    }),
  nearbyCarDoor: false,
  carBoardingState: 'outside',
  isCarEngineOn: false,
  isCarStopped: true,
  setNearbyCarDoor: (near) =>
    set((state) => (state.nearbyCarDoor === near ? state : { nearbyCarDoor: near })),
  startCarBoarding: () =>
    set((state) => {
      if (!state.hasCarKey) return state;
      return {
        carBoardingState: 'opening_door',
        nearbyCarDoor: false,
        nearbyNpc: null,
        activeNpcDialog: null,
        isShopDrawerOpen: false,
        activeShopGroupFilter: null,
        inspectedProductItem: null,
        isMirrorMode: false,
        isCharacterView: false,
        activeAngryNpcId: null,
        moveInput: { x: 0, y: 0 },
        isMoving: false,
        lastToast: 'Đang mở cửa xe Hyundai Tucson...',
        expressionCue: { expression: 'smile', until: performance.now() + 2600 }
      };
    }),
  setCarBoardingState: (carBoardingState) =>
    set((state) => (state.carBoardingState === carBoardingState ? state : { carBoardingState })),
  toggleCarEngine: () =>
    set((state) => {
      if (state.carBoardingState !== 'seated') return state;
      const nextOn = !state.isCarEngineOn;
      return {
        isCarEngineOn: nextOn,
        lastToast: nextOn
          ? 'Hyundai Tucson đã nổ máy! Dùng Vô lăng cùng Tiến / Lùi để lái xe.'
          : 'Đã tắt máy xe Hyundai Tucson. Bạn có thể bấm "Thoát" để bước ra.',
        expressionCue: { expression: 'smile', until: performance.now() + 2200 }
      };
    }),
  startCarExit: () =>
    set((state) => {
      if (state.carBoardingState !== 'seated' || state.isCarEngineOn || !state.isCarStopped) {
        return state;
      }
      return {
        carBoardingState: 'exiting',
        lastToast: 'Đang bước ra và đóng cửa xe Hyundai Tucson...'
      };
    }),
  setIsCarStopped: (stopped) =>
    set((state) => (state.isCarStopped === stopped ? state : { isCarStopped: stopped }))
}));

if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __aeonStore?: typeof useGameStore }).__aeonStore = useGameStore;
}
