import { create } from 'zustand';
import type { CatalogData, CatalogItem, HairStyle3D, OutfitSlot, ShopId } from '../types/catalog';
import type { NpcDataFile, NpcMetadata } from '../types/npc';
import type { CarBoardingState } from '../scene/carState';
import {
  getVinFastSpecByColor,
  initOwnedScooterTransform,
  liveScooterState,
  resolveScooterParkingCollision,
  VINFAST_PRICE_VND,
  type VinFastColorId
} from '../scene/vinfastState';
import { soundManager } from '../audio/soundManager';
import {
  liveWinMartCheckout,
  type WinMartBasketEntry,
  type WinMartCheckoutPhase,
  type WinMartProduct,
  type WinMartZoneId
} from '../scene/winmartState';
import type { ElevatorPhase } from '../scene/verticalTransportState';
import {
  BBQ_MENU_ITEMS,
  getBbqSeatById,
  liveBbqState
} from '../scene/bbqState';
import { fetchJsonWithLocalCache } from '../scene/staticModelLocalCache';
import {
  getRestroomSinkById,
  getRestroomStallById,
  liveRestroomState,
  type NearbyRestroomAction
} from '../scene/restroomState';
import { livePlayerTransform } from '../scene/characterRefinement';
import {
  getShopConfig,
  hasUnobstructedReach,
  isPlayerInsideShopAndNearShelf,
  liveNpcSuppressionState,
  resolveObstacleCollision,
  resolvePlayerCollision
} from '../scene/mallLayout';
import { resolvePlayerAgainstCar } from '../scene/carState';
import { FLOOR2_DECK_Y, FLOOR4_DECK_Y, isPointOnFloor2Walkable } from '../scene/verticalTransportState';
import {
  getSalonStationById,
  liveSalonState,
  type SalonCatalogOption,
  type SalonServicePhase
} from '../scene/salonState';
import {
  getSportTryOnItem,
  KICK_SCOOTER_PALETTES,
  liveSportGearState,
  liveSportGymState,
  PATIN_PALETTES,
  SPORT_GYM_BENCH_STATION,
  SPORT_MIRROR_STATION,
  SPORT_SHOP_CATALOG,
  SPORT_SPIN_BIKE_STATION,
  SPORT_TREADMILL_STATION,
  type ActiveSportGearMode,
  type KickScooterColorId,
  type PatinColorId,
  type SportGymActivity,
  type SportTryOnEquipped,
  type SportTryOnSlot
} from '../scene/sportGearState';
import { BAKERY_MENU_CATALOG, type BakeryCategoryId } from '../scene/bakeryShopData';
import { getBakerySeatById, resolveBakeryItemVisual } from '../scene/bakeryDiningState';
import {
  ATM_BAY_SPECS,
  collectCashFromAtmBay,
  dispenseCashOnAtmBay,
  findNearestFloorBill,
  getAtmBayState,
  kickAtmBayDamage,
  pickupRandomFloorBillsNear,
  resetDamagedAtms
} from '../scene/atmState';
import {
  isFightableNpcId,
  liveCombatBus,
  triggerPlayerCombatMove,
  triggerWorldItemPickup
} from '../scene/combatState';
import type { AuthSessionUser, UserCharacterRecord } from '../auth/authService';

export type AuthFlowScreen = 'login' | 'create_character' | 'manage_characters';

export interface ParkedScooterSpot {
  x: number;
  y: number;
  z: number;
  rotY: number;
  colorId: KickScooterColorId;
}

export interface ParkedPatinSpot {
  x: number;
  y: number;
  z: number;
  rotY: number;
  colorId: PatinColorId;
}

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

export type PlayableCharacterId = 'huong' | 'kjj';
export type PlayableOutfitPreset = 'default' | 'elegant' | 'street';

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

export interface CarriedCafeOrder {
  drinkName: string;
  drinkKind:
    | 'coffee'
    | 'phindi'
    | 'tea'
    | 'freeze'
    | 'smoothie'
    | 'juice'
    | 'milk_tea'
    | 'sunflower'
    | 'pastry'
    | 'banhmi';
  drinkColor: string;
  drinkLayerColor?: string;
  drinkHasCream?: boolean;
  hasSnack: boolean;
  snackKind?: 'sunflower' | 'pastry' | 'banhmi';
  snackName?: string;
  snackColor?: string;
}

export interface TablePlacedCafeOrder extends CarriedCafeOrder {
  tableId: string;
  seatId: string;
}

export interface CarriedBakeryOrder {
  itemId: string;
  name: string;
  category: BakeryCategoryId;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  isDrink: boolean;
}

export interface TablePlacedBakeryOrder extends CarriedBakeryOrder {
  tableId: string;
  seatId: string;
}

export type WinMartCarrierType = 'none' | 'cart' | 'basket';

export interface DroppedCarriedBagsInfo {
  x: number;
  z: number;
  winMartBag: boolean;
  retailBagCount: number;
  retailShopId: ShopId | null;
}

export interface ElevatorHudState {
  inside: boolean;
  nearFloor: 1 | 2 | 4 | null;
  currentFloor: 1 | 2 | 4;
  phase: ElevatorPhase;
  doorOpen: number;
}

export type MirrorAutoWalkTarget =
  | { kind: 'retail'; shopId: ShopId; x: number; z: number; yaw: number }
  | { kind: 'sport'; x: number; z: number; yaw: number };

export interface GameState {
  // Catalog & NPCs
  catalog: CatalogData | null;
  catalogLoading: boolean;
  catalogError: string | null;
  loadCatalog: () => Promise<void>;

  // Firebase / Local Mock Gmail Authentication & User Character Sub-Collection Session
  authUser: AuthSessionUser | null;
  authHydrated: boolean;
  authBusy: boolean;
  authScreen: AuthFlowScreen;
  isGuestTrialMode: boolean;
  userCharacters: UserCharacterRecord[];
  activeCharacterProfile: UserCharacterRecord | null;
  setAuthSessionState: (patch: {
    authUser?: AuthSessionUser | null;
    authHydrated?: boolean;
    authBusy?: boolean;
    authScreen?: AuthFlowScreen;
    isGuestTrialMode?: boolean;
    userCharacters?: UserCharacterRecord[];
    activeCharacterProfile?: UserCharacterRecord | null;
  }) => void;
  startGuestTrialMode: () => void;
  exitGuestTrialMode: () => void;
  enterGameWithCharacter: (character: UserCharacterRecord) => void;
  resetSessionForLogout: () => void;

  // Playable main character selection ("Hương" vs "Kjj") in the Royal Exhibition Hall
  selectedCharacterId: PlayableCharacterId;
  selectedOutfitPreset: PlayableOutfitPreset;
  hasConfirmedCharacterSelect: boolean;
  setSelectedCharacterId: (id: PlayableCharacterId) => void;
  setSelectedOutfitPreset: (preset: PlayableOutfitPreset) => void;
  confirmCharacterSelection: (id?: PlayableCharacterId) => void;
  reopenCharacterSelection: () => void;
  logoutToCharacterSelect: () => void;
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
  currentZoneName: string;
  isInsideShop: boolean;
  setLocationZone: (zoneName: string, insideShop: boolean) => void;
  nearbyMirrorShopId: ShopId | null;
  setNearbyMirrorShopId: (shopId: ShopId | null) => void;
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
  toggleTryOnItem: (item: CatalogItem) => void;
  clearOutfitSlot: (slot: OutfitSlot) => void;
  resetOutfit: () => void;

  // Mirror camera mode & HD clear direct mirror view ("Xem nét như thật") + auto-walk to mirror on "Thử đồ"
  isMirrorMode: boolean;
  mirrorShopId: ShopId | null;
  isClearMirrorView: boolean;
  mirrorViewYaw: number;
  mirrorViewPitch: number;
  mirrorCharYawOffset: number;
  mirrorAutoWalkTarget: MirrorAutoWalkTarget | null;
  cancelMirrorAutoWalk: () => void;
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
  carriedRetailShopId: ShopId | null;
  clearCarriedBagsForShopEntry: (target: ShopId | 'winmart') => void;
  clearExitedShopHeldItems: (opts: {
    clearRetail?: boolean;
    clearWinMart?: boolean;
    clearCafe?: boolean;
    clearBakery?: boolean;
  }) => void;
  checkoutItem: (item: CatalogItem) => CheckoutResult;

  // Short feedback toast & reactive facial expression cue
  lastToast: string | null;
  setToast: (msg: string | null) => void;
  expressionCue: { expression: FacialExpression; until: number } | null;
  triggerExpression: (expression: FacialExpression, durationMs?: number) => void;

  // Active angry NPC confronting the player (displays "Đấm", "Đá", "Tát", "Lên gối" combat buttons)
  activeAngryNpcId: string | null;
  setActiveAngryNpcId: (npcId: string | null) => void;
  // Peaceful nearby NPC who can be voluntarily fought via the "Đánh" toggle button
  nearbyFightableNpcId: string | null;
  setNearbyFightableNpcId: (npcId: string | null) => void;
  enterCombatWithNpc: (npcId: string) => void;
  exitCombatMode: () => void;

  // Nearby NPC admiring themselves in a shop mirror (displays "Tát" / "Xô đẩy" buttons)
  nearbyMirrorNpc: { id: string; shopId: ShopId; gender: 'male' | 'female' } | null;
  setNearbyMirrorNpc: (info: { id: string; shopId: ShopId; gender: 'male' | 'female' } | null) => void;

  // Anti-theft shoplifting alarm & shop staff bag-grabbing confrontation ("Trả" / "Cướp")
  shopliftAlarmShopId: ShopId | null;
  shopliftPhase: 'none' | 'chasing' | 'grabbed' | 'robbery_fight';
  shopliftStaffNpcId: string | null;
  shopliftCooldownUntil: Record<string, number>;
  triggerShopliftAlarm: (shopId: ShopId) => void;
  setShopliftGrabbed: (staffNpcId: string) => void;
  resolveShopliftReturn: () => void;
  resolveShopliftRobbery: () => void;
  clearShopliftAlarm: (withCooldown?: boolean) => void;
  winMartAlarmActive: boolean;
  setWinMartAlarmActive: (active: boolean) => void;

  // Interactive Atrium Massage Chair state ("Lôi ra" -> "Ngồi ghế mát xa" -> "Đút tiền")
  nearbyMassageChairId: string | null;
  nearbyOccupiedChairId: string | null;
  ejectedMassageChairIds: string[];
  seatedMassageChairId: string | null;
  massagePaymentOpen: boolean;
  massageActiveUntil: number;
  massageDenomination: 50_000 | 100_000 | 200_000 | null;
  setNearbyMassageChairId: (chairId: string | null) => void;
  setNearbyOccupiedChairId: (chairId: string | null) => void;
  yankNpcFromMassageChair: (chairId: string) => void;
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

  // Nearby female PG NPC (Hyundai Tucson or VinFast PG) eligible for "Tát" / "Xô đẩy"
  nearbyPgNpc: { id: string } | null;
  setNearbyPgNpc: (info: { id: string } | null) => void;

  // Interactive VinFast Electric Scooter Dealership & Riding State
  isVinFastModalOpen: boolean;
  vinFastSelectedColor: VinFastColorId;
  vinFastPurchasedColor: VinFastColorId | null;
  vinFastPlateNumber: string | null;
  hasVinFastKey: boolean;
  hasAllVinFastKeys: boolean;
  vinFastKeyBundleDropped: boolean;
  nearbyDroppedVinFastKeys: boolean;
  nearbyVinFastScooterColor: VinFastColorId | null;
  vinFastUnlocked: boolean;
  nearbyVinFastSalesman: boolean;
  nearbyOwnedScooter: boolean;
  isRidingScooter: boolean;
  openVinFastModal: () => void;
  closeVinFastModal: () => void;
  selectVinFastColor: (colorId: VinFastColorId) => void;
  payVinFastScooter: () => boolean;
  setVinFastPlateNumber: (plate: string) => void;
  claimVinFastKey: () => void;
  setVinFastKeyBundleDropped: (dropped: boolean) => void;
  setNearbyDroppedVinFastKeys: (near: boolean) => void;
  pickupVinFastKeyBundle: () => void;
  setNearbyVinFastScooterColor: (colorId: VinFastColorId | null) => void;
  unlockVinFastScooter: () => void;
  mountVinFastScooter: () => void;
  dismountVinFastScooter: () => void;
  setNearbyVinFastSalesman: (near: boolean) => void;
  setNearbyOwnedScooter: (near: boolean) => void;

  // Interactive Highlands Coffee carried order & table seating actions
  carriedCafeOrder: CarriedCafeOrder | null;
  tablePlacedCafeOrder: TablePlacedCafeOrder | null;
  nearbyPlacedCafeOrder: boolean;
  nearbyCafeSeatId: string | null;
  seatedCafeSeatId: string | null;
  isCafePhoneBrowsing: boolean;
  cafeDrinkAnimUntil: number;
  setNearbyCafeSeatId: (seatId: string | null) => void;
  setNearbyPlacedCafeOrder: (near: boolean) => void;
  sitAtCafeSeat: (seatId: string) => void;
  standUpFromCafeSeat: () => void;
  placeCafeOrderOnTable: () => void;
  pickupTableCafeOrder: () => void;
  toggleCafePhoneBrowsing: () => void;
  sipCafeDrink: () => void;

  // Interactive WinMart Shopping Cart & Rolling Pull-Basket + Zone Catalog + Animated Checkout
  nearbyWinMartCartBay: boolean;
  winMartCarrier: WinMartCarrierType;
  winMartFetchCarrier: 'cart' | 'basket' | null;
  setNearbyWinMartCartBay: (near: boolean) => void;
  setWinMartCarrier: (carrier: WinMartCarrierType) => void;
  startFetchingWinMartCarrier: (carrier: 'cart' | 'basket') => void;
  cancelFetchingWinMartCarrier: () => void;
  nearbyWinMartZoneId: WinMartZoneId | null;
  activeWinMartZoneModal: WinMartZoneId | null;
  winMartBasketItems: WinMartBasketEntry[];
  winMartCheckoutPhase: WinMartCheckoutPhase;
  winMartScannedItems: WinMartBasketEntry[];
  nearbyWinMartCheckout: 'none' | 'behind_npc' | 'front_ready';
  carryingWinMartBag: boolean;
  setNearbyWinMartZoneId: (zoneId: WinMartZoneId | null) => void;
  openWinMartZoneModal: (zoneId: WinMartZoneId) => void;
  closeWinMartZoneModal: () => void;
  addWinMartItem: (product: WinMartProduct, qty: number) => void;
  setWinMartItemQty: (productId: string, qty: number) => void;
  clearWinMartBasket: () => void;
  setNearbyWinMartCheckout: (status: 'none' | 'behind_npc' | 'front_ready') => void;
  startWinMartCheckout: () => void;
  pushWinMartScannedItem: (entry: WinMartBasketEntry) => void;
  setWinMartCheckoutPhase: (phase: WinMartCheckoutPhase) => void;
  payWinMartByCard: () => boolean;
  pickupWinMartBag: () => void;
  dropWinMartBag: () => void;

  // Auto-drop carried shopping bags onto floor before fighting + pickup when returning close
  droppedCarriedBags: DroppedCarriedBagsInfo | null;
  nearbyDroppedCarriedBags: boolean;
  dropCarriedBagsForCombat: (x: number, z: number) => void;
  pickupDroppedCarriedBags: () => void;
  setNearbyDroppedCarriedBags: (near: boolean) => void;

  // Interactive Fountain Benches around central water fountain
  nearbyFountainSeatId: string | null;
  seatedFountainSeatId: string | null;
  setNearbyFountainSeatId: (seatId: string | null) => void;
  sitAtFountainSeat: (seatId: string) => void;
  standUpFromFountainSeat: () => void;

  // Interactive Panoramic Glass Elevator HUD sync
  elevatorHudState: ElevatorHudState;
  setElevatorHudState: (info: ElevatorHudState) => void;

  // WinMart default empty-handed entry choice (basket vs bright silver cart)
  winMartEntryPromptOpen: boolean;
  winMartPromptDismissed: boolean;
  setWinMartEntryPromptOpen: (open: boolean) => void;
  dismissWinMartEntryPrompt: () => void;

  // Interactive Golden Gate BBQ Restaurant (sit, grill, eat, drink, order menu, steal food)
  nearbyBbqSeatId: string | null;
  nearbyOccupiedBbqTableId: string | null;
  seatedBbqSeatId: string | null;
  isBbqPhoneBrowsing: boolean;
  bbqMenuOpen: boolean;
  bbqTableVersion: number;
  setNearbyBbqSeatId: (seatId: string | null) => void;
  setNearbyOccupiedBbqTableId: (tableId: string | null) => void;
  sitAtBbqSeat: (seatId: string) => void;
  standUpFromBbqSeat: () => void;
  toggleBbqPhoneBrowsing: () => void;
  setBbqMenuOpen: (open: boolean) => void;
  triggerBbqGrill: () => void;
  triggerBbqEat: () => void;
  triggerBbqDrink: () => void;
  orderBbqDish: (itemId: string) => boolean;
  stealBbqFood: (tableId: string) => void;

  // Interactive Mall Restrooms (wash hands 3s, use open stall toilet + phone, kick closed stall door)
  nearbyRestroomAction: NearbyRestroomAction | null;
  restroomToiletStallId: string | null;
  restroomToiletSeated: boolean;
  restroomHandWashActive: boolean;
  restroomKickActive: boolean;
  setNearbyRestroomAction: (action: NearbyRestroomAction | null) => void;
  setRestroomToiletSeated: (seated: boolean) => void;
  clearRestroomActivity: () => void;
  startRestroomHandWash: (sinkId: string) => void;
  enterRestroomToilet: (stallId: string) => void;
  finishRestroomToilet: () => void;
  kickRestroomDoor: (stallId: string) => void;

  // Interactive Hair & Beauty Salon (Haircut, Dye, Shampoo Bed, Blow-Dry, Makeup, Manicure, Pedicure)
  nearbySalonStationId: string | null;
  nearbyOccupiedSalonStationId: string | null;
  chasedSalonStationIds: string[];
  seatedSalonStationId: string | null;
  salonServicePhase: SalonServicePhase;
  salonServiceStartedAt: number;
  salonCatalogOpen: boolean;
  salonCatalogTab: 'haircut' | 'dye' | 'makeup' | 'manicure' | 'pedicure';
  salonPreviewHairStyle: HairStyle3D | null;
  salonPreviewHairColor: string | null;
  salonAppliedHairStyle: HairStyle3D | null;
  salonAppliedHairColor: string | null;
  salonAppliedMakeupColor: string | null;
  salonAppliedManicureColor: string | null;
  salonAppliedPedicureColor: string | null;
  salonGuidedZone: 'shampoo' | 'blowdry' | 'dye' | null;
  salonHasWashedHair: boolean;
  setNearbySalonStationId: (stationId: string | null) => void;
  setNearbyOccupiedSalonStationId: (stationId: string | null) => void;
  chaseSalonStationNpc: (stationId: string) => void;
  sitAtSalonStation: (stationId: string) => void;
  setSalonCatalogOpen: (open: boolean, tab?: 'haircut' | 'dye' | 'makeup' | 'manicure' | 'pedicure') => void;
  setSalonPreviewHair: (style: HairStyle3D | null, color: string | null) => void;
  payAndStartSalonOption: (option: SalonCatalogOption) => boolean;
  completeSalonServicePhase: (nextPhase: SalonServicePhase) => void;
  transitionSalonToNextZone: (target: 'shampoo' | 'blowdry' | 'dye') => void;
  standUpFromSalonStation: () => void;

  // Interactive "Sport - Thể thao" Pavilion, High-Speed Mobility Gear, Mirror Try-On & Gym/Treadmill
  isSportShopModalOpen: boolean;
  nearbySportShop: boolean;
  nearbySportTreadmill: boolean;
  nearbySportGymBench: boolean;
  nearbySportSpinBike: boolean;
  nearbySportMirror: boolean;
  isSportMirrorMode: boolean;
  sportTryOnEquipped: SportTryOnEquipped;
  activeSportGymActivity: SportGymActivity;
  isSportGymPlaying: boolean;
  treadmillSpeedKmh: number;
  spinBikeSpeedKmh: number;
  ownedSportItems: string[];
  ownedPatinColors: PatinColorId[];
  ownedKickScooterColors: KickScooterColorId[];
  activeSportGear: ActiveSportGearMode;
  selectedPatinColor: PatinColorId;
  selectedKickScooterColor: KickScooterColorId;
  parkedScooter: ParkedScooterSpot | null;
  parkedPatin: ParkedPatinSpot | null;
  nearbyParkedScooter: boolean;
  nearbyParkedPatin: boolean;
  nearbyBakeryShop: boolean;
  isBakeryMenuOpen: boolean;
  sportShopInitialTab: 'all' | 'patin' | 'scooter' | 'machines' | 'apparel' | 'sneakers' | 'accessories';
  bakeryMenuInitialTab: 'all' | 'gelato' | 'bread' | 'cake_drink';
  purchasedBakeryItems: string[];
  openSportShopModal: (category?: 'all' | 'patin' | 'scooter' | 'machines' | 'apparel' | 'sneakers' | 'accessories') => void;
  closeSportShopModal: () => void;
  setNearbySportShop: (near: boolean) => void;
  setNearbySportTreadmill: (near: boolean) => void;
  setNearbySportGymBench: (near: boolean) => void;
  setNearbySportSpinBike: (near: boolean) => void;
  setNearbySportMirror: (near: boolean) => void;
  setNearbyParkedScooter: (near: boolean) => void;
  setNearbyParkedPatin: (near: boolean) => void;
  setNearbyBakeryShop: (near: boolean) => void;
  openBakeryMenu: (category?: 'all' | 'gelato' | 'bread' | 'cake_drink') => void;
  closeBakeryMenu: () => void;
  buyBakeryItem: (itemId: string) => boolean;
  // Interactive Shop Kem & Bánh mỳ carried order & table dining
  carriedBakeryOrder: CarriedBakeryOrder | null;
  tablePlacedBakeryOrder: TablePlacedBakeryOrder | null;
  nearbyPlacedBakeryOrder: boolean;
  nearbyBakerySeatId: string | null;
  seatedBakerySeatId: string | null;
  isBakeryPhoneBrowsing: boolean;
  bakeryEatAnimUntil: number;
  setNearbyBakerySeatId: (seatId: string | null) => void;
  setNearbyPlacedBakeryOrder: (near: boolean) => void;
  sitAtBakerySeat: (seatId: string) => void;
  standUpFromBakerySeat: () => void;
  placeBakeryOrderOnTable: () => void;
  pickupTableBakeryOrder: () => void;
  toggleBakeryPhoneBrowsing: () => void;
  eatBakeryOrder: () => void;
  enterSportMirrorMode: () => void;
  exitSportMirrorMode: () => void;
  equipSportTryOn: (itemId: string) => void;
  tryOnSportProductWalk: (tryOnId: string) => void;
  clearSportTryOnSlot: (slot: SportTryOnSlot) => void;
  clearAllSportTryOn: () => void;
  buySportTryOnItem: (itemId: string) => boolean;
  startTreadmill: () => void;
  stopTreadmill: () => void;
  setTreadmillSpeedKmh: (kmh: number) => void;
  startSpinBike: () => void;
  stopSpinBike: () => void;
  setSpinBikeSpeedKmh: (kmh: number) => void;
  enterSportGymBench: (mode: 'bench_sit' | 'bench_press' | 'cable_pull' | 'squat_rack') => void;
  setSportGymExercise: (mode: 'bench_sit' | 'bench_press' | 'cable_pull' | 'squat_rack') => void;
  toggleSportGymPlay: () => void;
  exitSportGymActivity: () => void;
  buySportProduct: (productId: string) => boolean;
  equipSportGear: (mode: 'patin' | 'kick_scooter', color?: PatinColorId | KickScooterColorId) => void;
  dismountSportGear: () => void;

  // Interactive ATM Cash Corner (Card Withdraw, Kick-to-Break, 500k VND Cash Pickup) & 4 Hall Security Guards
  nearbyAtmBayIndex: number | null;
  nearbyAtmDamageLevel: number;
  nearbyAtmDispensedVnd: number;
  nearbyAtmFloorCashId: string | null;
  atmModalOpen: boolean;
  atmModalBayIndex: number | null;
  atmAlarmActive: boolean;
  atmAlarmOriginX: number;
  atmAlarmOriginZ: number;
  securityGuardPhase: 'idle' | 'chasing' | 'confronting' | 'fighting';
  activeSecurityGuardId: string | null;
  securityFineVnd: number;
  addWalletBalance: (deltaVnd: number, toast?: string) => void;
  setAtmProximity: (
    bayIndex: number | null,
    damageLevel: number,
    dispensedVnd: number,
    floorCashId: string | null
  ) => void;
  openAtmModal: (bayIndex?: number) => void;
  closeAtmModal: () => void;
  confirmAtmWithdraw: (amountMillions: number) => boolean;
  collectAtmDispensedCash: (bayIndex?: number) => void;
  kickNearbyAtm: (bayIndex?: number) => void;
  pickupAtmFloorCash: () => void;
  setSecurityGuardPhase: (
    phase: 'idle' | 'chasing' | 'confronting' | 'fighting',
    guardId?: string | null,
    fineVnd?: number
  ) => void;
  paySecurityFine: () => void;
  fightSecurityGuard: () => void;
  clearAtmAlarm: (toast?: string) => void;

  // GAME CENTER: Token Bar (5.000đ / 1 Xèng), Royal-Blue Round Arcade Stools & 3D Arcade Machines
  arcadeTokens: number;
  nearbyTokenBar: boolean;
  tokenBarModalOpen: boolean;
  nearbyArcadeSeatId: string | null;
  seatedArcadeSeatId: string | null;
  nearbyFishSeatId: string | null;
  seatedFishSeatId: string | null;
  fishInsertedCoins: number;
  isFishShooterOpen: boolean;
  nearbyGunCabinetId: string | null;
  activeGunCabinetId: string | null;
  nearbyClawZoneId: string | null;
  activeClawZoneId: string | null;
  nearbyBilliardsTable: boolean;
  isBilliardsOpen: boolean;
  activeBilliardsNpcIndex: number;
  wonPlushies: Array<{ uid: string; name: string; emoji: string; color: string }>;
  setGameCenterProximity: (
    nearBar: boolean,
    arcadeSeatId: string | null,
    gunCabinetId?: string | null,
    clawZoneId?: string | null
  ) => void;
  openTokenBarModal: () => void;
  closeTokenBarModal: () => void;
  buyArcadeTokens: (qty: number) => boolean;
  sitAtArcadeSeat: (seatId: string) => void;
  standUpFromArcadeSeat: () => void;
  insertTokenAndPlaySeatedMachine: () => boolean;
  sitAtFishArcadeSeat: (seatId: string) => void;
  standUpFromFishArcadeSeat: () => void;
  insertTokenToFishMachine: (qty?: number) => boolean;
  openFishShooterGame: () => void;
  closeFishShooterGame: (remainingCoins?: number) => void;
  openGunArcadeGame: (cabinetId: string) => void;
  closeGunArcadeGame: () => void;
  openClawMachineGame: (zoneId: string) => void;
  closeClawMachineGame: () => void;
  setNearbyBilliardsTable: (near: boolean) => void;
  openBilliardsGame: () => void;
  closeBilliardsGame: () => void;
  collectWonPlushie: (plushie: { name: string; emoji: string; color: string }) => void;
  spendArcadeToken: (qty?: number) => boolean;
  awardArcadeTokens: (qty: number, reason?: string) => void;
}

const ALL_OUTFIT_SLOTS: OutfitSlot[] = [
  'top',
  'bottom',
  'shoes',
  'hat',
  'glasses',
  'bag',
  'accessory',
  'hair',
  'skincare',
  'nails'
];

const INITIAL_OUTFIT: Record<OutfitSlot, CatalogItem | null> = {
  top: null,
  bottom: null,
  shoes: null,
  hat: null,
  glasses: null,
  bag: null,
  accessory: null,
  hair: null,
  skincare: null,
  nails: null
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

function isPlayerStrictlyOnFoot(state: GameState): boolean {
  return (
    state.carBoardingState === 'outside' &&
    !state.isRidingScooter &&
    state.activeSportGear === 'none'
  );
}

export const useGameStore = create<GameState>((set, get) => ({
  catalog: null,
  catalogLoading: false,
  catalogError: null,

  authUser: null,
  authHydrated: false,
  authBusy: true,
  authScreen: 'login',
  isGuestTrialMode: true,
  userCharacters: [],
  activeCharacterProfile: null,
  setAuthSessionState: (patch) =>
    set((state) => ({
      authUser: patch.authUser !== undefined ? patch.authUser : state.authUser,
      authHydrated: patch.authHydrated !== undefined ? patch.authHydrated : state.authHydrated,
      authBusy: patch.authBusy !== undefined ? patch.authBusy : state.authBusy,
      authScreen: patch.authScreen !== undefined ? patch.authScreen : state.authScreen,
      isGuestTrialMode:
        patch.isGuestTrialMode !== undefined ? patch.isGuestTrialMode : state.isGuestTrialMode,
      userCharacters:
        patch.userCharacters !== undefined ? patch.userCharacters : state.userCharacters,
      activeCharacterProfile:
        patch.activeCharacterProfile !== undefined
          ? patch.activeCharacterProfile
          : state.activeCharacterProfile
    })),
  startGuestTrialMode: () =>
    set({
      isGuestTrialMode: true,
      hasConfirmedCharacterSelect: false,
      activeCharacterProfile: null,
      selectedCharacterId: 'kjj',
      selectedOutfitPreset: 'default'
    }),
  exitGuestTrialMode: () =>
    set({
      isGuestTrialMode: false,
      hasConfirmedCharacterSelect: false,
      activeCharacterProfile: null
    }),
  enterGameWithCharacter: (character) =>
    set((state) => {
      const defaultHair = '#241c1a';
      const customHair =
        character.colors?.hairColor &&
        character.colors.hairColor.toLowerCase() !== defaultHair
          ? character.colors.hairColor
          : state.salonAppliedHairColor;
      return {
        activeCharacterProfile: character,
        selectedCharacterId: 'kjj',
        selectedOutfitPreset: 'default',
        salonAppliedHairColor: customHair,
        hasConfirmedCharacterSelect: true
      };
    }),
  resetSessionForLogout: () => {
    soundManager.setShopAlarmSirenActive(false);
    set({
      authUser: null,
      authHydrated: true,
      authBusy: false,
      authScreen: 'login',
      isGuestTrialMode: true,
      userCharacters: [],
      activeCharacterProfile: null,
      hasConfirmedCharacterSelect: false,
      selectedCharacterId: 'kjj',
      selectedOutfitPreset: 'default',
      isShopDrawerOpen: false,
      isMirrorMode: false,
      isSportMirrorMode: false,
      isCharacterView: false,
      activeNpcDialog: null,
      isVinFastModalOpen: false,
      isSportShopModalOpen: false,
      isBakeryMenuOpen: false,
      activeWinMartZoneModal: null,
      bbqMenuOpen: false,
      salonCatalogOpen: false,
      carBoardingState: 'outside',
      isRidingScooter: false,
      activeSportGear: 'none',
      seatedCafeSeatId: null,
      seatedBbqSeatId: null,
      seatedFountainSeatId: null,
      seatedSalonStationId: null,
      restroomToiletStallId: null,
      restroomToiletSeated: false,
      moveInput: { x: 0, y: 0 },
      atmAlarmActive: false,
      securityGuardPhase: 'idle',
      activeSecurityGuardId: null,
      lastToast: null
    });
  },

  selectedCharacterId: 'kjj',
  selectedOutfitPreset: 'default',
  hasConfirmedCharacterSelect: false,
  setSelectedCharacterId: (id) =>
    set({
      selectedCharacterId: id,
      selectedOutfitPreset: 'default'
    }),
  setSelectedOutfitPreset: () => set({ selectedOutfitPreset: 'default' }),
  confirmCharacterSelection: (id) =>
    set((state) => ({
      selectedCharacterId: id ?? state.selectedCharacterId,
      selectedOutfitPreset: 'default',
      hasConfirmedCharacterSelect: true
    })),
  reopenCharacterSelection: () =>
    set((state) => {
      if (
        state.carBoardingState !== 'outside' ||
        state.isRidingScooter ||
        state.activeSportGear !== 'none'
      ) {
        return { lastToast: 'Hãy xuống xe trước khi mở menu thao tác khác hoặc đổi nhân vật!' };
      }
      return {
        hasConfirmedCharacterSelect: false,
        authScreen:
          state.authUser && state.userCharacters.length === 0
            ? 'create_character'
            : state.authUser
              ? 'manage_characters'
              : 'login',
        isShopDrawerOpen: false,
        isMirrorMode: false
      };
    }),
  logoutToCharacterSelect: () =>
    set({
      hasConfirmedCharacterSelect: false,
      isShopDrawerOpen: false,
      isMirrorMode: false,
      isRidingScooter: false,
      activeSportGear: 'none',
      carBoardingState: 'outside',
      seatedArcadeSeatId: null,
      seatedFishSeatId: null
    }),

  loadCatalog: async () => {
    if (get().catalog || get().catalogLoading) return;
    set({ catalogLoading: true, catalogError: null });
    try {
      const data = await fetchJsonWithLocalCache<CatalogData>('/data/catalog.json');
      if (!data) {
        throw new Error('Không thể tải catalog.json');
      }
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
      const data = await fetchJsonWithLocalCache<NpcDataFile>('/data/npcs.json');
      if (data && Array.isArray(data.npcs)) {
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
      if (!isPlayerStrictlyOnFoot(state)) {
        return {
          lastToast: 'Hãy xuống xe hoặc tháo giầy trượt Patin trước khi đi thử đồ soi gương!'
        };
      }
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
      const shopCfg = getShopConfig(nextShop);
      const distToMirror = Math.hypot(
        livePlayerTransform.x - shopCfg.mirrorStandPosition[0],
        livePlayerTransform.z - shopCfg.mirrorStandPosition[2]
      );
      const alreadyAtMirror = state.isMirrorMode || distToMirror <= 0.36;

      if (alreadyAtMirror) {
        return {
          equippedOutfit: nextOutfit,
          tryOnBasket: nextBasket,
          shopEntryOutfit: shouldSnapshotEntry ? { ...state.equippedOutfit } : state.shopEntryOutfit,
          inspectedProductItem: null,
          currentShopId: nextShop,
          selectedItemId: firstMatched ? firstMatched.id : state.selectedItemId,
          activeNpcDialog: null,
          isShopDrawerOpen: false,
          mirrorAutoWalkTarget: null,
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
      }

      return {
        equippedOutfit: nextOutfit,
        tryOnBasket: nextBasket,
        shopEntryOutfit: shouldSnapshotEntry ? { ...state.equippedOutfit } : state.shopEntryOutfit,
        inspectedProductItem: null,
        currentShopId: nextShop,
        selectedItemId: firstMatched ? firstMatched.id : state.selectedItemId,
        activeNpcDialog: null,
        isShopDrawerOpen: false,
        winMartFetchCarrier: null,
        moveInput: { x: 0, y: 0 },
        mirrorAutoWalkTarget: {
          kind: 'retail',
          shopId: nextShop,
          x: shopCfg.mirrorStandPosition[0],
          z: shopCfg.mirrorStandPosition[2],
          yaw: shopCfg.mirrorStandFacingY
        },
        isCharacterView: false,
        lastToast: 'Đang đi bộ ra gương thử set đồ...',
        expressionCue: { expression: 'smile', until: performance.now() + 3600 }
      };
    }),

  playerPosition: [0.0, 0, -36.8],
  playerRotationY: Math.PI,
  isMoving: false,
  moveInput: { x: 0, y: 0 },

  setPlayerTransform: (pos, rotY, isMoving) =>
    set((state) => {
      if (
        state.isMoving === isMoving &&
        Math.abs(state.playerPosition[0] - pos[0]) < 0.025 &&
        Math.abs(state.playerPosition[1] - pos[1]) < 0.025 &&
        Math.abs(state.playerPosition[2] - pos[2]) < 0.025 &&
        Math.abs(state.playerRotationY - rotY) < 0.02
      ) {
        return state;
      }
      return {
        playerPosition: pos,
        playerRotationY: rotY,
        isMoving
      };
    }),

  setMoveInput: (x, y) => set({ moveInput: { x, y } }),

  cameraYaw: 0,
  cameraPitch: 0.26,
  cameraZoom: 1.0,
  adjustCamera: (deltaYaw, deltaPitch) =>
    set((state) => ({
      cameraYaw: state.cameraYaw + deltaYaw,
      cameraPitch: Math.max(-0.04, Math.min(0.72, state.cameraPitch + deltaPitch))
    })),
  setCameraZoom: (zoom) =>
    set((state) => {
      // Allow zooming right inside the Tucson cabin when seated, or close-up shoulder shot (0.36) on foot!
      const minZ = state.carBoardingState === 'seated' ? 0.12 : state.isMirrorMode ? 0.50 : 0.36;
      const maxZ = state.isMirrorMode ? 1.08 : 1.85;
      return {
        cameraZoom: Math.max(minZ, Math.min(maxZ, zoom))
      };
    }),
  adjustCameraZoom: (delta) =>
    set((state) => {
      const minZ = state.carBoardingState === 'seated' ? 0.12 : state.isMirrorMode ? 0.50 : 0.36;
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

  currentZoneName: 'Đại lộ Trung tâm Tầng 1',
  isInsideShop: false,
  setLocationZone: (zoneName, insideShop) =>
    set((state) => {
      if (state.currentZoneName === zoneName && state.isInsideShop === insideShop) {
        return state;
      }
      return {
        currentZoneName: zoneName,
        isInsideShop: insideShop
      };
    }),
  nearbyMirrorShopId: null,
  setNearbyMirrorShopId: (shopId) =>
    set((state) => (state.nearbyMirrorShopId === shopId ? state : { nearbyMirrorShopId: shopId })),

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
      if (
        open &&
        (state.carBoardingState !== 'outside' ||
          state.isRidingScooter ||
          state.activeSportGear !== 'none')
      ) {
        return { lastToast: 'Hãy xuống xe trước khi mở menu thao tác khác!' };
      }
      return {
        isShopDrawerOpen: open,
        activeNpcDialog: open ? null : state.activeNpcDialog,
        activeShopGroupFilter: open ? state.activeShopGroupFilter : null
      };
    }),

  activeShopGroupFilter: null,
  openShopCatalog: (shopId, groupFilter = null) =>
    set((state) => {
      if (
        state.carBoardingState !== 'outside' ||
        state.isRidingScooter ||
        state.activeSportGear !== 'none'
      ) {
        return { lastToast: 'Hãy xuống xe trước khi mở menu thao tác khác!' };
      }
      if (
        !state.isShopDrawerOpen &&
        !state.isMirrorMode &&
        !isPlayerInsideShopAndNearShelf(shopId, livePlayerTransform.x, livePlayerTransform.z)
      ) {
        return state;
      }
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
      if (!isPlayerStrictlyOnFoot(state)) {
        return {
          lastToast: 'Hãy xuống xe hoặc tháo giầy trượt Patin trước khi thử đồ soi gương!'
        };
      }
      const chosenSize = state.selectedSizes[item.id] ?? item.defaultSize ?? 'M';
      const itemWithSize: CatalogItem = { ...item, chosenSize };
      const nextBasket = [...state.tryOnBasket];
      const existingIdx = nextBasket.findIndex((b) => b.id === item.id);
      if (existingIdx >= 0) nextBasket[existingIdx] = itemWithSize;
      else nextBasket.push(itemWithSize);

      const nextOutfit = applyItemToOutfit(state.equippedOutfit, itemWithSize);
      const tryPool: FacialExpression[] = ['smile', 'thinking', 'shy', 'surprised'];
      const picked = tryPool[Math.floor(Math.random() * tryPool.length)];

      const targetShopId: ShopId =
        item.shopId === 'accessories'
          ? state.currentShopId && state.currentShopId !== 'accessories'
            ? state.currentShopId
            : 'clothing'
          : item.shopId;
      const shopCfg = getShopConfig(targetShopId);

      if (state.isMirrorMode || shopCfg.mirrorStandPosition[0] >= 500) {
        return {
          tryOnBasket: nextBasket,
          selectedItemId: item.id,
          equippedOutfit: nextOutfit,
          lastToast: `Đang thử "${item.name}" trước gương!`,
          expressionCue: { expression: picked, until: performance.now() + 3000 }
        };
      }

      const distToMirror = Math.hypot(
        livePlayerTransform.x - shopCfg.mirrorStandPosition[0],
        livePlayerTransform.z - shopCfg.mirrorStandPosition[2]
      );
      if (distToMirror <= 0.36) {
        return {
          tryOnBasket: nextBasket,
          selectedItemId: item.id,
          equippedOutfit: nextOutfit,
          isMirrorMode: true,
          isClearMirrorView: true,
          isCharacterView: false,
          isShopDrawerOpen: false,
          inspectedProductItem: null,
          activeNpcDialog: null,
          mirrorAutoWalkTarget: null,
          mirrorViewYaw: 0,
          mirrorViewPitch: 0,
          mirrorCharYawOffset: 0,
          cameraZoom: 0.96,
          mirrorShopId: targetShopId,
          lastToast: null,
          expressionCue: { expression: picked, until: performance.now() + 3000 }
        };
      }

      return {
        tryOnBasket: nextBasket,
        selectedItemId: item.id,
        equippedOutfit: nextOutfit,
        isShopDrawerOpen: false,
        inspectedProductItem: null,
        activeNpcDialog: null,
        winMartFetchCarrier: null,
        moveInput: { x: 0, y: 0 },
        mirrorAutoWalkTarget: {
          kind: 'retail',
          shopId: targetShopId,
          x: shopCfg.mirrorStandPosition[0],
          z: shopCfg.mirrorStandPosition[2],
          yaw: shopCfg.mirrorStandFacingY
        },
        lastToast: `Đã chọn "${item.name}" — đang đi bộ ra khu vực Soi gương...`,
        expressionCue: { expression: picked, until: performance.now() + 3000 }
      };
    }),
  removeFromTryOnBasket: (itemId) =>
    set((state) => {
      const nextBasket = state.tryOnBasket.filter((b) => b.id !== itemId);
      const nextOutfit = { ...state.equippedOutfit };
      ALL_OUTFIT_SLOTS.forEach((slot) => {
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
      ALL_OUTFIT_SLOTS.forEach((slot) => {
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
      set({ lastToast: 'Giỏ hàng đang trống — hãy chọn món và bấm "Cho vào giỏ" trước nhé.' });
      return { ok: false, reason: 'empty_cart' };
    }
    const cafeCartItems = state.cartItems.filter((c) => c.shopId === 'accessories');
    const retailCartItems = state.cartItems.filter(
      (c) => c.shopId !== 'accessories' && !state.purchasedBagItems.some((p) => p.id === c.id)
    );
    const itemsToBuy = [...cafeCartItems, ...retailCartItems];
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

    const nextPurchased = [...state.purchasedBagItems, ...retailCartItems];
    const boughtIds = new Set(retailCartItems.map((i) => i.id));
    const remainingTryOn = state.tryOnBasket.filter((b) => !boughtIds.has(b.id));
    const totalBags = Math.ceil(nextPurchased.length / 2);

    let nextCarriedCafeOrder = state.carriedCafeOrder;
    if (cafeCartItems.length > 0) {
      const isSnackCategory = (cat?: string) =>
        cat === 'sunflower' || cat === 'pastry' || cat === 'banhmi';
      const drinkItem =
        cafeCartItems.find((i) => !isSnackCategory(i.cafeCategory)) ?? cafeCartItems[0];
      const snackItem = cafeCartItems.find((i) => isSnackCategory(i.cafeCategory));
      nextCarriedCafeOrder = {
        drinkName: drinkItem.name,
        drinkKind: drinkItem.cafeCategory ?? 'coffee',
        drinkColor: drinkItem.colorHex || '#7a4724',
        drinkLayerColor: drinkItem.drinkLayerColor,
        drinkHasCream: drinkItem.drinkHasCream,
        hasSnack: Boolean(snackItem),
        snackKind:
          snackItem?.cafeCategory === 'sunflower' ||
          snackItem?.cafeCategory === 'pastry' ||
          snackItem?.cafeCategory === 'banhmi'
            ? snackItem.cafeCategory
            : undefined,
        snackName: snackItem?.name,
        snackColor: snackItem?.colorHex
      };
    }

    const isCafeOnly = cafeCartItems.length > 0 && retailCartItems.length === 0;
    const boughtShopId = retailCartItems[0]?.shopId ?? state.carriedRetailShopId;
    set({
      walletBalance: state.walletBalance - totalPrice,
      purchasedItems: nextPurchased,
      purchasedBagItems: nextPurchased,
      carriedRetailShopId: isCafeOnly ? state.carriedRetailShopId : boughtShopId,
      carryingWinMartBag: isCafeOnly ? state.carryingWinMartBag : false,
      cartItems: [],
      tryOnBasket: remainingTryOn,
      isMirrorMode: remainingTryOn.length === 0 ? false : state.isMirrorMode,
      isShopDrawerOpen: isCafeOnly ? false : state.isShopDrawerOpen,
      carriedCafeOrder: nextCarriedCafeOrder,
      winMartCarrier: cafeCartItems.length > 0 ? 'none' : state.winMartCarrier,
      lastToast: isCafeOnly
        ? `Đã thanh toán ${cafeCartItems.length} món Highlands! Bạn đang cầm đồ trên tay — lại gần bàn bấm "Ngồi" nhé.`
        : `Thanh toán thành công ${itemsToBuy.length} món! Đã đựng trong ${totalBags} túi xách tay (2 món/túi).`,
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
      if (!isPlayerStrictlyOnFoot(state)) {
        return {
          lastToast: 'Hãy xuống xe hoặc tháo giầy trượt Patin trước khi thử đồ soi gương!'
        };
      }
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

      const targetShopId: ShopId =
        item.shopId === 'accessories'
          ? state.currentShopId && state.currentShopId !== 'accessories'
            ? state.currentShopId
            : 'clothing'
          : item.shopId;
      const shopCfg = getShopConfig(targetShopId);
      if (state.isMirrorMode || shopCfg.mirrorStandPosition[0] >= 500) {
        return {
          selectedItemId: item.id,
          tryOnBasket: nextBasket,
          equippedOutfit: nextOutfit,
          lastToast: `Đang thử "${item.name}" (${sizeLabel}) trước gương.`,
          expressionCue: { expression: picked, until: performance.now() + 3200 }
        };
      }

      const distToMirror = Math.hypot(
        livePlayerTransform.x - shopCfg.mirrorStandPosition[0],
        livePlayerTransform.z - shopCfg.mirrorStandPosition[2]
      );
      if (distToMirror <= 0.36) {
        return {
          selectedItemId: item.id,
          tryOnBasket: nextBasket,
          equippedOutfit: nextOutfit,
          isMirrorMode: true,
          isClearMirrorView: true,
          isCharacterView: false,
          isShopDrawerOpen: false,
          inspectedProductItem: null,
          activeNpcDialog: null,
          mirrorAutoWalkTarget: null,
          mirrorViewYaw: 0,
          mirrorViewPitch: 0,
          mirrorCharYawOffset: 0,
          cameraZoom: 0.96,
          mirrorShopId: targetShopId,
          lastToast: null,
          expressionCue: { expression: picked, until: performance.now() + 3200 }
        };
      }

      return {
        selectedItemId: item.id,
        tryOnBasket: nextBasket,
        equippedOutfit: nextOutfit,
        isShopDrawerOpen: false,
        inspectedProductItem: null,
        activeNpcDialog: null,
        winMartFetchCarrier: null,
        moveInput: { x: 0, y: 0 },
        mirrorAutoWalkTarget: {
          kind: 'retail',
          shopId: targetShopId,
          x: shopCfg.mirrorStandPosition[0],
          z: shopCfg.mirrorStandPosition[2],
          yaw: shopCfg.mirrorStandFacingY
        },
        lastToast: `Đã chọn "${item.name}" (${sizeLabel}) — đang đi bộ ra khu vực Soi gương...`,
        expressionCue: { expression: picked, until: performance.now() + 3200 }
      };
    }),

  toggleTryOnItem: (item) =>
    set((state) => {
      const isAlreadyEquipped = item.isFullSet
        ? state.equippedOutfit.top?.id === item.id || state.equippedOutfit.bottom?.id === item.id
        : state.equippedOutfit[item.slot]?.id === item.id;

      if (isAlreadyEquipped) {
        const nextOutfit = { ...state.equippedOutfit };
        if (item.isFullSet) {
          if (nextOutfit.top?.id === item.id) nextOutfit.top = null;
          if (nextOutfit.bottom?.id === item.id) nextOutfit.bottom = null;
        } else {
          nextOutfit[item.slot] = null;
        }
        return {
          equippedOutfit: nextOutfit,
          tryOnBasket: state.tryOnBasket.filter((b) => b.id !== item.id)
        };
      }

      const chosenSize = state.selectedSizes[item.id] ?? item.defaultSize ?? 'M';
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
        expressionCue: { expression: 'smile', until: performance.now() + 2600 }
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
  mirrorAutoWalkTarget: null,
  cancelMirrorAutoWalk: () =>
    set((state) => (state.mirrorAutoWalkTarget === null ? state : { mirrorAutoWalkTarget: null })),
  setMirrorMode: (active, shopId) =>
    set((state) => {
      if (active) {
        if (!isPlayerStrictlyOnFoot(state)) {
          return {
            mirrorAutoWalkTarget: null,
            lastToast: 'Hãy xuống xe hoặc tháo giầy trượt Patin trước khi soi gương!'
          };
        }
        const hasAnyEquipped = ALL_OUTFIT_SLOTS.some((slot) => Boolean(state.equippedOutfit[slot]));
        const restoredOutfit = hasAnyEquipped
          ? state.equippedOutfit
          : state.tryOnBasket.length > 0
            ? buildOutfitFromBasket(state.tryOnBasket)
            : { ...INITIAL_OUTFIT };

        return {
          isMirrorMode: true,
          isClearMirrorView: true,
          mirrorAutoWalkTarget: null,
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
        mirrorAutoWalkTarget: null,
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
  carriedRetailShopId: null,
  clearCarriedBagsForShopEntry: (target) =>
    set((state) => ({
      carryingWinMartBag: false,
      carriedRetailShopId: null,
      carriedBakeryOrder: null,
      winMartCarrier: target === 'winmart' ? state.winMartCarrier : 'none',
      winMartPromptDismissed: target === 'winmart' ? false : state.winMartPromptDismissed
    })),

  clearExitedShopHeldItems: ({ clearRetail, clearWinMart, clearCafe, clearBakery }) =>
    set((state) => {
      const nextRetail = clearRetail ? null : state.carriedRetailShopId;
      const nextWinMartBag = clearWinMart ? false : state.carryingWinMartBag;
      const nextWinMartCarrier = clearWinMart ? 'none' : state.winMartCarrier;
      const nextCafeOrder = clearCafe ? null : state.carriedCafeOrder;
      const nextBakeryOrder = clearBakery ? null : state.carriedBakeryOrder;
      if (
        nextRetail === state.carriedRetailShopId &&
        nextWinMartBag === state.carryingWinMartBag &&
        nextWinMartCarrier === state.winMartCarrier &&
        nextCafeOrder === state.carriedCafeOrder &&
        nextBakeryOrder === state.carriedBakeryOrder
      ) {
        return state;
      }
      return {
        carriedRetailShopId: nextRetail,
        carryingWinMartBag: nextWinMartBag,
        winMartCarrier: nextWinMartCarrier,
        carriedCafeOrder: nextCafeOrder,
        carriedBakeryOrder: nextBakeryOrder
      };
    }),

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
      carriedRetailShopId: item.shopId,
      carryingWinMartBag: false,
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
    set((state) => ({
      hasCarKey: true,
      carKeyDropped: false,
      nearbyDroppedCarKey: false,
      activeAngryNpcId:
        state.activeAngryNpcId === 'tucson_suit_salesman' ? null : state.activeAngryNpcId,
      nearbyFightableNpcId:
        state.nearbyFightableNpcId === 'tucson_suit_salesman' ? null : state.nearbyFightableNpcId,
      lastToast: 'Đã nhặt chìa khóa xe Hyundai Tucson! Tiến lại gần cửa ghế lái để bấm "Mở".',
      expressionCue: { expression: 'smile', until: performance.now() + 3000 }
    })),
  nearbyCarDoor: false,
  carBoardingState: 'outside',
  isCarEngineOn: false,
  isCarStopped: true,
  setNearbyCarDoor: (near) =>
    set((state) => (state.nearbyCarDoor === near ? state : { nearbyCarDoor: near })),
  startCarBoarding: () =>
    set((state) => {
      if (!state.hasCarKey) return state;
      liveSportGearState.activeGear = 'none';
      liveSportGearState.speed = 0;
      liveSportGearState.forwardActive = false;
      liveSportGearState.reverseActive = false;
      return {
        carBoardingState: 'opening_door',
        activeSportGear: 'none',
        isSportShopModalOpen: false,
        nearbyCarDoor: false,
        nearbyNpc: null,
        activeNpcDialog: null,
        isShopDrawerOpen: false,
        activeShopGroupFilter: null,
        inspectedProductItem: null,
        isMirrorMode: false,
        isCharacterView: false,
        activeAngryNpcId: null,
        winMartCarrier: 'none',
        seatedCafeSeatId: null,
        nearbyCafeSeatId: null,
        seatedBakerySeatId: null,
        nearbyBakerySeatId: null,
        seatedBbqSeatId: null,
        nearbyBbqSeatId: null,
        nearbyOccupiedBbqTableId: null,
        bbqMenuOpen: false,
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
    set((state) => (state.isCarStopped === stopped ? state : { isCarStopped: stopped })),

  isVinFastModalOpen: false,
  vinFastSelectedColor: 'yellow',
  vinFastPurchasedColor: null,
  vinFastPlateNumber: null,
  hasVinFastKey: false,
  vinFastUnlocked: false,
  nearbyVinFastSalesman: false,
  nearbyOwnedScooter: false,
  isRidingScooter: false,

  openVinFastModal: () =>
    set((state) => {
      if (
        state.carBoardingState !== 'outside' ||
        state.isRidingScooter ||
        state.activeSportGear !== 'none'
      ) {
        return { lastToast: 'Hãy xuống xe trước khi mở menu thao tác khác!' };
      }
      return {
        isVinFastModalOpen: true,
        isShopDrawerOpen: false,
        activeNpcDialog: null,
        inspectedProductItem: null,
        moveInput: { x: 0, y: 0 },
        isMoving: false
      };
    }),

  closeVinFastModal: () => set({ isVinFastModalOpen: false }),

  selectVinFastColor: (colorId) =>
    set((state) => {
      if (state.vinFastPurchasedColor) return state;
      return { vinFastSelectedColor: colorId };
    }),

  payVinFastScooter: () => {
    const state = get();
    if (state.vinFastPurchasedColor) return true;
    if (state.walletBalance < VINFAST_PRICE_VND) {
      set({
        lastToast: 'Số dư ví không đủ 20.000.000₫ để thanh toán xe máy điện VinFast.',
        expressionCue: { expression: 'sad', until: performance.now() + 2800 }
      });
      return false;
    }
    const chosen = state.vinFastSelectedColor;
    const spec = getVinFastSpecByColor(chosen);
    initOwnedScooterTransform(chosen);
    set({
      walletBalance: state.walletBalance - VINFAST_PRICE_VND,
      vinFastPurchasedColor: chosen,
      lastToast: `Đã thanh toán 20.000.000₫ cho xe ${spec?.modelName ?? 'VinFast'}! Hãy bấm "Chọn biển số".`,
      expressionCue: { expression: 'smile', until: performance.now() + 3000 }
    });
    return true;
  },

  setVinFastPlateNumber: (plate) =>
    set({
      vinFastPlateNumber: plate,
      lastToast: `Chúc mừng! Biển số xe của bạn là ${plate}. Bấm "Nhận chìa khóa" để nhận xe.`
    }),

  claimVinFastKey: () =>
    set((state) => {
      if (!state.vinFastPurchasedColor || !state.vinFastPlateNumber) return state;
      const spec = getVinFastSpecByColor(state.vinFastPurchasedColor);
      return {
        hasVinFastKey: true,
        isVinFastModalOpen: false,
        nearbyVinFastSalesman: false,
        nearbyFightableNpcId:
          state.nearbyFightableNpcId === 'vinfast_sales_lady' ? null : state.nearbyFightableNpcId,
        activeAngryNpcId:
          state.activeAngryNpcId === 'vinfast_sales_lady' ? null : state.activeAngryNpcId,
        lastToast: `Đã nhận chìa khóa xe ${spec?.nameVi ?? 'VinFast'} (${state.vinFastPlateNumber})! Hãy lại gần xe đúng màu và bấm "Mở khóa".`,
        expressionCue: { expression: 'smile', until: performance.now() + 3600 }
      };
    }),

  nearbyPgNpc: null,
  setNearbyPgNpc: (info) =>
    set((state) => (state.nearbyPgNpc?.id === info?.id ? state : { nearbyPgNpc: info })),

  hasAllVinFastKeys: false,
  vinFastKeyBundleDropped: false,
  nearbyDroppedVinFastKeys: false,
  nearbyVinFastScooterColor: null,

  setVinFastKeyBundleDropped: (dropped) =>
    set((state) => (state.vinFastKeyBundleDropped === dropped ? state : { vinFastKeyBundleDropped: dropped })),

  setNearbyDroppedVinFastKeys: (near) =>
    set((state) => (state.nearbyDroppedVinFastKeys === near ? state : { nearbyDroppedVinFastKeys: near })),

  pickupVinFastKeyBundle: () =>
    set((state) => {
      if (!state.vinFastKeyBundleDropped || state.hasAllVinFastKeys) return state;
      liveScooterState.keyBundleCollected = true;
      soundManager.playScooterUnlockBeep();
      return {
        hasAllVinFastKeys: true,
        hasVinFastKey: true,
        nearbyDroppedVinFastKeys: false,
        nearbyVinFastSalesman: false,
        nearbyFightableNpcId:
          state.nearbyFightableNpcId === 'vinfast_sales_lady' ? null : state.nearbyFightableNpcId,
        activeAngryNpcId:
          state.activeAngryNpcId === 'vinfast_sales_lady' ? null : state.activeAngryNpcId,
        lastToast: 'Đã nhặt chùm chìa khóa xe máy VinFast! Bạn có thể tiến lại mở khóa và lái BẤT KỲ xe nào.',
        expressionCue: { expression: 'smile', until: performance.now() + 3400 }
      };
    }),

  setNearbyVinFastScooterColor: (colorId) =>
    set((state) => {
      if (state.nearbyVinFastScooterColor === colorId) return state;
      if (colorId && state.hasAllVinFastKeys && state.vinFastPurchasedColor !== colorId && !state.isRidingScooter) {
        return {
          nearbyVinFastScooterColor: colorId,
          vinFastUnlocked: Boolean(liveScooterState.parkedScooters[colorId]?.unlocked)
        };
      }
      return { nearbyVinFastScooterColor: colorId };
    }),

  unlockVinFastScooter: () =>
    set((state) => {
      const targetColor =
        state.hasAllVinFastKeys && state.nearbyVinFastScooterColor
          ? state.nearbyVinFastScooterColor
          : state.vinFastPurchasedColor;
      if ((!state.hasVinFastKey && !state.hasAllVinFastKeys) || !targetColor) return state;
      if (liveScooterState.activeColorId !== targetColor) {
        initOwnedScooterTransform(targetColor);
      }
      if (liveScooterState.parkedScooters[targetColor]) {
        liveScooterState.parkedScooters[targetColor]!.unlocked = true;
      }
      liveScooterState.unlockFlashUntilMs = performance.now() + 2600;
      liveScooterState.headlightOn = true;
      soundManager.playScooterUnlockBeep();
      const spec = getVinFastSpecByColor(targetColor);
      return {
        vinFastPurchasedColor: targetColor,
        vinFastUnlocked: true,
        lastToast: `Xe ${spec?.nameVi ?? 'VinFast'} đã nháy đèn mở khóa! Bấm "Lên xe" để vi vu trong siêu thị.`,
        expressionCue: { expression: 'smile', until: performance.now() + 2800 }
      };
    }),

  mountVinFastScooter: () =>
    set((state) => {
      const targetColor =
        state.hasAllVinFastKeys && state.nearbyVinFastScooterColor
          ? state.nearbyVinFastScooterColor
          : state.vinFastPurchasedColor;
      const parkedUnlocked = targetColor ? Boolean(liveScooterState.parkedScooters[targetColor]?.unlocked) : false;
      if (!targetColor || (!state.vinFastUnlocked && !parkedUnlocked)) return state;
      if (liveScooterState.activeColorId !== targetColor) {
        initOwnedScooterTransform(targetColor);
      }
      if (liveScooterState.parkedScooters[targetColor]) {
        liveScooterState.parkedScooters[targetColor]!.unlocked = true;
      }
      liveScooterState.isRiding = true;
      liveScooterState.headlightOn = true;
      liveScooterState.speed = 0;
      liveScooterState.throttleActive = false;
      liveScooterState.brakeActive = false;
      liveScooterState.hornActive = false;
      liveSportGearState.activeGear = 'none';
      liveSportGearState.speed = 0;
      liveSportGearState.forwardActive = false;
      liveSportGearState.reverseActive = false;
      return {
        vinFastPurchasedColor: targetColor,
        vinFastUnlocked: true,
        isRidingScooter: true,
        activeSportGear: 'none',
        isSportShopModalOpen: false,
        nearbyOwnedScooter: false,
        nearbyVinFastSalesman: false,
        isShopDrawerOpen: false,
        activeNpcDialog: null,
        activeAngryNpcId: null,
        winMartCarrier: 'none',
        seatedCafeSeatId: null,
        nearbyCafeSeatId: null,
        seatedBakerySeatId: null,
        nearbyBakerySeatId: null,
        seatedBbqSeatId: null,
        nearbyBbqSeatId: null,
        nearbyOccupiedBbqTableId: null,
        bbqMenuOpen: false,
        moveInput: { x: 0, y: 0 },
        isMoving: false,
        lastToast: 'Đã lên xe máy VinFast! Dùng Vô lăng cùng nút Tiến / Lùi để lái xe.',
        expressionCue: { expression: 'smile', until: performance.now() + 2600 }
      };
    }),

  dismountVinFastScooter: () =>
    set((state) => {
      if (!state.isRidingScooter) return state;
      liveScooterState.isRiding = false;
      liveScooterState.speed = 0;
      liveScooterState.throttleActive = false;
      liveScooterState.brakeActive = false;
      liveScooterState.hornActive = false;
      liveScooterState.steerInput = 0;
      // Push parked VinFast scooter cleanly out of ANY chair, table, shelf, planter, bench, car, or wall!
      const [safeX, safeZ] = resolveScooterParkingCollision(
        liveScooterState.x,
        liveScooterState.z,
        liveScooterState.yaw,
        state.vinFastPurchasedColor ?? liveScooterState.activeColorId
      );
      liveScooterState.x = safeX;
      liveScooterState.z = safeZ;
      const colorKey = state.vinFastPurchasedColor ?? liveScooterState.activeColorId;
      if (colorKey) {
        liveScooterState.parkedScooters[colorKey] = {
          x: safeX,
          y: liveScooterState.y,
          z: safeZ,
          yaw: liveScooterState.yaw,
          unlocked: true
        };
      }
      soundManager.setScooterHornActive(false);
      soundManager.updateScooterMotorSound(false, 0);
      return {
        isRidingScooter: false,
        vinFastUnlocked: true,
        lastToast: 'Đã xuống xe máy điện VinFast (chìa khóa vẫn cắm sẵn ở xe).'
      };
    }),

  setNearbyVinFastSalesman: (near) =>
    set((state) => (state.nearbyVinFastSalesman === near ? state : { nearbyVinFastSalesman: near })),

  setNearbyOwnedScooter: (near) =>
    set((state) => (state.nearbyOwnedScooter === near ? state : { nearbyOwnedScooter: near })),

  nearbyFightableNpcId: null,
  setNearbyFightableNpcId: (npcId) =>
    set((state) => {
      const allowedId = isFightableNpcId(npcId) ? npcId : null;
      return state.nearbyFightableNpcId === allowedId ? state : { nearbyFightableNpcId: allowedId };
    }),
  enterCombatWithNpc: (npcId) =>
    set((state) => {
      if (
        state.carBoardingState !== 'outside' ||
        state.isRidingScooter ||
        state.activeSportGear !== 'none'
      ) {
        return { lastToast: 'Hãy xuống xe trước khi đánh nhau!' };
      }
      const carryingRetail = state.carriedRetailShopId !== null;
      const retailCount = carryingRetail
        ? Math.max(
            1,
            Math.ceil(
              state.purchasedItems.filter((p) => p.shopId === state.carriedRetailShopId).length / 2
            )
          )
        : 0;
      const hasAnyBags =
        !state.droppedCarriedBags && (state.carryingWinMartBag || carryingRetail);
      const dropped: DroppedCarriedBagsInfo | null = hasAnyBags
        ? {
            x: livePlayerTransform.x + Math.sin(livePlayerTransform.rotY + 0.55) * 0.48,
            z: livePlayerTransform.z + Math.cos(livePlayerTransform.rotY + 0.55) * 0.48,
            winMartBag: state.carryingWinMartBag,
            retailBagCount: state.carryingWinMartBag ? 0 : retailCount,
            retailShopId: state.carryingWinMartBag ? null : state.carriedRetailShopId
          }
        : state.droppedCarriedBags;
      return {
        activeAngryNpcId: npcId,
        isShopDrawerOpen: false,
        activeNpcDialog: null,
        isVinFastModalOpen: false,
        inspectedProductItem: null,
        winMartEntryPromptOpen: false,
        droppedCarriedBags: dropped,
        carryingWinMartBag: hasAnyBags ? false : state.carryingWinMartBag,
        carriedRetailShopId: hasAnyBags ? null : state.carriedRetailShopId,
        lastToast: hasAnyBags
          ? 'Đã đặt túi đồ xuống sàn để rảnh tay đánh nhau! Đánh xong nhớ quay lại nhặt túi nhé.'
          : state.lastToast
      };
    }),
  exitCombatMode: () =>
    set((state) =>
      state.activeAngryNpcId === null ? state : { activeAngryNpcId: null }
    ),

  nearbyMirrorNpc: null,
  setNearbyMirrorNpc: (info) =>
    set((state) => {
      if (
        state.nearbyMirrorNpc?.id === info?.id &&
        state.nearbyMirrorNpc?.shopId === info?.shopId &&
        state.nearbyMirrorNpc?.gender === info?.gender
      ) {
        return state;
      }
      return { nearbyMirrorNpc: info };
    }),

  nearbyOccupiedChairId: null,
  ejectedMassageChairIds: [],
  setNearbyOccupiedChairId: (chairId) =>
    set((state) => (state.nearbyOccupiedChairId === chairId ? state : { nearbyOccupiedChairId: chairId })),
  yankNpcFromMassageChair: (chairId) =>
    set((state) => {
      if (state.ejectedMassageChairIds.includes(chairId)) return state;
      return {
        ejectedMassageChairIds: [...state.ejectedMassageChairIds, chairId],
        nearbyOccupiedChairId: null,
        nearbyMassageChairId: chairId,
        lastToast: 'Bạn đã túm áo lôi khách ra khỏi ghế mát xa! Bấm "Ngồi ghế mát xa" để ngồi ngay.',
        expressionCue: { expression: 'serious', until: performance.now() + 2400 }
      };
    }),

  // ── INTERACTIVE HAIR & BEAUTY SALON STATE & ACTIONS ──
  nearbySalonStationId: null,
  nearbyOccupiedSalonStationId: null,
  chasedSalonStationIds: [],
  seatedSalonStationId: null,
  salonServicePhase: 'idle',
  salonServiceStartedAt: 0,
  salonCatalogOpen: false,
  salonCatalogTab: 'haircut',
  salonPreviewHairStyle: null,
  salonPreviewHairColor: null,
  salonAppliedHairStyle: null,
  salonAppliedHairColor: null,
  salonAppliedMakeupColor: null,
  salonAppliedManicureColor: null,
  salonAppliedPedicureColor: null,
  salonGuidedZone: null,
  salonHasWashedHair: false,
  setNearbySalonStationId: (stationId) =>
    set((state) => (state.nearbySalonStationId === stationId ? state : { nearbySalonStationId: stationId })),
  setNearbyOccupiedSalonStationId: (stationId) =>
    set((state) =>
      state.nearbyOccupiedSalonStationId === stationId ? state : { nearbyOccupiedSalonStationId: stationId }
    ),
  chaseSalonStationNpc: (stationId) =>
    set((state) => {
      const station = getSalonStationById(stationId);
      if (!station || state.chasedSalonStationIds.includes(stationId)) return state;
      const nowMs = performance.now();
      liveSalonState.chasedAtMs[stationId] = nowMs;
      liveSalonState.activeChaseAttack = {
        stationId,
        startedAtMs: nowMs,
        targetX: station.worldX,
        targetZ: station.worldZ
      };
      soundManager.playSlapHit();
      return {
        chasedSalonStationIds: [...state.chasedSalonStationIds, stationId],
        nearbyOccupiedSalonStationId: null,
        nearbySalonStationId: stationId,
        lastToast:
          station.pose === 'lying'
            ? `BỐP!! Đã đánh đuổi khách khỏi ${station.label}! Giường đã trống, bấm Nằm ngay!`
            : `BỐP!! Đã đánh đuổi khách khỏi ${station.label}! Ghế đã trống, bấm Ngồi ngay!`
      };
    }),
  sitAtSalonStation: (stationId) =>
    set((state) => {
      const station = getSalonStationById(stationId);
      if (!station) return state;
      const nowWall = Date.now();
      const nowPerf = performance.now();
      liveSalonState.activeStationId = stationId;
      liveSalonState.shampooFoamLevel = 0;
      liveSalonState.facialOilGlow = 0;
      liveSalonState.blowDryWindLevel = 0;

      if (station.kind === 'shampoo') {
        liveSalonState.activePhase = 'shampoo_active';
        liveSalonState.serviceStartedAtMs = nowPerf;
        liveSalonState.capeVisible = false;
        soundManager.playWaterSpray(1.5);
        return {
          seatedSalonStationId: stationId,
          nearbySalonStationId: null,
          nearbyOccupiedSalonStationId: null,
          salonServicePhase: 'shampoo_active',
          salonServiceStartedAt: nowWall,
          salonCatalogOpen: false,
          salonGuidedZone: null,
          isShopDrawerOpen: false,
          activeNpcDialog: null,
          lastToast: 'KTV Lan Chi đang gội đầu, mát xa dầu dưỡng mặt và xả nước (20 giây)...'
        };
      }

      if (station.kind === 'blowdry') {
        liveSalonState.activePhase = 'blowdry_active';
        liveSalonState.serviceStartedAtMs = nowPerf;
        liveSalonState.capeVisible = false;
        soundManager.playHairDryerWhoosh(1.8);
        return {
          seatedSalonStationId: stationId,
          nearbySalonStationId: null,
          nearbyOccupiedSalonStationId: null,
          salonServicePhase: 'blowdry_active',
          salonServiceStartedAt: nowWall,
          salonCatalogOpen: false,
          salonGuidedZone: null,
          isShopDrawerOpen: false,
          activeNpcDialog: null,
          lastToast: 'KTV Ngọc Mai đang xì tóc, sấy khô và lấy khăn lau tóc cho bạn...'
        };
      }

      const initialTab: 'haircut' | 'dye' | 'makeup' | 'manicure' | 'pedicure' =
        station.kind === 'dye'
          ? 'dye'
          : station.kind === 'makeup'
            ? 'makeup'
            : station.kind === 'manicure'
              ? 'manicure'
              : station.kind === 'pedicure'
                ? 'pedicure'
                : 'haircut';
      liveSalonState.activePhase = 'browsing';
      liveSalonState.capeVisible = false;
      const toastMsg =
        initialTab === 'haircut'
          ? 'Thợ Tay Kéo Vàng: "Mời quý khách xem Catalog thử kiểu tóc trực tiếp trên gương nhé!"'
          : initialTab === 'dye'
            ? 'Thợ Tay Kéo Vàng: "Mời quý khách chọn tông màu nhuộm ưng ý từ bảng màu nhé!"'
            : initialTab === 'makeup'
              ? 'Chuyên viên trang điểm: "Mời quý khách chọn phong cách trang điểm từ Menu!"'
              : initialTab === 'manicure'
                ? 'KTV Nail Bảo Trâm: "Mời quý khách chọn mẫu sơn gel móng tay yêu thích!"'
                : 'KTV Móng Chân: "Mời quý khách ngồi ghế cao thư giãn và chọn gói làm móng chân!"';
      return {
        seatedSalonStationId: stationId,
        nearbySalonStationId: null,
        nearbyOccupiedSalonStationId: null,
        salonServicePhase: 'browsing',
        salonServiceStartedAt: 0,
        salonCatalogOpen: true,
        salonCatalogTab: initialTab,
        salonGuidedZone: null,
        isShopDrawerOpen: false,
        activeNpcDialog: null,
        lastToast: toastMsg
      };
    }),
  setSalonCatalogOpen: (open, tab) =>
    set((state) => ({
      salonCatalogOpen: open,
      salonCatalogTab: tab ?? state.salonCatalogTab,
      salonPreviewHairStyle: open ? state.salonPreviewHairStyle : null,
      salonPreviewHairColor: open ? state.salonPreviewHairColor : null
    })),
  setSalonPreviewHair: (style, color) =>
    set({
      salonPreviewHairStyle: style,
      salonPreviewHairColor: color
    }),
  payAndStartSalonOption: (option) => {
    const state = get();
    if (!state.seatedSalonStationId) return false;
    if (state.walletBalance < option.priceVnd) {
      soundManager.playBarcodeBeep();
      set({
        lastToast: `Số dư không đủ (${option.priceVnd.toLocaleString('vi-VN')}đ)! Hãy ra cây ATM rút thêm tiền.`
      });
      return false;
    }

    const nowWall = Date.now();
    const nowPerf = performance.now();
    soundManager.playPosCardSwipe();
    liveSalonState.serviceStartedAtMs = nowPerf;
    liveSalonState.shampooFoamLevel = 0;
    liveSalonState.facialOilGlow = 0;
    liveSalonState.blowDryWindLevel = 0;

    if (option.stationGroup === 'haircut') {
      liveSalonState.activePhase = 'haircut_active';
      liveSalonState.capeVisible = true;
      soundManager.playScissorSnip();
      set({
        walletBalance: state.walletBalance - option.priceVnd,
        salonCatalogOpen: false,
        salonServicePhase: 'haircut_active',
        salonServiceStartedAt: nowWall,
        salonPreviewHairStyle: null,
        salonPreviewHairColor: null,
        salonAppliedHairStyle: option.hairStyle3D ?? 'long_wave',
        salonHasWashedHair: false,
        lastToast: `Đã thanh toán ${option.priceVnd.toLocaleString('vi-VN')}đ! Thợ Tay Kéo Vàng đang trùm khăn lam thẫm & cắt kiểu "${option.name}" (10 giây)...`
      });
      return true;
    }

    if (option.stationGroup === 'dye') {
      liveSalonState.activePhase = 'dye_active';
      liveSalonState.capeVisible = true;
      set({
        walletBalance: state.walletBalance - option.priceVnd,
        salonCatalogOpen: false,
        salonServicePhase: 'dye_active',
        salonServiceStartedAt: nowWall,
        salonPreviewHairStyle: null,
        salonPreviewHairColor: null,
        salonAppliedHairColor: option.colorHex,
        lastToast: `Đã thanh toán ${option.priceVnd.toLocaleString('vi-VN')}đ! Thợ đang phủ màu nhuộm "${option.name}" cho bạn...`
      });
      return true;
    }

    if (option.stationGroup === 'makeup') {
      liveSalonState.activePhase = 'makeup_active';
      liveSalonState.capeVisible = false;
      set({
        walletBalance: state.walletBalance - option.priceVnd,
        salonCatalogOpen: false,
        salonServicePhase: 'makeup_active',
        salonServiceStartedAt: nowWall,
        salonAppliedMakeupColor: option.colorHex,
        lastToast: `Đã thanh toán ${option.priceVnd.toLocaleString('vi-VN')}đ! Chuyên viên đang trang điểm "${option.name}"...`
      });
      return true;
    }

    if (option.stationGroup === 'manicure') {
      liveSalonState.activePhase = 'manicure_active';
      liveSalonState.capeVisible = false;
      set({
        walletBalance: state.walletBalance - option.priceVnd,
        salonCatalogOpen: false,
        salonServicePhase: 'manicure_active',
        salonServiceStartedAt: nowWall,
        salonAppliedManicureColor: option.colorHex,
        lastToast: `Đã thanh toán ${option.priceVnd.toLocaleString('vi-VN')}đ! KTV Bảo Trâm đang chăm sóc & sơn "${option.name}"...`
      });
      return true;
    }

    // Pedicure
    liveSalonState.activePhase = 'pedicure_active';
    liveSalonState.capeVisible = false;
    set({
      walletBalance: state.walletBalance - option.priceVnd,
      salonCatalogOpen: false,
      salonServicePhase: 'pedicure_active',
      salonServiceStartedAt: nowWall,
      salonAppliedPedicureColor: option.colorHex,
      lastToast: `Đã thanh toán ${option.priceVnd.toLocaleString('vi-VN')}đ! KTV đang ngồi dưới sàn làm móng chân "${option.name}"...`
    });
    return true;
  },
  completeSalonServicePhase: (nextPhase) =>
    set((state) => {
      if (state.salonServicePhase === nextPhase) return state;
      liveSalonState.activePhase = nextPhase;
      liveSalonState.shampooFoamLevel = 0;
      liveSalonState.facialOilGlow = 0;
      liveSalonState.blowDryWindLevel = 0;
      soundManager.playSalonCompleteChime();

      const msgMap: Partial<Record<SalonServicePhase, string>> = {
        haircut_done: 'Cắt tóc hoàn tất! Bạn có thể bấm "Gội đầu" hoặc chọn "Nhuộm tóc" trước khi ra gội đầu nhé!',
        dye_done: state.salonHasWashedHair
          ? 'Nhuộm tóc lên màu cực đẹp! Bấm "Sấy tóc" để ra ghế sấy tạo kiểu hoàn hảo!'
          : 'Nhuộm tóc lên màu cực đẹp! Bạn có thể bấm "Gội đầu" xả thuốc hoặc "Sấy tóc" ngay!',
        shampoo_done: 'Gội đầu dưỡng sinh & mát xa mặt hoàn tất! Hãy bấm "Sấy tóc" hoặc chọn "Nhuộm tóc"!',
        blowdry_done: 'Sấy tóc & lau khăn khô bồng bềnh hoàn tất! Tóc mới siêu đẹp luôn!',
        makeup_done: 'Trang điểm hoàn tất! Gương mặt bạn rạng rỡ chuẩn sao rồi!',
        manicure_done: 'Làm móng tay hoàn tất! Bộ nail mới lung linh quá!',
        pedicure_done: 'Làm móng chân spa hoàn tất! Đôi chân thơm mịn và sang chảnh!'
      };
      return {
        salonServicePhase: nextPhase,
        salonHasWashedHair: nextPhase === 'shampoo_done' ? true : state.salonHasWashedHair,
        lastToast: msgMap[nextPhase] ?? state.lastToast
      };
    }),
  transitionSalonToNextZone: (target) =>
    set((state) => {
      const currentStation = getSalonStationById(state.seatedSalonStationId);
      // If already seated at a haircut/dye chair and player picks "Nhuộm tóc", open Dye Catalog right here!
      if (target === 'dye' && currentStation && (currentStation.kind === 'haircut' || currentStation.kind === 'dye')) {
        liveSalonState.activePhase = 'browsing';
        return {
          salonCatalogOpen: true,
          salonCatalogTab: 'dye',
          salonServicePhase: 'browsing',
          salonGuidedZone: null,
          lastToast: 'Thợ Tay Kéo Vàng: "Mời quý khách chọn màu nhuộm từ bảng màu ngay tại ghế nhé!"'
        };
      }

      // Otherwise stand up and guide the player to the requested zone (shampoo / blowdry / dye)
      liveSalonState.activeStationId = null;
      liveSalonState.activePhase = 'idle';
      liveSalonState.capeVisible = false;
      liveSalonState.shampooFoamLevel = 0;
      liveSalonState.facialOilGlow = 0;
      liveSalonState.blowDryWindLevel = 0;

      const guideMsg =
        target === 'shampoo'
          ? 'Hãy đi vào Khu Giường Gội Đầu (SHAMPOO ROOM): đứng gần giường trống bấm "Nằm", giường có khách bấm "Đánh" để cướp giường!'
          : target === 'blowdry'
            ? 'Hãy đi ra Khu Ghế Sấy Tóc: đứng gần ghế trống bấm "Ngồi", ghế có khách bấm "Đánh" để cướp ghế!'
            : 'Hãy đi ra Khu Ghế Nhuộm Tóc ở đảo gương giữa: ghế trống bấm "Ngồi", ghế có khách bấm "Đánh"!';
      return {
        seatedSalonStationId: null,
        salonServicePhase: 'idle',
        salonServiceStartedAt: 0,
        salonCatalogOpen: false,
        salonPreviewHairStyle: null,
        salonPreviewHairColor: null,
        salonGuidedZone: target,
        lastToast: guideMsg
      };
    }),
  standUpFromSalonStation: () =>
    set(() => {
      liveSalonState.activeStationId = null;
      liveSalonState.activePhase = 'idle';
      liveSalonState.capeVisible = false;
      liveSalonState.shampooFoamLevel = 0;
      liveSalonState.facialOilGlow = 0;
      liveSalonState.blowDryWindLevel = 0;
      return {
        seatedSalonStationId: null,
        salonServicePhase: 'idle',
        salonServiceStartedAt: 0,
        salonCatalogOpen: false,
        salonPreviewHairStyle: null,
        salonPreviewHairColor: null
      };
    }),

  shopliftAlarmShopId: null,
  shopliftPhase: 'none',
  shopliftStaffNpcId: null,
  shopliftCooldownUntil: {},

  triggerShopliftAlarm: (shopId) =>
    set((state) => {
      if (state.shopliftPhase !== 'none') return state;
      const now = performance.now();
      if ((state.shopliftCooldownUntil[shopId] ?? 0) > now) return state;
      soundManager.setShopAlarmSirenActive(true);
      return {
        shopliftAlarmShopId: shopId,
        shopliftPhase: 'chasing',
        shopliftStaffNpcId: null,
        isShopDrawerOpen: false,
        activeNpcDialog: null,
        inspectedProductItem: null,
        lastToast: '🚨 Còi báo động Shop vang lên! Nhân viên bán hàng đang chạy tới giữ túi đồ của bạn!',
        expressionCue: { expression: 'surprised', until: now + 3200 }
      };
    }),

  setShopliftGrabbed: (staffNpcId) =>
    set((state) => {
      if (state.shopliftPhase !== 'chasing') return state;
      soundManager.playShopStaffStopShout();
      return {
        shopliftPhase: 'grabbed',
        shopliftStaffNpcId: staffNpcId,
        moveInput: { x: 0, y: 0 },
        isMoving: false,
        isShopDrawerOpen: false,
        activeNpcDialog: null,
        lastToast: 'Nhân viên đã túm lấy túi đồ của bạn! Chọn "Trả" để trả đồ hoặc "Cướp" để đánh và chạy thoát!'
      };
    }),

  resolveShopliftReturn: () =>
    set((state) => {
      soundManager.setShopAlarmSirenActive(false);
      const ownedIds = new Set(state.purchasedBagItems.map((i) => i.id));
      const cleanOutfit: Record<OutfitSlot, CatalogItem | null> = {
        top: state.equippedOutfit.top && ownedIds.has(state.equippedOutfit.top.id) ? state.equippedOutfit.top : null,
        bottom:
          state.equippedOutfit.bottom && ownedIds.has(state.equippedOutfit.bottom.id)
            ? state.equippedOutfit.bottom
            : null,
        shoes:
          state.equippedOutfit.shoes && ownedIds.has(state.equippedOutfit.shoes.id)
            ? state.equippedOutfit.shoes
            : null,
        hat:
          state.equippedOutfit.hat && ownedIds.has(state.equippedOutfit.hat.id)
            ? state.equippedOutfit.hat
            : null,
        glasses:
          state.equippedOutfit.glasses && ownedIds.has(state.equippedOutfit.glasses.id)
            ? state.equippedOutfit.glasses
            : null,
        bag:
          state.equippedOutfit.bag && ownedIds.has(state.equippedOutfit.bag.id)
            ? state.equippedOutfit.bag
            : null,
        accessory:
          state.equippedOutfit.accessory && ownedIds.has(state.equippedOutfit.accessory.id)
            ? state.equippedOutfit.accessory
            : null,
        hair:
          state.equippedOutfit.hair && ownedIds.has(state.equippedOutfit.hair.id)
            ? state.equippedOutfit.hair
            : null,
        skincare:
          state.equippedOutfit.skincare && ownedIds.has(state.equippedOutfit.skincare.id)
            ? state.equippedOutfit.skincare
            : null,
        nails:
          state.equippedOutfit.nails && ownedIds.has(state.equippedOutfit.nails.id)
            ? state.equippedOutfit.nails
            : null
      };
      const shopKey = state.shopliftAlarmShopId ?? 'clothing';
      return {
        tryOnBasket: [],
        cartItems: [],
        equippedOutfit: cleanOutfit,
        shopliftAlarmShopId: null,
        shopliftPhase: 'none',
        shopliftStaffNpcId: null,
        activeAngryNpcId:
          state.activeAngryNpcId === state.shopliftStaffNpcId ? null : state.activeAngryNpcId,
        shopliftCooldownUntil: {
          ...state.shopliftCooldownUntil,
          [shopKey]: performance.now() + 8000
        },
        lastToast: 'Bạn đã trả lại toàn bộ đồ thử và giỏ mua (0 món). Đèn cảnh báo đã tắt.',
        expressionCue: { expression: 'sad', until: performance.now() + 2600 }
      };
    }),

  resolveShopliftRobbery: () =>
    set((state) => {
      if (!state.shopliftStaffNpcId) return state;
      return {
        shopliftPhase: 'robbery_fight',
        activeAngryNpcId: state.shopliftStaffNpcId,
        lastToast: 'Bạn chọn Cướp đồ! Hãy dùng Đấm / Đá / Tát / Lên gối hạ nhân viên rồi chạy thoát!',
        expressionCue: { expression: 'serious', until: performance.now() + 3400 }
      };
    }),

  clearShopliftAlarm: (withCooldown = true) =>
    set((state) => {
      soundManager.setShopAlarmSirenActive(false);
      const shopKey = state.shopliftAlarmShopId;
      return {
        shopliftAlarmShopId: null,
        shopliftPhase: 'none',
        shopliftStaffNpcId: null,
        activeAngryNpcId:
          state.activeAngryNpcId === state.shopliftStaffNpcId ? null : state.activeAngryNpcId,
        shopliftCooldownUntil:
          withCooldown && shopKey
            ? { ...state.shopliftCooldownUntil, [shopKey]: performance.now() + 14_000 }
            : state.shopliftCooldownUntil
      };
    }),
  winMartAlarmActive: false,
  setWinMartAlarmActive: (active) =>
    set((state) => {
      if (state.winMartAlarmActive === active) return state;
      soundManager.setShopAlarmSirenActive(active || state.shopliftPhase !== 'none');
      return {
        winMartAlarmActive: active,
        lastToast: active
          ? '🚨 CẢNH BÁO AN NINH WINMART! Giỏ hàng của bạn còn đồ chưa thanh toán — hãy quay lại quầy thu ngân!'
          : state.lastToast,
        expressionCue: active
          ? { expression: 'surprised', until: performance.now() + 3500 }
          : state.expressionCue
      };
    }),

  carriedCafeOrder: null,
  tablePlacedCafeOrder: null,
  nearbyCafeSeatId: null,
  seatedCafeSeatId: null,
  isCafePhoneBrowsing: false,
  cafeDrinkAnimUntil: 0,

  setNearbyCafeSeatId: (seatId) =>
    set((state) => (state.nearbyCafeSeatId === seatId ? state : { nearbyCafeSeatId: seatId })),

  sitAtCafeSeat: (seatId) =>
    set((state) => ({
      seatedCafeSeatId: seatId,
      nearbyCafeSeatId: null,
      // When hands have no cup/food, pick up orange iPhone 17 automatically; when holding cup, set phone on table!
      isCafePhoneBrowsing: state.carriedCafeOrder === null,
      cafeDrinkAnimUntil: 0,
      isShopDrawerOpen: false,
      activeNpcDialog: null,
      inspectedProductItem: null,
      isMirrorMode: false,
      isCharacterView: false,
      winMartCarrier: 'none',
      moveInput: { x: 0, y: 0 },
      isMoving: false,
      lastToast: state.carriedCafeOrder
        ? 'Đã ngồi vào bàn Highlands Coffee! Đặt cốc xuống bàn để cầm điện thoại lên.'
        : 'Đã ngồi vào bàn Highlands Coffee! Đang cầm iPhone thư giãn.',
      expressionCue: { expression: 'calm', until: performance.now() + 3000 }
    })),

  standUpFromCafeSeat: () =>
    set({
      seatedCafeSeatId: null,
      isCafePhoneBrowsing: false,
      cafeDrinkAnimUntil: 0,
      lastToast: 'Đã đứng dậy khỏi bàn cà phê.'
    }),

  nearbyPlacedCafeOrder: false,
  setNearbyPlacedCafeOrder: (near) =>
    set((state) => (state.nearbyPlacedCafeOrder === near ? state : { nearbyPlacedCafeOrder: near })),

  placeCafeOrderOnTable: () =>
    set((state) => {
      if (!state.seatedCafeSeatId || !state.carriedCafeOrder) return state;
      const tableId = state.seatedCafeSeatId.replace(/-(a|b|n|s)$/, '');
      soundManager.playPlaceCup();
      return {
        tablePlacedCafeOrder: {
          ...state.carriedCafeOrder,
          tableId,
          seatId: state.seatedCafeSeatId
        },
        carriedCafeOrder: null,
        isCafePhoneBrowsing: true,
        lastToast: `Đã đặt ${state.carriedCafeOrder.drinkName} xuống bàn và cầm điện thoại lên!`,
        expressionCue: { expression: 'smile', until: performance.now() + 2200 }
      };
    }),

  pickupTableCafeOrder: () =>
    set((state) => {
      if (!state.tablePlacedCafeOrder) return state;
      const { tableId: _tid, seatId: _sid, ...carried } = state.tablePlacedCafeOrder;
      return {
        carriedCafeOrder: carried,
        tablePlacedCafeOrder: null,
        nearbyPlacedCafeOrder: false,
        isCafePhoneBrowsing: false,
        carryingWinMartBag: false,
        carriedRetailShopId: null,
        lastToast: `Đã đặt điện thoại xuống bàn và cầm ${carried.drinkName} lên tay!`,
        expressionCue: { expression: 'smile', until: performance.now() + 2200 }
      };
    }),

  toggleCafePhoneBrowsing: () =>
    set((state) => {
      if (!state.seatedCafeSeatId) return state;
      const next = !state.isCafePhoneBrowsing;
      return {
        isCafePhoneBrowsing: next,
        lastToast: next ? 'Đang lướt điện thoại thư giãn tại quán cà phê.' : 'Đã cất điện thoại xuống.'
      };
    }),

  sipCafeDrink: () =>
    set((state) => {
      if (!state.seatedCafeSeatId) return state;
      const hasSeatedTableDrink =
        state.tablePlacedCafeOrder && state.tablePlacedCafeOrder.seatId === state.seatedCafeSeatId;
      if (!state.carriedCafeOrder && !hasSeatedTableDrink) return state;
      soundManager.playSipDrink();
      const drinkName = state.carriedCafeOrder?.drinkName ?? state.tablePlacedCafeOrder?.drinkName ?? 'đồ uống';
      return {
        isCafePhoneBrowsing: false,
        cafeDrinkAnimUntil: performance.now() + 1850,
        lastToast: `Đang thưởng thức ${drinkName} thơm ngon!`,
        expressionCue: { expression: 'smile', until: performance.now() + 2400 }
      };
    }),

  nearbyWinMartCartBay: false,
  winMartCarrier: 'none',
  winMartFetchCarrier: null,
  setNearbyWinMartCartBay: (near) =>
    set((state) => (state.nearbyWinMartCartBay === near ? state : { nearbyWinMartCartBay: near })),
  startFetchingWinMartCarrier: (carrier) =>
    set((state) => {
      if (!isPlayerStrictlyOnFoot(state)) {
        return {
          winMartEntryPromptOpen: false,
          lastToast: 'Hãy xuống xe hoặc tháo giầy trượt Patin trước khi lấy Giỏ/Xe WinMart!'
        };
      }
      return {
        winMartFetchCarrier: carrier,
        mirrorAutoWalkTarget: null,
        winMartEntryPromptOpen: false,
        winMartPromptDismissed: false,
        moveInput: { x: 0, y: 0 },
        lastToast:
          carrier === 'cart'
            ? 'Đang đi bộ lại khu vực lấy Xe đẩy bạc WinMart...'
            : 'Đang đi bộ lại khu vực lấy Giỏ kéo WinMart...'
      };
    }),
  cancelFetchingWinMartCarrier: () =>
    set((state) => (state.winMartFetchCarrier === null ? state : { winMartFetchCarrier: null })),
  setWinMartCarrier: (carrier) =>
    set((state) => ({
      winMartCarrier: carrier,
      winMartFetchCarrier: null,
      winMartEntryPromptOpen: false,
      winMartPromptDismissed: carrier === 'none' ? state.winMartPromptDismissed : false,
      carriedCafeOrder: carrier !== 'none' ? null : state.carriedCafeOrder,
      carryingWinMartBag: carrier !== 'none' ? false : state.carryingWinMartBag,
      lastToast:
        carrier === 'cart'
          ? 'Đã lấy Xe đẩy bạc khung lưới WinMart! Hãy đẩy xe đi chọn hàng nhé.'
          : carrier === 'basket'
            ? 'Đã kéo Giỏ kéo WinMart! Lại gần các tủ/sạp bấm biểu tượng xem để chọn hàng.'
            : 'Đã trả lại giỏ/xe đẩy WinMart.'
    })),

  nearbyWinMartZoneId: null,
  activeWinMartZoneModal: null,
  winMartBasketItems: [],
  winMartCheckoutPhase: 'idle',
  winMartScannedItems: [],
  nearbyWinMartCheckout: 'none',
  carryingWinMartBag: false,

  setNearbyWinMartZoneId: (zoneId) =>
    set((state) => (state.nearbyWinMartZoneId === zoneId ? state : { nearbyWinMartZoneId: zoneId })),

  openWinMartZoneModal: (zoneId) =>
    set((state) => {
      if (state.activeWinMartZoneModal === null && !state.nearbyWinMartZoneId) {
        return state;
      }
      return {
        activeWinMartZoneModal: zoneId,
        isShopDrawerOpen: false,
        activeNpcDialog: null,
        inspectedProductItem: null,
        moveInput: { x: 0, y: 0 },
        isMoving: false
      };
    }),

  closeWinMartZoneModal: () => set({ activeWinMartZoneModal: null }),

  addWinMartItem: (product, qty) =>
    set((state) => {
      const safeQty = Math.max(1, Math.min(20, Math.round(qty)));
      const next = [...state.winMartBasketItems];
      const idx = next.findIndex((e) => e.product.id === product.id);
      if (idx >= 0) {
        next[idx] = { product, qty: Math.min(20, next[idx].qty + safeQty) };
      } else {
        next.push({ product, qty: safeQty });
      }
      const totalItems = next.reduce((acc, e) => acc + e.qty, 0);
      return {
        winMartBasketItems: next,
        lastToast: `Đã bỏ ${safeQty}× ${product.name} vào giỏ (${totalItems} sản phẩm).`,
        expressionCue: { expression: 'smile', until: performance.now() + 2200 }
      };
    }),

  setWinMartItemQty: (productId, qty) =>
    set((state) => {
      if (qty <= 0) {
        return {
          winMartBasketItems: state.winMartBasketItems.filter((e) => e.product.id !== productId)
        };
      }
      return {
        winMartBasketItems: state.winMartBasketItems.map((e) =>
          e.product.id === productId ? { ...e, qty: Math.min(20, qty) } : e
        )
      };
    }),

  clearWinMartBasket: () =>
    set({
      winMartBasketItems: [],
      winMartScannedItems: []
    }),

  setNearbyWinMartCheckout: (status) =>
    set((state) => (state.nearbyWinMartCheckout === status ? state : { nearbyWinMartCheckout: status })),

  startWinMartCheckout: () =>
    set((state) => {
      if (state.winMartCheckoutPhase !== 'idle' || state.winMartBasketItems.length === 0) {
        return state;
      }
      liveWinMartCheckout.activeItemIndex = 0;
      liveWinMartCheckout.stepProgress = 0;
      liveWinMartCheckout.subStage = 'bend_pick';
      liveWinMartCheckout.baggedCount = 0;
      liveWinMartCheckout.receiptPrinted = false;
      liveWinMartCheckout.activeProduct = state.winMartBasketItems[0]?.product ?? null;
      return {
        winMartCheckoutPhase: 'unloading_and_scanning',
        winMartScannedItems: [],
        winMartCarrier: state.winMartCarrier === 'none' ? 'basket' : state.winMartCarrier,
        activeWinMartZoneModal: null,
        isShopDrawerOpen: false,
        activeNpcDialog: null,
        activeAngryNpcId: null,
        moveInput: { x: 0, y: 0 },
        isMoving: false,
        lastToast: 'Đang lấy từng món hàng từ giỏ lên bàn để thu ngân quét mã...',
        expressionCue: { expression: 'smile', until: performance.now() + 2600 }
      };
    }),

  pushWinMartScannedItem: (entry) =>
    set((state) => {
      if (state.winMartScannedItems.some((e) => e.product.id === entry.product.id)) {
        return state;
      }
      return {
        winMartScannedItems: [...state.winMartScannedItems, entry]
      };
    }),

  setWinMartCheckoutPhase: (phase) =>
    set((state) => (state.winMartCheckoutPhase === phase ? state : { winMartCheckoutPhase: phase })),

  payWinMartByCard: () => {
    const state = get();
    if (state.winMartCheckoutPhase !== 'awaiting_card') return false;
    const total = state.winMartScannedItems.reduce((sum, e) => sum + e.product.price * e.qty, 0);
    if (state.walletBalance < total) {
      set({
        lastToast: 'Số dư ví không đủ để thanh toán hóa đơn WinMart.',
        expressionCue: { expression: 'sad', until: performance.now() + 2800 }
      });
      return false;
    }
    liveWinMartCheckout.stepProgress = 0;
    liveWinMartCheckout.subStage = 'card_hand';
    liveWinMartCheckout.receiptPrinted = false;
    set({
      walletBalance: state.walletBalance - total,
      winMartCheckoutPhase: 'paying_card',
      lastToast: 'Đang đưa thẻ ngân hàng cho thu ngân quẹt máy POS & in hóa đơn...',
      expressionCue: { expression: 'smile', until: performance.now() + 3000 }
    });
    return true;
  },

  pickupWinMartBag: () =>
    set((state) => {
      if (state.winMartCheckoutPhase !== 'ready_pickup') return state;
      liveWinMartCheckout.subStage = 'idle';
      liveWinMartCheckout.baggedCount = 0;
      liveWinMartCheckout.receiptPrinted = false;
      liveWinMartCheckout.activeProduct = null;
      return {
        carryingWinMartBag: true,
        carriedRetailShopId: null,
        winMartAlarmActive: false,
        winMartCarrier: 'none',
        winMartBasketItems: [],
        winMartScannedItems: [],
        winMartCheckoutPhase: 'idle',
        nearbyWinMartCheckout: 'none',
        carriedCafeOrder: null,
        lastToast: 'Đã xách túi nilon đồ WinMart! Bạn có thể xách đồ ra khỏi siêu thị.',
        expressionCue: { expression: 'smile', until: performance.now() + 3400 }
      };
    }),

  dropWinMartBag: () =>
    set({
      carryingWinMartBag: false,
      lastToast: 'Đã cất túi đồ WinMart gọn gàng.'
    }),

  droppedCarriedBags: null,
  nearbyDroppedCarriedBags: false,

  dropCarriedBagsForCombat: (x, z) =>
    set((state) => {
      if (state.droppedCarriedBags) return state;
      const carryingRetail = state.carriedRetailShopId !== null;
      if (!state.carryingWinMartBag && !carryingRetail) return state;
      const retailCount = carryingRetail
        ? Math.max(
            1,
            Math.ceil(
              state.purchasedItems.filter((p) => p.shopId === state.carriedRetailShopId).length / 2
            )
          )
        : 0;
      return {
        droppedCarriedBags: {
          x,
          z,
          winMartBag: state.carryingWinMartBag,
          retailBagCount: state.carryingWinMartBag ? 0 : retailCount,
          retailShopId: state.carryingWinMartBag ? null : state.carriedRetailShopId
        },
        carryingWinMartBag: false,
        carriedRetailShopId: null,
        lastToast: 'Đã đặt túi đồ xuống sàn trước khi đánh!'
      };
    }),

  pickupDroppedCarriedBags: () =>
    set((state) => {
      if (!state.droppedCarriedBags) return state;
      const restoreWinMart = state.droppedCarriedBags.winMartBag;
      const restoreRetailShop = restoreWinMart ? null : state.droppedCarriedBags.retailShopId;
      return {
        carryingWinMartBag: restoreWinMart,
        carriedRetailShopId: restoreRetailShop,
        carriedCafeOrder: null,
        droppedCarriedBags: null,
        nearbyDroppedCarriedBags: false,
        lastToast: 'Đã nhặt lại túi đồ lên tay!',
        expressionCue: { expression: 'smile', until: performance.now() + 2000 }
      };
    }),

  setNearbyDroppedCarriedBags: (near) =>
    set((state) =>
      state.nearbyDroppedCarriedBags === near ? state : { nearbyDroppedCarriedBags: near }
    ),

  nearbyFountainSeatId: null,
  seatedFountainSeatId: null,

  setNearbyFountainSeatId: (seatId) =>
    set((state) => (state.nearbyFountainSeatId === seatId ? state : { nearbyFountainSeatId: seatId })),

  sitAtFountainSeat: (seatId) =>
    set({
      seatedFountainSeatId: seatId,
      nearbyFountainSeatId: null,
      isShopDrawerOpen: false,
      activeNpcDialog: null,
      inspectedProductItem: null,
      isMirrorMode: false,
      isCharacterView: false,
      winMartCarrier: 'none',
      moveInput: { x: 0, y: 0 },
      isMoving: false,
      lastToast: 'Đã ngồi nghỉ bên ghế đài phun nước trung tâm.',
      expressionCue: { expression: 'calm', until: performance.now() + 2600 }
    }),

  standUpFromFountainSeat: () =>
    set({
      seatedFountainSeatId: null,
      lastToast: 'Đã đứng dậy khỏi ghế đài phun nước.'
    }),

  elevatorHudState: {
    inside: false,
    nearFloor: null,
    currentFloor: 1,
    phase: 'idle_closed',
    doorOpen: 0
  },

  setElevatorHudState: (info) =>
    set((state) => {
      const cur = state.elevatorHudState;
      if (
        cur.inside === info.inside &&
        cur.nearFloor === info.nearFloor &&
        cur.currentFloor === info.currentFloor &&
        cur.phase === info.phase &&
        Math.abs(cur.doorOpen - info.doorOpen) < 0.08
      ) {
        return state;
      }
      return { elevatorHudState: info };
    }),

  winMartEntryPromptOpen: false,
  winMartPromptDismissed: false,

  setWinMartEntryPromptOpen: (open) =>
    set((state) =>
      state.winMartEntryPromptOpen === open ? state : { winMartEntryPromptOpen: open }
    ),

  dismissWinMartEntryPrompt: () =>
    set({
      winMartEntryPromptOpen: false,
      winMartPromptDismissed: true
    }),

  nearbyBbqSeatId: null,
  nearbyOccupiedBbqTableId: null,
  seatedBbqSeatId: null,
  isBbqPhoneBrowsing: false,
  bbqMenuOpen: false,
  bbqTableVersion: 0,

  setNearbyBbqSeatId: (seatId) =>
    set((state) => (state.nearbyBbqSeatId === seatId ? state : { nearbyBbqSeatId: seatId })),

  setNearbyOccupiedBbqTableId: (tableId) =>
    set((state) =>
      state.nearbyOccupiedBbqTableId === tableId ? state : { nearbyOccupiedBbqTableId: tableId }
    ),

  sitAtBbqSeat: (seatId) =>
    set((state) => {
      const seat = getBbqSeatById(seatId);
      if (seat) {
        liveBbqState.grillActiveByTable[seat.tableId] = true;
      }
      return {
        seatedBbqSeatId: seatId,
        isBbqPhoneBrowsing: false,
        nearbyBbqSeatId: null,
        nearbyOccupiedBbqTableId: null,
        bbqMenuOpen: false,
        isShopDrawerOpen: false,
        activeNpcDialog: null,
        inspectedProductItem: null,
        isMirrorMode: false,
        isCharacterView: false,
        winMartCarrier: 'none',
        moveInput: { x: 0, y: 0 },
        isMoving: false,
        bbqTableVersion: state.bbqTableVersion + 1,
        lastToast: 'Đã ngồi vào bàn nướng BBQ (đã đặt iPhone lên bàn)! Bạn có thể nướng, gắp ăn hoặc cầm điện thoại xem.',
        expressionCue: { expression: 'smile', until: performance.now() + 2800 }
      };
    }),

  standUpFromBbqSeat: () =>
    set((state) => {
      liveBbqState.playerAction = 'idle';
      liveBbqState.playerActionUntilMs = 0;
      liveBbqState.playerActionTableId = null;
      return {
        seatedBbqSeatId: null,
        isBbqPhoneBrowsing: false,
        bbqMenuOpen: false,
        bbqTableVersion: state.bbqTableVersion + 1,
        lastToast: 'Đã bỏ đồ ăn uống xuống bàn, cầm iPhone và đứng dậy khỏi bàn BBQ.'
      };
    }),

  toggleBbqPhoneBrowsing: () =>
    set((state) => {
      if (!state.seatedBbqSeatId) return state;
      const next = !state.isBbqPhoneBrowsing;
      if (next) {
        liveBbqState.playerAction = 'idle';
        liveBbqState.playerActionUntilMs = 0;
      }
      soundManager.playPlaceCup();
      return {
        isBbqPhoneBrowsing: next,
        bbqTableVersion: state.bbqTableVersion + 1,
        lastToast: next
          ? 'Đã cầm iPhone từ mặt bàn lên tay xem điện thoại.'
          : 'Đã đặt điện thoại xuống mặt bàn để rảnh tay ăn uống.',
        expressionCue: { expression: next ? 'calm' : 'neutral', until: performance.now() + 2200 }
      };
    }),

  setBbqMenuOpen: (open) =>
    set((state) => (state.bbqMenuOpen === open ? state : { bbqMenuOpen: open })),

  triggerBbqGrill: () =>
    set((state) => {
      const seat = getBbqSeatById(state.seatedBbqSeatId);
      if (!seat) return state;
      liveBbqState.grillActiveByTable[seat.tableId] = true;
      liveBbqState.playerAction = 'grill';
      liveBbqState.playerActionUntilMs = performance.now() + 2600;
      liveBbqState.playerActionTableId = seat.tableId;
      soundManager.playPlaceCup();
      return {
        isBbqPhoneBrowsing: false,
        bbqTableVersion: state.bbqTableVersion + 1,
        lastToast: 'Đặt điện thoại xuống bàn và lật thịt nướng trên bếp than hồng!',
        expressionCue: { expression: 'smile', until: performance.now() + 2600 }
      };
    }),

  triggerBbqEat: () =>
    set((state) => {
      const seat = getBbqSeatById(state.seatedBbqSeatId);
      if (!seat) return state;
      liveBbqState.playerAction = 'eat';
      liveBbqState.playerActionUntilMs = performance.now() + 2700;
      liveBbqState.playerActionTableId = seat.tableId;
      soundManager.playSipDrink();
      return {
        isBbqPhoneBrowsing: false,
        bbqTableVersion: state.bbqTableVersion + 1,
        lastToast: 'Đặt điện thoại lên bàn, cầm bát đũa gắp thịt nướng BBQ thưởng thức!',
        expressionCue: { expression: 'smile', until: performance.now() + 2800 }
      };
    }),

  triggerBbqDrink: () =>
    set((state) => {
      const seat = getBbqSeatById(state.seatedBbqSeatId);
      if (!seat) return state;
      liveBbqState.playerAction = 'drink';
      liveBbqState.playerActionUntilMs = performance.now() + 2400;
      liveBbqState.playerActionTableId = seat.tableId;
      soundManager.playSipDrink();
      return {
        isBbqPhoneBrowsing: false,
        bbqTableVersion: state.bbqTableVersion + 1,
        lastToast: 'Đặt điện thoại lên bàn và nâng cốc nước mát lạnh tại Golden Gate BBQ!',
        expressionCue: { expression: 'smile', until: performance.now() + 2600 }
      };
    }),

  orderBbqDish: (itemId) => {
    const state = get();
    const seat = getBbqSeatById(state.seatedBbqSeatId);
    const dish = BBQ_MENU_ITEMS.find((m) => m.id === itemId);
    if (!seat || !dish) return false;
    if (state.walletBalance < dish.price) {
      set({
        lastToast: `Số dư ví không đủ để gọi ${dish.name}.`,
        expressionCue: { expression: 'sad', until: performance.now() + 2400 }
      });
      return false;
    }
    liveBbqState.extraDishesByTable[seat.tableId] =
      (liveBbqState.extraDishesByTable[seat.tableId] ?? 0) + 1;
    liveBbqState.grillActiveByTable[seat.tableId] = true;
    liveBbqState.grillProgressByTable[seat.tableId] = 0.05;
    soundManager.playPlaceCup();
    set({
      walletBalance: state.walletBalance - dish.price,
      bbqMenuOpen: false,
      bbqTableVersion: state.bbqTableVersion + 1,
      lastToast: `Đã gọi ${dish.name}! Nhân viên vừa mang khay thịt tươi lên bàn.`,
      expressionCue: { expression: 'smile', until: performance.now() + 2800 }
    });
    return true;
  },

  stealBbqFood: (tableId) =>
    set((state) => {
      const now = performance.now();
      liveBbqState.stolenCountByTable[tableId] = (liveBbqState.stolenCountByTable[tableId] ?? 0) + 1;
      liveBbqState.shockedUntilByTable[tableId] = now + 3600;
      liveBbqState.playerAction = 'steal';
      liveBbqState.playerActionUntilMs = now + 1500;
      liveBbqState.playerActionTableId = tableId;
      soundManager.playSipDrink();
      return {
        bbqTableVersion: state.bbqTableVersion + 1,
        lastToast: 'Bạn vừa chôm đồ ăn ngon ngay trước mặt khách bàn bên! Họ đang rất sửng sốt!',
        expressionCue: { expression: 'smile', until: now + 2600 }
      };
    }),

  nearbyRestroomAction: null,
  restroomToiletStallId: null,
  restroomToiletSeated: false,
  restroomHandWashActive: false,
  restroomKickActive: false,

  setNearbyRestroomAction: (action) =>
    set((state) => {
      const prev = state.nearbyRestroomAction;
      if (
        prev === action ||
        (prev && action && prev.kind === action.kind && prev.targetId === action.targetId)
      ) {
        return state;
      }
      return { nearbyRestroomAction: action };
    }),

  setRestroomToiletSeated: (seated) =>
    set((state) => (state.restroomToiletSeated === seated ? state : { restroomToiletSeated: seated })),

  clearRestroomActivity: () =>
    set({
      restroomToiletStallId: null,
      restroomToiletSeated: false,
      restroomHandWashActive: false,
      restroomKickActive: false
    }),

  startRestroomHandWash: (sinkId) =>
    set((state) => {
      const sink = getRestroomSinkById(sinkId);
      if (!sink) return state;
      const now = performance.now();
      liveRestroomState.handWash = {
        active: true,
        sinkId,
        startedAtMs: now,
        endsAtMs: now + 3000,
        standX: sink.standWorldX,
        standZ: sink.standWorldZ,
        facingYaw: sink.facingYaw
      };
      soundManager.playFaucetWater(3.0);
      return {
        restroomHandWashActive: true,
        nearbyRestroomAction: null,
        moveInput: { x: 0, y: 0 },
        isMoving: false,
        lastToast: 'Đang đưa tay vào vòi nước rửa tay sạch sẽ (3 giây)...',
        expressionCue: { expression: 'calm', until: now + 3000 }
      };
    }),

  enterRestroomToilet: (stallId) =>
    set((state) => {
      const stall = getRestroomStallById(stallId);
      const rt = liveRestroomState.stalls[stallId];
      if (!stall || !rt || rt.doorState !== 'open') return state;
      const now = performance.now();
      rt.targetOpenProgress = 1.0;
      liveRestroomState.toiletSession = {
        active: true,
        stallId,
        phase: 'entering',
        phaseStartedAtMs: now,
        startX: livePlayerTransform.x,
        startZ: livePlayerTransform.z,
        doorCloseSfxPlayed: false
      };
      liveSportGearState.activeGear = 'none';
      liveSportGearState.speed = 0;
      liveSportGearState.forwardActive = false;
      liveSportGearState.reverseActive = false;
      return {
        restroomToiletStallId: stallId,
        restroomToiletSeated: false,
        activeSportGear: 'none',
        isSportShopModalOpen: false,
        nearbyRestroomAction: null,
        isShopDrawerOpen: false,
        activeNpcDialog: null,
        inspectedProductItem: null,
        isMirrorMode: false,
        isCharacterView: false,
        winMartCarrier: 'none',
        moveInput: { x: 0, y: 0 },
        isMoving: false,
        lastToast: 'Đang bước vào buồng vệ sinh...'
      };
    }),

  finishRestroomToilet: () =>
    set((state) => {
      const ts = liveRestroomState.toiletSession;
      if (!ts.active || ts.phase !== 'seated' || !ts.stallId) return state;
      const rt = liveRestroomState.stalls[ts.stallId];
      if (rt) {
        rt.targetOpenProgress = 1.0;
      }
      ts.phase = 'exiting';
      ts.phaseStartedAtMs = performance.now();
      soundManager.playToiletFlush();
      return {
        restroomToiletSeated: false,
        lastToast: 'Đã xả nước xong! Đang đứng dậy mở cửa bước ra ngoài.'
      };
    }),

  kickRestroomDoor: (stallId) =>
    set((state) => {
      const stall = getRestroomStallById(stallId);
      const rt = liveRestroomState.stalls[stallId];
      if (!stall || !rt || rt.doorState !== 'closed') return state;
      const now = performance.now();
      liveRestroomState.kickDoor = {
        active: true,
        stallId,
        startedAtMs: now,
        standX: stall.doorWorldX,
        standZ: stall.doorWorldZ,
        facingYaw: -Math.PI / 2,
        impactApplied: false
      };
      return {
        restroomKickActive: true,
        nearbyRestroomAction: null,
        moveInput: { x: 0, y: 0 },
        isMoving: false,
        lastToast: 'Vung chân đạp cửa buồng vệ sinh!'
      };
    }),

  // Interactive "Sport - Thể thao" Pavilion, Mirror Try-On, Gym Bench & Treadmill
  isSportShopModalOpen: false,
  nearbySportShop: false,
  nearbySportTreadmill: false,
  nearbySportGymBench: false,
  nearbySportSpinBike: false,
  nearbySportMirror: false,
  isSportMirrorMode: false,
  sportTryOnEquipped: {
    hat: null,
    top: null,
    bottom: null,
    gloves: null,
    shoes: null,
    pickleball: null
  },
  activeSportGymActivity: 'none',
  isSportGymPlaying: false,
  treadmillSpeedKmh: 8.5,
  spinBikeSpeedKmh: 22.0,
  ownedSportItems: [],
  ownedPatinColors: [],
  ownedKickScooterColors: [],
  activeSportGear: 'none',
  selectedPatinColor: 'pink',
  selectedKickScooterColor: 'cyan',
  parkedScooter: null,
  parkedPatin: null,
  nearbyParkedScooter: false,
  nearbyParkedPatin: false,
  nearbyBakeryShop: false,
  isBakeryMenuOpen: false,
  sportShopInitialTab: 'all',
  bakeryMenuInitialTab: 'all',
  purchasedBakeryItems: [],

  openSportShopModal: (category = 'all') =>
    set((state) => {
      if (
        state.carBoardingState !== 'outside' ||
        state.isRidingScooter ||
        state.activeSportGear !== 'none'
      ) {
        return { lastToast: 'Hãy xuống xe trước khi mở menu thao tác khác!' };
      }
      return {
        isSportShopModalOpen: true,
        sportShopInitialTab: category,
        isBakeryMenuOpen: false,
        isShopDrawerOpen: false,
        activeNpcDialog: null,
        inspectedProductItem: null,
        moveInput: { x: 0, y: 0 }
      };
    }),

  closeSportShopModal: () => set({ isSportShopModalOpen: false }),

  setNearbySportShop: (near) =>
    set((state) => (state.nearbySportShop === near ? state : { nearbySportShop: near })),

  setNearbySportTreadmill: (near) =>
    set((state) => (state.nearbySportTreadmill === near ? state : { nearbySportTreadmill: near })),

  setNearbySportGymBench: (near) =>
    set((state) => (state.nearbySportGymBench === near ? state : { nearbySportGymBench: near })),

  setNearbySportSpinBike: (near) =>
    set((state) => (state.nearbySportSpinBike === near ? state : { nearbySportSpinBike: near })),

  setNearbySportMirror: (near) =>
    set((state) => (state.nearbySportMirror === near ? state : { nearbySportMirror: near })),

  setNearbyParkedScooter: (near) =>
    set((state) => (state.nearbyParkedScooter === near ? state : { nearbyParkedScooter: near })),

  setNearbyParkedPatin: (near) =>
    set((state) => (state.nearbyParkedPatin === near ? state : { nearbyParkedPatin: near })),

  setNearbyBakeryShop: (near) =>
    set((state) => (state.nearbyBakeryShop === near ? state : { nearbyBakeryShop: near })),

  openBakeryMenu: (category = 'all') =>
    set((state) => {
      if (
        state.carBoardingState !== 'outside' ||
        state.isRidingScooter ||
        state.activeSportGear !== 'none'
      ) {
        return { lastToast: 'Hãy xuống xe trước khi mở menu thao tác khác!' };
      }
      return {
        isBakeryMenuOpen: true,
        bakeryMenuInitialTab: category,
        isSportShopModalOpen: false,
        isShopDrawerOpen: false,
        activeNpcDialog: null,
        inspectedProductItem: null,
        moveInput: { x: 0, y: 0 }
      };
    }),

  closeBakeryMenu: () => set({ isBakeryMenuOpen: false }),

  carriedBakeryOrder: null,
  tablePlacedBakeryOrder: null,
  nearbyPlacedBakeryOrder: false,
  nearbyBakerySeatId: null,
  seatedBakerySeatId: null,
  isBakeryPhoneBrowsing: false,
  bakeryEatAnimUntil: 0,

  setNearbyBakerySeatId: (seatId) =>
    set((state) => (state.nearbyBakerySeatId === seatId ? state : { nearbyBakerySeatId: seatId })),

  setNearbyPlacedBakeryOrder: (near) =>
    set((state) => (state.nearbyPlacedBakeryOrder === near ? state : { nearbyPlacedBakeryOrder: near })),

  sitAtBakerySeat: (seatId) =>
    set((state) => ({
      seatedBakerySeatId: seatId,
      nearbyBakerySeatId: null,
      // When hands have no food/drink, pick up orange iPhone 17 automatically; when holding food, set phone on table!
      isBakeryPhoneBrowsing: state.carriedBakeryOrder === null,
      bakeryEatAnimUntil: 0,
      isBakeryMenuOpen: false,
      isShopDrawerOpen: false,
      activeNpcDialog: null,
      inspectedProductItem: null,
      isMirrorMode: false,
      isCharacterView: false,
      winMartCarrier: 'none',
      moveInput: { x: 0, y: 0 },
      isMoving: false,
      lastToast: state.carriedBakeryOrder
        ? 'Đã ngồi vào bàn Bánh mỳ & Kem! Đặt đồ xuống bàn để cầm điện thoại lên.'
        : 'Đã ngồi vào bàn Bánh mỳ & Kem! Đang cầm iPhone thư giãn.',
      expressionCue: { expression: 'smile', until: performance.now() + 2800 }
    })),

  standUpFromBakerySeat: () =>
    set({
      seatedBakerySeatId: null,
      isBakeryPhoneBrowsing: false,
      bakeryEatAnimUntil: 0,
      lastToast: 'Đã đứng dậy khỏi bàn Bánh mỳ & Kem.'
    }),

  placeBakeryOrderOnTable: () =>
    set((state) => {
      if (!state.seatedBakerySeatId || !state.carriedBakeryOrder) return state;
      const seat = getBakerySeatById(state.seatedBakerySeatId);
      if (!seat) return state;
      soundManager.playPlaceCup();
      return {
        tablePlacedBakeryOrder: {
          ...state.carriedBakeryOrder,
          tableId: seat.tableId,
          seatId: seat.id
        },
        carriedBakeryOrder: null,
        isBakeryPhoneBrowsing: true,
        lastToast: `Đã đặt ${state.carriedBakeryOrder.name} xuống bàn và cầm điện thoại lên!`,
        expressionCue: { expression: 'smile', until: performance.now() + 2200 }
      };
    }),

  pickupTableBakeryOrder: () =>
    set((state) => {
      if (!state.tablePlacedBakeryOrder) return state;
      const { tableId: _tid, seatId: _sid, ...carried } = state.tablePlacedBakeryOrder;
      return {
        carriedBakeryOrder: carried,
        tablePlacedBakeryOrder: null,
        nearbyPlacedBakeryOrder: false,
        isBakeryPhoneBrowsing: false,
        carryingWinMartBag: false,
        carriedRetailShopId: null,
        carriedCafeOrder: null,
        lastToast: `Đã đặt điện thoại xuống bàn và cầm ${carried.name} lên tay!`,
        expressionCue: { expression: 'smile', until: performance.now() + 2200 }
      };
    }),

  toggleBakeryPhoneBrowsing: () =>
    set((state) => {
      if (!state.seatedBakerySeatId) return state;
      const next = !state.isBakeryPhoneBrowsing;
      return {
        isBakeryPhoneBrowsing: next,
        lastToast: next ? 'Đang lướt điện thoại tại bàn Kem & Bánh mỳ.' : 'Đã cất điện thoại xuống.'
      };
    }),

  eatBakeryOrder: () =>
    set((state) => {
      if (!state.seatedBakerySeatId) return state;
      const hasSeatedTableItem =
        state.tablePlacedBakeryOrder && state.tablePlacedBakeryOrder.seatId === state.seatedBakerySeatId;
      const activeItem =
        state.carriedBakeryOrder ?? (hasSeatedTableItem ? state.tablePlacedBakeryOrder : null);
      if (!activeItem) return state;
      soundManager.playSipDrink();
      const verb = activeItem.isDrink ? 'uống' : 'thưởng thức';
      return {
        isBakeryPhoneBrowsing: false,
        bakeryEatAnimUntil: performance.now() + 2050,
        lastToast: `Đang ${verb} ${activeItem.name} thơm ngon!`,
        expressionCue: { expression: 'smile', until: performance.now() + 2500 }
      };
    }),

  buyBakeryItem: (itemId) => {
    const item = BAKERY_MENU_CATALOG.find((m) => m.id === itemId);
    if (!item) return false;
    const state = get();
    if (state.walletBalance < item.price) {
      set({ lastToast: 'Số dư ví không đủ! Hãy ghé cây ATM để rút thêm tiền.' });
      return false;
    }
    const vis = resolveBakeryItemVisual(item);
    soundManager.playMoneyInsert();
    set({
      walletBalance: state.walletBalance - item.price,
      purchasedBakeryItems: [...state.purchasedBakeryItems, item.id],
      carriedBakeryOrder: {
        itemId: item.id,
        name: item.name,
        category: item.category,
        primaryColor: vis.primaryColor,
        secondaryColor: vis.secondaryColor,
        accentColor: vis.accentColor,
        isDrink: vis.isDrink
      },
      carriedCafeOrder: null,
      carryingWinMartBag: false,
      carriedRetailShopId: null,
      winMartCarrier: 'none',
      isBakeryMenuOpen: false,
      lastToast: `Đã mua ${item.name} — đang cầm trên tay! Mang ra bàn ngồi xuống để thưởng thức nhé.`,
      expressionCue: { expression: 'smile', until: performance.now() + 2800 }
    });
    return true;
  },

  enterSportMirrorMode: () => {
    liveSportGearState.activeGear = 'none';
    liveSportGearState.speed = 0;
    liveSportGymState.activity = 'none';
    liveSportGymState.isPlaying = false;
    livePlayerTransform.x = SPORT_MIRROR_STATION.standX;
    livePlayerTransform.z = SPORT_MIRROR_STATION.standZ;
    livePlayerTransform.rotY = SPORT_MIRROR_STATION.standFacingY;
    set({
      isSportMirrorMode: true,
      mirrorAutoWalkTarget: null,
      isSportShopModalOpen: false,
      isShopDrawerOpen: false,
      isMirrorMode: false,
      activeSportGear: 'none',
      activeSportGymActivity: 'none',
      isSportGymPlaying: false,
      activeNpcDialog: null,
      inspectedProductItem: null,
      moveInput: { x: 0, y: 0 },
      isMoving: false,
      playerPosition: [SPORT_MIRROR_STATION.standX, 0, SPORT_MIRROR_STATION.standZ],
      playerRotationY: SPORT_MIRROR_STATION.standFacingY,
      lastToast: 'Đang soi gương thử đồ thể thao — chọn Mũ, Áo, Quần, Găng tay, Giầy & Vợt Pickle Ball!'
    });
  },

  exitSportMirrorMode: () =>
    set({
      isSportMirrorMode: false,
      mirrorAutoWalkTarget: null,
      lastToast: 'Đã rời gương thử đồ thể thao.'
    }),

  equipSportTryOn: (itemId) => {
    const item = getSportTryOnItem(itemId);
    if (!item) return;
    set((state) => {
      const current = state.sportTryOnEquipped[item.slot];
      const nextVal = current === item.id ? null : item.id;
      return {
        sportTryOnEquipped: {
          ...state.sportTryOnEquipped,
          [item.slot]: nextVal
        },
        lastToast: nextVal ? `Đang thử: ${item.name}` : `Đã tháo ${item.name}`
      };
    });
  },

  tryOnSportProductWalk: (tryOnId) => {
    const item = getSportTryOnItem(tryOnId);
    if (!item) return;
    const state = get();
    if (!isPlayerStrictlyOnFoot(state)) {
      set({
        lastToast: 'Hãy xuống xe hoặc tháo giầy trượt Patin trước khi đi thử đồ soi gương!'
      });
      return;
    }
    const dist = Math.hypot(
      livePlayerTransform.x - SPORT_MIRROR_STATION.standX,
      livePlayerTransform.z - SPORT_MIRROR_STATION.standZ
    );
    const nextSportEquipped = {
      ...state.sportTryOnEquipped,
      [item.slot]: item.id
    };
    if (state.isSportMirrorMode || dist <= 0.36) {
      set({
        sportTryOnEquipped: nextSportEquipped,
        isSportShopModalOpen: false,
        mirrorAutoWalkTarget: null
      });
      get().enterSportMirrorMode();
      return;
    }
    set({
      sportTryOnEquipped: nextSportEquipped,
      isSportShopModalOpen: false,
      winMartFetchCarrier: null,
      moveInput: { x: 0, y: 0 },
      mirrorAutoWalkTarget: {
        kind: 'sport',
        x: SPORT_MIRROR_STATION.standX,
        z: SPORT_MIRROR_STATION.standZ,
        yaw: SPORT_MIRROR_STATION.standFacingY
      },
      lastToast: `Đã chọn ${item.name} — đang đi bộ ra khu Soi gương thể thao...`
    });
  },

  clearSportTryOnSlot: (slot) =>
    set((state) => ({
      sportTryOnEquipped: {
        ...state.sportTryOnEquipped,
        [slot]: null
      }
    })),

  clearAllSportTryOn: () =>
    set({
      sportTryOnEquipped: {
        hat: null,
        top: null,
        bottom: null,
        gloves: null,
        shoes: null,
        pickleball: null
      },
      lastToast: 'Đã tháo toàn bộ đồ thể thao đang thử.'
    }),

  buySportTryOnItem: (itemId) => {
    const item = getSportTryOnItem(itemId);
    if (!item) return false;
    const state = get();
    if (state.ownedSportItems.includes(item.id)) {
      set({
        sportTryOnEquipped: {
          ...state.sportTryOnEquipped,
          [item.slot]: item.id
        },
        lastToast: `Đã mặc ${item.name}!`
      });
      return true;
    }
    if (state.walletBalance < item.price) {
      set({ lastToast: 'Số dư ví không đủ! Hãy ghé cây ATM để rút thêm tiền.' });
      return false;
    }
    soundManager.playMoneyInsert();
    set({
      walletBalance: state.walletBalance - item.price,
      ownedSportItems: [...state.ownedSportItems, item.id],
      sportTryOnEquipped: {
        ...state.sportTryOnEquipped,
        [item.slot]: item.id
      },
      lastToast: `Đã mua và mặc ${item.name}!`
    });
    return true;
  },

  startTreadmill: () => {
    liveSportGearState.activeGear = 'none';
    liveSportGearState.speed = 0;
    liveSportGymState.activity = 'treadmill';
    liveSportGymState.isPlaying = true;
    liveSportGymState.treadmillSpeedKmh = get().treadmillSpeedKmh || 8.5;
    liveSportGymState.treadmillDistanceM = 0;
    set({
      activeSportGear: 'none',
      activeSportGymActivity: 'treadmill',
      isSportGymPlaying: true,
      isSportShopModalOpen: false,
      isSportMirrorMode: false,
      isShopDrawerOpen: false,
      activeNpcDialog: null,
      moveInput: { x: 0, y: 0 },
      isMoving: false,
      lastToast: 'Đã bước lên máy chạy bộ — điều chỉnh tốc độ hoặc nhấn Stop để bước xuống!'
    });
  },

  stopTreadmill: () => {
    liveSportGymState.activity = 'none';
    liveSportGymState.isPlaying = false;
    const stepOffX = SPORT_TREADMILL_STATION.x - Math.sin(SPORT_TREADMILL_STATION.rotY) * 1.75;
    const stepOffZ = SPORT_TREADMILL_STATION.z - Math.cos(SPORT_TREADMILL_STATION.rotY) * 1.75;
    livePlayerTransform.x = stepOffX;
    livePlayerTransform.y = 0;
    livePlayerTransform.z = stepOffZ;
    set({
      activeSportGymActivity: 'none',
      isSportGymPlaying: false,
      playerPosition: [stepOffX, 0, stepOffZ],
      lastToast: 'Đã dừng máy chạy bộ và bước xuống sàn.'
    });
  },

  setTreadmillSpeedKmh: (kmh) => {
    const clamped = Math.round(Math.max(4, Math.min(18, kmh)) * 2) / 2;
    liveSportGymState.treadmillSpeedKmh = clamped;
    set({ treadmillSpeedKmh: clamped });
  },

  startSpinBike: () => {
    liveSportGearState.activeGear = 'none';
    liveSportGearState.speed = 0;
    liveSportGymState.activity = 'spin_bike';
    liveSportGymState.isPlaying = true;
    liveSportGymState.spinBikeSpeedKmh = get().spinBikeSpeedKmh || 22.0;
    liveSportGymState.spinBikeDistanceM = 0;
    set({
      activeSportGear: 'none',
      activeSportGymActivity: 'spin_bike',
      isSportGymPlaying: true,
      isSportShopModalOpen: false,
      isSportMirrorMode: false,
      isShopDrawerOpen: false,
      activeNpcDialog: null,
      moveInput: { x: 0, y: 0 },
      isMoving: false,
      lastToast: 'Đã lên xe đạp tập SpinPro — tăng giảm tốc độ hoặc xoay/zoom camera tự do!'
    });
  },

  stopSpinBike: () => {
    liveSportGymState.activity = 'none';
    liveSportGymState.isPlaying = false;
    const sideAngle = SPORT_SPIN_BIKE_STATION.rotY + Math.PI * 0.5;
    const stepOffX = SPORT_SPIN_BIKE_STATION.x + Math.sin(sideAngle) * 1.28;
    const stepOffZ = SPORT_SPIN_BIKE_STATION.z + Math.cos(sideAngle) * 1.28;
    livePlayerTransform.x = stepOffX;
    livePlayerTransform.y = 0;
    livePlayerTransform.z = stepOffZ;
    set({
      activeSportGymActivity: 'none',
      isSportGymPlaying: false,
      playerPosition: [stepOffX, 0, stepOffZ],
      lastToast: 'Đã xuống khỏi xe đạp tập.'
    });
  },

  setSpinBikeSpeedKmh: (kmh) => {
    const clamped = Math.round(Math.max(10, Math.min(42, kmh)));
    liveSportGymState.spinBikeSpeedKmh = clamped;
    set({ spinBikeSpeedKmh: clamped });
  },

  enterSportGymBench: (mode) => {
    liveSportGearState.activeGear = 'none';
    liveSportGearState.speed = 0;
    const playing = mode !== 'bench_sit';
    liveSportGymState.activity = mode;
    liveSportGymState.isPlaying = playing;
    liveSportGymState.workoutPhase = 0;
    liveSportGymState.repCount = 0;
    set({
      activeSportGear: 'none',
      activeSportGymActivity: mode,
      isSportGymPlaying: playing,
      isSportShopModalOpen: false,
      isSportMirrorMode: false,
      isShopDrawerOpen: false,
      activeNpcDialog: null,
      moveInput: { x: 0, y: 0 },
      isMoving: false,
      lastToast:
        mode === 'bench_sit'
          ? 'Đang ngồi thử ghế băng tập tạ — bấm Play để đẩy, kéo hoặc gánh tạ!'
          : mode === 'bench_press'
            ? 'Đang đẩy tạ máy trên ghế băng!'
            : mode === 'cable_pull'
              ? 'Đang kéo tạ cáp trên ghế băng!'
              : 'Đang gánh tạ máy Smith!'
    });
  },

  setSportGymExercise: (mode) => {
    const playing = mode !== 'bench_sit';
    liveSportGymState.activity = mode;
    liveSportGymState.isPlaying = playing;
    liveSportGymState.workoutPhase = 0;
    set({
      activeSportGymActivity: mode,
      isSportGymPlaying: playing
    });
  },

  toggleSportGymPlay: () =>
    set((state) => {
      if (state.activeSportGymActivity === 'none' || state.activeSportGymActivity === 'treadmill') {
        return state;
      }
      if (state.activeSportGymActivity === 'bench_sit') {
        liveSportGymState.activity = 'bench_press';
        liveSportGymState.isPlaying = true;
        return {
          activeSportGymActivity: 'bench_press',
          isSportGymPlaying: true,
          lastToast: 'Bắt đầu đẩy tạ máy!'
        };
      }
      const nextPlaying = !state.isSportGymPlaying;
      liveSportGymState.isPlaying = nextPlaying;
      return {
        isSportGymPlaying: nextPlaying,
        lastToast: nextPlaying ? 'Tiếp tục tập tạ!' : 'Tạm dừng đẩy tạ.'
      };
    }),

  exitSportGymActivity: () => {
    const prev = get().activeSportGymActivity;
    liveSportGymState.activity = 'none';
    liveSportGymState.isPlaying = false;
    liveSportGymState.barbellOffsetY = 0;
    liveSportGymState.cableBarOffsetY = 0;
    let stepOffX = livePlayerTransform.x;
    let stepOffZ = livePlayerTransform.z;
    if (prev === 'treadmill') {
      stepOffX = SPORT_TREADMILL_STATION.x - Math.sin(SPORT_TREADMILL_STATION.rotY) * 1.75;
      stepOffZ = SPORT_TREADMILL_STATION.z - Math.cos(SPORT_TREADMILL_STATION.rotY) * 1.75;
    } else if (prev === 'spin_bike') {
      const sideAngle = SPORT_SPIN_BIKE_STATION.rotY + Math.PI * 0.5;
      stepOffX = SPORT_SPIN_BIKE_STATION.x + Math.sin(sideAngle) * 1.28;
      stepOffZ = SPORT_SPIN_BIKE_STATION.z + Math.cos(sideAngle) * 1.28;
    } else if (prev !== 'none') {
      stepOffX = SPORT_GYM_BENCH_STATION.x + Math.sin(SPORT_GYM_BENCH_STATION.rotY) * 2.15;
      stepOffZ = SPORT_GYM_BENCH_STATION.z + Math.cos(SPORT_GYM_BENCH_STATION.rotY) * 2.15;
    }
    livePlayerTransform.x = stepOffX;
    livePlayerTransform.y = 0;
    livePlayerTransform.z = stepOffZ;
    set({
      activeSportGymActivity: 'none',
      isSportGymPlaying: false,
      playerPosition: [stepOffX, 0, stepOffZ],
      lastToast: 'Đã rời khỏi máy tập thể thao.'
    });
  },

  buySportProduct: (productId) => {
    const product = SPORT_SHOP_CATALOG.find((p) => p.id === productId);
    if (!product) return false;
    const state = get();
    if (state.ownedSportItems.includes(productId)) {
      if (product.patinColor) {
        get().equipSportGear('patin', product.patinColor);
        set({ isSportShopModalOpen: false });
        return true;
      }
      if (product.scooterColor) {
        get().equipSportGear('kick_scooter', product.scooterColor);
        set({ isSportShopModalOpen: false });
        return true;
      }
      if (product.tryOnId) {
        get().equipSportTryOn(product.tryOnId);
        return true;
      }
      set({ lastToast: `Bạn đã sở hữu ${product.name}.` });
      return false;
    }
    if (state.walletBalance < product.price) {
      set({ lastToast: 'Số dư ví không đủ! Hãy ghé cây ATM để rút thêm tiền.' });
      return false;
    }

    const nextOwned = [...state.ownedSportItems, productId];
    if (product.tryOnId && !nextOwned.includes(product.tryOnId)) {
      nextOwned.push(product.tryOnId);
    }
    const nextPatins =
      product.patinColor && !state.ownedPatinColors.includes(product.patinColor)
        ? [...state.ownedPatinColors, product.patinColor]
        : state.ownedPatinColors;
    const nextScooters =
      product.scooterColor && !state.ownedKickScooterColors.includes(product.scooterColor)
        ? [...state.ownedKickScooterColors, product.scooterColor]
        : state.ownedKickScooterColors;

    soundManager.playMoneyInsert();

    if (product.patinColor) {
      const prevParkedScooter =
        state.activeSportGear === 'kick_scooter'
          ? {
              x: livePlayerTransform.x + Math.cos(livePlayerTransform.rotY) * 0.62,
              y: livePlayerTransform.y,
              z: livePlayerTransform.z - Math.sin(livePlayerTransform.rotY) * 0.62,
              rotY: livePlayerTransform.rotY,
              colorId: state.selectedKickScooterColor
            }
          : state.parkedScooter;
      liveSportGearState.activeGear = 'patin';
      liveSportGearState.patinColor = product.patinColor;
      liveSportGearState.speed = 0;
      liveSportGearState.steerInput = 0;
      liveSportGearState.forwardActive = false;
      liveSportGearState.reverseActive = false;
      set({
        walletBalance: state.walletBalance - product.price,
        ownedSportItems: nextOwned,
        ownedPatinColors: nextPatins,
        selectedPatinColor: product.patinColor,
        activeSportGear: 'patin',
        parkedPatin: null,
        nearbyParkedPatin: false,
        parkedScooter: prevParkedScooter,
        isSportShopModalOpen: false,
        lastToast: `Đã mua ${PATIN_PALETTES[product.patinColor].nameVi}! Dùng nút di chuyển để lướt thật nhanh.`
      });
      return true;
    }

    if (product.scooterColor) {
      const prevParkedPatin =
        state.activeSportGear === 'patin'
          ? {
              x: livePlayerTransform.x + Math.cos(livePlayerTransform.rotY) * 0.52,
              y: livePlayerTransform.y,
              z: livePlayerTransform.z - Math.sin(livePlayerTransform.rotY) * 0.52,
              rotY: livePlayerTransform.rotY,
              colorId: state.selectedPatinColor
            }
          : state.parkedPatin;
      liveSportGearState.activeGear = 'kick_scooter';
      liveSportGearState.scooterColor = product.scooterColor;
      liveSportGearState.speed = 0;
      liveSportGearState.steerInput = 0;
      liveSportGearState.forwardActive = false;
      liveSportGearState.reverseActive = false;
      set({
        walletBalance: state.walletBalance - product.price,
        ownedSportItems: nextOwned,
        ownedKickScooterColors: nextScooters,
        selectedKickScooterColor: product.scooterColor,
        activeSportGear: 'kick_scooter',
        parkedScooter: null,
        nearbyParkedScooter: false,
        parkedPatin: prevParkedPatin,
        isSportShopModalOpen: false,
        lastToast: `Đã mua ${KICK_SCOOTER_PALETTES[product.scooterColor].nameVi}! Dùng nút di chuyển để lái.`
      });
      return true;
    }

    if (product.tryOnId) {
      const tryItem = getSportTryOnItem(product.tryOnId);
      set({
        walletBalance: state.walletBalance - product.price,
        ownedSportItems: nextOwned,
        sportTryOnEquipped: tryItem
          ? { ...state.sportTryOnEquipped, [tryItem.slot]: tryItem.id }
          : state.sportTryOnEquipped,
        lastToast: `Đã mua và mặc ${product.name}!`
      });
      return true;
    }

    set({
      walletBalance: state.walletBalance - product.price,
      ownedSportItems: nextOwned,
      lastToast: `Đã mua ${product.name} tại Sport - Thể thao!`
    });
    return true;
  },

  equipSportGear: (mode, color) =>
    set((state) => {
      liveSportGymState.activity = 'none';
      liveSportGymState.isPlaying = false;
      const rightX = Math.cos(livePlayerTransform.rotY);
      const rightZ = -Math.sin(livePlayerTransform.rotY);
      if (mode === 'patin') {
        const chosen = (color as PatinColorId | undefined) ?? state.parkedPatin?.colorId ?? state.selectedPatinColor;
        if (!state.ownedPatinColors.includes(chosen)) {
          return { lastToast: 'Hãy mua Giầy trượt Patin tại shop Sport - Thể thao trước!' };
        }
        const nextParkedScooter =
          state.activeSportGear === 'kick_scooter'
            ? {
                x: livePlayerTransform.x + rightX * 0.62,
                y: livePlayerTransform.y,
                z: livePlayerTransform.z + rightZ * 0.62,
                rotY: livePlayerTransform.rotY,
                colorId: state.selectedKickScooterColor
              }
            : state.parkedScooter;
        liveSportGearState.activeGear = 'patin';
        liveSportGearState.patinColor = chosen;
        liveSportGearState.speed = 0;
        liveSportGearState.steerInput = 0;
        liveSportGearState.forwardActive = false;
        liveSportGearState.reverseActive = false;
        return {
          activeSportGear: 'patin',
          activeSportGymActivity: 'none',
          isSportGymPlaying: false,
          selectedPatinColor: chosen,
          parkedPatin: null,
          nearbyParkedPatin: false,
          parkedScooter: nextParkedScooter,
          lastToast: `Đã mang ${PATIN_PALETTES[chosen].nameVi} — lướt nhanh khắp sảnh!`
        };
      }
      const chosen =
        (color as KickScooterColorId | undefined) ?? state.parkedScooter?.colorId ?? state.selectedKickScooterColor;
      if (!state.ownedKickScooterColors.includes(chosen)) {
        return { lastToast: 'Hãy mua Xe Scooter tại shop Sport - Thể thao trước!' };
      }
      const nextParkedPatin =
        state.activeSportGear === 'patin'
          ? {
              x: livePlayerTransform.x + rightX * 0.52,
              y: livePlayerTransform.y,
              z: livePlayerTransform.z + rightZ * 0.52,
              rotY: livePlayerTransform.rotY,
              colorId: state.selectedPatinColor
            }
          : state.parkedPatin;
      liveSportGearState.activeGear = 'kick_scooter';
      liveSportGearState.scooterColor = chosen;
      liveSportGearState.speed = 0;
      liveSportGearState.steerInput = 0;
      liveSportGearState.forwardActive = false;
      liveSportGearState.reverseActive = false;
      return {
        activeSportGear: 'kick_scooter',
        activeSportGymActivity: 'none',
        isSportGymPlaying: false,
        selectedKickScooterColor: chosen,
        parkedScooter: null,
        nearbyParkedScooter: false,
        parkedPatin: nextParkedPatin,
        lastToast: `Đã lên ${KICK_SCOOTER_PALETTES[chosen].nameVi} — lái nhanh khắp sảnh!`
      };
    }),

  dismountSportGear: () =>
    set((state) => {
      liveSportGearState.activeGear = 'none';
      liveSportGearState.speed = 0;
      liveSportGearState.steerInput = 0;
      liveSportGearState.steerAngle = 0;
      liveSportGearState.leanAngle = 0;
      liveSportGearState.kickProgress = 0;
      liveSportGearState.kickDipY = 0;
      liveSportGearState.forwardActive = false;
      liveSportGearState.reverseActive = false;

      const snapFloorY =
        livePlayerTransform.y > 12.0 ? FLOOR4_DECK_Y : livePlayerTransform.y > 2.5 ? FLOOR2_DECK_Y : 0;

      const pickSafeDropSpot = (
        offsetDist: number,
        clearanceR: number,
        otherSpot?: { x: number; z: number } | null
      ): [number, number] => {
        const px = livePlayerTransform.x;
        const pz = livePlayerTransform.z;
        const baseYaw = livePlayerTransform.rotY;
        const onFloor2 = snapFloorY > 2.5 && snapFloorY < 12.0;

        const isSpotClear = (cx: number, cz: number): boolean => {
          if (otherSpot && Math.hypot(cx - otherSpot.x, cz - otherSpot.z) < 0.72) return false;
          if (onFloor2) {
            return isPointOnFloor2Walkable(cx, cz, false);
          }
          // Reject Central Fountain water basin (radius ~4.55m)
          if (Math.hypot(cx, cz) < 4.65) return false;
          if (!hasUnobstructedReach(px, pz, cx, cz)) return false;
          const [p1x, p1z] = resolvePlayerCollision(cx, cz, clearanceR);
          if (Math.hypot(p1x - cx, p1z - cz) > 0.015) return false;
          const [p2x, p2z] = resolveObstacleCollision(cx, cz, clearanceR);
          if (Math.hypot(p2x - cx, p2z - cz) > 0.015) return false;
          const [p3x, p3z] = resolvePlayerAgainstCar(cx, cz, clearanceR);
          if (Math.hypot(p3x - cx, p3z - cz) > 0.015) return false;
          return true;
        };

        // Test 12 radial directions (right, left, behind, front, then 30°/60° diagonals) at full offset, then half offset
        const angleOffsets = [
          Math.PI * 0.5,
          -Math.PI * 0.5,
          Math.PI,
          0,
          Math.PI * 0.25,
          -Math.PI * 0.25,
          Math.PI * 0.75,
          -Math.PI * 0.75,
          Math.PI / 6,
          -Math.PI / 6,
          (5 * Math.PI) / 6,
          (-5 * Math.PI) / 6
        ];
        for (const distMult of [1.0, 0.62]) {
          const d = offsetDist * distMult;
          for (const aOff of angleOffsets) {
            const ang = baseYaw + aOff;
            const cx = px + Math.sin(ang) * d;
            const cz = pz + Math.cos(ang) * d;
            if (isSpotClear(cx, cz)) {
              return [cx, cz];
            }
          }
        }
        // Fallback: guaranteed valid right where the player is standing (never flung into walls/furniture!)
        return [px, pz];
      };

      if (state.activeSportGear === 'patin') {
        const [dropX, dropZ] = pickSafeDropSpot(0.56, 0.44, state.parkedScooter);
        return {
          activeSportGear: 'none',
          parkedPatin: {
            x: dropX,
            y: snapFloorY,
            z: dropZ,
            rotY: livePlayerTransform.rotY,
            colorId: state.selectedPatinColor
          },
          nearbyParkedPatin: true,
          lastToast: 'Đã tháo Giầy trượt Patin đặt xuống sàn — lại gần để mang lại.'
        };
      }
      if (state.activeSportGear === 'kick_scooter') {
        const [dropX, dropZ] = pickSafeDropSpot(0.74, 0.64, state.parkedPatin);
        return {
          activeSportGear: 'none',
          parkedScooter: {
            x: dropX,
            y: snapFloorY,
            z: dropZ,
            rotY: livePlayerTransform.rotY,
            colorId: state.selectedKickScooterColor
          },
          nearbyParkedScooter: true,
          lastToast: 'Đã dựng Xe Scooter lại trên sàn — lại gần để lên xe tiếp.'
        };
      }
      return {
        activeSportGear: 'none',
        lastToast: state.lastToast
      };
    }),

  // =========================================================================
  // INTERACTIVE ATM CASH CORNER & 4 HALL SECURITY GUARDS
  // =========================================================================
  nearbyAtmBayIndex: null,
  nearbyAtmDamageLevel: 0,
  nearbyAtmDispensedVnd: 0,
  nearbyAtmFloorCashId: null,
  atmModalOpen: false,
  atmModalBayIndex: null,
  atmAlarmActive: false,
  atmAlarmOriginX: -61.48,
  atmAlarmOriginZ: 15.0,
  securityGuardPhase: 'idle',
  activeSecurityGuardId: null,
  securityFineVnd: 5_000_000,

  addWalletBalance: (deltaVnd, toast) =>
    set((state) => ({
      walletBalance: Math.max(0, state.walletBalance + Math.round(deltaVnd)),
      lastToast: toast ?? state.lastToast
    })),

  setAtmProximity: (bayIndex, damageLevel, dispensedVnd, floorCashId) =>
    set((state) => {
      if (
        state.nearbyAtmBayIndex === bayIndex &&
        state.nearbyAtmDamageLevel === damageLevel &&
        state.nearbyAtmDispensedVnd === dispensedVnd &&
        state.nearbyAtmFloorCashId === floorCashId
      ) {
        return state;
      }
      return {
        nearbyAtmBayIndex: bayIndex,
        nearbyAtmDamageLevel: damageLevel,
        nearbyAtmDispensedVnd: dispensedVnd,
        nearbyAtmFloorCashId: floorCashId
      };
    }),

  openAtmModal: (bayIndex) =>
    set((state) => {
      if (
        state.carBoardingState !== 'outside' ||
        state.isRidingScooter ||
        state.activeSportGear !== 'none'
      ) {
        return { lastToast: 'Hãy xuống xe trước khi dùng cây ATM!' };
      }
      const targetIdx = bayIndex ?? state.nearbyAtmBayIndex;
      if (targetIdx === null || targetIdx === undefined) return state;
      const bay = getAtmBayState(targetIdx);
      if (bay && bay.damageLevel >= 3) {
        return {
          lastToast: 'Cây ATM này đã bị đập vỡ hộp, không thể đút thẻ được nữa!'
        };
      }
      soundManager.playMoneyInsert();
      return {
        atmModalOpen: true,
        atmModalBayIndex: targetIdx,
        isShopDrawerOpen: false,
        lastToast: `Đã đút thẻ vào máy ${ATM_BAY_SPECS[targetIdx]?.bankLabel ?? 'ATM'} — nhập số tiền (Triệu VNĐ).`
      };
    }),

  closeAtmModal: () => set({ atmModalOpen: false }),

  confirmAtmWithdraw: (amountMillions) => {
    const state = get();
    const targetIdx = state.atmModalBayIndex ?? state.nearbyAtmBayIndex;
    if (targetIdx === null || targetIdx === undefined) return false;
    const clampedMillions = Math.max(0.5, Math.min(50, Math.round(amountMillions * 2) / 2));
    const amountVnd = Math.round(clampedMillions * 1_000_000);
    const totalDispensed = dispenseCashOnAtmBay(targetIdx, amountVnd);
    const billsCount = Math.max(1, Math.round(amountVnd / 500_000));
    soundManager.playMoneyInsert();
    set({
      atmModalOpen: false,
      nearbyAtmDispensedVnd: totalDispensed,
      lastToast: `ATM nhả ${billsCount} tờ 500.000₫ (${(amountVnd / 1_000_000).toLocaleString('vi-VN')} Triệu VNĐ) lên thành gờ — bấm "Nhận tiền"!`
    });
    return true;
  },

  collectAtmDispensedCash: (bayIndex) => {
    const state = get();
    const targetIdx = bayIndex ?? state.nearbyAtmBayIndex;
    if (targetIdx === null || targetIdx === undefined) return;
    const spec = ATM_BAY_SPECS[targetIdx];
    const bay = getAtmBayState(targetIdx);
    if (!spec || !bay || bay.dispensedVnd <= 0) return;

    triggerWorldItemPickup({
      x: spec.worldX + 0.08,
      y: spec.ledgeY,
      z: spec.worldZ,
      hand: 'right',
      onGrab: () => {
        const collected = collectCashFromAtmBay(targetIdx);
        if (collected <= 0) return;
        soundManager.playMoneyInsert();
        set((curr) => ({
          walletBalance: curr.walletBalance + collected,
          nearbyAtmDispensedVnd: 0,
          lastToast: `Đã cầm ${collected.toLocaleString('vi-VN')}₫ đút vào túi quần! (+${(collected / 1_000_000).toLocaleString('vi-VN')} Triệu)`
        }));
      }
    });
  },

  kickNearbyAtm: (bayIndex) => {
    const state = get();
    if (
      state.carBoardingState !== 'outside' ||
      state.isRidingScooter ||
      state.activeSportGear !== 'none'
    ) {
      set({ lastToast: 'Hãy xuống xe trước khi đá cây ATM!' });
      return;
    }
    const targetIdx = bayIndex ?? state.nearbyAtmBayIndex;
    if (targetIdx === null || targetIdx === undefined) return;
    const spec = ATM_BAY_SPECS[targetIdx];
    if (!spec) return;

    // Trigger player's explosive high front kick aimed directly at the ATM bay
    triggerPlayerCombatMove('kick', null, { x: spec.worldX, z: spec.worldZ });
    soundManager.playDoorKickSmash();

    const result = kickAtmBayDamage(targetIdx);
    if (!result) return;

    const { newDamageLevel, spawnedBillsCount } = result;
    if (newDamageLevel === 1 || newDamageLevel === 3) {
      soundManager.playGlassShatter();
    }
    if (spawnedBillsCount > 0) {
      soundManager.playMoneyInsert();
    }

    // Activate mall ATM security siren & summon nearest hall entrance security guard
    soundManager.setShopAlarmSirenActive(true);

    const fineByLevel =
      newDamageLevel <= 1
        ? 3_000_000
        : newDamageLevel === 2
          ? 5_000_000
          : newDamageLevel === 3
            ? 7_500_000
            : 10_000_000;

    const stageLabel =
      newDamageLevel === 1
        ? 'Mức 1: Nứt màn hình! Còi báo động hú vang — bảo vệ sảnh đang chạy tới!'
        : newDamageLevel === 2
          ? 'Mức 2: Cây ATM bốc khói nghi ngút! Còi báo động kêu inh ỏi!'
          : newDamageLevel === 3
            ? 'Mức 3: Vỡ hộp két sắt ATM! Đá thêm phát nữa để tiền rơi ra!'
            : spawnedBillsCount > 0
              ? `Mức 4: Vỡ tung khay tiền! ${spawnedBillsCount} tờ 500.000₫ rơi vãi ra sàn — bấm "Nhặt" nhanh!`
              : 'Cây ATM đã vỡ bung — nhặt tiền 500.000₫ dưới sàn ngay!';

    set((curr) => ({
      atmModalOpen: false,
      nearbyAtmDamageLevel: newDamageLevel,
      atmAlarmActive: true,
      atmAlarmOriginX: spec.worldX,
      atmAlarmOriginZ: spec.worldZ,
      securityFineVnd: Math.max(curr.securityFineVnd, fineByLevel),
      securityGuardPhase:
        curr.securityGuardPhase === 'idle' ? 'chasing' : curr.securityGuardPhase,
      lastToast: stageLabel
    }));
  },

  pickupAtmFloorCash: () => {
    const px = livePlayerTransform.x;
    const pz = livePlayerTransform.z;
    const nearest = findNearestFloorBill(px, pz, 2.6);
    if (!nearest) {
      set({ nearbyAtmFloorCashId: null });
      return;
    }

    triggerWorldItemPickup({
      x: nearest.worldX,
      y: 0.04,
      z: nearest.worldZ,
      hand: 'right',
      onGrab: () => {
        const picked = pickupRandomFloorBillsNear(livePlayerTransform.x, livePlayerTransform.z, 2.8);
        if (!picked) {
          set({ nearbyAtmFloorCashId: null });
          return;
        }
        soundManager.playMoneyInsert();
        const nextNearest = findNearestFloorBill(livePlayerTransform.x, livePlayerTransform.z, 2.45);
        set((curr) => ({
          walletBalance: curr.walletBalance + picked.totalVnd,
          nearbyAtmFloorCashId: nextNearest ? nextNearest.id : null,
          lastToast: `Cúi nhặt được ${picked.pickedBills} tờ 500.000₫ (+${picked.totalVnd.toLocaleString('vi-VN')}₫)!`
        }));
      }
    });
  },

  setSecurityGuardPhase: (phase, guardId, fineVnd) =>
    set((state) => ({
      securityGuardPhase: phase,
      activeSecurityGuardId: guardId !== undefined ? guardId : state.activeSecurityGuardId,
      securityFineVnd: fineVnd !== undefined ? fineVnd : state.securityFineVnd
    })),

  paySecurityFine: () => {
    const state = get();
    const paid = Math.min(state.walletBalance, state.securityFineVnd);
    soundManager.setShopAlarmSirenActive(false);
    soundManager.playMoneyInsert();
    resetDamagedAtms();
    set({
      walletBalance: Math.max(0, state.walletBalance - paid),
      atmAlarmActive: false,
      securityGuardPhase: 'idle',
      activeSecurityGuardId: null,
      activeAngryNpcId:
        state.activeAngryNpcId && state.activeAngryNpcId.startsWith('hall_guard_')
          ? null
          : state.activeAngryNpcId,
      securityFineVnd: 5_000_000,
      nearbyAtmDamageLevel: 0,
      lastToast:
        paid > 0
          ? `Đã nộp phạt ${paid.toLocaleString('vi-VN')}₫ cho Bảo vệ An ninh! Còi báo động đã tắt.`
          : 'Bảo vệ lập biên bản cảnh cáo và thả đi! Còi báo động đã tắt.'
    });
  },

  fightSecurityGuard: () => {
    const state = get();
    const guardId = state.activeSecurityGuardId || 'hall_guard_west';
    liveCombatBus.activeNpcId = guardId;
    set({
      securityGuardPhase: 'fighting',
      activeAngryNpcId: guardId,
      lastToast: 'Bạn chọn Đánh trả Bảo vệ An ninh! Đánh 3 phát để hạ gục xuống sàn!'
    });
  },

  clearAtmAlarm: (toast) => {
    soundManager.setShopAlarmSirenActive(false);
    set((state) => ({
      atmAlarmActive: false,
      securityGuardPhase: 'idle',
      activeSecurityGuardId: null,
      activeAngryNpcId:
        state.activeAngryNpcId && state.activeAngryNpcId.startsWith('hall_guard_')
          ? null
          : state.activeAngryNpcId,
      lastToast: toast ?? state.lastToast
    }));
  },

  arcadeTokens: 0,
  nearbyTokenBar: false,
  tokenBarModalOpen: false,
  nearbyArcadeSeatId: null,
  seatedArcadeSeatId: null,
  nearbyFishSeatId: null,
  seatedFishSeatId: null,
  fishInsertedCoins: 0,
  isFishShooterOpen: false,
  nearbyGunCabinetId: null,
  activeGunCabinetId: null,
  nearbyClawZoneId: null,
  activeClawZoneId: null,
  nearbyBilliardsTable: false,
  isBilliardsOpen: false,
  activeBilliardsNpcIndex: Math.floor(Math.random() * 4),
  wonPlushies: [],

  setGameCenterProximity: (nearBar, arcadeSeatId, gunCabinetId = null, clawZoneId = null) =>
    set((state) => {
      if (
        state.nearbyTokenBar === nearBar &&
        state.nearbyArcadeSeatId === arcadeSeatId &&
        state.nearbyGunCabinetId === gunCabinetId &&
        state.nearbyClawZoneId === clawZoneId
      ) {
        return state;
      }
      return {
        nearbyTokenBar: nearBar,
        nearbyArcadeSeatId: arcadeSeatId,
        nearbyFishSeatId: arcadeSeatId && arcadeSeatId.startsWith('fish-table-') ? arcadeSeatId : null,
        nearbyGunCabinetId: gunCabinetId,
        nearbyClawZoneId: clawZoneId
      };
    }),

  openTokenBarModal: () => set({ tokenBarModalOpen: true }),
  closeTokenBarModal: () => set({ tokenBarModalOpen: false }),

  buyArcadeTokens: (qty) => {
    const count = Math.min(5000, Math.max(50, Math.floor(qty)));
    const cost = count * 5000;
    const state = get();
    if (state.walletBalance < cost) {
      set({
        lastToast: `Ví không đủ tiền! Cần ${cost.toLocaleString('vi-VN')}đ để mua ${count.toLocaleString('vi-VN')} Xèng.`
      });
      return false;
    }
    soundManager.playSalonCompleteChime();
    set({
      walletBalance: state.walletBalance - cost,
      arcadeTokens: state.arcadeTokens + count,
      lastToast: `Đã mua ${count.toLocaleString('vi-VN')} Xèng (${cost.toLocaleString('vi-VN')}đ). Hiện có ${(state.arcadeTokens + count).toLocaleString('vi-VN')} Xèng!`
    });
    return true;
  },

  sitAtArcadeSeat: (seatId) => {
    if (get().activeSportGear !== 'none') {
      set({ lastToast: 'Hãy xuống khỏi Patin / Xe Scooter trước khi ngồi chơi game!' });
      return;
    }
    soundManager.playPlateRollTick();
    const isFish = seatId.startsWith('fish-table-');
    set({
      seatedArcadeSeatId: seatId,
      seatedFishSeatId: isFish ? seatId : null,
      moveInput: { x: 0, y: 0 },
      tokenBarModalOpen: false,
      lastToast: 'Đã ngồi ghế máy chơi game! Bấm "Đút Xèng" để bắt đầu lượt chơi.'
    });
  },

  standUpFromArcadeSeat: () => {
    soundManager.playPlateRollTick();
    set({
      seatedArcadeSeatId: null,
      seatedFishSeatId: null,
      isFishShooterOpen: false,
      activeGunCabinetId: null,
      activeClawZoneId: null,
      moveInput: { x: 0, y: 0 }
    });
  },

  insertTokenAndPlaySeatedMachine: () => {
    const state = get();
    const seatId = state.seatedArcadeSeatId ?? state.seatedFishSeatId;
    if (!seatId) {
      set({ lastToast: 'Hãy ngồi xuống ghế đôn trước máy game để Đút Xèng!' });
      return false;
    }
    if (seatId.startsWith('bar-stool-')) {
      set({ tokenBarModalOpen: true });
      return true;
    }
    if (state.arcadeTokens < 1) {
      set({
        lastToast: 'Bạn chưa có Xèng! Hãy bấm "Đứng lên" và lại Quầy bán Xèng mua (5.000đ / 1 Xèng).'
      });
      return false;
    }
    soundManager.playSalonCompleteChime();
    if (seatId.startsWith('fish-table-')) {
      const entryTokens = state.arcadeTokens >= 10 ? 10 : 1;
      set({
        arcadeTokens: state.arcadeTokens - entryTokens,
        fishInsertedCoins: state.fishInsertedCoins + entryTokens * 1000,
        isFishShooterOpen: true,
        tokenBarModalOpen: false
      });
      return true;
    }
    if (seatId.startsWith('gun-cabinet-')) {
      const cabId = seatId.replace(/-seat$/, '');
      set({
        arcadeTokens: state.arcadeTokens - 1,
        activeGunCabinetId: cabId,
        tokenBarModalOpen: false
      });
      return true;
    }
    if (seatId.startsWith('claw-zone-')) {
      const zoneId = seatId.replace(/-seat$/, '');
      set({
        arcadeTokens: state.arcadeTokens - 1,
        activeClawZoneId: zoneId,
        tokenBarModalOpen: false
      });
      return true;
    }
    return false;
  },

  sitAtFishArcadeSeat: (seatId) => {
    get().sitAtArcadeSeat(seatId);
  },

  standUpFromFishArcadeSeat: () => {
    get().standUpFromArcadeSeat();
  },

  insertTokenToFishMachine: (qty = 1) => {
    const count = Math.max(1, Math.floor(qty));
    const state = get();
    if (state.arcadeTokens < count) {
      set({
        lastToast: 'Bạn chưa có đủ Xèng! Hãy lại Quầy bán Xèng mua với giá 5.000đ / 1 Xèng.'
      });
      return false;
    }
    const addedCoins = count * 1000;
    soundManager.playPlateRollTick();
    set({
      arcadeTokens: state.arcadeTokens - count,
      fishInsertedCoins: state.fishInsertedCoins + addedCoins,
      lastToast: `Đã nạp ${count} Xèng (+${addedCoins.toLocaleString('vi-VN')} Đạn thường)!`
    });
    return true;
  },

  openFishShooterGame: () => {
    const state = get();
    if (state.fishInsertedCoins <= 0) {
      set({
        lastToast: 'Hãy bấm "Đút Xèng" trước khi nhấn PLAY!'
      });
      return;
    }
    soundManager.playSalonCompleteChime();
    set({ isFishShooterOpen: true });
  },

  closeFishShooterGame: (remainingCoins) => {
    set((state) => ({
      isFishShooterOpen: false,
      fishInsertedCoins:
        typeof remainingCoins === 'number' ? Math.max(0, Math.floor(remainingCoins)) : state.fishInsertedCoins
    }));
  },

  openGunArcadeGame: (cabinetId) => {
    soundManager.playPlateRollTick();
    set({ activeGunCabinetId: cabinetId, tokenBarModalOpen: false });
  },

  closeGunArcadeGame: () => {
    set({ activeGunCabinetId: null });
  },

  openClawMachineGame: (zoneId) => {
    soundManager.playPlateRollTick();
    set({ activeClawZoneId: zoneId, tokenBarModalOpen: false });
  },

  closeClawMachineGame: () => {
    set({ activeClawZoneId: null });
  },

  setNearbyBilliardsTable: (near) =>
    set((state) => (state.nearbyBilliardsTable === near ? state : { nearbyBilliardsTable: near })),

  openBilliardsGame: () => {
    soundManager.playSalonCompleteChime();
    set({
      isBilliardsOpen: true,
      tokenBarModalOpen: false,
      moveInput: { x: 0, y: 0 }
    });
  },

  closeBilliardsGame: () => {
    set((state) => ({
      isBilliardsOpen: false,
      // Rotate to a random challenger NPC after finishing or leaving so the table always feels alive
      activeBilliardsNpcIndex: (state.activeBilliardsNpcIndex + 1) % 4,
      moveInput: { x: 0, y: 0 }
    }));
  },

  collectWonPlushie: (plushie) => {
    soundManager.playSalonCompleteChime();
    set((state) => {
      const next = [
        ...state.wonPlushies,
        { uid: `plush-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, ...plushie }
      ];
      return {
        wonPlushies: next,
        lastToast: `🧸 Đã nhặt ${plushie.emoji} ${plushie.name} vào túi! (Tổng: ${next.length} thú cưng)`
      };
    });
  },

  spendArcadeToken: (qty = 1) => {
    const count = Math.max(1, Math.floor(qty));
    const state = get();
    if (state.arcadeTokens < count) {
      set({ lastToast: 'Bạn cần mua thêm Xèng tại Quầy bán Xèng (5.000đ / 1 Xèng)!' });
      return false;
    }
    soundManager.playPlateRollTick();
    set({ arcadeTokens: state.arcadeTokens - count });
    return true;
  },

  awardArcadeTokens: (qty, reason) => {
    const count = Math.max(1, Math.floor(qty));
    soundManager.playSalonCompleteChime();
    set((state) => ({
      arcadeTokens: state.arcadeTokens + count,
      lastToast: reason ?? `🎉 Bạn vừa kiếm được +${count} Xèng thưởng!`
    }));
  }
}));

if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __aeonStore?: typeof useGameStore }).__aeonStore = useGameStore;
}

const syncNpcSuppressionBus = (state: ReturnType<typeof useGameStore.getState>) => {
  liveNpcSuppressionState.inCar = state.carBoardingState !== 'outside';
  liveNpcSuppressionState.isMirrorMode = state.isMirrorMode;
  liveNpcSuppressionState.mirrorShopId = state.mirrorShopId;
  liveNpcSuppressionState.isSportMirrorMode = state.isSportMirrorMode;
  liveNpcSuppressionState.playerX = state.playerPosition[0];
  liveNpcSuppressionState.playerZ = state.playerPosition[2];
};
syncNpcSuppressionBus(useGameStore.getState());
useGameStore.subscribe(syncNpcSuppressionBus);
