import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useGameStore } from '../store/useGameStore';
import { useActiveMallFloor } from '../scene/MallLodEngine';
import { useCharacterProfileStore } from '../store/characterProfileStore';
import { CharacterProfileModal } from './CharacterProfileModal';
import { soundManager } from '../audio/soundManager';
import { logout } from '../auth/authService';
import { LIVE_NPC_COLLIDERS, SHOPS_LAYOUT } from '../scene/mallLayout';
import {
  liveCombatBus,
  triggerPlayerCombatMove,
  triggerWorldItemPickup
} from '../scene/combatState';
import { CAFE_TABLETOP_Y, getCafeSeatById } from '../scene/cafeState';
import { BAKERY_TABLETOP_Y, getBakerySeatById } from '../scene/bakeryDiningState';
import { getMassageChairById, liveMassageState } from '../scene/massageState';
import { liveCarState } from '../scene/carState';
import {
  VINFAST_SALESMAN_POS,
  getScooterCurrentWorldPos,
  liveScooterState
} from '../scene/vinfastState';
import { livePlayerTransform } from '../scene/characterRefinement';
import {
  WINMART_CARRIER_PICKUP_TARGETS,
  getActiveWinMartCheckoutLane,
  getWinMartProductsByZone,
  getWinMartZoneById
} from '../scene/winmartState';
import {
  ELEVATOR_CABIN_A_RECT,
  callElevatorToFloor,
  commandElevatorGoTo,
  getFountainSeatById,
  liveEscalatorState,
  openElevatorDoorsNow,
  startEscalatorRide,
  subscribeEscalatorState
} from '../scene/verticalTransportState';
import { HudActionIcon } from './HudActionIcons';
import { BBQ_MENU_ITEMS, getBbqSeatById, getBbqTableById } from '../scene/bbqState';
import { getRestroomSinkById, getRestroomStallById } from '../scene/restroomState';
import {
  KICK_SCOOTER_PALETTES,
  PATIN_PALETTES,
  SPORT_BOXING_BAG_STATION,
  SPORT_GYM_BENCH_STATION,
  SPORT_MIRROR_STATION,
  SPORT_SHOP_CATALOG,
  SPORT_SPIN_BIKE_STATION,
  SPORT_TREADMILL_STATION,
  SPORT_TRYON_CATALOG,
  SPORT_TRYON_SLOT_LABELS,
  liveSportGearState,
  liveSportGymState,
  triggerBoxingBagPunch,
  type SportCatalogCategory,
  type SportTryOnSlot
} from '../scene/sportGearState';
import {
  BAKERY_MENU_CATALOG,
  type BakeryCategoryId
} from '../scene/bakeryShopData';
import { subscribeSpatialLoading } from '../scene/spatialLoadingState';
import { CroppedPhotoFrame, MenuCategoryIcon, resolveGroupIconKey } from './MenuVisuals';
import { SalonServiceModal } from './SalonServiceModal';
import { AtmWithdrawModal } from './AtmWithdrawModal';
import { TokenBarModal } from './TokenBarModal';
import { FishShooterModal } from './FishShooterModal';
import { GunStrikeModal } from './GunStrikeModal';
import { ClawMachineModal } from './ClawMachineModal';
import { BilliardsModal } from './BilliardsModal';
import {
  fireAk47Shot,
  liveFloor2State,
  mountFloor2Ride,
  pickupAk47,
  requestFloor2Dismount,
  startFloor2Flight,
  subscribeFloor2State,
  toggleHolsterAk47
} from '../scene/floor2FlightAndWeaponState';
import { VillaApartmentHUD } from './VillaApartmentHUD';
import {
  getApartmentSpecByCode,
  getVillaUIVersion,
  liveVillaState,
  openAndEnterFloor4Apartment,
  subscribeVillaUI
} from '../scene/villaApartmentState';
import {
  BAR_DRINK_MENU,
  findNearbyArcadeMachineSeats,
  getArcadeMachineSeatById,
  getClawZoneById,
  getFishArcadeSeatById,
  getGunCabinetById,
  getShortArcadeGameLabel,
  placeBarDrinkOnCounter,
  type BarDrinkDef
} from '../scene/gameCenterState';
import {
  claimTrayPlushie,
  getAnyTrayPlushieForZone,
  getClawUIVersion,
  playClawSfx,
  subscribeClawUI
} from '../scene/clawLiveState';
import { ATM_BAY_SPECS, findNearestFloorBill } from '../scene/atmState';
import { getSalonStationById } from '../scene/salonState';
import type { CatalogItem, OutfitSlot, ShopId } from '../types/catalog';

const SLOT_LABELS: Record<OutfitSlot, string> = {
  top: 'Áo',
  bottom: 'Quần / Váy',
  shoes: 'Giày dép',
  hat: 'Mũ / Nón',
  glasses: 'Kính mắt',
  bag: 'Túi xách',
  accessory: 'Trang sức',
  hair: 'Kiểu tóc',
  skincare: 'Dưỡng da',
  nails: 'Sơn móng'
};

const MIRROR_PICKER_SLOTS: Array<{ key: 'all' | OutfitSlot; label: string }> = [
  { key: 'all', label: 'Tất cả' },
  { key: 'hat', label: 'Mũ / Nón' },
  { key: 'top', label: 'Áo' },
  { key: 'bottom', label: 'Quần / Váy' },
  { key: 'shoes', label: 'Giày dép' },
  { key: 'bag', label: 'Túi xách' },
  { key: 'glasses', label: 'Kính mắt' },
  { key: 'accessory', label: 'Trang sức' },
  { key: 'hair', label: 'Kiểu tóc' },
  { key: 'nails', label: 'Sơn móng' },
  { key: 'skincare', label: 'Dưỡng da' }
];

const CAFE_CATEGORY_LABELS: Record<string, string> = {
  coffee: 'Cà Phê Phin',
  phindi: 'PhinDi',
  tea: 'Trà',
  freeze: 'Freeze',
  pastry: 'Bánh Ngọt',
  banhmi: 'Bánh Mì Que',
  smoothie: 'Sinh tố',
  juice: 'Nước ép',
  milk_tea: 'Trà sữa',
  sunflower: 'Hướng dương'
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

  if (item.slot === 'shoes') {
    return `Cỡ: ${sizes.join(' · ')}`;
  }
  if (isFreeSlot || (sizes.length === 1 && sizes[0] === 'Freesize')) {
    return 'Kích cỡ: Freesize';
  }
  return `Size: ${sizes.join(' · ')}`;
}

function formatChosenSizeChip(item: CatalogItem, chosenSize?: string): string {
  const isFreeSlot =
    item.slot === 'accessory' || item.slot === 'hat' || item.slot === 'glasses' || item.slot === 'bag';
  const sz = chosenSize ?? item.chosenSize ?? item.defaultSize ?? (item.slot === 'shoes' ? '37' : 'M');
  if (item.slot === 'shoes') return `Cỡ ${sz}`;
  if (isFreeSlot || sz === 'Freesize') return 'Freesize';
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
  const toggleTryOnItem = useGameStore((s) => s.toggleTryOnItem);
  const resetOutfit = useGameStore((s) => s.resetOutfit);
  const isMirrorMode = useGameStore((s) => s.isMirrorMode);
  const mirrorShopId = useGameStore((s) => s.mirrorShopId);
  const isClearMirrorView = useGameStore((s) => s.isClearMirrorView);
  const setMirrorMode = useGameStore((s) => s.setMirrorMode);
  const stepMirrorCameraElevation = useGameStore((s) => s.stepMirrorCameraElevation);
  const rotateMirrorCharacterQuarter = useGameStore((s) => s.rotateMirrorCharacterQuarter);
  const selectedCharacterId = useGameStore((s) => s.selectedCharacterId);
  const activeFloor = useActiveMallFloor();
  const authUser = useGameStore((s) => s.authUser);
  const activeCharacterProfile = useGameStore((s) => s.activeCharacterProfile);
  const reopenCharacterSelection = useGameStore((s) => s.reopenCharacterSelection);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [showCharacterProfile, setShowCharacterProfile] = useState(false);
  const tickActiveVitals = useCharacterProfileStore((s) => s.tickActiveVitals);
  const recordLogoutSnapshot = useCharacterProfileStore((s) => s.recordLogoutSnapshot);

  useEffect(() => {
    const timer = window.setInterval(() => {
      tickActiveVitals(selectedCharacterId);
    }, 60000);
    const onUnload = () => recordLogoutSnapshot(selectedCharacterId);
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('pagehide', onUnload);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('pagehide', onUnload);
    };
  }, [recordLogoutSnapshot, selectedCharacterId, tickActiveVitals]);
  const isCharacterView = useGameStore((s) => s.isCharacterView);
  const setCharacterView = useGameStore((s) => s.setCharacterView);
  const walletBalance = useGameStore((s) => s.walletBalance);
  const purchasedBagItems = useGameStore((s) => s.purchasedBagItems);
  const lastToast = useGameStore((s) => s.lastToast);
  const setToast = useGameStore((s) => s.setToast);
  const nearbyNpc = useGameStore((s) => s.nearbyNpc);
  const activeNpcDialog = useGameStore((s) => s.activeNpcDialog);
  const setActiveNpcDialog = useGameStore((s) => s.setActiveNpcDialog);
  const currentZoneName = useGameStore((s) => s.currentZoneName);
  const isInsideShop = useGameStore((s) => s.isInsideShop);
  const nearbyMirrorShopId = useGameStore((s) => s.nearbyMirrorShopId);
  const activeAngryNpcId = useGameStore((s) => s.activeAngryNpcId);
  const nearbyFightableNpcId = useGameStore((s) => s.nearbyFightableNpcId);
  const enterCombatWithNpc = useGameStore((s) => s.enterCombatWithNpc);
  const nearbyMirrorNpc = useGameStore((s) => s.nearbyMirrorNpc);
  const nearbyPgNpc = useGameStore((s) => s.nearbyPgNpc);
  const shopliftPhase = useGameStore((s) => s.shopliftPhase);
  const resolveShopliftReturn = useGameStore((s) => s.resolveShopliftReturn);
  const resolveShopliftRobbery = useGameStore((s) => s.resolveShopliftRobbery);
  const nearbyAtmBayIndex = useGameStore((s) => s.nearbyAtmBayIndex);
  const nearbyAtmDamageLevel = useGameStore((s) => s.nearbyAtmDamageLevel);
  const nearbyAtmDispensedVnd = useGameStore((s) => s.nearbyAtmDispensedVnd);
  const nearbyAtmFloorCashId = useGameStore((s) => s.nearbyAtmFloorCashId);
  const securityGuardPhase = useGameStore((s) => s.securityGuardPhase);
  const securityFineVnd = useGameStore((s) => s.securityFineVnd);
  const openAtmModal = useGameStore((s) => s.openAtmModal);
  const collectAtmDispensedCash = useGameStore((s) => s.collectAtmDispensedCash);
  const kickNearbyAtm = useGameStore((s) => s.kickNearbyAtm);
  const pickupAtmFloorCash = useGameStore((s) => s.pickupAtmFloorCash);
  const paySecurityFine = useGameStore((s) => s.paySecurityFine);
  const fightSecurityGuard = useGameStore((s) => s.fightSecurityGuard);
  const nearbyMassageChairId = useGameStore((s) => s.nearbyMassageChairId);
  const nearbyOccupiedChairId = useGameStore((s) => s.nearbyOccupiedChairId);
  const yankNpcFromMassageChair = useGameStore((s) => s.yankNpcFromMassageChair);
  const seatedMassageChairId = useGameStore((s) => s.seatedMassageChairId);
  const massagePaymentOpen = useGameStore((s) => s.massagePaymentOpen);
  const massageActiveUntil = useGameStore((s) => s.massageActiveUntil);
  const sitOnMassageChair = useGameStore((s) => s.sitOnMassageChair);
  const standUpFromMassageChair = useGameStore((s) => s.standUpFromMassageChair);
  const setMassagePaymentOpen = useGameStore((s) => s.setMassagePaymentOpen);
  const insertMassageMoney = useGameStore((s) => s.insertMassageMoney);
  const nearbySalonStationId = useGameStore((s) => s.nearbySalonStationId);
  const nearbyOccupiedSalonStationId = useGameStore((s) => s.nearbyOccupiedSalonStationId);
  const seatedSalonStationId = useGameStore((s) => s.seatedSalonStationId);
  const sitAtSalonStation = useGameStore((s) => s.sitAtSalonStation);
  const chaseSalonStationNpc = useGameStore((s) => s.chaseSalonStationNpc);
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
  const isVinFastModalOpen = useGameStore((s) => s.isVinFastModalOpen);
  const nearbyVinFastSalesman = useGameStore((s) => s.nearbyVinFastSalesman);
  const nearbyOwnedScooter = useGameStore((s) => s.nearbyOwnedScooter);
  const hasVinFastKey = useGameStore((s) => s.hasVinFastKey);
  const hasAllVinFastKeys = useGameStore((s) => s.hasAllVinFastKeys);
  const vinFastKeyBundleDropped = useGameStore((s) => s.vinFastKeyBundleDropped);
  const nearbyDroppedVinFastKeys = useGameStore((s) => s.nearbyDroppedVinFastKeys);
  const nearbyVinFastScooterColor = useGameStore((s) => s.nearbyVinFastScooterColor);
  const pickupVinFastKeyBundle = useGameStore((s) => s.pickupVinFastKeyBundle);
  const vinFastUnlocked = useGameStore((s) => s.vinFastUnlocked);
  const vinFastPurchasedColor = useGameStore((s) => s.vinFastPurchasedColor);
  const isRidingScooter = useGameStore((s) => s.isRidingScooter);
  const openVinFastModal = useGameStore((s) => s.openVinFastModal);
  const unlockVinFastScooter = useGameStore((s) => s.unlockVinFastScooter);
  const mountVinFastScooter = useGameStore((s) => s.mountVinFastScooter);
  const dismountVinFastScooter = useGameStore((s) => s.dismountVinFastScooter);
  const carriedCafeOrder = useGameStore((s) => s.carriedCafeOrder);
  const tablePlacedCafeOrder = useGameStore((s) => s.tablePlacedCafeOrder);
  const nearbyPlacedCafeOrder = useGameStore((s) => s.nearbyPlacedCafeOrder);
  const nearbyCafeSeatId = useGameStore((s) => s.nearbyCafeSeatId);
  const seatedCafeSeatId = useGameStore((s) => s.seatedCafeSeatId);
  const isCafePhoneBrowsing = useGameStore((s) => s.isCafePhoneBrowsing);
  const sitAtCafeSeat = useGameStore((s) => s.sitAtCafeSeat);
  const standUpFromCafeSeat = useGameStore((s) => s.standUpFromCafeSeat);
  const placeCafeOrderOnTable = useGameStore((s) => s.placeCafeOrderOnTable);
  const pickupTableCafeOrder = useGameStore((s) => s.pickupTableCafeOrder);
  const toggleCafePhoneBrowsing = useGameStore((s) => s.toggleCafePhoneBrowsing);
  const sipCafeDrink = useGameStore((s) => s.sipCafeDrink);
  const nearbyWinMartCartBay = useGameStore((s) => s.nearbyWinMartCartBay);
  const winMartCarrier = useGameStore((s) => s.winMartCarrier);
  const winMartFetchCarrier = useGameStore((s) => s.winMartFetchCarrier);
  const setWinMartCarrier = useGameStore((s) => s.setWinMartCarrier);
  const startFetchingWinMartCarrier = useGameStore((s) => s.startFetchingWinMartCarrier);
  const nearbyWinMartZoneId = useGameStore((s) => s.nearbyWinMartZoneId);
  const activeWinMartZoneModal = useGameStore((s) => s.activeWinMartZoneModal);
  const openWinMartZoneModal = useGameStore((s) => s.openWinMartZoneModal);
  const closeWinMartZoneModal = useGameStore((s) => s.closeWinMartZoneModal);
  const winMartBasketItems = useGameStore((s) => s.winMartBasketItems);
  const addWinMartItem = useGameStore((s) => s.addWinMartItem);
  const setWinMartItemQty = useGameStore((s) => s.setWinMartItemQty);
  const winMartCheckoutPhase = useGameStore((s) => s.winMartCheckoutPhase);
  const winMartScannedItems = useGameStore((s) => s.winMartScannedItems);
  const nearbyWinMartCheckout = useGameStore((s) => s.nearbyWinMartCheckout);
  const startWinMartCheckout = useGameStore((s) => s.startWinMartCheckout);
  const payWinMartByCard = useGameStore((s) => s.payWinMartByCard);
  const pickupWinMartBag = useGameStore((s) => s.pickupWinMartBag);
  const carryingWinMartBag = useGameStore((s) => s.carryingWinMartBag);
  const dropWinMartBag = useGameStore((s) => s.dropWinMartBag);
  const droppedCarriedBags = useGameStore((s) => s.droppedCarriedBags);
  const nearbyDroppedCarriedBags = useGameStore((s) => s.nearbyDroppedCarriedBags);
  const dropCarriedBagsForCombat = useGameStore((s) => s.dropCarriedBagsForCombat);
  const pickupDroppedCarriedBags = useGameStore((s) => s.pickupDroppedCarriedBags);
  const nearbyFountainSeatId = useGameStore((s) => s.nearbyFountainSeatId);
  const seatedFountainSeatId = useGameStore((s) => s.seatedFountainSeatId);
  const sitAtFountainSeat = useGameStore((s) => s.sitAtFountainSeat);
  const standUpFromFountainSeat = useGameStore((s) => s.standUpFromFountainSeat);
  const elevatorHudState = useGameStore((s) => s.elevatorHudState);
  const [escTick, setEscTick] = useState(0);
  useEffect(() => subscribeEscalatorState(() => setEscTick((v) => v + 1)), []);
  void escTick;
  useSyncExternalStore(subscribeVillaUI, getVillaUIVersion, getVillaUIVersion);
  const winMartEntryPromptOpen = useGameStore((s) => s.winMartEntryPromptOpen);
  const dismissWinMartEntryPrompt = useGameStore((s) => s.dismissWinMartEntryPrompt);
  const nearbyBbqSeatId = useGameStore((s) => s.nearbyBbqSeatId);
  const nearbyOccupiedBbqTableId = useGameStore((s) => s.nearbyOccupiedBbqTableId);
  const seatedBbqSeatId = useGameStore((s) => s.seatedBbqSeatId);
  const isBbqPhoneBrowsing = useGameStore((s) => s.isBbqPhoneBrowsing);
  const toggleBbqPhoneBrowsing = useGameStore((s) => s.toggleBbqPhoneBrowsing);
  const bbqMenuOpen = useGameStore((s) => s.bbqMenuOpen);
  const sitAtBbqSeat = useGameStore((s) => s.sitAtBbqSeat);
  const standUpFromBbqSeat = useGameStore((s) => s.standUpFromBbqSeat);
  const setBbqMenuOpen = useGameStore((s) => s.setBbqMenuOpen);
  const triggerBbqGrill = useGameStore((s) => s.triggerBbqGrill);
  const triggerBbqEat = useGameStore((s) => s.triggerBbqEat);
  const triggerBbqDrink = useGameStore((s) => s.triggerBbqDrink);
  const orderBbqDish = useGameStore((s) => s.orderBbqDish);
  const stealBbqFood = useGameStore((s) => s.stealBbqFood);
  const nearbyRestroomAction = useGameStore((s) => s.nearbyRestroomAction);
  const restroomToiletStallId = useGameStore((s) => s.restroomToiletStallId);
  const restroomToiletSeated = useGameStore((s) => s.restroomToiletSeated);
  const restroomHandWashActive = useGameStore((s) => s.restroomHandWashActive);
  const restroomKickActive = useGameStore((s) => s.restroomKickActive);
  const startRestroomHandWash = useGameStore((s) => s.startRestroomHandWash);
  const enterRestroomToilet = useGameStore((s) => s.enterRestroomToilet);
  const finishRestroomToilet = useGameStore((s) => s.finishRestroomToilet);
  const kickRestroomDoor = useGameStore((s) => s.kickRestroomDoor);
  const isSportShopModalOpen = useGameStore((s) => s.isSportShopModalOpen);
  const nearbySportShop = useGameStore((s) => s.nearbySportShop);
  const ownedSportItems = useGameStore((s) => s.ownedSportItems);
  const ownedPatinColors = useGameStore((s) => s.ownedPatinColors);
  const ownedKickScooterColors = useGameStore((s) => s.ownedKickScooterColors);
  const activeSportGear = useGameStore((s) => s.activeSportGear);
  const selectedPatinColor = useGameStore((s) => s.selectedPatinColor);
  const selectedKickScooterColor = useGameStore((s) => s.selectedKickScooterColor);
  const openSportShopModal = useGameStore((s) => s.openSportShopModal);
  const closeSportShopModal = useGameStore((s) => s.closeSportShopModal);
  const buySportProduct = useGameStore((s) => s.buySportProduct);
  const equipSportGear = useGameStore((s) => s.equipSportGear);
  const dismountSportGear = useGameStore((s) => s.dismountSportGear);
  const parkedPatin = useGameStore((s) => s.parkedPatin);
  const parkedScooter = useGameStore((s) => s.parkedScooter);
  const nearbyParkedPatin = useGameStore((s) => s.nearbyParkedPatin);
  const nearbyParkedScooter = useGameStore((s) => s.nearbyParkedScooter);
  const nearbySportTreadmill = useGameStore((s) => s.nearbySportTreadmill);
  const nearbySportGymBench = useGameStore((s) => s.nearbySportGymBench);
  const nearbySportSpinBike = useGameStore((s) => s.nearbySportSpinBike);
  const nearbySportMirror = useGameStore((s) => s.nearbySportMirror);
  const isSportMirrorMode = useGameStore((s) => s.isSportMirrorMode);
  const sportTryOnEquipped = useGameStore((s) => s.sportTryOnEquipped);
  const activeSportGymActivity = useGameStore((s) => s.activeSportGymActivity);
  const isSportGymPlaying = useGameStore((s) => s.isSportGymPlaying);
  const treadmillSpeedKmh = useGameStore((s) => s.treadmillSpeedKmh);
  const spinBikeSpeedKmh = useGameStore((s) => s.spinBikeSpeedKmh);
  const enterSportMirrorMode = useGameStore((s) => s.enterSportMirrorMode);
  const exitSportMirrorMode = useGameStore((s) => s.exitSportMirrorMode);
  const equipSportTryOn = useGameStore((s) => s.equipSportTryOn);
  const tryOnSportProductWalk = useGameStore((s) => s.tryOnSportProductWalk);
  const clearSportTryOnSlot = useGameStore((s) => s.clearSportTryOnSlot);
  const clearAllSportTryOn = useGameStore((s) => s.clearAllSportTryOn);
  const buySportTryOnItem = useGameStore((s) => s.buySportTryOnItem);
  const startTreadmill = useGameStore((s) => s.startTreadmill);
  const stopTreadmill = useGameStore((s) => s.stopTreadmill);
  const setTreadmillSpeedKmh = useGameStore((s) => s.setTreadmillSpeedKmh);
  const startSpinBike = useGameStore((s) => s.startSpinBike);
  const stopSpinBike = useGameStore((s) => s.stopSpinBike);
  const setSpinBikeSpeedKmh = useGameStore((s) => s.setSpinBikeSpeedKmh);
  const enterSportGymBench = useGameStore((s) => s.enterSportGymBench);
  const setSportGymExercise = useGameStore((s) => s.setSportGymExercise);
  const toggleSportGymPlay = useGameStore((s) => s.toggleSportGymPlay);
  const exitSportGymActivity = useGameStore((s) => s.exitSportGymActivity);
  const nearbyBakeryShop = useGameStore((s) => s.nearbyBakeryShop);
  const isBakeryMenuOpen = useGameStore((s) => s.isBakeryMenuOpen);
  const bakeryMenuInitialTab = useGameStore((s) => s.bakeryMenuInitialTab);
  const sportShopInitialTab = useGameStore((s) => s.sportShopInitialTab);
  const openBakeryMenu = useGameStore((s) => s.openBakeryMenu);
  const closeBakeryMenu = useGameStore((s) => s.closeBakeryMenu);
  const buyBakeryItem = useGameStore((s) => s.buyBakeryItem);
  const carriedBakeryOrder = useGameStore((s) => s.carriedBakeryOrder);
  const tablePlacedBakeryOrder = useGameStore((s) => s.tablePlacedBakeryOrder);
  const nearbyPlacedBakeryOrder = useGameStore((s) => s.nearbyPlacedBakeryOrder);
  const nearbyBakerySeatId = useGameStore((s) => s.nearbyBakerySeatId);
  const seatedBakerySeatId = useGameStore((s) => s.seatedBakerySeatId);
  const isBakeryPhoneBrowsing = useGameStore((s) => s.isBakeryPhoneBrowsing);
  const sitAtBakerySeat = useGameStore((s) => s.sitAtBakerySeat);
  const standUpFromBakerySeat = useGameStore((s) => s.standUpFromBakerySeat);
  const placeBakeryOrderOnTable = useGameStore((s) => s.placeBakeryOrderOnTable);
  const pickupTableBakeryOrder = useGameStore((s) => s.pickupTableBakeryOrder);
  const toggleBakeryPhoneBrowsing = useGameStore((s) => s.toggleBakeryPhoneBrowsing);
  const eatBakeryOrder = useGameStore((s) => s.eatBakeryOrder);
  const isFishShooterOpen = useGameStore((s) => s.isFishShooterOpen);
  const activeGunCabinetId = useGameStore((s) => s.activeGunCabinetId);
  const activeClawZoneId = useGameStore((s) => s.activeClawZoneId);
  const seatedArcadeSeatId = useGameStore((s) => s.seatedArcadeSeatId);
  const seatedFishSeatId = useGameStore((s) => s.seatedFishSeatId);
  const isSeatedOrPlayingArcade = Boolean(
    seatedArcadeSeatId || seatedFishSeatId || isFishShooterOpen || activeGunCabinetId || activeClawZoneId
  );

  const ensureBagsDroppedBeforeHit = () => {
    if (!droppedCarriedBags && isInsideShop && (carryingWinMartBag || purchasedBagItems.length > 0)) {
      const bx = livePlayerTransform.x + Math.sin(livePlayerTransform.rotY + 0.55) * 0.48;
      const bz = livePlayerTransform.z + Math.cos(livePlayerTransform.rotY + 0.55) * 0.48;
      dropCarriedBagsForCombat(bx, bz);
    }
  };

  const [showBagModal, setShowBagModal] = useState(false);
  const [zoneBanner, setZoneBanner] = useState<{ label: string; key: number } | null>(() => ({
    label: useGameStore.getState().currentZoneName,
    key: 1
  }));
  const [winMartQtyDraft, setWinMartQtyDraft] = useState<Record<string, number>>({});
  const [zoomShowcase, setZoomShowcase] = useState(false);
  const [massageRemainingSec, setMassageRemainingSec] = useState(0);
  const [hornDown, setHornDown] = useState(false);
  const [scooterHornDown, setScooterHornDown] = useState(false);
  const [sportTab, setSportTab] = useState<'all' | SportCatalogCategory>('all');
  const [sportMirrorSlot, setSportMirrorSlot] = useState<SportTryOnSlot>('top');
  const [bakeryTab, setBakeryTab] = useState<'all' | BakeryCategoryId>('all');
  const [treadmillDistM, setTreadmillDistM] = useState(0);
  const [spinBikeDistM, setSpinBikeDistM] = useState(0);
  const [isSpatialLoading, setIsSpatialLoading] = useState(false);

  useEffect(() => {
    if (isSportShopModalOpen) {
      setSportTab(sportShopInitialTab);
    }
  }, [isSportShopModalOpen, sportShopInitialTab]);

  useEffect(() => {
    if (isBakeryMenuOpen) {
      setBakeryTab(bakeryMenuInitialTab);
    }
  }, [isBakeryMenuOpen, bakeryMenuInitialTab]);

  useEffect(() => subscribeSpatialLoading(setIsSpatialLoading), []);

  useEffect(() => {
    if (activeSportGymActivity !== 'treadmill' && activeSportGymActivity !== 'spin_bike') {
      setTreadmillDistM(0);
      setSpinBikeDistM(0);
      return;
    }
    const timer = window.setInterval(() => {
      if (activeSportGymActivity === 'treadmill') {
        setTreadmillDistM(Math.floor(liveSportGymState.treadmillDistanceM));
      } else if (activeSportGymActivity === 'spin_bike') {
        setSpinBikeDistM(Math.floor(liveSportGymState.spinBikeDistanceM));
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [activeSportGymActivity]);

  useEffect(() => {
    if (activeSportGear === 'none') {
      liveSportGearState.forwardActive = false;
      liveSportGearState.reverseActive = false;
    }
    return () => {
      liveSportGearState.forwardActive = false;
      liveSportGearState.reverseActive = false;
    };
  }, [activeSportGear]);

  // Release scooter controls cleanly whenever player dismounts
  useEffect(() => {
    if (!isRidingScooter) {
      liveScooterState.throttleActive = false;
      liveScooterState.brakeActive = false;
      liveScooterState.hornActive = false;
      soundManager.setScooterHornActive(false);
      setScooterHornDown(false);
    }
  }, [isRidingScooter]);

  // Release vehicle horn cleanly whenever engine turns off or player exits car
  useEffect(() => {
    if (!isCarEngineOn || carBoardingState !== 'seated') {
      liveCarState.throttleForward = false;
      liveCarState.throttleReverse = false;
      liveCarState.hornActive = false;
      soundManager.setCarHornActive(false);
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

  // Show large translucent white hall/shop title dropping down from top and dissolving away on zone entry
  useEffect(() => {
    if (!currentZoneName) return;
    setZoneBanner((prev) => ({ label: currentZoneName, key: (prev?.key ?? 0) + 1 }));
    const timer = window.setTimeout(() => {
      setZoneBanner(null);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [currentZoneName]);

  const isDrivingCar = carBoardingState !== 'outside';
  const isRidingSportGear = activeSportGear !== 'none';
  const isOnAnyVehicle = isDrivingCar || isRidingScooter || isRidingSportGear;
  const isSecurityConfronting = securityGuardPhase === 'confronting';
  const isCombatMode = Boolean(
    !isOnAnyVehicle && activeAngryNpcId && shopliftPhase !== 'grabbed' && !isSecurityConfronting
  );

  useEffect(() => {
    if (
      !activeAngryNpcId ||
      isOnAnyVehicle ||
      shopliftPhase === 'grabbed' ||
      isMirrorMode ||
      isCharacterView
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyJ' || e.code === 'Digit1') {
        triggerPlayerCombatMove('punch', activeAngryNpcId);
      } else if (e.code === 'KeyK' || e.code === 'Digit2') {
        triggerPlayerCombatMove('kick', activeAngryNpcId);
      } else if (e.code === 'KeyL' || e.code === 'Digit3') {
        triggerPlayerCombatMove('slap', activeAngryNpcId);
      } else if (e.code === 'KeyU' || e.code === 'Digit4') {
        triggerPlayerCombatMove('knee', activeAngryNpcId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeAngryNpcId, isOnAnyVehicle, shopliftPhase, isMirrorMode, isCharacterView]);
  const isShopliftGrabbed = shopliftPhase === 'grabbed';
  const hasAnyVinFastKey =
    hasVinFastKey || hasAllVinFastKeys || Boolean(vinFastPurchasedColor);
  // Strict Vehicle HUD Exclusivity: when boarding/driving/near car door, scooter mount, or riding Sport Patin/Scooter
  const hasVehicleActionFocus =
    isDrivingCar ||
    isRidingScooter ||
    isRidingSportGear ||
    (nearbyCarDoor && hasCarKey) ||
    (nearbyOwnedScooter && (hasVinFastKey || hasAllVinFastKeys));
  const isOnFootHudReady =
    !isDrivingCar &&
    !isRidingScooter &&
    !isRidingSportGear &&
    !seatedMassageChairId &&
    !seatedSalonStationId &&
    !seatedCafeSeatId &&
    !seatedBakerySeatId &&
    !seatedFountainSeatId &&
    !seatedBbqSeatId &&
    !bbqMenuOpen &&
    !restroomToiletStallId &&
    !restroomHandWashActive &&
    !restroomKickActive &&
    !isMirrorMode &&
    !isSportMirrorMode &&
    activeSportGymActivity === 'none' &&
    !isBakeryMenuOpen &&
    !isCharacterView &&
    !isShopDrawerOpen &&
    !activeNpcDialog &&
    !isVinFastModalOpen &&
    !isSportShopModalOpen;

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

  // Show the "Soi gương" button whenever the player stands near any fitting mirror (can pick items inside mirror mode!)
  const nearbyMirrorShop = useMemo(() => {
    if (!nearbyMirrorShopId) return null;
    return SHOPS_LAYOUT.find((shop) => shop.id === nearbyMirrorShopId) ?? null;
  }, [nearbyMirrorShopId]);

  // Mirror Mode Try-On Picker drawer (hidden by default so mirror view stays unobstructed!)
  const [mirrorPickerOpen, setMirrorPickerOpen] = useState(false);
  const [mirrorPickerSlot, setMirrorPickerSlot] = useState<'all' | OutfitSlot>('all');

  useEffect(() => {
    // Always start clean with the product list hidden when entering or exiting Mirror Mode
    setMirrorPickerOpen(false);
    setMirrorPickerSlot('all');
  }, [isMirrorMode, mirrorShopId]);

  const mirrorWearableItems = useMemo(() => {
    const items = (catalog?.items ?? []).filter((item) => item.shopId !== 'accessories');
    const shopFocus = mirrorShopId ?? currentShopId;
    const sorted = [...items].sort((a, b) => {
      const aLocal = a.shopId === shopFocus ? 0 : 1;
      const bLocal = b.shopId === shopFocus ? 0 : 1;
      return aLocal - bLocal;
    });
    if (mirrorPickerSlot === 'all') return sorted;
    return sorted.filter((item) => item.slot === mirrorPickerSlot);
  }, [catalog, mirrorShopId, currentShopId, mirrorPickerSlot]);

  const equippedSlotCount = useMemo(() => {
    const seen = new Set<string>();
    (Object.values(equippedOutfit) as Array<CatalogItem | null>).forEach((it) => {
      if (it) seen.add(it.id);
    });
    return seen.size;
  }, [equippedOutfit]);

  const isFilteredByGroup = Boolean(
    activeShopGroupFilter && activeShopGroupFilter.shopId === activeShopId
  );

  const shopCategoryGroups = useMemo(() => {
    const map = new Map<string, string>();
    (catalog?.items ?? []).forEach((item) => {
      if (item.shopId === activeShopId && item.groupId && item.groupLabel && !map.has(item.groupId)) {
        map.set(item.groupId, item.groupLabel);
      }
    });
    return Array.from(map.entries()).map(([groupId, groupLabel]) => ({ groupId, groupLabel }));
  }, [catalog, activeShopId]);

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
    if (
      activeItem.slot === 'accessory' ||
      activeItem.slot === 'hat' ||
      activeItem.slot === 'glasses' ||
      activeItem.slot === 'bag'
    ) {
      return ['Freesize'];
    }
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
    equippedOutfit.hat?.id === item.id ||
    equippedOutfit.glasses?.id === item.id ||
    equippedOutfit.bag?.id === item.id ||
    equippedOutfit.accessory?.id === item.id ||
    equippedOutfit.hair?.id === item.id ||
    equippedOutfit.skincare?.id === item.id ||
    equippedOutfit.nails?.id === item.id;

  const cartTotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.price, 0),
    [cartItems]
  );
  const carriedBagCount = Math.ceil(purchasedBagItems.length / 2);

  // Quantized 25cm spatial key so nearest-first button priority updates smoothly while walking between adjacent equipment
  const [hudSpatialKey, setHudSpatialKey] = useState(0);
  useEffect(() => {
    if (!isOnFootHudReady) return;
    const timer = window.setInterval(() => {
      const qx = Math.round(livePlayerTransform.x * 4);
      const qz = Math.round(livePlayerTransform.z * 4);
      const nextKey = ((qx + 2048) << 12) ^ (qz + 2048);
      setHudSpatialKey((prev) => (prev === nextKey ? prev : nextKey));
    }, 180);
    return () => window.clearInterval(timer);
  }, [isOnFootHudReady]);

  // Compact Top-Left Shop Main Menu Button (STRICTLY Floor 1 only & locked off while on any vehicle!)
  const topLeftShopMenuConfig = (() => {
    if (activeFloor !== 1 || isOnAnyVehicle || isMirrorMode || isSportMirrorMode || isCharacterView) return null;
    const zoneLower = (currentZoneName ?? '').toLowerCase();
    if (nearbySportShop || isSportShopModalOpen) {
      return {
        testId: 'sport-open-modal-btn',
        label: 'Menu · Sport',
        isOpen: isSportShopModalOpen,
        onClick: () => (isSportShopModalOpen ? closeSportShopModal() : openSportShopModal('all'))
      };
    }
    if (nearbyBakeryShop || isBakeryMenuOpen) {
      return {
        testId: 'bakery-open-menu-btn',
        label: 'Menu · Bánh',
        isOpen: isBakeryMenuOpen,
        onClick: () => (isBakeryMenuOpen ? closeBakeryMenu() : openBakeryMenu('all'))
      };
    }
    if (nearbyWinMartZoneId || activeWinMartZoneModal) {
      return {
        testId: 'top-left-winmart-menu-btn',
        label: 'Menu · WinMart',
        isOpen: Boolean(activeWinMartZoneModal),
        onClick: () => {
          if (activeWinMartZoneModal) closeWinMartZoneModal();
          else if (nearbyWinMartZoneId) openWinMartZoneModal(nearbyWinMartZoneId);
        }
      };
    }
    if (nearbyVinFastSalesman || zoneLower.includes('vinfast') || isVinFastModalOpen) {
      return {
        testId: 'top-left-vinfast-menu-btn',
        label: 'Menu · VinFast',
        isOpen: isVinFastModalOpen,
        onClick: () => openVinFastModal()
      };
    }
    if (seatedBbqSeatId || nearbyBbqSeatId || zoneLower.includes('bbq') || bbqMenuOpen) {
      return {
        testId: 'top-left-bbq-menu-btn',
        label: 'Menu · BBQ',
        isOpen: bbqMenuOpen,
        onClick: () => setBbqMenuOpen(!bbqMenuOpen)
      };
    }
    if ((isInsideShop || nearbyNpc || isShopDrawerOpen) && currentShop) {
      const inWatchEyewearZone =
        livePlayerTransform.x >= 13.0 &&
        livePlayerTransform.x <= 28.0 &&
        livePlayerTransform.z >= -28.0 &&
        livePlayerTransform.z <= -13.0;
      const compactName = inWatchEyewearZone
        ? 'Đồng hồ & Kính'
        : currentShop.name.replace(/\s*·.*$/, '').slice(0, 14);
      return {
        testId: 'top-left-shop-menu-btn',
        label: `Menu · ${compactName}`,
        isOpen: isShopDrawerOpen,
        onClick: () =>
          isShopDrawerOpen ? setShopDrawerOpen(false) : handleOpenShopDrawerFor(currentShop.id)
      };
    }
    return null;
  })();

  // Unified Bottom-Right Nearest-First Non-Overlapping Action Grid
  const bottomRightActionButtons: ReactNode[] = (() => {
    void hudSpatialKey;
    if (!isOnFootHudReady || isCombatMode || isShopliftGrabbed || isSecurityConfronting) return [];

    const px = livePlayerTransform.x;
    const pz = livePlayerTransform.z;
    const distTo = (tx: number, tz: number) => Math.hypot(px - tx, pz - tz);
    const npcDist = (npcId: string, fallbackX?: number, fallbackZ?: number) => {
      const col = LIVE_NPC_COLLIDERS.get(npcId);
      if (col) return distTo(col.x, col.z);
      if (fallbackX !== undefined && fallbackZ !== undefined) return distTo(fallbackX, fallbackZ);
      return 1.55;
    };

    type ActionCategory =
      | 'pickup'
      | 'vehicle'
      | 'equipment'
      | 'seat'
      | 'elevator'
      | 'winmart'
      | 'npc';

    interface ActionTargetGroup {
      id: string;
      dist: number;
      category: ActionCategory;
      exclusiveVehicle?: boolean;
      buttons: ReactNode[];
    }

    const groups: ActionTargetGroup[] = [];

    // 0. ATM Cash Corner: Scattered 500k VND Floor Notes ("Nhặt"), Dispensed Ledge Cash ("Nhận tiền"), and ATM ("Đút thẻ" + "Đá")
    if (nearbyAtmFloorCashId) {
      const nearestBill = findNearestFloorBill(px, pz, 2.55);
      groups.push({
        id: 'pickup-atm-floor-cash',
        dist: nearestBill ? distTo(nearestBill.worldX, nearestBill.worldZ) : 0.85,
        category: 'pickup',
        buttons: [
          <button
            key="atm-pickup-floor-cash-btn"
            type="button"
            className="hud-icon-action tone-amber"
            data-testid="atm-pickup-floor-cash-btn"
            title="Cúi nhặt tiền 500.000₫ rơi dưới đất"
            aria-label="Nhặt"
            style={{ width: 'auto', padding: '0 11px', gap: '4px', fontSize: '11px', fontWeight: 700, height: '32px', borderRadius: '999px' }}
            onClick={() => pickupAtmFloorCash()}
          >
            <HudActionIcon kind="money" size={16} />
            <span>Nhặt</span>
          </button>
        ]
      });
    }

    if (nearbyAtmBayIndex !== null) {
      const atmSpec = ATM_BAY_SPECS[nearbyAtmBayIndex];
      const atmButtons: ReactNode[] = [];
      if (nearbyAtmDispensedVnd > 0) {
        atmButtons.push(
          <button
            key="atm-collect-cash-btn"
            type="button"
            className="hud-icon-action tone-amber"
            data-testid="atm-collect-cash-btn"
            title="Cầm tiền 500.000₫ trên thành gờ máy đút vào túi quần"
            aria-label="Nhận"
            style={{ width: 'auto', padding: '0 11px', gap: '4px', fontSize: '11px', fontWeight: 700, height: '32px', borderRadius: '999px' }}
            onClick={() => collectAtmDispensedCash(nearbyAtmBayIndex)}
          >
            <HudActionIcon kind="money" size={16} />
            <span>Nhận</span>
          </button>
        );
      } else if (nearbyAtmDamageLevel < 3) {
        atmButtons.push(
          <button
            key="atm-insert-card-btn"
            type="button"
            className="hud-icon-action tone-primary"
            data-testid="atm-insert-card-btn"
            title="Đút thẻ rút tiền ATM (Triệu VNĐ)"
            aria-label="Đút thẻ"
            onClick={() => openAtmModal(nearbyAtmBayIndex)}
          >
            <HudActionIcon kind="card" size={26} />
          </button>
        );
      }
      atmButtons.push(
        <button
          key="atm-kick-btn"
          type="button"
          className="hud-icon-action tone-danger"
          data-testid="atm-kick-btn"
          title="Đá phá cây ATM (Nứt → Bốc khói → Vỡ hộp → Rơi tiền)"
          aria-label="Đá"
          onClick={() => kickNearbyAtm(nearbyAtmBayIndex)}
        >
          <HudActionIcon kind="kick" size={26} />
        </button>
      );
      groups.push({
        id: `atm-bay-${nearbyAtmBayIndex}`,
        dist: atmSpec ? distTo(atmSpec.worldX, atmSpec.worldZ) : 1.1,
        category: 'equipment',
        buttons: atmButtons
      });
    }

    // 1. World / Table Pickups
    if (carKeyDropped && !hasCarKey && nearbyDroppedCarKey) {
      groups.push({
        id: 'pickup-car-key',
        dist: distTo(liveCarState.keyX, liveCarState.keyZ),
        category: 'pickup',
        buttons: [
          <button
            key="car-key-pickup-btn"
            type="button"
            className="hud-icon-action tone-amber"
            data-testid="car-key-pickup-btn"
            title="Nhặt chìa khóa xe Hyundai Tucson"
            aria-label="Nhặt chìa khóa xe Hyundai Tucson"
            onClick={() => {
              if (liveCarState.keyCollected) return;
              triggerWorldItemPickup({
                x: liveCarState.keyX,
                y: 0.08,
                z: liveCarState.keyZ,
                hand: 'left',
                onGrab: () => {
                  if (liveCarState.keyCollected) return;
                  liveCarState.keyCollected = true;
                  liveCarState.keyDropped = false;
                  soundManager.playKeyPickup();
                  pickupCarKey();
                }
              });
            }}
          >
            <HudActionIcon kind="key_pickup" size={25} />
          </button>
        ]
      });
    }

    if (vinFastKeyBundleDropped && !hasAllVinFastKeys && nearbyDroppedVinFastKeys) {
      groups.push({
        id: 'pickup-vinfast-keys',
        dist: distTo(liveScooterState.keyBundleX, liveScooterState.keyBundleZ),
        category: 'pickup',
        buttons: [
          <button
            key="vinfast-keys-pickup-btn"
            type="button"
            className="hud-icon-action tone-amber"
            data-testid="vinfast-keys-pickup-btn"
            title="Nhặt chùm chìa khóa xe máy VinFast"
            aria-label="Nhặt chùm chìa khóa xe máy VinFast"
            onClick={() => {
              if (liveScooterState.keyBundleCollected) return;
              triggerWorldItemPickup({
                x: liveScooterState.keyBundleX,
                y: 0.08,
                z: liveScooterState.keyBundleZ,
                hand: 'left',
                onGrab: () => {
                  if (liveScooterState.keyBundleCollected) return;
                  soundManager.playKeyPickup();
                  pickupVinFastKeyBundle();
                }
              });
            }}
          >
            <HudActionIcon kind="key_pickup" size={25} />
          </button>
        ]
      });
    }

    if (nearbyDroppedCarriedBags && droppedCarriedBags) {
      groups.push({
        id: 'pickup-dropped-bags',
        dist: distTo(droppedCarriedBags.x, droppedCarriedBags.z),
        category: 'pickup',
        buttons: [
          <button
            key="dropped-bags-pickup-btn"
            type="button"
            className="hud-icon-action tone-emerald"
            data-testid="dropped-bags-pickup-btn"
            title="Nhặt lại túi đồ"
            aria-label="Nhặt lại túi đồ"
            onClick={() => {
              triggerWorldItemPickup({
                x: droppedCarriedBags.x,
                y: 0.16,
                z: droppedCarriedBags.z,
                hand: 'left',
                onGrab: () => {
                  soundManager.playKeyPickup();
                  pickupDroppedCarriedBags();
                }
              });
            }}
          >
            <HudActionIcon kind="bag_pickup" size={25} />
          </button>
        ]
      });
    }

    if (nearbyPlacedCafeOrder && tablePlacedCafeOrder && !carriedCafeOrder) {
      const seat = getCafeSeatById(tablePlacedCafeOrder.seatId);
      groups.push({
        id: 'pickup-placed-cafe',
        dist: seat ? distTo(seat.tablePlaceWorldX, seat.tablePlaceWorldZ) : 0.95,
        category: 'pickup',
        buttons: [
          <button
            key="placed-cafe-pickup-btn"
            type="button"
            className="hud-icon-action tone-emerald"
            data-testid="placed-cafe-pickup-btn"
            title="Cầm đồ uống lên"
            aria-label="Cầm đồ uống lên"
            onClick={() => {
              const targetSeat = getCafeSeatById(tablePlacedCafeOrder.seatId);
              triggerWorldItemPickup({
                x: targetSeat ? targetSeat.tablePlaceWorldX : livePlayerTransform.x,
                y: CAFE_TABLETOP_Y,
                z: targetSeat ? targetSeat.tablePlaceWorldZ : livePlayerTransform.z,
                hand: 'left',
                onGrab: () => {
                  soundManager.playPlaceCup();
                  pickupTableCafeOrder();
                }
              });
            }}
          >
            <HudActionIcon kind="bag_pickup" size={25} />
          </button>
        ]
      });
    }

    if (nearbyPlacedBakeryOrder && tablePlacedBakeryOrder && !carriedBakeryOrder) {
      const seat = getBakerySeatById(tablePlacedBakeryOrder.seatId);
      groups.push({
        id: 'pickup-placed-bakery',
        dist: seat ? distTo(seat.tablePlaceWorldX, seat.tablePlaceWorldZ) : 0.95,
        category: 'pickup',
        buttons: [
          <button
            key="placed-bakery-pickup-btn"
            type="button"
            className="hud-icon-action tone-emerald"
            data-testid="placed-bakery-pickup-btn"
            title="Cầm đồ ăn lên"
            aria-label="Cầm đồ ăn lên"
            onClick={() => {
              const targetSeat = getBakerySeatById(tablePlacedBakeryOrder.seatId);
              triggerWorldItemPickup({
                x: targetSeat ? targetSeat.tablePlaceWorldX : livePlayerTransform.x,
                y: BAKERY_TABLETOP_Y,
                z: targetSeat ? targetSeat.tablePlaceWorldZ : livePlayerTransform.z,
                hand: 'left',
                onGrab: () => {
                  soundManager.playPlaceCup();
                  pickupTableBakeryOrder();
                }
              });
            }}
          >
            <HudActionIcon kind="bag_pickup" size={25} />
          </button>
        ]
      });
    }

    // 2. Primary Owned Vehicles (Hyundai Tucson & VinFast Electric Motorbike) — hidden while seated/playing Game Center!
    if (!isSeatedOrPlayingArcade && nearbyCarDoor && hasCarKey) {
      groups.push({
        id: 'vehicle-tucson-door',
        dist: distTo(liveCarState.x, liveCarState.z),
        category: 'vehicle',
        exclusiveVehicle: true,
        buttons: [
          <button
            key="car-open-btn"
            type="button"
            className="hud-icon-action lg tone-primary"
            data-testid="car-open-btn"
            title="Mở cửa lên xe Hyundai Tucson"
            aria-label="Mở cửa lên xe Hyundai Tucson"
            onClick={() => startCarBoarding()}
          >
            <HudActionIcon kind="car_door" size={28} />
          </button>
        ]
      });
    }

    if (
      !isSeatedOrPlayingArcade &&
      nearbyOwnedScooter &&
      (hasVinFastKey || hasAllVinFastKeys) &&
      !nearbyVinFastSalesman &&
      nearbyFightableNpcId !== 'vinfast_sales_lady'
    ) {
      const targetColor = nearbyVinFastScooterColor ?? vinFastPurchasedColor ?? 'red';
      const [sx, , sz] = getScooterCurrentWorldPos(targetColor);
      const isNearbyBikeAlreadyUnlocked = Boolean(
        (nearbyVinFastScooterColor &&
          liveScooterState.parkedScooters[nearbyVinFastScooterColor]?.unlocked) ||
          (vinFastUnlocked &&
            (!nearbyVinFastScooterColor || vinFastPurchasedColor === nearbyVinFastScooterColor))
      );
      groups.push({
        id: 'vehicle-vinfast-scooter',
        dist: distTo(sx, sz),
        category: 'vehicle',
        exclusiveVehicle: true,
        buttons: [
          !isNearbyBikeAlreadyUnlocked ? (
            <button
              key="vinfast-unlock-btn"
              type="button"
              className="hud-icon-action lg tone-amber"
              data-testid="vinfast-unlock-btn"
              title="Mở khóa xe máy điện VinFast"
              aria-label="Mở khóa xe máy điện VinFast"
              onClick={() => unlockVinFastScooter()}
            >
              <HudActionIcon kind="scooter_unlock" size={27} />
            </button>
          ) : (
            <button
              key="vinfast-mount-btn"
              type="button"
              className="hud-icon-action lg tone-emerald"
              data-testid="vinfast-mount-btn"
              title="Lên xe máy điện VinFast"
              aria-label="Lên xe máy điện VinFast"
              onClick={() => mountVinFastScooter()}
            >
              <HudActionIcon kind="scooter_mount" size={28} />
            </button>
          )
        ]
      });
    }

    // 3. Parked Floor Sport Gear (Patin & Kick Scooter) moved exclusively to Top-Left Header!

    // 4. Sport Pavilion Gym Machines & Sport Mirror
    if (nearbySportTreadmill) {
      groups.push({
        id: 'sport-treadmill',
        dist: distTo(SPORT_TREADMILL_STATION.x, SPORT_TREADMILL_STATION.z),
        category: 'equipment',
        buttons: [
          <button
            key="sport-treadmill-start-btn"
            type="button"
            className="sport-gear-chip-btn tone-emerald"
            data-testid="sport-treadmill-start-btn"
            onClick={() => startTreadmill()}
          >
            Chạy bộ
          </button>
        ]
      });
    }

    if (nearbySportGymBench) {
      groups.push({
        id: 'sport-gym-bench',
        dist: distTo(SPORT_GYM_BENCH_STATION.x, SPORT_GYM_BENCH_STATION.z),
        category: 'equipment',
        buttons: [
          <button
            key="sport-bench-sit-btn"
            type="button"
            className="hud-icon-action tone-amber"
            data-testid="sport-bench-sit-btn"
            title="Ngồi ghế băng"
            aria-label="Ngồi ghế băng"
            onClick={() => enterSportGymBench('bench_sit')}
          >
            <HudActionIcon kind="sit" size={25} />
          </button>,
          <button
            key="sport-bench-play-btn"
            type="button"
            className="sport-gear-chip-btn tone-emerald"
            data-testid="sport-bench-play-btn"
            onClick={() => enterSportGymBench('bench_press')}
          >
            Đẩy tạ
          </button>
        ]
      });
    }

    const nearbyBoxingBagDist = distTo(SPORT_BOXING_BAG_STATION.x, SPORT_BOXING_BAG_STATION.z);
    if (nearbyBoxingBagDist <= 2.35 && activeSportGymActivity === 'none') {
      groups.push({
        id: 'sport-boxing-bag',
        dist: nearbyBoxingBagDist,
        category: 'equipment',
        buttons: [
          <button
            key="sport-boxing-punch-btn"
            type="button"
            className="sport-gear-chip-btn tone-rose"
            data-testid="sport-boxing-punch-btn"
            onClick={() => {
              triggerBoxingBagPunch();
              window.setTimeout(() => soundManager.playPunchHit(), 105);
            }}
          >
            Đấm
          </button>
        ]
      });
    }

    if (nearbySportSpinBike) {
      groups.push({
        id: 'sport-spin-bike',
        dist: distTo(SPORT_SPIN_BIKE_STATION.x, SPORT_SPIN_BIKE_STATION.z),
        category: 'equipment',
        buttons: [
          <button
            key="sport-spin-bike-start-btn"
            type="button"
            className="sport-gear-chip-btn tone-emerald"
            data-testid="sport-spin-bike-start-btn"
            onClick={() => startSpinBike()}
          >
            Đạp xe
          </button>
        ]
      });
    }

    if (nearbySportMirror) {
      groups.push({
        id: 'sport-mirror',
        dist: distTo(SPORT_MIRROR_STATION.x, SPORT_MIRROR_STATION.z),
        category: 'equipment',
        buttons: [
          <button
            key="sport-mirror-open-btn"
            type="button"
            className="sport-gear-chip-btn tone-indigo"
            data-testid="sport-mirror-open-btn"
            onClick={() => enterSportMirrorMode()}
          >
            Gương
          </button>
        ]
      });
    }

    // 5. Retail Fitting Mirror
    if (nearbyMirrorShop) {
      groups.push({
        id: 'retail-mirror',
        dist: distTo(nearbyMirrorShop.mirrorPosition[0], nearbyMirrorShop.mirrorPosition[2]),
        category: 'equipment',
        buttons: [
          <button
            key="enter-mirror-btn"
            type="button"
            className="hud-icon-action tone-primary"
            data-testid="enter-mirror-btn"
            title="Soi gương"
            aria-label="Soi gương"
            onClick={() => setMirrorMode(true, nearbyMirrorShop.id)}
          >
            <HudActionIcon kind="mirror" size={25} />
            {tryOnBasket.length > 0 && (
              <span className="hud-icon-badge">{tryOnBasket.length}</span>
            )}
          </button>
        ]
      });
    }

    // 6. Hair Salon Stations (Chair / Shampoo Bed)
    if (nearbyOccupiedSalonStationId || nearbySalonStationId) {
      const occupiedStation = nearbyOccupiedSalonStationId
        ? getSalonStationById(nearbyOccupiedSalonStationId)
        : null;
      const emptyStation = nearbySalonStationId ? getSalonStationById(nearbySalonStationId) : null;
      const targetSt = occupiedStation ?? emptyStation;
      if (targetSt) {
        groups.push({
          id: `salon-station-${targetSt.id}`,
          dist: distTo(targetSt.worldX, targetSt.worldZ),
          category: 'equipment',
          buttons: [
            occupiedStation ? (
              <button
                key="salon-chase-btn"
                type="button"
                className="hud-icon-action tone-danger hud-grid-label-btn hud-grid-span-2"
                data-testid="salon-chase-btn"
                title={`Đánh đuổi khách cướp ${occupiedStation.label}`}
                aria-label="Đánh"
                onClick={() => chaseSalonStationNpc(occupiedStation.id)}
              >
                <HudActionIcon kind="slap" size={16} />
                <span>Đuổi</span>
              </button>
            ) : (
              <button
                key="salon-sit-btn"
                type="button"
                className={`hud-icon-action ${targetSt.pose === 'lying' ? 'tone-emerald' : 'tone-amber'}`}
                data-testid="salon-sit-btn"
                title={
                  targetSt.pose === 'lying'
                    ? `Nằm lên ${targetSt.label}`
                    : `Ngồi vào ${targetSt.label}`
                }
                aria-label={targetSt.pose === 'lying' ? 'Nằm' : 'Ngồi'}
                onClick={() => sitAtSalonStation(targetSt.id)}
              >
                <HudActionIcon kind="sit" size={25} />
              </button>
            )
          ]
        });
      }
    }

    // 7. Atrium Massage Chairs (Sit / Yank Occupied)
    if (nearbyMassageChairId) {
      const chair = getMassageChairById(nearbyMassageChairId);
      groups.push({
        id: `massage-sit-${nearbyMassageChairId}`,
        dist: chair ? distTo(chair.position[0], chair.position[2]) : 1.15,
        category: 'equipment',
        buttons: [
          <button
            key="massage-sit-btn"
            type="button"
            className="hud-icon-action tone-primary"
            data-testid="massage-sit-btn"
            title="Ngồi ghế mát xa"
            aria-label="Ngồi ghế mát xa"
            onClick={() => sitOnMassageChair(nearbyMassageChairId)}
          >
            <HudActionIcon kind="sit" size={25} />
          </button>
        ]
      });
    } else if (nearbyOccupiedChairId && shopliftPhase === 'none') {
      const chair = getMassageChairById(nearbyOccupiedChairId);
      groups.push({
        id: `massage-yank-${nearbyOccupiedChairId}`,
        dist: chair ? distTo(chair.position[0], chair.position[2]) : 1.25,
        category: 'equipment',
        buttons: [
          <button
            key="massage-yank-btn"
            type="button"
            className="hud-icon-action tone-danger"
            data-testid="massage-yank-btn"
            title="Lôi khách khỏi ghế mát xa"
            aria-label="Lôi khách khỏi ghế mát xa"
            onClick={() => {
              const targetChair = getMassageChairById(nearbyOccupiedChairId);
              if (!targetChair || liveMassageState.activeYank) return;
              const ok = triggerPlayerCombatMove('yank', null, {
                x: targetChair.position[0],
                z: targetChair.position[2]
              });
              if (!ok) return;
              liveMassageState.ejectedChairIds.add(targetChair.id);
              liveMassageState.activeYank = {
                chairId: targetChair.id,
                startedAtMs: performance.now(),
                durationMs: 1350,
                chairX: targetChair.position[0],
                chairZ: targetChair.position[2],
                chairRotY: targetChair.rotationY,
                npcGender: targetChair.npcGender ?? 'male',
                npcSeed: targetChair.npcSeed ?? 7301,
                fallSfxPlayed: false
              };
              soundManager.playChairYankWhoosh();
              window.setTimeout(() => {
                yankNpcFromMassageChair(targetChair.id);
              }, 460);
            }}
          >
            <HudActionIcon kind="yank" size={25} />
          </button>
        ]
      });
    }

    // 8. Restroom Fixtures (Sink Hand-Wash / Open Stall Toilet / Kick Closed Door)
    if (nearbyRestroomAction) {
      const sink = getRestroomSinkById(nearbyRestroomAction.targetId);
      const stall = getRestroomStallById(nearbyRestroomAction.targetId);
      const rDist = sink
        ? distTo(sink.standWorldX, sink.standWorldZ)
        : stall
          ? distTo(stall.doorWorldX, stall.doorWorldZ)
          : 1.05;
      groups.push({
        id: `restroom-${nearbyRestroomAction.kind}`,
        dist: rDist,
        category: 'equipment',
        buttons: [
          nearbyRestroomAction.kind === 'wash_hands' ? (
            <button
              key="restroom-wash-hands-btn"
              type="button"
              className="hud-icon-action tone-primary hud-grid-label-btn hud-grid-span-2"
              data-testid="restroom-wash-hands-btn"
              title="Rửa tay (3 giây)"
              aria-label="Rửa tay"
              onClick={() => startRestroomHandWash(nearbyRestroomAction.targetId)}
            >
              <HudActionIcon kind="wash_hands" size={16} />
              <span>Rửa</span>
            </button>
          ) : nearbyRestroomAction.kind === 'use_toilet' ? (
            <button
              key="restroom-use-toilet-btn"
              type="button"
              className="hud-icon-action tone-emerald hud-grid-label-btn hud-grid-span-2"
              data-testid="restroom-use-toilet-btn"
              title="Đi vệ sinh"
              aria-label="WC"
              onClick={() => enterRestroomToilet(nearbyRestroomAction.targetId)}
            >
              <HudActionIcon kind="toilet" size={16} />
              <span>WC</span>
            </button>
          ) : (
            <button
              key="restroom-kick-door-btn"
              type="button"
              className="hud-icon-action tone-danger hud-grid-label-btn hud-grid-span-2"
              data-testid="restroom-kick-door-btn"
              title="Đạp cửa buồng vệ sinh"
              aria-label="Đạp"
              onClick={() => kickRestroomDoor(nearbyRestroomAction.targetId)}
            >
              <HudActionIcon kind="kick" size={16} />
              <span>Đạp</span>
            </button>
          )
        ]
      });
    }

    // 9. Panoramic Glass Elevator (Inside Cabin or Near Call Button)
    if (elevatorHudState.inside || elevatorHudState.nearFloor !== null) {
      const elevCx = (ELEVATOR_CABIN_A_RECT.minX + ELEVATOR_CABIN_A_RECT.maxX) * 0.5;
      const elevCz = (ELEVATOR_CABIN_A_RECT.minZ + ELEVATOR_CABIN_A_RECT.maxZ) * 0.5;
      if (elevatorHudState.inside) {
        const elevBtns: ReactNode[] = [
          <button
            key="elevator-go-f4-btn"
            type="button"
            className={`hud-icon-action sm ${elevatorHudState.currentFloor !== 4 ? 'tone-amber' : ''}`}
            data-testid="elevator-go-f4-btn"
            title="Lên Tầng 4 · Khu Căn Hộ Cao Cấp (401-406)"
            aria-label="Lên Tầng 4 Căn Hộ Cao Cấp"
            onClick={() => commandElevatorGoTo(4)}
            style={{ fontWeight: 900, fontSize: 12, minWidth: 44 }}
          >
            T4 ✦
          </button>,
          <button
            key="elevator-go-up-btn"
            type="button"
            className={`hud-icon-action sm ${elevatorHudState.currentFloor !== 2 ? 'tone-primary' : ''}`}
            data-testid="elevator-go-up-btn"
            title={`Đi tới Tầng 2 (Hiện tại: T${elevatorHudState.currentFloor})`}
            aria-label="Đi tới Tầng 2"
            onClick={() => commandElevatorGoTo(2)}
            style={{ fontWeight: 900, fontSize: 12, minWidth: 38 }}
          >
            T2
          </button>,
          <button
            key="elevator-go-down-btn"
            type="button"
            className={`hud-icon-action sm ${elevatorHudState.currentFloor !== 1 ? 'tone-primary' : ''}`}
            data-testid="elevator-go-down-btn"
            title={`Xuống Tầng 1 Sảnh Mall (Hiện tại: T${elevatorHudState.currentFloor})`}
            aria-label="Xuống Tầng 1"
            onClick={() => commandElevatorGoTo(1)}
            style={{ fontWeight: 900, fontSize: 12, minWidth: 38 }}
          >
            T1
          </button>,
          <button
            key="elevator-open-door-btn"
            type="button"
            className="hud-icon-action sm tone-emerald"
            data-testid="elevator-open-door-btn"
            title="Mở cửa thang máy"
            aria-label="Mở cửa thang máy"
            onClick={() => openElevatorDoorsNow()}
          >
            <HudActionIcon kind="elevator_door" size={22} />
          </button>
        ];
        if (nearbyFightableNpcId === 'elevator_cabin_a_rider') {
          elevBtns.push(
            <button
              key="elevator-fight-npc-btn"
              type="button"
              className="hud-icon-action sm tone-danger"
              data-testid="elevator-fight-npc-btn"
              title="Đánh NPC trong thang máy"
              aria-label="Đánh NPC trong thang máy"
              onClick={() => {
                ensureBagsDroppedBeforeHit();
                enterCombatWithNpc('elevator_cabin_a_rider');
              }}
            >
              <HudActionIcon kind="fight" size={22} />
            </button>
          );
        }
        groups.push({
          id: 'elevator-inside',
          dist: 0.05,
          category: 'elevator',
          buttons: elevBtns
        });
      } else if (elevatorHudState.nearFloor !== null) {
        const doorThresholdX = livePlayerTransform.x >= -18.5 ? -16.22 : -20.78;
        const doorThresholdZ = Math.max(-2.35, Math.min(2.35, livePlayerTransform.z));
        const doorDist = distTo(doorThresholdX, doorThresholdZ);
        const isAtThisFloor = elevatorHudState.currentFloor === elevatorHudState.nearFloor;
        const isAlreadyOpen =
          isAtThisFloor &&
          (elevatorHudState.phase === 'doors_open' || elevatorHudState.phase === 'doors_opening') &&
          elevatorHudState.doorOpen > 0.72;
        groups.push({
          id: 'elevator-call',
          // High priority whenever standing outside the elevator doors so nearby props never crowd it out
          dist: Math.min(0.12, doorDist * 0.03),
          category: 'elevator',
          buttons: [
            <button
              key="elevator-call-btn"
              type="button"
              className={`hud-icon-action ${isAlreadyOpen ? 'tone-emerald' : 'tone-amber'}`}
              data-testid="elevator-call-btn"
              title={`Mở cửa thang máy (T${elevatorHudState.currentFloor})`}
              aria-label="Mở thang máy"
              onClick={() => callElevatorToFloor(elevatorHudState.nearFloor!)}
            >
              <HudActionIcon kind="elevator_door" size={24} />
            </button>
          ]
        });
      }
    }

    // 9A-2. Moving Escalator Up/Down Round Icon Button (Floor 1 bottom -> Up, Floor 2 top -> Down)
    if (liveEscalatorState.nearbyDirection && liveEscalatorState.riding === null) {
      const dir = liveEscalatorState.nearbyDirection;
      groups.push({
        id: `escalator-${dir}`,
        dist: 0.06,
        category: 'elevator',
        buttons: [
          <button
            key={`escalator-${dir}-btn`}
            type="button"
            className="hud-icon-action tone-emerald"
            data-testid={`escalator-${dir}-btn`}
            title={dir === 'up' ? 'Đi thang cuốn lên Tầng 2' : 'Đi thang cuốn xuống Tầng 1'}
            aria-label={dir === 'up' ? 'Lên thang cuốn' : 'Xuống thang cuốn'}
            onClick={() => startEscalatorRide(dir)}
          >
            <span style={{ fontSize: 22, lineHeight: 1, fontWeight: 900 }}>{dir === 'up' ? '⬆' : '⬇'}</span>
          </button>
        ]
      });
    }

    // 9B. Floor 4 Luxury Apartment Door (401..406) Entry Action
    if (liveVillaState.activeApartmentCode === null && liveVillaState.nearbyCorridorDoorCode) {
      const apt = getApartmentSpecByCode(liveVillaState.nearbyCorridorDoorCode);
      if (apt) {
        groups.push({
          id: `apt-door-${apt.code}`,
          dist: 0.04,
          category: 'elevator',
          buttons: [
            <button
              key={`open-apt-${apt.code}`}
              type="button"
              className="hud-icon-action tone-amber"
              data-testid={`open-apartment-${apt.code}-btn`}
              title={`Mở cửa ${apt.title}`}
              onClick={() => openAndEnterFloor4Apartment(apt.code)}
              style={{
                width: 'auto',
                padding: '0 11px',
                height: 32,
                borderRadius: 999,
                fontWeight: 700,
                fontSize: 11,
                gap: 4,
                whiteSpace: 'nowrap'
              }}
            >
              <span>🚪 Mở {apt.code}</span>
            </button>
          ]
        });
      }
    }

    // 10. Dining & Atrium Seats + Occupied-Table Rivals (Zero duplicate sit buttons)
    if (nearbyCafeSeatId) {
      const seat = getCafeSeatById(nearbyCafeSeatId);
      groups.push({
        id: 'seat-cafe',
        dist: seat ? distTo(seat.worldX, seat.worldZ) : 1.35,
        category: 'seat',
        buttons: [
          <button
            key="cafe-sit-btn"
            type="button"
            className="hud-icon-action tone-amber"
            data-testid="cafe-sit-btn"
            title="Ngồi vào bàn Highlands Coffee"
            aria-label="Ngồi vào bàn"
            onClick={() => sitAtCafeSeat(nearbyCafeSeatId)}
          >
            <HudActionIcon kind="sit" size={25} />
          </button>
        ]
      });
    }

    if (nearbyBakerySeatId) {
      const seat = getBakerySeatById(nearbyBakerySeatId);
      groups.push({
        id: 'seat-bakery',
        dist: seat ? distTo(seat.worldX, seat.worldZ) : 1.35,
        category: 'seat',
        buttons: [
          <button
            key="bakery-sit-btn"
            type="button"
            className="hud-icon-action tone-amber"
            data-testid="bakery-sit-btn"
            title="Ngồi vào bàn Bánh mỳ & Kem"
            aria-label="Ngồi vào bàn Bánh mỳ & Kem"
            onClick={() => sitAtBakerySeat(nearbyBakerySeatId)}
          >
            <HudActionIcon kind="sit" size={25} />
          </button>
        ]
      });
    }

    if (nearbyFountainSeatId) {
      const seat = getFountainSeatById(nearbyFountainSeatId);
      groups.push({
        id: 'seat-fountain',
        dist: seat ? distTo(seat.worldX, seat.worldZ) : 1.35,
        category: 'seat',
        buttons: [
          <button
            key="fountain-sit-btn"
            type="button"
            className="hud-icon-action tone-primary"
            data-testid="fountain-sit-btn"
            title="Ngồi ghế đài phun nước"
            aria-label="Ngồi ghế đài phun nước"
            onClick={() => sitAtFountainSeat(nearbyFountainSeatId)}
          >
            <HudActionIcon kind="sit" size={25} />
          </button>
        ]
      });
    }

    if (nearbyBbqSeatId || nearbyOccupiedBbqTableId) {
      const seat = getBbqSeatById(nearbyBbqSeatId);
      const table = getBbqTableById(nearbyOccupiedBbqTableId);
      const bbqBtns: ReactNode[] = [];
      if (nearbyBbqSeatId) {
        bbqBtns.push(
          <button
            key="bbq-sit-btn"
            type="button"
            className="hud-icon-action tone-amber"
            data-testid="bbq-sit-btn"
            title="Ngồi vào bàn nướng BBQ"
            aria-label="Ngồi vào bàn nướng BBQ"
            onClick={() => sitAtBbqSeat(nearbyBbqSeatId)}
          >
            <HudActionIcon kind="sit" size={25} />
          </button>
        );
      }
      if (nearbyOccupiedBbqTableId) {
        bbqBtns.push(
          <button
            key="bbq-steal-food-btn"
            type="button"
            className="hud-icon-action tone-amber"
            data-testid="bbq-steal-food-btn"
            title="Cướp đồ ăn trên bàn khách"
            aria-label="Cướp đồ ăn trên bàn khách"
            onClick={() => stealBbqFood(nearbyOccupiedBbqTableId)}
          >
            <HudActionIcon kind="steal_food" size={25} />
          </button>
        );
      }
      groups.push({
        id: 'seat-bbq',
        dist: seat
          ? distTo(seat.worldX, seat.worldZ)
          : table
            ? distTo(table.worldX, table.worldZ)
            : 1.45,
        category: 'seat',
        buttons: bbqBtns
      });
    }

    if (
      nearbyFightableNpcId &&
      (nearbyFightableNpcId.startsWith('cafe_npc_') ||
        nearbyFightableNpcId.startsWith('bakery_npc_') ||
        nearbyFightableNpcId.startsWith('fountain_npc_') ||
        nearbyFightableNpcId.startsWith('bbq_npc_'))
    ) {
      const fightTitle = nearbyFightableNpcId.startsWith('bbq_npc_')
        ? 'Đánh đuổi khách để ngồi bàn BBQ'
        : nearbyFightableNpcId.startsWith('bakery_npc_')
          ? 'Đánh đuổi khách chiếm bàn Bánh mỳ & Kem'
          : 'Đánh để cướp chỗ ngồi';
      groups.push({
        id: `table-rival-${nearbyFightableNpcId}`,
        dist: npcDist(nearbyFightableNpcId),
        category: 'seat',
        buttons: [
          <button
            key="enter-combat-cafe-npc-btn"
            type="button"
            className="hud-icon-action tone-danger"
            data-testid="enter-combat-cafe-npc-btn"
            title={fightTitle}
            aria-label={fightTitle}
            onClick={() => enterCombatWithNpc(nearbyFightableNpcId)}
          >
            <HudActionIcon kind="fight" size={25} />
          </button>
        ]
      });
    }

    // 11. WinMart Cart Bay, Shelf Zone & Checkout Counter
    if (
      (nearbyWinMartCartBay || winMartEntryPromptOpen) &&
      winMartCarrier === 'none' &&
      winMartFetchCarrier === null &&
      winMartCheckoutPhase === 'idle'
    ) {
      const bayBtns: ReactNode[] = [
        <button
          key="winmart-use-basket-btn"
          type="button"
          className="hud-icon-action tone-danger"
          data-testid="winmart-use-basket-btn"
          title="Đi lấy giỏ kéo WinMart"
          aria-label="Đi lấy giỏ kéo WinMart"
          onClick={() => startFetchingWinMartCarrier('basket')}
        >
          <HudActionIcon kind="basket" size={25} />
        </button>,
        <button
          key="winmart-use-cart-btn"
          type="button"
          className="hud-icon-action tone-primary"
          data-testid="winmart-use-cart-btn"
          title="Đi lấy xe đẩy bạc khung lưới WinMart"
          aria-label="Đi lấy xe đẩy bạc khung lưới WinMart"
          onClick={() => startFetchingWinMartCarrier('cart')}
        >
          <HudActionIcon kind="cart" size={25} />
        </button>
      ];
      if (winMartEntryPromptOpen && !nearbyWinMartCartBay) {
        bayBtns.push(
          <button
            key="winmart-dismiss-entry-btn"
            type="button"
            className="hud-icon-action sm"
            title="Bỏ qua"
            aria-label="Bỏ qua"
            onClick={() => dismissWinMartEntryPrompt()}
          >
            <span style={{ fontSize: 18, fontWeight: 700, lineHeight: 1 }}>×</span>
          </button>
        );
      }
      groups.push({
        id: 'winmart-cart-bay',
        dist: nearbyWinMartCartBay
          ? distTo(
              WINMART_CARRIER_PICKUP_TARGETS.cart.standWorldX,
              WINMART_CARRIER_PICKUP_TARGETS.cart.standWorldZ
            )
          : 0.45,
        category: 'winmart',
        buttons: bayBtns
      });
    }

    if (
      nearbyWinMartZoneId &&
      !activeWinMartZoneModal &&
      winMartCheckoutPhase === 'idle'
    ) {
      const zoneSpec = getWinMartZoneById(nearbyWinMartZoneId);
      const zDist =
        zoneSpec && zoneSpec.worldAnchors.length > 0
          ? Math.min(...zoneSpec.worldAnchors.map((a) => distTo(a.wx, a.wz)))
          : 1.75;
      groups.push({
        id: `winmart-zone-${nearbyWinMartZoneId}`,
        dist: zDist,
        category: 'winmart',
        buttons: [
          <button
            key="winmart-view-zone-btn"
            type="button"
            className="hud-icon-action tone-primary"
            data-testid="winmart-view-zone-btn"
            title="Xem hàng WinMart"
            aria-label="Xem hàng WinMart"
            onClick={() => openWinMartZoneModal(nearbyWinMartZoneId)}
          >
            <HudActionIcon kind="view" size={25} />
          </button>
        ]
      });
    }

    if (
      (nearbyWinMartCheckout !== 'none' || nearbyFightableNpcId === 'winmart_queue_npc') &&
      winMartCheckoutPhase === 'idle'
    ) {
      const lane = getActiveWinMartCheckoutLane();
      const checkoutBtns: ReactNode[] = [];
      if (nearbyFightableNpcId === 'winmart_queue_npc') {
        checkoutBtns.push(
          <button
            key="enter-combat-winmart-queue-btn"
            type="button"
            className="hud-icon-action tone-danger"
            data-testid="enter-combat-winmart-queue-btn"
            title="Đánh khách xếp hàng trước"
            aria-label="Đánh khách xếp hàng trước"
            onClick={() => enterCombatWithNpc('winmart_queue_npc')}
          >
            <HudActionIcon kind="fight" size={25} />
          </button>
        );
      }
      if (nearbyWinMartCheckout === 'front_ready') {
        checkoutBtns.push(
          <button
            key="winmart-start-checkout-btn"
            type="button"
            className="hud-icon-action tone-emerald"
            data-testid="winmart-start-checkout-btn"
            title="Đặt hàng lên bàn thanh toán"
            aria-label="Đặt hàng lên bàn thanh toán"
            onClick={() => startWinMartCheckout()}
          >
            <HudActionIcon kind="card" size={25} />
            <span className="hud-icon-badge">
              {winMartBasketItems.reduce((acc, e) => acc + e.qty, 0)}
            </span>
          </button>
        );
      }
      if (checkoutBtns.length > 0) {
        groups.push({
          id: 'winmart-checkout',
          dist: distTo(lane.pickupSpotWorldX, lane.pickupSpotWorldZ),
          category: 'winmart',
          buttons: checkoutBtns
        });
      }
    }

    // 12. Interactive NPCs (Tucson Guard, VinFast Saleswoman, Shop Staff, Mirror/PG Social)
    if (nearbyFightableNpcId === 'tucson_suit_salesman' && !hasCarKey) {
      groups.push({
        id: 'npc-tucson-guard',
        dist: npcDist('tucson_suit_salesman', liveCarState.x + 1.8, liveCarState.z),
        category: 'npc',
        buttons: [
          <button
            key="enter-combat-guard-btn"
            type="button"
            className="hud-icon-action tone-danger"
            data-testid="enter-combat-guard-btn"
            title="Đánh bảo vệ để lấy chìa khóa xe"
            aria-label="Đánh bảo vệ để lấy chìa khóa xe"
            onClick={() => enterCombatWithNpc('tucson_suit_salesman')}
          >
            <HudActionIcon kind="fight" size={25} />
          </button>
        ]
      });
    }

    if (
      !hasAnyVinFastKey &&
      (nearbyVinFastSalesman || nearbyFightableNpcId === 'vinfast_sales_lady')
    ) {
      const vfBtns: ReactNode[] = [];
      if (nearbyVinFastSalesman) {
        vfBtns.push(
          <button
            key="vinfast-open-modal-btn"
            type="button"
            className="hud-icon-action tone-primary"
            data-testid="vinfast-open-modal-btn"
            title="Mua xe máy điện VinFast"
            aria-label="Mua xe máy điện VinFast"
            onClick={() => openVinFastModal()}
          >
            <HudActionIcon kind="scooter_mount" size={25} />
          </button>
        );
      }
      if (nearbyFightableNpcId === 'vinfast_sales_lady') {
        vfBtns.push(
          <button
            key="enter-combat-vinfast-btn"
            type="button"
            className="hud-icon-action tone-danger"
            data-testid="enter-combat-vinfast-btn"
            title="Đánh nhân viên VinFast"
            aria-label="Đánh nhân viên VinFast"
            onClick={() => enterCombatWithNpc('vinfast_sales_lady')}
          >
            <HudActionIcon kind="fight" size={25} />
          </button>
        );
      }
      groups.push({
        id: 'npc-vinfast-sales',
        dist: distTo(VINFAST_SALESMAN_POS.x, VINFAST_SALESMAN_POS.z),
        category: 'npc',
        buttons: vfBtns
      });
    }

    if (nearbyNpc) {
      groups.push({
        id: `npc-staff-${nearbyNpc.id}`,
        dist: distTo(nearbyNpc.position[0], nearbyNpc.position[2]),
        category: 'npc',
        buttons:
          nearbyNpc.shopId === 'accessories'
            ? [
                <button
                  key="open-shop-btn"
                  type="button"
                  className="hud-icon-action tone-amber"
                  data-testid="open-shop-btn"
                  title="Xem Menu Đồ Uống"
                  aria-label="Xem Menu Đồ Uống"
                  onClick={() => handleOpenShopDrawerFor('accessories')}
                >
                  <HudActionIcon kind="drink" size={24} />
                </button>,
                <button
                  key="receive-suggestion-btn"
                  type="button"
                  className="hud-icon-action"
                  data-testid="receive-suggestion-btn"
                  title="Gọi Barista"
                  aria-label="Gọi Barista"
                  onClick={() => {
                    soundManager.speakFemaleStaffGreeting(nearbyNpc.name, nearbyNpc.greeting);
                    setActiveNpcDialog(nearbyNpc);
                  }}
                >
                  <HudActionIcon kind="chat" size={24} />
                </button>
              ]
            : [
                <button
                  key="receive-suggestion-btn"
                  type="button"
                  className="hud-icon-action tone-primary"
                  data-testid="receive-suggestion-btn"
                  title="Tư vấn cùng nhân viên"
                  aria-label="Tư vấn cùng nhân viên"
                  onClick={() => {
                    soundManager.speakFemaleStaffGreeting(nearbyNpc.name, nearbyNpc.greeting);
                    setActiveNpcDialog(nearbyNpc);
                  }}
                >
                  <HudActionIcon kind="chat" size={24} />
                </button>,
                <button
                  key="open-shop-btn"
                  type="button"
                  className="hud-icon-action"
                  data-testid="open-shop-btn"
                  title="Mở danh sách đồ"
                  aria-label="Mở danh sách đồ"
                  onClick={() => handleOpenShopDrawerFor(nearbyNpc.shopId)}
                >
                  <HudActionIcon kind="shop" size={24} />
                </button>
              ]
      });
    }

    if (nearbyMirrorNpc || nearbyPgNpc) {
      const targetX = nearbyMirrorNpc ? liveCombatBus.nearbyMirrorX : liveCombatBus.nearbyPgX;
      const targetZ = nearbyMirrorNpc ? liveCombatBus.nearbyMirrorZ : liveCombatBus.nearbyPgZ;
      groups.push({
        id: 'npc-social-slap',
        dist: targetX || targetZ ? distTo(targetX, targetZ) : 1.5,
        category: 'npc',
        buttons: [
          <button
            key="social-slap-btn"
            type="button"
            className="hud-icon-action tone-danger"
            data-testid="social-slap-btn"
            title="Tát"
            aria-label="Tát"
            onClick={() => {
              ensureBagsDroppedBeforeHit();
              if (nearbyMirrorNpc) {
                const pos =
                  liveCombatBus.nearbyMirrorNpcId === nearbyMirrorNpc.id
                    ? { x: liveCombatBus.nearbyMirrorX, z: liveCombatBus.nearbyMirrorZ }
                    : undefined;
                triggerPlayerCombatMove('slap', nearbyMirrorNpc.id, pos);
              } else if (nearbyPgNpc) {
                const pos =
                  liveCombatBus.nearbyPgNpcId === nearbyPgNpc.id
                    ? { x: liveCombatBus.nearbyPgX, z: liveCombatBus.nearbyPgZ }
                    : undefined;
                triggerPlayerCombatMove('slap', nearbyPgNpc.id, pos);
              }
            }}
          >
            <HudActionIcon kind="slap" size={24} />
          </button>,
          <button
            key="social-shove-btn"
            type="button"
            className="hud-icon-action tone-amber"
            data-testid="social-shove-btn"
            title="Xô đẩy"
            aria-label="Xô đẩy"
            onClick={() => {
              ensureBagsDroppedBeforeHit();
              if (nearbyMirrorNpc) {
                const pos =
                  liveCombatBus.nearbyMirrorNpcId === nearbyMirrorNpc.id
                    ? { x: liveCombatBus.nearbyMirrorX, z: liveCombatBus.nearbyMirrorZ }
                    : undefined;
                triggerPlayerCombatMove('shove', nearbyMirrorNpc.id, pos);
              } else if (nearbyPgNpc) {
                const pos =
                  liveCombatBus.nearbyPgNpcId === nearbyPgNpc.id
                    ? { x: liveCombatBus.nearbyPgX, z: liveCombatBus.nearbyPgZ }
                    : undefined;
                triggerPlayerCombatMove('shove', nearbyPgNpc.id, pos);
              }
            }}
          >
            <HudActionIcon kind="shove" size={24} />
          </button>
        ]
      });
    }

    // Sort strictly by Euclidean distance ascending (nearest interactive machine/equipment/object ALWAYS first!)
    groups.sort((a, b) => a.dist - b.dist);

    const selectedButtons: ReactNode[] = [];
    if (groups.length > 0) {
      const primary = groups[0];
      selectedButtons.push(...primary.buttons);

      // Only show secondary actions when genuinely co-located within 0.55m of the nearest object (max 4 primary grid slots)
      if (!primary.exclusiveVehicle) {
        for (let i = 1; i < groups.length; i++) {
          if (selectedButtons.length >= 4) break;
          const candidate = groups[i];
          if (candidate.exclusiveVehicle) continue;
          const isImmediatePickup = candidate.category === 'pickup' && candidate.dist <= 1.65;
          const isCoLocated =
            candidate.dist - primary.dist <= 0.55 ||
            (primary.category === 'seat' && candidate.category === 'seat' && candidate.dist <= 1.95);
          if (isImmediatePickup || isCoLocated) {
            const room = Math.max(0, 4 - selectedButtons.length);
            if (room > 0) {
              selectedButtons.push(...candidate.buttons.slice(0, room));
            }
          }
        }
      }
    }

    // Append active WinMart return-carrier or stow-bag utility control into the same non-overlapping grid
    if (winMartCheckoutPhase === 'idle' && !(groups[0]?.exclusiveVehicle)) {
      if (winMartCarrier !== 'none') {
        selectedButtons.push(
          <button
            key="winmart-return-carrier-pill"
            type="button"
            className="hud-icon-action sm"
            data-testid="winmart-return-carrier-pill"
            title={winMartCarrier === 'cart' ? 'Trả xe đẩy' : 'Trả giỏ kéo'}
            aria-label={winMartCarrier === 'cart' ? 'Trả xe đẩy' : 'Trả giỏ kéo'}
            onClick={() => setWinMartCarrier('none')}
          >
            <HudActionIcon kind="return_cart" size={22} />
            {winMartBasketItems.length > 0 && (
              <span className="hud-icon-badge">
                {winMartBasketItems.reduce((acc, e) => acc + e.qty, 0)}
              </span>
            )}
          </button>
        );
      }
      if (carryingWinMartBag) {
        selectedButtons.push(
          <button
            key="winmart-drop-bag-pill"
            type="button"
            className="hud-icon-action sm"
            data-testid="winmart-drop-bag-pill"
            title="Cất túi đồ WinMart"
            aria-label="Cất túi đồ WinMart"
            onClick={() => dropWinMartBag()}
          >
            <HudActionIcon kind="bag_stow" size={22} />
          </button>
        );
      }
    }

    return selectedButtons;
  })();

  if (liveVillaState.activeApartmentCode !== null || liveVillaState.isLoadingApartment) {
    return <VillaApartmentHUD />;
  }
  if (isFishShooterOpen) {
    return <FishShooterModal />;
  }
  if (activeGunCabinetId) {
    return <GunStrikeModal />;
  }
  if (activeClawZoneId) {
    return <ClawMachineModal />;
  }

  return (
    <>
      {/* Transient Falling-and-Dissolving Hall / Shop Entrance Title (Large Translucent White, No Box/Border) */}
      {zoneBanner && !isMirrorMode && !isCharacterView && (
        <div
          key={zoneBanner.key}
          className="zone-entry-banner"
          data-testid="zone-entry-banner"
          aria-live="polite"
        >
          {zoneBanner.label}
        </div>
      )}

      {/* Top Bar: Left = Shop Menu + Top-Left Patin/Scooter Mount & Dismount, Right = Wallet/Bag + Avatar */}
      <header
        className={`hud-header ${
          topLeftShopMenuConfig ||
          (!isDrivingCar &&
            !isRidingScooter &&
            !isMirrorMode &&
            !isSportMirrorMode &&
            !isCharacterView &&
            !isSeatedOrPlayingArcade &&
            (isRidingSportGear ||
              (nearbyParkedPatin && Boolean(parkedPatin)) ||
              (ownedPatinColors.length > 0 && !parkedPatin) ||
              (nearbyParkedScooter && Boolean(parkedScooter)) ||
              (ownedKickScooterColors.length > 0 && !parkedScooter)))
            ? ''
            : 'hud-header-right'
        }`}
      >
        <div className="hud-header-left">
          {topLeftShopMenuConfig && (
            <button
              type="button"
              className={`hud-top-left-shop-btn ${topLeftShopMenuConfig.isOpen ? 'is-open' : ''}`}
              data-testid={topLeftShopMenuConfig.testId}
              title={topLeftShopMenuConfig.label}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={topLeftShopMenuConfig.onClick}
            >
              <HudActionIcon kind="menu" size={13} />
              <span className="hud-shop-btn-label">Shop</span>
            </button>
          )}

          {!isDrivingCar &&
            !isRidingScooter &&
            !isMirrorMode &&
            !isSportMirrorMode &&
            !isCharacterView &&
            !isSeatedOrPlayingArcade &&
            !isSportShopModalOpen && (
              <>
                {!isRidingSportGear &&
                  ((nearbyParkedPatin && parkedPatin) ||
                    (ownedPatinColors.length > 0 && !parkedPatin)) && (
                    <button
                      type="button"
                      className="hud-top-left-gear-btn tone-patin"
                      data-testid="sport-mount-patin-btn"
                      title="Lên giầy trượt Patin"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() =>
                        equipSportGear(
                          'patin',
                          parkedPatin?.colorId ?? selectedPatinColor ?? ownedPatinColors[0]
                        )
                      }
                    >
                      <span>🛼 Patin</span>
                    </button>
                  )}
                {!isRidingSportGear &&
                  ((nearbyParkedScooter && parkedScooter) ||
                    (ownedKickScooterColors.length > 0 && !parkedScooter)) && (
                    <button
                      type="button"
                      className="hud-top-left-gear-btn tone-scooter"
                      data-testid="sport-mount-scooter-btn"
                      title="Lên xe trượt Scooter"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() =>
                        equipSportGear(
                          'kick_scooter',
                          parkedScooter?.colorId ??
                            selectedKickScooterColor ??
                            ownedKickScooterColors[0]
                        )
                      }
                    >
                      <span>🛴 Scooter</span>
                    </button>
                  )}
                {isRidingSportGear && (
                  <div
                    className="hud-top-left-gear-group"
                    data-testid="sport-gear-drive-dock"
                    role="group"
                    aria-label={
                      activeSportGear === 'patin'
                        ? 'Điều khiển Giầy trượt Patin'
                        : 'Điều khiển Xe Scooter'
                    }
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="hud-top-left-gear-btn tone-exit"
                      data-testid="sport-gear-dismount-btn"
                      onClick={() => dismountSportGear()}
                    >
                      <span>{activeSportGear === 'patin' ? '🛼 Xuống' : '🛴 Xuống'}</span>
                    </button>
                    {activeSportGear === 'patin' && nearbyParkedScooter && parkedScooter && (
                      <button
                        type="button"
                        className="hud-top-left-gear-btn tone-scooter"
                        data-testid="sport-switch-to-scooter-btn"
                        onClick={() => equipSportGear('kick_scooter', parkedScooter.colorId)}
                      >
                        <span>🛴 Scooter</span>
                      </button>
                    )}
                    {activeSportGear === 'kick_scooter' && nearbyParkedPatin && parkedPatin && (
                      <button
                        type="button"
                        className="hud-top-left-gear-btn tone-patin"
                        data-testid="sport-switch-to-patin-btn"
                        onClick={() => equipSportGear('patin', parkedPatin.colorId)}
                      >
                        <span>🛼 Patin</span>
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
        </div>
        <div className="hud-stats">
          {Boolean(topLeftShopMenuConfig?.isOpen) && !isOnAnyVehicle && (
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
          <button
            type="button"
            className="hud-avatar-btn"
            data-testid="hud-character-avatar-btn"
            aria-label="Thông tin nhân vật"
            title="Thông tin nhân vật, sức khỏe & tài sản"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setShowCharacterProfile((v) => !v)}
          >
            <img
              src="/textures/kjjm-avatar.jpg?v=3"
              alt="Kjjm"
              className="hud-avatar-img"
            />
          </button>
        </div>
      </header>

      {/* Toast Notification (Translucent) */}
      {showCharacterProfile && (
        <CharacterProfileModal
          onClose={() => setShowCharacterProfile(false)}
          onOpenShoppingBag={() => setShowBagModal(true)}
        />
      )}
      {lastToast && (
        <div className="hud-toast" role="status" data-testid="hud-toast">
          {lastToast}
        </div>
      )}

      {/* Subtle Faint Spatial Streaming Loading Indicator */}
      {isSpatialLoading && (
        <div className="spatial-loading-badge" role="status" aria-live="polite" data-testid="spatial-loading-badge">
          <span className="spatial-loading-spinner" aria-hidden="true" />
          <span>Đang tải...</span>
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

      {/* Mirror Mode Controls: Clean button to open Multi-Slot Try-On Picker (no product list shown by default!) */}
      {isMirrorMode && (
        <div className="hud-mirror-controls" data-testid="mirror-controls">
          {mirrorPickerOpen && (
            <section
              className="mirror-picker-drawer"
              aria-label="Chọn đồ thử phối nhiều vị trí"
              data-testid="mirror-picker-drawer"
            >
              <div className="mirror-picker-header">
                <div className="mirror-picker-title-group">
                  <strong className="mirror-picker-title">Chọn đồ phối thử</strong>
                  <span className="mirror-picker-sub">
                    {equippedSlotCount > 0
                      ? `Đang phối ${equippedSlotCount} món (không trùng vị trí)`
                      : 'Chạm chọn nhiều món khác vị trí cơ thể'}
                  </span>
                </div>
                <div className="mirror-picker-header-actions">
                  {equippedSlotCount > 0 && (
                    <button
                      type="button"
                      className="mirror-picker-clear-btn"
                      onClick={() => resetOutfit()}
                    >
                      Tháo hết
                    </button>
                  )}
                  <button
                    type="button"
                    className="mirror-picker-close-btn"
                    onClick={() => setMirrorPickerOpen(false)}
                  >
                    Đóng
                  </button>
                </div>
              </div>

              <div className="mirror-picker-tabs" role="tablist" aria-label="Nhóm vị trí cơ thể">
                {MIRROR_PICKER_SLOTS.map((tab) => {
                  const hasActiveInSlot =
                    tab.key !== 'all' && Boolean(equippedOutfit[tab.key]);
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={mirrorPickerSlot === tab.key}
                      className={`mirror-picker-tab ${mirrorPickerSlot === tab.key ? 'active' : ''}`}
                      onClick={() => setMirrorPickerSlot(tab.key)}
                    >
                      <span>{tab.label}</span>
                      {hasActiveInSlot && <span className="mirror-picker-tab-dot" />}
                    </button>
                  );
                })}
              </div>

              <div className="mirror-picker-grid" role="list">
                {mirrorWearableItems.map((item) => {
                  const worn = isEquipped(item);
                  const inCart = isInCart(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="listitem"
                      className={`mirror-picker-card ${worn ? 'active' : ''}`}
                      onClick={() => toggleTryOnItem(item)}
                    >
                      <div className="mirror-picker-thumb-wrap">
                        <img
                          src={item.thumbnail || buildFallbackProductThumb(item)}
                          alt={item.name}
                          className="mirror-picker-thumb"
                          loading="lazy"
                        />
                        {worn && <span className="mirror-picker-worn-badge">Đang thử ✓</span>}
                      </div>
                      <div className="mirror-picker-card-info">
                        <span className="mirror-picker-slot-tag">{SLOT_LABELS[item.slot]}</span>
                        <span className="mirror-picker-card-name">
                          {item.isFullSet ? `Set: ${item.name}` : item.name}
                        </span>
                        <span className="mirror-picker-card-price">
                          {formatVnd(item.price)}
                          {inCart ? ' · ✓ Giỏ' : ''}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <div className="mirror-action-row">
            <button
              type="button"
              className={`hud-mirror-picker-btn ${mirrorPickerOpen ? 'open' : ''}`}
              data-testid="mirror-open-picker-btn"
              onClick={() => setMirrorPickerOpen((prev) => !prev)}
            >
              {mirrorPickerOpen ? 'Ẩn thử' : 'Đồ thử'}
              {equippedSlotCount > 0 ? ` (${equippedSlotCount})` : ''}
            </button>
            <button
              type="button"
              className="hud-mirror-cart-btn"
              data-testid="mirror-add-to-cart-btn"
              onClick={() => addEquippedToCart()}
            >
              + Giỏ{cartItems.length > 0 ? ` (${cartItems.length})` : ''}
            </button>
            <button
              type="button"
              className="hud-mirror-exit-inline"
              data-testid="exit-mirror-btn"
              onClick={() => setMirrorMode(false)}
            >
              Đóng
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
            {nearbyNpc && nearbyNpc.shopId !== 'accessories' && (
              <button
                type="button"
                className="thumb-quick-btn secondary"
                data-testid="charview-open-shop-btn"
                onClick={() => handleOpenShopDrawerFor(nearbyNpc.shopId)}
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
                  Mua ({formatVnd(cartTotal)})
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

      {/* Unified Bottom-Right Row/Column Grid for Nearest Interactive Equipment, Objects & NPCs */}
      {bottomRightActionButtons.length > 0 && (
        <div
          className="hud-bottom-right-grid"
          data-testid="hud-action-grid"
          role="group"
          aria-label="Hành động tương tác gần nhất"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {bottomRightActionButtons}
        </div>
      )}

      {/* Restroom Seated Toilet "Xong" Action Button (Stand up, flush & step out) */}
      {restroomToiletSeated && !isMirrorMode && !isCharacterView && (
        <div
          className="massage-prompt-bar hud-icon-row"
          data-testid="restroom-toilet-done-dock"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="hud-icon-action tone-emerald"
            data-testid="restroom-toilet-done-btn"
            title="Xong — đứng dậy và bước ra ngoài"
            aria-label="Xong"
            style={{ width: 'auto', padding: '0 18px', gap: '8px', fontSize: '14px', fontWeight: 700 }}
            onClick={() => finishRestroomToilet()}
          >
            <HudActionIcon kind="check_done" size={22} />
            <span>Xong</span>
          </button>
        </div>
      )}

      {/* Restroom Active 3-Second Hand-Washing Indicator */}
      {restroomHandWashActive && !isMirrorMode && !isCharacterView && (
        <div
          className="massage-prompt-bar hud-icon-row"
          data-testid="restroom-washing-indicator"
          style={{
            padding: '10px 18px',
            borderRadius: '14px',
            background: 'rgba(15, 23, 42, 0.88)',
            color: '#f8fafc',
            fontSize: '13px',
            fontWeight: 700,
            border: '1px solid rgba(148, 163, 184, 0.35)'
          }}
        >
          <HudActionIcon kind="wash_hands" size={20} />
          <span>Đang rửa tay (3 giây)...</span>
        </div>
      )}

      {/* Fountain Bench Seated Stand-Up Translucent Icon */}
      {seatedFountainSeatId && !isMirrorMode && !isCharacterView && (
        <div
          className="massage-prompt-bar hud-icon-row"
          data-testid="fountain-seat-dock"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="hud-icon-action tone-danger"
            data-testid="fountain-stand-up-btn"
            title="Đứng dậy"
            aria-label="Đứng dậy"
            onClick={() => standUpFromFountainSeat()}
          >
            <HudActionIcon kind="stand" size={25} />
          </button>
        </div>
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
                  className="shop-clear-group-btn view-all-btn"
                  data-testid="shop-view-all-btn"
                  onClick={() => clearShopGroupFilter()}
                >
                  <MenuCategoryIcon icon="all" size={14} />
                  <span>Xem tất cả</span>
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

          {shopCategoryGroups.length > 1 && activeShopId && (
            <div className="shop-group-icon-tabs" role="tablist" aria-label="Nhóm sản phẩm">
              <button
                type="button"
                role="tab"
                aria-selected={!isFilteredByGroup}
                className={`menu-icon-tab ${!isFilteredByGroup ? 'active' : ''}`}
                style={!isFilteredByGroup ? { backgroundColor: currentShop.accentColor, borderColor: currentShop.accentColor } : undefined}
                onClick={() => clearShopGroupFilter()}
              >
                <MenuCategoryIcon icon="all" size={15} />
                <span>Tất cả</span>
              </button>
              {shopCategoryGroups.map((g) => {
                const isGroupActive = isFilteredByGroup && activeShopGroupFilter?.groupId === g.groupId;
                return (
                  <button
                    key={g.groupId}
                    type="button"
                    role="tab"
                    aria-selected={isGroupActive}
                    className={`menu-icon-tab ${isGroupActive ? 'active' : ''}`}
                    style={isGroupActive ? { backgroundColor: currentShop.accentColor, borderColor: currentShop.accentColor } : undefined}
                    onClick={() => openShopCatalog(activeShopId, { groupId: g.groupId, groupLabel: g.groupLabel })}
                  >
                    <MenuCategoryIcon icon={resolveGroupIconKey(g.groupId)} size={15} />
                    <span>{g.groupLabel}</span>
                  </button>
                );
              })}
            </div>
          )}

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
                      {currentShop.id === 'accessories'
                        ? (CAFE_CATEGORY_LABELS[item.cafeCategory ?? ''] ?? 'Đồ uống')
                        : item.isFullSet
                          ? 'Full Set'
                          : SLOT_LABELS[item.slot]}
                    </span>
                  </div>
                  <div className="shop-card-name">{item.name}</div>
                  <div className="shop-card-sizes" data-testid={`card-sizes-${item.id}`}>
                    {currentShop.id === 'accessories'
                      ? (item.defaultSize ?? 'Phần tiêu chuẩn')
                      : formatCardSizeRange(item)}
                  </div>
                  <div className="shop-card-foot">
                    <span className="shop-card-price">{formatVnd(item.price)}</span>
                    {owned && currentShop.id !== 'accessories' ? (
                      <span className="chip-owned">Đã mua</span>
                    ) : inCart ? (
                      <span className="chip-owned">Trong giỏ</span>
                    ) : inTryOn && currentShop.id !== 'accessories' ? (
                      <span className="chip-equipped">Túi Thử</span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Product Specification, Detailed Image Preview & Interactive Size Selector (hidden for Cafe menu) */}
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
            </div>
            {currentShop.id !== 'accessories' && (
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
            )}
          </div>

          <div className="shop-actions">
            {currentShop.id === 'accessories' ? (
              <>
                <button
                  type="button"
                  className="btn-primary"
                  data-testid="cafe-add-cart-btn"
                  disabled={isInCart(activeItem.id)}
                  style={!isInCart(activeItem.id) ? { backgroundColor: currentShop.accentColor } : undefined}
                  onClick={() => addToCart(activeItem)}
                >
                  {isInCart(activeItem.id)
                    ? 'Trong giỏ ✓'
                    : `+ Giỏ (${formatVnd(activeItem.price)})`}
                </button>
                <button
                  type="button"
                  className="cafe-checkout-inline-btn"
                  data-testid="cafe-checkout-btn"
                  disabled={cartItems.length === 0}
                  onClick={() => {
                    const res = checkoutCart();
                    if (res.ok) {
                      soundManager.playMoneyInsert();
                      setShopDrawerOpen(false);
                    }
                  }}
                >
                  {cartItems.length > 0
                    ? `Mua (${cartItems.length})`
                    : 'Mua'}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn-secondary"
                  data-testid="try-on-btn"
                  onClick={() => handleTryOnBasketAdd(activeItem)}
                >
                  {isInTryOn(activeItem.id)
                    ? `Thử (${tryOnBasket.length})`
                    : 'Thử'}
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
                      ? 'Trong giỏ ✓'
                      : `+ Giỏ (${activeChosenSize})`}
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {/* Interactive Hyundai Tucson Seated Driving Controls (Translucent Icon-Only!) */}
      {carBoardingState === 'seated' && !isMirrorMode && !isCharacterView && (
        <div
          className="car-drive-dock"
          data-testid="car-drive-dock"
          role="group"
          aria-label="Điều khiển xe Hyundai Tucson"
        >
          <div className="car-drive-row hud-icon-row">
            {!isCarEngineOn && isCarStopped && (
              <button
                type="button"
                className="hud-icon-action tone-danger"
                data-testid="car-exit-btn"
                title="Xuống xe"
                aria-label="Xuống xe"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => startCarExit()}
              >
                <HudActionIcon kind="exit_vehicle" size={25} />
              </button>
            )}

            <button
              type="button"
              className={`hud-icon-action ${isCarEngineOn ? 'tone-active' : 'tone-emerald'}`}
              data-testid="car-engine-btn"
              title={isCarEngineOn ? 'Tắt máy' : 'Nổ máy'}
              aria-label={isCarEngineOn ? 'Tắt máy' : 'Nổ máy'}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => toggleCarEngine()}
            >
              <HudActionIcon kind="engine" size={26} />
            </button>

            {isCarEngineOn && (
              <button
                type="button"
                className={`hud-icon-action tone-amber ${hornDown ? 'pressed' : ''}`}
                data-testid="car-horn-btn"
                title="Bấm còi xe"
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
                <HudActionIcon kind="horn" size={25} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Interactive Massage Chair Controls when seated (Icon-Only!) */}
      {seatedMassageChairId && !isMirrorMode && !isCharacterView && (
        <div
          className="massage-control-dock"
          data-testid="massage-control-dock"
          aria-label="Điều khiển ghế mát xa"
        >
          {massageRemainingSec > 0 && (
            <div className="massage-status-tag" data-testid="massage-countdown">
              {massageRemainingSec}s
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

          <div className="massage-action-row hud-icon-row">
            <button
              type="button"
              className={`hud-icon-action ${massagePaymentOpen ? 'tone-active' : 'tone-emerald'}`}
              data-testid="massage-insert-money-btn"
              title="Đút tiền mát xa"
              aria-label="Đút tiền mát xa"
              onClick={() => setMassagePaymentOpen(!massagePaymentOpen)}
            >
              <HudActionIcon kind="money" size={25} />
            </button>
            <button
              type="button"
              className="hud-icon-action tone-danger"
              data-testid="massage-stand-up-btn"
              title="Đứng dậy"
              aria-label="Đứng dậy"
              onClick={() => {
                soundManager.setMassageHumActive(false);
                standUpFromMassageChair();
              }}
            >
              <HudActionIcon kind="stand" size={25} />
            </button>
          </div>
        </div>
      )}

      {/* Highlands Coffee Seated Action Dock (Icon-Only!) */}
      {seatedCafeSeatId && !isMirrorMode && !isCharacterView && (
        <div
          className="cafe-seat-dock hud-icon-row"
          data-testid="cafe-seat-dock"
          aria-label="Hành động khi ngồi tại bàn Highlands Coffee"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {carriedCafeOrder !== null && (
            <button
              type="button"
              className="hud-icon-action tone-amber"
              data-testid="cafe-place-table-btn"
              title="Đặt đồ lên bàn"
              aria-label="Đặt đồ lên bàn"
              onClick={() => {
                placeCafeOrderOnTable();
                soundManager.playPlaceCup();
              }}
            >
              <HudActionIcon kind="place_cup" size={24} />
            </button>
          )}
          {carriedCafeOrder === null && tablePlacedCafeOrder?.seatId === seatedCafeSeatId && (
            <button
              type="button"
              className="hud-icon-action tone-primary"
              data-testid="cafe-pickup-table-btn"
              title="Cầm đồ uống lên"
              aria-label="Cầm đồ uống lên"
              onClick={() => {
                const seat = getCafeSeatById(seatedCafeSeatId);
                triggerWorldItemPickup({
                  x: seat ? seat.tablePlaceWorldX : livePlayerTransform.x,
                  y: CAFE_TABLETOP_Y,
                  z: seat ? seat.tablePlaceWorldZ : livePlayerTransform.z,
                  hand: 'left',
                  seatedReach: true,
                  onGrab: () => {
                    soundManager.playPlaceCup();
                    pickupTableCafeOrder();
                  }
                });
              }}
            >
              <HudActionIcon kind="bag_pickup" size={24} />
            </button>
          )}
          <button
            type="button"
            className={`hud-icon-action ${isCafePhoneBrowsing ? 'tone-active' : ''}`}
            data-testid="cafe-phone-btn"
            title={isCafePhoneBrowsing ? 'Cất điện thoại' : 'Lướt điện thoại'}
            aria-label={isCafePhoneBrowsing ? 'Cất điện thoại' : 'Lướt điện thoại'}
            onClick={() => toggleCafePhoneBrowsing()}
          >
            <HudActionIcon kind="phone" size={24} />
          </button>
          {(carriedCafeOrder !== null || tablePlacedCafeOrder?.seatId === seatedCafeSeatId) && (
            <button
              type="button"
              className="hud-icon-action tone-emerald"
              data-testid="cafe-sip-btn"
              title="Uống"
              aria-label="Uống"
              onClick={() => {
                sipCafeDrink();
                soundManager.playSipDrink();
              }}
            >
              <HudActionIcon kind="drink" size={24} />
            </button>
          )}
          <button
            type="button"
            className="hud-icon-action tone-danger"
            data-testid="cafe-stand-up-btn"
            title="Đứng dậy"
            aria-label="Đứng dậy"
            onClick={() => standUpFromCafeSeat()}
          >
            <HudActionIcon kind="stand" size={24} />
          </button>
        </div>
      )}

      {/* Shop Kem & Bánh mỳ Seated Dining Action Dock (Icon-Only: Place, Pickup, Phone, Eat/Drink, Stand Up!) */}
      {seatedBakerySeatId && !isMirrorMode && !isCharacterView && (
        <div
          className="cafe-seat-dock hud-icon-row"
          data-testid="bakery-seat-dock"
          aria-label="Hành động khi ngồi tại bàn Bánh mỳ & Kem"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {carriedBakeryOrder !== null && (
            <button
              type="button"
              className="hud-icon-action tone-amber"
              data-testid="bakery-place-table-btn"
              title="Đặt đồ lên bàn"
              aria-label="Đặt đồ lên bàn"
              onClick={() => {
                placeBakeryOrderOnTable();
                soundManager.playPlaceCup();
              }}
            >
              <HudActionIcon kind="place_cup" size={24} />
            </button>
          )}
          {carriedBakeryOrder === null && tablePlacedBakeryOrder?.seatId === seatedBakerySeatId && (
            <button
              type="button"
              className="hud-icon-action tone-primary"
              data-testid="bakery-pickup-table-btn"
              title="Cầm đồ ăn lên"
              aria-label="Cầm đồ ăn lên"
              onClick={() => {
                const seat = getBakerySeatById(seatedBakerySeatId);
                triggerWorldItemPickup({
                  x: seat ? seat.tablePlaceWorldX : livePlayerTransform.x,
                  y: BAKERY_TABLETOP_Y,
                  z: seat ? seat.tablePlaceWorldZ : livePlayerTransform.z,
                  hand: 'left',
                  seatedReach: true,
                  onGrab: () => {
                    soundManager.playPlaceCup();
                    pickupTableBakeryOrder();
                  }
                });
              }}
            >
              <HudActionIcon kind="bag_pickup" size={24} />
            </button>
          )}
          <button
            type="button"
            className={`hud-icon-action ${isBakeryPhoneBrowsing ? 'tone-active' : ''}`}
            data-testid="bakery-phone-btn"
            title={isBakeryPhoneBrowsing ? 'Cất điện thoại' : 'Lướt điện thoại'}
            aria-label={isBakeryPhoneBrowsing ? 'Cất điện thoại' : 'Lướt điện thoại'}
            onClick={() => toggleBakeryPhoneBrowsing()}
          >
            <HudActionIcon kind="phone" size={24} />
          </button>
          {(carriedBakeryOrder !== null || tablePlacedBakeryOrder?.seatId === seatedBakerySeatId) && (
            <button
              type="button"
              className="hud-icon-action tone-emerald"
              data-testid="bakery-eat-btn"
              title={
                (carriedBakeryOrder ?? tablePlacedBakeryOrder)?.isDrink
                  ? 'Uống nước'
                  : 'Ăn thưởng thức'
              }
              aria-label={
                (carriedBakeryOrder ?? tablePlacedBakeryOrder)?.isDrink
                  ? 'Uống nước'
                  : 'Ăn thưởng thức'
              }
              onClick={() => {
                eatBakeryOrder();
              }}
            >
              <HudActionIcon
                kind={(carriedBakeryOrder ?? tablePlacedBakeryOrder)?.isDrink ? 'drink' : 'utensils'}
                size={24}
              />
            </button>
          )}
          <button
            type="button"
            className="hud-icon-action tone-danger"
            data-testid="bakery-stand-up-btn"
            title="Đứng dậy"
            aria-label="Đứng dậy"
            onClick={() => standUpFromBakerySeat()}
          >
            <HudActionIcon kind="stand" size={24} />
          </button>
        </div>
      )}

      {/* Golden Gate BBQ Seated Dining Action Bar (Icon-Only: Phone, Grill, Eat, Drink, Menu, Stand Up!) */}
      {seatedBbqSeatId && !isMirrorMode && !isCharacterView && (
        <div
          className="massage-prompt-bar hud-icon-row"
          data-testid="bbq-seat-dock"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className={`hud-icon-action ${isBbqPhoneBrowsing ? 'tone-active' : ''}`}
            data-testid="bbq-phone-btn"
            title={isBbqPhoneBrowsing ? 'Đặt điện thoại lên bàn' : 'Cầm xem điện thoại'}
            aria-label={isBbqPhoneBrowsing ? 'Đặt điện thoại lên bàn' : 'Cầm xem điện thoại'}
            onClick={() => toggleBbqPhoneBrowsing()}
          >
            <HudActionIcon kind="phone" size={24} />
          </button>
          <button
            type="button"
            className="hud-icon-action tone-amber"
            data-testid="bbq-grill-btn"
            title="Nướng đồ ăn trên bếp"
            aria-label="Nướng đồ ăn trên bếp"
            onClick={() => triggerBbqGrill()}
          >
            <HudActionIcon kind="grill" size={25} />
          </button>
          <button
            type="button"
            className="hud-icon-action tone-primary"
            data-testid="bbq-eat-btn"
            title="Gắp ăn"
            aria-label="Gắp ăn"
            onClick={() => triggerBbqEat()}
          >
            <HudActionIcon kind="utensils" size={24} />
          </button>
          <button
            type="button"
            className="hud-icon-action tone-emerald"
            data-testid="bbq-drink-btn"
            title="Uống nước"
            aria-label="Uống nước"
            onClick={() => triggerBbqDrink()}
          >
            <HudActionIcon kind="drink" size={24} />
          </button>
          <button
            type="button"
            className={`hud-icon-action ${bbqMenuOpen ? 'tone-active' : ''}`}
            data-testid="bbq-menu-btn"
            title="Mở Menu gọi thêm đồ nướng"
            aria-label="Mở Menu gọi thêm đồ nướng"
            onClick={() => setBbqMenuOpen(!bbqMenuOpen)}
          >
            <HudActionIcon kind="menu" size={24} />
          </button>
          <button
            type="button"
            className="hud-icon-action tone-danger"
            data-testid="bbq-stand-up-btn"
            title="Đứng dậy"
            aria-label="Đứng dậy"
            onClick={() => standUpFromBbqSeat()}
          >
            <HudActionIcon kind="stand" size={24} />
          </button>
        </div>
      )}

      {/* Golden Gate BBQ Table Order Menu Modal (No backdrop-filter!) */}
      {bbqMenuOpen && !isMirrorMode && !isCharacterView && (
        <div
          className="wm-modal-backdrop"
          data-testid="bbq-menu-modal"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setBbqMenuOpen(false)}
        >
          <div
            className="wm-modal-card"
            style={{ background: '#1a1210', borderColor: '#5c2820', color: '#fdf6ec' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="wm-modal-header" style={{ borderBottomColor: 'rgba(255,220,180,0.14)' }}>
              <div className="wm-modal-head-copy">
                <div className="wm-modal-eyebrow" style={{ color: '#f59e0b' }}>
                  GOLDEN GATE BBQ · THỰC ĐƠN NƯỚNG &amp; LẨU
                </div>
                <h3 className="wm-modal-title" style={{ color: '#fff7ed' }}>
                  Gọi thêm món tại bàn
                </h3>
                <div className="wm-modal-sub" style={{ color: '#d6c3b2' }}>
                  {seatedBbqSeatId
                    ? 'Chọn khay thịt tươi, hải sản hoặc Soju để phục vụ lên bếp ngay'
                    : 'Ngồi vào bàn nướng BBQ để gọi món phục vụ trực tiếp lên bếp'}
                </div>
              </div>
              <button
                type="button"
                className="wm-modal-close"
                onClick={() => setBbqMenuOpen(false)}
                aria-label="Đóng thực đơn BBQ"
              >
                ✕
              </button>
            </div>
            <div className="wm-product-list">
              {BBQ_MENU_ITEMS.map((dish) => (
                <div
                  key={dish.id}
                  className="wm-product-row"
                  style={{
                    background: 'rgba(255,244,230,0.06)',
                    borderColor: 'rgba(255,214,170,0.14)'
                  }}
                >
                  <img
                    src={dish.photoUrl}
                    alt={dish.name}
                    loading="lazy"
                    className="wm-prod-thumb"
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: 10,
                      objectFit: 'cover',
                      border: `1.5px solid ${dish.accent}`,
                      flexShrink: 0
                    }}
                  />
                  <div className="wm-prod-info">
                    <div className="wm-prod-name" style={{ color: '#fff7ed' }}>
                      {dish.name}
                    </div>
                    <div className="wm-prod-meta">
                      <span style={{ color: '#f59e0b', fontWeight: 700 }}>
                        {formatVnd(dish.price)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="wm-add-btn"
                    style={{ background: '#b91c1c', color: '#fff' }}
                    onClick={() => {
                      if (!seatedBbqSeatId) {
                        setToast('Hãy ngồi vào bàn nướng BBQ trước khi gọi món!');
                        return;
                      }
                      orderBbqDish(dish.id);
                    }}
                  >
                    Gọi món
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* WinMart Zone-Specific Product List Modal ("Xem" -> chọn loại hàng, số lượng -> Bỏ vào giỏ) */}
      {activeWinMartZoneModal && (() => {
        const zone = getWinMartZoneById(activeWinMartZoneModal);
        if (!zone) return null;
        const zoneProducts = getWinMartProductsByZone(zone.id);
        const basketQtyCount = winMartBasketItems.reduce((sum, e) => sum + e.qty, 0);
        const basketTotalVnd = winMartBasketItems.reduce(
          (sum, e) => sum + e.product.price * e.qty,
          0
        );
        return (
          <div
            className="wm-modal-backdrop"
            data-testid="winmart-zone-modal"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => closeWinMartZoneModal()}
          >
            <div className="wm-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="wm-modal-header">
                <img src={zone.photoUrl} alt={zone.title} className="wm-modal-hero-thumb" />
                <div className="wm-modal-head-copy">
                  <div className="wm-modal-eyebrow">WINMART · KHU HÀNG</div>
                  <h3 className="wm-modal-title">{zone.title}</h3>
                  <div className="wm-modal-sub">{zone.subtitle}</div>
                </div>
                <button
                  type="button"
                  className="wm-modal-close"
                  onClick={() => closeWinMartZoneModal()}
                  aria-label="Đóng"
                >
                  ✕
                </button>
              </div>

              <div className="wm-product-list">
                {zoneProducts.map((prod) => {
                  const draftQty = winMartQtyDraft[prod.id] ?? 1;
                  const inBasket = winMartBasketItems.find((e) => e.product.id === prod.id);
                  return (
                    <div key={prod.id} className="wm-product-row">
                      <img src={prod.photoUrl} alt={prod.name} className="wm-prod-thumb" />
                      <div className="wm-prod-info">
                        <div className="wm-prod-name">{prod.name}</div>
                        <div className="wm-prod-meta">
                          <span>{prod.unit}</span>
                          <span className="wm-prod-price">{formatVnd(prod.price)}</span>
                        </div>
                        {inBasket && (
                          <div className="wm-in-basket-row">
                            <span>Trong giỏ: {inBasket.qty}</span>
                            <button
                              type="button"
                              className="wm-remove-link"
                              onClick={() => setWinMartItemQty(prod.id, 0)}
                            >
                              Bỏ bớt
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="wm-prod-controls">
                        <div className="wm-qty-stepper">
                          <button
                            type="button"
                            className="wm-qty-btn"
                            onClick={() =>
                              setWinMartQtyDraft((prev) => ({
                                ...prev,
                                [prod.id]: Math.max(1, (prev[prod.id] ?? 1) - 1)
                              }))
                            }
                          >
                            −
                          </button>
                          <span className="wm-qty-val">{draftQty}</span>
                          <button
                            type="button"
                            className="wm-qty-btn"
                            onClick={() =>
                              setWinMartQtyDraft((prev) => ({
                                ...prev,
                                [prod.id]: Math.min(20, (prev[prod.id] ?? 1) + 1)
                              }))
                            }
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          className="wm-add-btn"
                          onClick={() => {
                            addWinMartItem(prod, draftQty);
                            setWinMartQtyDraft((prev) => ({ ...prev, [prod.id]: 1 }));
                          }}
                        >
                          Bỏ vào giỏ
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="wm-modal-footer">
                <div className="wm-basket-summary">
                  <strong>Giỏ hàng: {basketQtyCount} sản phẩm</strong>
                  <span>Tạm tính: {formatVnd(basketTotalVnd)} · Ra Quầy 23 để thanh toán</span>
                </div>
                <button
                  type="button"
                  className="wm-done-btn"
                  onClick={() => closeWinMartZoneModal()}
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* WinMart Live Checkout Receipt & Action Panel (Quét mã live -> Tổng tiền -> Đưa Thẻ -> Xách đồ) */}
      {winMartCheckoutPhase !== 'idle' && !isMirrorMode && !isCharacterView && (() => {
        const scannedTotal = winMartScannedItems.reduce(
          (sum, e) => sum + e.product.price * e.qty,
          0
        );
        const phaseStatus =
          winMartCheckoutPhase === 'unloading_and_scanning'
            ? 'Đang bốc từng món & quét mã vạch...'
            : winMartCheckoutPhase === 'awaiting_card'
              ? 'Đã quét xong · Vui lòng đưa thẻ ngân hàng'
              : winMartCheckoutPhase === 'paying_card'
                ? 'Thu ngân đang quẹt thẻ & in hóa đơn...'
                : 'Đã trả thẻ & đóng túi trắng · Mời xách đồ!';

        return (
          <div
            className="wm-checkout-receipt"
            data-testid="winmart-checkout-receipt"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="wm-receipt-header">
              <div className="wm-receipt-brand">WINMART · QUẦY THANH TOÁN 23</div>
              <div className="wm-receipt-status">{phaseStatus}</div>
            </div>

            <div className="wm-receipt-lines">
              {winMartScannedItems.length === 0 ? (
                <div className="wm-receipt-empty">Chờ quét sản phẩm đầu tiên...</div>
              ) : (
                winMartScannedItems.map((entry) => (
                  <div key={entry.product.id} className="wm-receipt-line">
                    <span className="wm-receipt-name">
                      {entry.qty}× {entry.product.name}
                    </span>
                    <span className="wm-receipt-amt">
                      {formatVnd(entry.product.price * entry.qty)}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="wm-receipt-total-row">
              <span>TỔNG CỘNG</span>
              <strong>{formatVnd(scannedTotal)}</strong>
            </div>

            {winMartCheckoutPhase === 'awaiting_card' && (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '4px 0 12px' }}>
                <button
                  type="button"
                  className="hud-icon-action tone-primary"
                  data-testid="winmart-pay-card-btn"
                  title="Đưa thẻ ngân hàng thanh toán"
                  aria-label="Đưa thẻ ngân hàng thanh toán"
                  onClick={() => payWinMartByCard()}
                >
                  <HudActionIcon kind="card" size={26} />
                </button>
              </div>
            )}

            {winMartCheckoutPhase === 'ready_pickup' && (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '4px 0 12px' }}>
                <button
                  type="button"
                  className="hud-icon-action tone-emerald"
                  data-testid="winmart-pickup-bag-btn"
                  title="Xách túi nilon đồ WinMart"
                  aria-label="Xách túi nilon đồ WinMart"
                  onClick={() => {
                    const activeLane = getActiveWinMartCheckoutLane();
                    triggerWorldItemPickup({
                      x: activeLane.pickupSpotWorldX,
                      y: 0.86,
                      z: activeLane.pickupSpotWorldZ,
                      hand: 'left',
                      onGrab: () => {
                        soundManager.playKeyPickup();
                        pickupWinMartBag();
                      }
                    });
                  }}
                >
                  <HudActionIcon kind="bag_pickup" size={26} />
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* VinFast Electric Motorbike Controls — Unified Car-Style Dock matching Hyundai Tucson! */}
      {isRidingScooter && !isMirrorMode && !isCharacterView && (
        <div
          className="car-drive-dock"
          data-testid="vinfast-ride-hud"
          role="group"
          aria-label="Điều khiển xe máy điện VinFast"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="car-drive-row hud-icon-row">
            <button
              type="button"
              data-testid="vinfast-dismount-btn"
              title="Xuống xe"
              aria-label="Xuống xe"
              onClick={() => dismountVinFastScooter()}
              className="hud-icon-action tone-danger"
            >
              <HudActionIcon kind="exit_vehicle" size={25} />
            </button>

            <button
              type="button"
              data-testid="vinfast-horn-btn"
              title="Bấm còi xe"
              aria-label="Bấm còi xe"
              onPointerDown={(e) => {
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore synthetic pointer capture fallback
                }
                setScooterHornDown(true);
                liveScooterState.hornActive = true;
                soundManager.setScooterHornActive(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                setScooterHornDown(false);
                liveScooterState.hornActive = false;
                soundManager.setScooterHornActive(false);
              }}
              onPointerCancel={(e) => {
                e.stopPropagation();
                setScooterHornDown(false);
                liveScooterState.hornActive = false;
                soundManager.setScooterHornActive(false);
              }}
              onPointerLeave={() => {
                if (scooterHornDown) {
                  setScooterHornDown(false);
                  liveScooterState.hornActive = false;
                  soundManager.setScooterHornActive(false);
                }
              }}
              className={`hud-icon-action tone-amber ${scooterHornDown ? 'pressed' : ''}`}
            >
              <HudActionIcon kind="horn" size={25} />
            </button>
          </div>
        </div>
      )}

      {/* Active Treadmill Speed HUD & Bottom-Right Stop Control */}
      {activeSportGymActivity === 'treadmill' && (
        <div
          className="sport-workout-dock"
          data-testid="sport-treadmill-hud"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="sport-speed-readout">
            <div className="sport-speed-val">{treadmillSpeedKmh.toFixed(1)}</div>
            <div className="sport-speed-meta">
              <span>km/h</span>
              <span>{treadmillDistM} m</span>
            </div>
          </div>
          <div className="sport-workout-btn-row">
            <button
              type="button"
              className="sport-ctrl-pill tone-switch"
              data-testid="treadmill-speed-down"
              onClick={() => setTreadmillSpeedKmh(treadmillSpeedKmh - 1)}
            >
              − Tốc độ
            </button>
            <button
              type="button"
              className="sport-ctrl-pill tone-switch"
              data-testid="treadmill-speed-up"
              onClick={() => setTreadmillSpeedKmh(treadmillSpeedKmh + 1)}
            >
              + Tốc độ
            </button>
          </div>
        </div>
      )}

      {/* Top-Right Circular "✕" Exit Button for ALL Sport Gym Machines (matching Game Center style!) */}
      {activeSportGymActivity !== 'none' && (
        <button
          type="button"
          data-testid={
            activeSportGymActivity === 'treadmill'
              ? 'treadmill-stop-btn'
              : activeSportGymActivity === 'spin_bike'
                ? 'spin-bike-stop-btn'
                : 'sport-gym-exit-btn'
          }
          aria-label="Xuống máy tập"
          title="Xuống máy tập"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            if (activeSportGymActivity === 'treadmill') stopTreadmill();
            else if (activeSportGymActivity === 'spin_bike') stopSpinBike();
            else exitSportGymActivity();
          }}
          style={{
            position: 'fixed',
            top: 'max(12px, env(safe-area-inset-top))',
            right: 12,
            zIndex: 86,
            width: 40,
            height: 40,
            borderRadius: '50%',
            border: '1.5px solid #fda4af',
            background: 'linear-gradient(135deg, #e11d48, #be123c)',
            color: '#ffffff',
            fontWeight: 900,
            fontSize: 18,
            lineHeight: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            boxShadow: '0 6px 18px rgba(225, 29, 72, 0.45)',
            pointerEvents: 'auto'
          }}
        >
          ✕
        </button>
      )}

      {/* Active Spin Bike Speed HUD & Bottom-Right Stop Control */}
      {activeSportGymActivity === 'spin_bike' && (
        <div
          className="sport-workout-dock"
          data-testid="sport-spin-bike-hud"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="sport-speed-readout">
            <div className="sport-speed-val">{spinBikeSpeedKmh.toFixed(0)}</div>
            <div className="sport-speed-meta">
              <span>km/h</span>
              <span>{spinBikeDistM} m</span>
            </div>
          </div>
          <div className="sport-workout-btn-row">
            <button
              type="button"
              className="sport-ctrl-pill tone-switch"
              data-testid="spin-bike-speed-down"
              onClick={() => setSpinBikeSpeedKmh(spinBikeSpeedKmh - 4)}
            >
              − Nhịp đạp
            </button>
            <button
              type="button"
              className="sport-ctrl-pill tone-switch"
              data-testid="spin-bike-speed-up"
              onClick={() => setSpinBikeSpeedKmh(spinBikeSpeedKmh + 4)}
            >
              + Nhịp đạp
            </button>
          </div>
        </div>
      )}

      {/* Active Multi-Gym Bench & Weight Press / Pull / Squat HUD (Bottom-Right 2-Column Grid) */}
      {(activeSportGymActivity === 'bench_sit' ||
        activeSportGymActivity === 'bench_press' ||
        activeSportGymActivity === 'cable_pull' ||
        activeSportGymActivity === 'squat_rack') && (
        <div
          className="sport-workout-dock"
          data-testid="sport-gym-bench-hud"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="sport-workout-btn-row grid-2">
            {(
              [
                { id: 'bench_press', label: 'Đẩy tạ' },
                { id: 'cable_pull', label: 'Kéo tạ' },
                { id: 'squat_rack', label: 'Gánh tạ' },
                { id: 'bench_sit', label: 'Ngồi nghỉ' }
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                className={`sport-ctrl-pill ${activeSportGymActivity === m.id ? 'tone-emerald' : 'tone-switch'}`}
                onClick={() => setSportGymExercise(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>
          <div className="sport-workout-btn-row">
            <button
              type="button"
              className="sport-ctrl-pill tone-emerald"
              data-testid="sport-gym-play-toggle"
              onClick={() => toggleSportGymPlay()}
            >
              {isSportGymPlaying ? 'Tạm dừng' : 'Play'}
            </button>
          </div>
        </div>
      )}

      {/* Sport Dressing Mirror Try-On Panel (6 Patterned 3D Slots: Mũ, Áo, Quần, Găng tay, Giầy, Vợt Pickle Ball) */}
      {isSportMirrorMode && (
        <div
          className="sport-mirror-panel"
          data-testid="sport-mirror-panel"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="sport-mirror-head">
            <div>
              <div className="sport-mirror-title">GƯƠNG THỬ ĐỒ SPORT</div>
              <div className="sport-mirror-sub">Ví: {formatVnd(walletBalance)}</div>
            </div>
            <button
              type="button"
              className="sport-modal-close"
              data-testid="sport-mirror-close-btn"
              onClick={() => exitSportMirrorMode()}
              aria-label="Thoát gương"
            >
              ×
            </button>
          </div>

          <div className="sport-mirror-tabs">
            {(['hat', 'top', 'bottom', 'gloves', 'shoes', 'pickleball'] as const).map((slot) => (
              <button
                key={slot}
                type="button"
                className={`sport-tab-btn menu-icon-tab ${sportMirrorSlot === slot ? 'active' : ''}`}
                onClick={() => setSportMirrorSlot(slot)}
              >
                <MenuCategoryIcon icon={slot} size={15} />
                <span>
                  {SPORT_TRYON_SLOT_LABELS[slot]}
                  {sportTryOnEquipped[slot] ? ' ✓' : ''}
                </span>
              </button>
            ))}
          </div>

          <div className="sport-mirror-list">
            {SPORT_TRYON_CATALOG.filter((item) => item.slot === sportMirrorSlot).map((item) => {
              const isEquipped = sportTryOnEquipped[item.slot] === item.id;
              const isOwned = ownedSportItems.includes(item.id);
              return (
                <div key={item.id} className={`sport-mirror-item ${isEquipped ? 'equipped' : ''}`}>
                  {item.photoSrc ? (
                    <img
                      src={item.photoSrc}
                      alt={item.name}
                      loading="lazy"
                      className="sport-mirror-swatch"
                      style={{ objectFit: 'cover' }}
                    />
                  ) : (
                    <div
                      className="sport-mirror-swatch"
                      style={{
                        background: `linear-gradient(135deg, ${item.primaryHex} 0%, ${item.secondaryHex} 55%, ${item.accentHex} 100%)`
                      }}
                    />
                  )}
                  <div className="sport-mirror-info">
                    <div className="sport-mirror-name">{item.name}</div>
                    <div className="sport-mirror-price">
                      {item.badge} · {formatVnd(item.price)}
                    </div>
                  </div>
                  <div className="sport-mirror-actions">
                    <button
                      type="button"
                      className={`sport-buy-btn ${isEquipped ? 'is-active' : 'is-owned'}`}
                      onClick={() => {
                        if (isEquipped) clearSportTryOnSlot(item.slot);
                        else equipSportTryOn(item.id);
                      }}
                    >
                      {isEquipped ? 'Tháo' : 'Thử'}
                    </button>
                    {!isOwned && (
                      <button
                        type="button"
                        className="sport-buy-btn"
                        onClick={() => buySportTryOnItem(item.id)}
                      >
                        Mua
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="sport-mirror-foot">
            <button
              type="button"
              className="sport-ctrl-pill tone-switch"
              onClick={() => clearAllSportTryOn()}
            >
              Tháo hết
            </button>
            <button
              type="button"
              className="sport-ctrl-pill tone-exit"
              onClick={() => exitSportMirrorMode()}
            >
              Thoát gương
            </button>
          </div>
        </div>
      )}

      {/* Active Patin / Kick Scooter controls moved to Top-Left Header */}

      {/* "Sport - Thể thao" Pavilion Storefront Catalog Modal */}
      {isSportShopModalOpen && (
        <div
          className="sport-modal-backdrop"
          data-testid="sport-shop-modal"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => closeSportShopModal()}
        >
          <div className="sport-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="sport-modal-head">
              <div>
                <h2 className="sport-modal-title">SPORT - THỂ THAO</h2>
                <p className="sport-modal-sub">Ví: {formatVnd(walletBalance)}</p>
              </div>
              <div className="sport-modal-head-actions">
                {sportTab !== 'all' && (
                  <button
                    type="button"
                    className="view-all-btn"
                    data-testid="sport-view-all-btn"
                    onClick={() => setSportTab('all')}
                  >
                    <MenuCategoryIcon icon="all" size={14} />
                    <span>Xem tất cả</span>
                  </button>
                )}
                <button
                  type="button"
                  className="sport-modal-close"
                  data-testid="sport-close-modal-btn"
                  onClick={() => closeSportShopModal()}
                  aria-label="Đóng"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="sport-modal-tabs" role="tablist" aria-label="Nhóm sản phẩm Sport">
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'patin', label: 'Patin' },
                  { id: 'scooter', label: 'Scooter' },
                  { id: 'machines', label: 'Máy tập' },
                  { id: 'apparel', label: 'Quần áo' },
                  { id: 'sneakers', label: 'Giầy' },
                  { id: 'accessories', label: 'Phụ kiện' }
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={sportTab === t.id}
                  className={`sport-tab-btn menu-icon-tab ${sportTab === t.id ? 'active' : ''}`}
                  onClick={() => setSportTab(t.id)}
                >
                  <MenuCategoryIcon icon={t.id} size={16} />
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            <div className="sport-modal-grid photo-first-grid">
              {SPORT_SHOP_CATALOG.filter((item) => sportTab === 'all' || item.category === sportTab).map((item) => {
                const owned = ownedSportItems.includes(item.id);
                const isActive =
                  (item.patinColor && activeSportGear === 'patin' && selectedPatinColor === item.patinColor) ||
                  (item.scooterColor && activeSportGear === 'kick_scooter' && selectedKickScooterColor === item.scooterColor);
                const colorLabel = item.patinColor
                  ? PATIN_PALETTES[item.patinColor].nameVi
                  : item.scooterColor
                    ? KICK_SCOOTER_PALETTES[item.scooterColor].nameVi
                    : item.badge;
                return (
                  <div key={item.id} className="sport-item-card photo-first-card">
                    <div className="sport-photo-box">
                      <CroppedPhotoFrame
                        src={item.photoSrc}
                        crop={item.photoCrop}
                        alt={item.name}
                        tintHex={item.accentHex}
                      />
                      <span className="sport-photo-badge">{colorLabel}</span>
                    </div>
                    <div className="sport-item-body">
                      <div className="sport-item-name">{item.name}</div>
                      <div className="sport-item-foot">
                        <span className="sport-item-price">{formatVnd(item.price)}</span>
                        <div className="flex items-center gap-1.5">
                          {item.tryOnId && (
                            <button
                              type="button"
                              className="sport-buy-btn bg-slate-900/80 border-slate-400/35"
                              onClick={() => tryOnSportProductWalk(item.tryOnId!)}
                            >
                              Thử đồ
                            </button>
                          )}
                          <button
                            type="button"
                            className={`sport-buy-btn ${isActive ? 'is-active' : owned ? 'is-owned' : ''}`}
                            onClick={() => {
                              if (isActive) {
                                dismountSportGear();
                              } else if (owned && item.tryOnId) {
                                tryOnSportProductWalk(item.tryOnId);
                              } else {
                                buySportProduct(item.id);
                              }
                            }}
                          >
                            {isActive
                              ? 'Xuống'
                              : owned
                                ? item.patinColor
                                  ? 'Patin'
                                  : item.scooterColor
                                    ? 'Scooter'
                                    : item.tryOnId
                                      ? 'Thử'
                                      : 'Đã mua'
                                : 'Mua'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Shop Bánh mỳ & Kem tươi Menu Modal (La italiö Gelato + BreadTalk Freshly Baked + Cakes & Drinks) */}
      {isBakeryMenuOpen && (
        <div
          className="sport-modal-backdrop"
          data-testid="bakery-menu-modal"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => closeBakeryMenu()}
        >
          <div className="sport-modal-card bakery-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="sport-modal-head">
              <div>
                <h2 className="bakery-modal-title">BÁNH MỲ &amp; KEM TƯƠI</h2>
                <p className="sport-modal-sub">La italiö · BreadTalk · Ví: {formatVnd(walletBalance)}</p>
              </div>
              <div className="sport-modal-head-actions">
                {bakeryTab !== 'all' && (
                  <button
                    type="button"
                    className="view-all-btn bakery-view-all-btn"
                    data-testid="bakery-view-all-btn"
                    onClick={() => setBakeryTab('all')}
                  >
                    <MenuCategoryIcon icon="all" size={14} />
                    <span>Xem tất cả</span>
                  </button>
                )}
                <button
                  type="button"
                  className="sport-modal-close"
                  data-testid="bakery-close-menu-btn"
                  onClick={() => closeBakeryMenu()}
                  aria-label="Đóng menu"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="sport-modal-tabs" role="tablist" aria-label="Nhóm món Bánh mỳ & Kem">
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'gelato', label: 'Kem tươi Ý' },
                  { id: 'bread', label: 'Bánh mỳ' },
                  { id: 'cake_drink', label: 'Bánh kem & Nước' }
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={bakeryTab === cat.id}
                  className={`sport-tab-btn bakery-tab menu-icon-tab ${bakeryTab === cat.id ? 'active' : ''}`}
                  onClick={() => setBakeryTab(cat.id)}
                >
                  <MenuCategoryIcon icon={cat.id} size={16} />
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>

            <div className="sport-modal-grid photo-first-grid">
              {BAKERY_MENU_CATALOG.filter((item) => bakeryTab === 'all' || item.category === bakeryTab).map((item) => (
                <div key={item.id} className="sport-item-card photo-first-card">
                  <div className="sport-photo-box">
                    <CroppedPhotoFrame
                      src={item.photoSrc}
                      crop={item.photoCrop}
                      alt={item.name}
                    />
                    <span className="sport-photo-badge">{item.badge}</span>
                  </div>
                  <div className="sport-item-body">
                    <div className="sport-item-name">{item.name}</div>
                    <div className="sport-item-foot">
                      <span className="sport-item-price">{formatVnd(item.price)}</span>
                      <button
                        type="button"
                        className="sport-buy-btn bakery-buy-btn"
                        onClick={() => buyBakeryItem(item.id)}
                      >
                        Mua
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Shoplifting Bag-Grab Confrontation (Icon-Only Action Buttons!) */}
      {shopliftPhase === 'grabbed' && !isMirrorMode && !isCharacterView && (
        <div
          className="shoplift-grab-modal"
          role="dialog"
          aria-label="Nhân viên đang giữ túi đồ của bạn"
          data-testid="shoplift-grab-modal"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="shoplift-grab-title">Nhân viên đang giữ túi đồ!</div>
          <p className="shoplift-grab-sub">
            Bạn rời shop khi vẫn còn đồ trong túi thử / giỏ mua chưa thanh toán.
          </p>
          <div className="shoplift-grab-actions hud-icon-row">
            <button
              type="button"
              className="hud-icon-action tone-emerald"
              data-testid="shoplift-return-btn"
              title="Trả lại đồ"
              aria-label="Trả lại đồ"
              onClick={() => {
                soundManager.setShopAlarmSirenActive(false);
                resolveShopliftReturn();
              }}
            >
              <HudActionIcon kind="return_item" size={25} />
            </button>
            <button
              type="button"
              className="hud-icon-action tone-danger"
              data-testid="shoplift-rob-btn"
              title="Cướp đồ & phản công"
              aria-label="Cướp đồ & phản công"
              onClick={() => {
                ensureBagsDroppedBeforeHit();
                resolveShopliftRobbery();
              }}
            >
              <HudActionIcon kind="rob_item" size={25} />
            </button>
          </div>
        </div>
      )}

      {/* Mall Security Guard Confrontation Dock ("Đánh" or "Trả tiền") */}
      {isSecurityConfronting && !isMirrorMode && !isCharacterView && (
        <div
          className="shoplift-grab-modal"
          role="dialog"
          aria-label="Nhân viên bảo vệ an ninh yêu cầu nộp phạt"
          data-testid="security-guard-confront-modal"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="shoplift-grab-title">Bảo vệ An ninh chặn bắt!</div>
          <p className="shoplift-grab-sub">
            Phá hoại cây ATM — Tiền phạt:{' '}
            <strong>{formatVnd(securityFineVnd)}</strong> · Số dư ví:{' '}
            <strong>{formatVnd(walletBalance)}</strong>
          </p>
          <div className="shoplift-grab-actions hud-icon-row" style={{ gap: '12px' }}>
            <button
              type="button"
              className="hud-icon-action tone-danger"
              data-testid="security-fight-btn"
              title="Đánh trả Bảo vệ An ninh"
              aria-label="Đánh"
              style={{ width: 'auto', padding: '0 18px', gap: '8px', fontSize: '14px', fontWeight: 800 }}
              onClick={() => {
                ensureBagsDroppedBeforeHit();
                fightSecurityGuard();
              }}
            >
              <HudActionIcon kind="fight" size={22} />
              <span>Đánh</span>
            </button>
            <button
              type="button"
              className="hud-icon-action tone-emerald"
              data-testid="security-pay-fine-btn"
              title="Trả tiền phạt và tắt báo động"
              aria-label="Trả tiền"
              style={{ width: 'auto', padding: '0 18px', gap: '8px', fontSize: '14px', fontWeight: 800 }}
              onClick={() => paySecurityFine()}
            >
              <HudActionIcon kind="money" size={22} />
              <span>Trả tiền</span>
            </button>
          </div>
        </div>
      )}

      {/* Interactive 4-Move Combat Buttons (Translucent Icon-Only: Punch, Kick, Slap, Knee!) */}
      {activeAngryNpcId &&
        shopliftPhase !== 'grabbed' &&
        !isSecurityConfronting &&
        !hasVehicleActionFocus &&
        !seatedMassageChairId &&
        !isMirrorMode &&
        !isCharacterView &&
        !isShopDrawerOpen && (
          <div className="combat-action-bar hud-icon-row" role="group" aria-label="Tự vệ phản đòn">
            <button
              type="button"
              className="hud-icon-action tone-danger"
              data-testid="combat-punch-btn"
              title="Đấm"
              aria-label="Đấm"
              onPointerDown={(e) => {
                e.stopPropagation();
              }}
              onClick={() => {
                ensureBagsDroppedBeforeHit();
                triggerPlayerCombatMove('punch', activeAngryNpcId);
              }}
            >
              <HudActionIcon kind="punch" size={26} />
            </button>
            <button
              type="button"
              className="hud-icon-action tone-amber"
              data-testid="combat-kick-btn"
              title="Đá"
              aria-label="Đá"
              onPointerDown={(e) => {
                e.stopPropagation();
              }}
              onClick={() => {
                ensureBagsDroppedBeforeHit();
                triggerPlayerCombatMove('kick', activeAngryNpcId);
              }}
            >
              <HudActionIcon kind="kick" size={26} />
            </button>
            <button
              type="button"
              className="hud-icon-action tone-primary"
              data-testid="combat-slap-btn"
              title="Tát"
              aria-label="Tát"
              onPointerDown={(e) => {
                e.stopPropagation();
              }}
              onClick={() => {
                ensureBagsDroppedBeforeHit();
                triggerPlayerCombatMove('slap', activeAngryNpcId);
              }}
            >
              <HudActionIcon kind="slap" size={26} />
            </button>
            <button
              type="button"
              className="hud-icon-action"
              data-testid="combat-knee-btn"
              title="Lên gối"
              aria-label="Lên gối"
              onPointerDown={(e) => {
                e.stopPropagation();
              }}
              onClick={() => {
                ensureBagsDroppedBeforeHit();
                triggerPlayerCombatMove('knee', activeAngryNpcId);
              }}
            >
              <HudActionIcon kind="knee" size={26} />
            </button>
          </div>
        )}
      <GameCenterHudControls />
      <Floor2FlightAndAk47Hud />
      <SalonServiceModal />
      <AtmWithdrawModal />
      <TokenBarModal />
      <FishShooterModal />
      <GunStrikeModal />
      <ClawMachineModal />
      <BilliardsModal />
      <VillaApartmentHUD />
    </>
  );
}

function GameCenterHudControls() {
  const activeSportGear = useGameStore((s) => s.activeSportGear);
  const nearbyTokenBar = useGameStore((s) => s.nearbyTokenBar);
  const nearbyArcadeSeatId = useGameStore((s) => s.nearbyArcadeSeatId);
  const seatedArcadeSeatId = useGameStore((s) => s.seatedArcadeSeatId);
  const seatedFishSeatId = useGameStore((s) => s.seatedFishSeatId);
  const nearbyClawZoneId = useGameStore((s) => s.nearbyClawZoneId);
  const arcadeTokens = useGameStore((s) => s.arcadeTokens);
  const isFishShooterOpen = useGameStore((s) => s.isFishShooterOpen);
  const activeGunCabinetId = useGameStore((s) => s.activeGunCabinetId);
  const activeClawZoneId = useGameStore((s) => s.activeClawZoneId);
  const nearbyBilliardsTable = useGameStore((s) => s.nearbyBilliardsTable);
  const isBilliardsOpen = useGameStore((s) => s.isBilliardsOpen);
  const openBilliardsGame = useGameStore((s) => s.openBilliardsGame);
  const openTokenBarModal = useGameStore((s) => s.openTokenBarModal);
  const sitAtArcadeSeat = useGameStore((s) => s.sitAtArcadeSeat);
  const standUpFromArcadeSeat = useGameStore((s) => s.standUpFromArcadeSeat);
  const insertTokenAndPlaySeatedMachine = useGameStore((s) => s.insertTokenAndPlaySeatedMachine);
  const collectWonPlushie = useGameStore((s) => s.collectWonPlushie);
  const walletBalance = useGameStore((s) => s.walletBalance);
  const addWalletBalance = useGameStore((s) => s.addWalletBalance);

  useSyncExternalStore(subscribeClawUI, getClawUIVersion, getClawUIVersion);

  if (isFishShooterOpen || activeGunCabinetId || activeClawZoneId || isBilliardsOpen) return null;

  const seatedSeat = getArcadeMachineSeatById(seatedArcadeSeatId ?? seatedFishSeatId);
  const nearSeat = getArcadeMachineSeatById(nearbyArcadeSeatId);
  const nearClaw = getClawZoneById(nearbyClawZoneId);
  const nearClawTrayPrize = getAnyTrayPlushieForZone(nearClaw?.id ?? null);

  const handleOrderBarDrink = (drink: BarDrinkDef) => {
    if (!seatedSeat) return;
    if (walletBalance < drink.priceVnd) {
      addWalletBalance(0, `Không đủ tiền gọi ${drink.name} (${drink.priceVnd.toLocaleString('vi-VN')}đ)!`);
      return;
    }
    addWalletBalance(-drink.priceVnd, `${drink.emoji} Đã phục vụ ${drink.name} trên mặt bàn quầy bar!`);
    placeBarDrinkOnCounter(seatedSeat.id, drink, seatedSeat.seatX, -48.92);
    soundManager.playSalonCompleteChime();
  };

  // Rule: Sitting on Bar Stool opens translucent Bar Drink Order Menu + Token purchase + Stand-Up
  if (seatedSeat && seatedSeat.machineKind === 'bar') {
    return (
      <>
        <div
          style={{
            position: 'fixed',
            top: 'max(12px, env(safe-area-inset-top))',
            right: 12,
            zIndex: 86,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            pointerEvents: 'auto'
          }}
        >
          <button
            type="button"
            onClick={openTokenBarModal}
            title="Mua Xèng chơi Game"
            style={{
              padding: '6px 12px',
              borderRadius: 999,
              background: 'rgba(255, 255, 255, 0.82)',
              backdropFilter: 'blur(10px)',
              border: '1px solid rgba(255, 255, 255, 0.9)',
              color: '#0f172a',
              fontSize: 13,
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(15, 23, 42, 0.14)'
            }}
          >
            🪙 Mua Xèng ({arcadeTokens})
          </button>
          <button
            type="button"
            data-testid="arcade-standup-btn"
            aria-label="Đứng lên"
            title="Đứng lên"
            onClick={standUpFromArcadeSeat}
            style={{
              width: 40,
              height: 40,
              borderRadius: '50%',
              border: 'none',
              background: 'rgba(225, 29, 72, 0.88)',
              color: '#ffffff',
              fontWeight: 900,
              fontSize: 18,
              lineHeight: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              boxShadow: '0 6px 18px rgba(225, 29, 72, 0.35)'
            }}
          >
            ✕
          </button>
        </div>

        <div
          data-testid="bar-drink-order-panel"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            left: '50%',
            transform: 'translateX(-50%)',
            bottom: 'max(16px, env(safe-area-inset-bottom))',
            zIndex: 86,
            width: 'min(92vw, 580px)',
            padding: '10px 14px 12px',
            borderRadius: 20,
            background: 'rgba(255, 255, 255, 0.78)',
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
            border: '1px solid rgba(255, 255, 255, 0.88)',
            boxShadow: '0 10px 28px rgba(15, 23, 42, 0.16)',
            pointerEvents: 'auto'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 8,
              color: '#0f172a',
              fontSize: 13,
              fontWeight: 800
            }}
          >
            <span>🍸 Gọi đồ uống · {seatedSeat.seatLabel}</span>
            <span style={{ color: '#059669', fontSize: 12 }}>
              Ví: {walletBalance.toLocaleString('vi-VN')}đ
            </span>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: 8
            }}
          >
            {BAR_DRINK_MENU.map((drink) => (
              <button
                key={drink.id}
                type="button"
                onClick={() => handleOrderBarDrink(drink)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '7px 9px',
                  borderRadius: 12,
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                  background: 'rgba(255, 255, 255, 0.72)',
                  color: '#0f172a',
                  textAlign: 'left',
                  cursor: 'pointer',
                  transition: 'transform 0.12s ease'
                }}
              >
                <span style={{ fontSize: 20, lineHeight: 1 }}>{drink.emoji}</span>
                <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 800,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                  >
                    {drink.name}
                  </span>
                  <span style={{ fontSize: 10.5, color: '#047857', fontWeight: 700 }}>
                    {drink.priceVnd.toLocaleString('vi-VN')}đ
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </>
    );
  }

  // Rule: ONLY when seated on the Royal-Blue Round Stool does Insert Token appear, with circular "✕" Stand-Up at top-right!
  if (seatedSeat) {
    const seatedClawPrize =
      seatedSeat.machineKind === 'claw' ? getAnyTrayPlushieForZone(seatedSeat.machineId) : null;
    return (
      <>
        {/* Top-Right Compact Token Counter + Circular "✕" Stand-Up Button */}
        <div
          style={{
            position: 'fixed',
            top: 'max(12px, env(safe-area-inset-top))',
            right: 12,
            zIndex: 86,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            pointerEvents: 'auto'
          }}
        >
          <div
            style={{
              padding: '6px 12px',
              borderRadius: 999,
              background: 'rgba(15, 23, 42, 0.72)',
              backdropFilter: 'blur(8px)',
              border: '1.5px solid rgba(250, 204, 21, 0.65)',
              color: '#fde047',
              fontSize: 13,
              fontWeight: 900
            }}
          >
            🪙 {arcadeTokens}
          </div>
          <button
            type="button"
            data-testid="arcade-standup-btn"
            aria-label="Đứng lên"
            title="Đứng lên"
            onClick={standUpFromArcadeSeat}
            style={{
              width: 40,
              height: 40,
              borderRadius: '50%',
              border: '1.5px solid #fda4af',
              background: 'linear-gradient(135deg, #e11d48, #be123c)',
              color: '#ffffff',
              fontWeight: 900,
              fontSize: 18,
              lineHeight: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              boxShadow: '0 6px 18px rgba(225, 29, 72, 0.45)'
            }}
          >
            ✕
          </button>
        </div>

        {/* Bottom-Right Floating Circular Action Buttons (No opaque bottom bar!) */}
        <div
          data-testid="arcade-seated-dock"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            right: 16,
            bottom: 'max(18px, env(safe-area-inset-bottom))',
            zIndex: 86,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            pointerEvents: 'auto'
          }}
        >
          {seatedClawPrize && (
            <button
              type="button"
              aria-label="Nhặt quà"
              title="Nhặt quà"
              onClick={() => {
                const item = claimTrayPlushie(seatedSeat.machineId);
                if (item) {
                  playClawSfx('pickup');
                  collectWonPlushie({ name: item.name, emoji: item.emoji, color: item.color });
                }
              }}
              style={{
                width: 60,
                height: 60,
                borderRadius: '50%',
                border: '2px solid #fde047',
                background: 'linear-gradient(135deg, #f59e0b, #ec4899)',
                color: '#ffffff',
                fontSize: 24,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 6px 18px rgba(236, 72, 153, 0.5)'
              }}
            >
              {seatedClawPrize.emoji}
            </button>
          )}
          <button
            type="button"
            data-testid="arcade-insert-token-play-btn"
            aria-label="Đút Xèng chơi ngay"
            title="Đút Xèng chơi ngay"
            onClick={insertTokenAndPlaySeatedMachine}
            style={{
              width: 64,
              height: 64,
              borderRadius: '50%',
              border: '2px solid #fef08a',
              background: 'linear-gradient(135deg, #f59e0b, #d97706)',
              color: '#ffffff',
              fontSize: 26,
              fontWeight: 900,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              boxShadow: '0 6px 20px rgba(245, 158, 11, 0.55)'
            }}
          >
            🪙
          </button>
        </div>
      </>
    );
  }

  const nearbyGameSeats =
    activeSportGear === 'none'
      ? findNearbyArcadeMachineSeats(livePlayerTransform.x, livePlayerTransform.z, 2.65, 3)
      : [];
  const effectiveGameSeats =
    nearbyGameSeats.length > 0
      ? nearbyGameSeats
      : nearSeat && activeSportGear === 'none'
        ? [nearSeat]
        : [];
  const canSitAtNearSeat = effectiveGameSeats.length > 0;
  const canPlayBilliards = nearbyBilliardsTable && activeSportGear === 'none';
  if (!nearbyTokenBar && !canSitAtNearSeat && !nearClawTrayPrize && !canPlayBilliards) return null;

  return (
    <div
      className="gamecenter-action-dock is-compact"
      data-testid="gamecenter-near-dock"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {canPlayBilliards && (
        <button
          type="button"
          data-testid="billiards-play-btn"
          onClick={openBilliardsGame}
          style={{
            padding: '10px 28px',
            borderRadius: 50,
            border: '1px solid rgba(255, 255, 255, 0.85)',
            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.82), rgba(5, 150, 105, 0.84))',
            backdropFilter: 'blur(10px)',
            color: '#ffffff',
            fontSize: 15,
            fontWeight: 900,
            letterSpacing: '0.04em',
            cursor: 'pointer',
            boxShadow: '0 6px 20px rgba(16, 185, 129, 0.42)'
          }}
        >
          Play
        </button>
      )}
      {nearbyTokenBar && (
        <button
          type="button"
          className="gc-btn is-gold"
          data-testid="open-token-bar-btn"
          onClick={openTokenBarModal}
        >
          🪙 Xèng ({arcadeTokens})
        </button>
      )}
      {canSitAtNearSeat && (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            gap: 12,
            flexWrap: 'wrap'
          }}
        >
          {effectiveGameSeats.map((seat, idx) => (
            <div
              key={seat.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 4
              }}
            >
              <button
                type="button"
                className="hud-icon-action tone-emerald"
                data-testid={idx === 0 ? 'sit-arcade-seat-btn' : `sit-arcade-seat-btn-${idx}`}
                title={`Ngồi chơi ${seat.machineLabel}`}
                aria-label={`Ngồi chơi ${getShortArcadeGameLabel(seat)}`}
                onClick={() => sitAtArcadeSeat(seat.id)}
              >
                <HudActionIcon kind="sit" size={25} />
              </button>
              <span
                style={{
                  color: '#ffffff',
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: '0.02em',
                  lineHeight: 1.15,
                  border: 'none',
                  background: 'transparent',
                  padding: 0,
                  textShadow: '0 1px 4px rgba(0, 0, 0, 0.78)',
                  whiteSpace: 'nowrap',
                  pointerEvents: 'none'
                }}
              >
                {getShortArcadeGameLabel(seat)}
              </span>
            </div>
          ))}
        </div>
      )}
      {nearClaw && nearClawTrayPrize && (
        <button
          type="button"
          className="gc-btn is-play is-ready"
          data-testid="pickup-claw-plushie-btn"
          onClick={() => {
            const item = claimTrayPlushie(nearClaw.id);
            if (item) {
              playClawSfx('pickup');
              collectWonPlushie({ name: item.name, emoji: item.emoji, color: item.color });
            }
          }}
        >
          🧸 Nhặt
        </button>
      )}
    </div>
  );
}

function Floor2FlightAndAk47Hud() {
  useSyncExternalStore(
    subscribeFloor2State,
    () => liveFloor2State.uiVersion,
    () => liveFloor2State.uiVersion
  );

  const { activeMount, mountPhase, nearbyMount, ak47Nearby, ak47Equipped } = liveFloor2State;
  const hasAnyPrompt =
    activeMount !== 'none' || nearbyMount !== 'none' || ak47Nearby || ak47Equipped;

  if (!hasAnyPrompt) return null;

  const roundIconStyle: React.CSSProperties = {
    width: 52,
    height: 52,
    borderRadius: '50%',
    padding: 0,
    fontSize: 24,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'rgba(255, 255, 255, 0.24)',
    backdropFilter: 'blur(10px)',
    WebkitBackdropFilter: 'blur(10px)',
    border: 'none',
    outline: 'none',
    boxShadow: '0 4px 14px rgba(15, 23, 42, 0.14)'
  };

  return (
    <div
      style={{
        position: 'fixed',
        right: 16,
        bottom: 'calc(env(safe-area-inset-bottom, 0px) + 18px)',
        zIndex: 52,
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        background: 'transparent',
        border: 'none',
        boxShadow: 'none',
        padding: 0,
        pointerEvents: 'auto'
      }}
      data-testid="floor2-flight-ak47-hud"
    >
      {/* Pure borderless translucent circular icon-only action buttons (global rule: no border, soft translucent circle) */}
      {activeMount === 'none' && nearbyMount === 'phoenix' && (
        <button
          type="button"
          className="hud-icon-action tone-amber"
          style={roundIconStyle}
          title="Cưỡi Phượng Hoàng"
          aria-label="Cưỡi Phượng Hoàng"
          onClick={() => mountFloor2Ride('phoenix')}
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M12 3c.8 3.2 4.2 4.6 4.2 8.6a4.2 4.2 0 1 1-8.4 0c0-2 1.1-3.8 2.4-5.2-.1 1.7.9 2.6 1.8 2.9-.5-2.1-.6-4.2 0-6.3Z"
              fill="#fbbf24"
            />
          </svg>
        </button>
      )}
      {activeMount === 'none' && nearbyMount === 'helicopter' && (
        <button
          type="button"
          className="hud-icon-action tone-emerald"
          style={roundIconStyle}
          title="Lên Trực Thăng"
          aria-label="Lên Trực Thăng"
          onClick={() => mountFloor2Ride('helicopter')}
        >
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M4 6.5h16" stroke="#22c55e" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M12 6.5v3" stroke="#22c55e" strokeWidth="2.1" strokeLinecap="round" />
            <path
              d="M8.5 9.5h6.2c2.2 0 4 1.6 4.3 3.7l.2 1.3a1.5 1.5 0 0 1-1.5 1.7H9.2a3.2 3.2 0 0 1-3.1-2.4l-.6-2.3H3.2l-1-1.6"
              stroke="#22c55e"
              strokeWidth="2.0"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="rgba(34, 197, 94, 0.24)"
            />
            <path d="M9 19h8.5M10.5 16.2V19M15.5 16.2V19" stroke="#22c55e" strokeWidth="1.9" strokeLinecap="round" />
          </svg>
        </button>
      )}

      {/* Helicopter Mounted -> Fly button (borderless translucent circle + crisp green vector takeoff icon!) */}
      {activeMount === 'helicopter' && mountPhase === 'mounted' && (
        <button
          type="button"
          className="hud-icon-action tone-emerald"
          style={roundIconStyle}
          title="Nổ máy & Bay"
          aria-label="Nổ máy & Bay"
          onClick={startFloor2Flight}
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M12 19V5.5m0 0-5.2 5.2M12 5.5l5.2 5.2"
              stroke="#22c55e"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M6.5 19.5h11" stroke="#4ade80" strokeWidth="2.1" strokeLinecap="round" />
          </svg>
        </button>
      )}
      {activeMount !== 'none' &&
        mountPhase !== 'mounting' &&
        mountPhase !== 'starting' &&
        mountPhase !== 'landing' &&
        (mountPhase === 'mounted' ||
          (mountPhase === 'flying' && liveFloor2State.canLandHere)) && (
          <button
            type="button"
            className="hud-icon-action"
            style={roundIconStyle}
            title={mountPhase === 'flying' ? 'Hạ cánh' : 'Xuống'}
            aria-label={mountPhase === 'flying' ? 'Hạ cánh' : 'Xuống'}
            onClick={requestFloor2Dismount}
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M12 4.5v13m0 0l-5.5-5.5M12 17.5l5.5-5.5"
                stroke="#ef4444"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}

      {/* Near Dropped AK-47 -> Pickup round icon button */}
      {ak47Nearby && !ak47Equipped && (
        <button
          type="button"
          className="hud-icon-action tone-amber"
          style={roundIconStyle}
          title="Nhặt AK-47"
          aria-label="Nhặt AK-47"
          onClick={pickupAk47}
        >
          🔫
        </button>
      )}

      {/* Equipped AK-47 -> Fire & Holster round icon buttons */}
      {ak47Equipped && activeMount === 'none' && (
        <>
          <button
            type="button"
            className="hud-icon-action tone-amber"
            style={roundIconStyle}
            title="Bắn AK-47"
            aria-label="Bắn AK-47"
            onClick={fireAk47Shot}
          >
            🎯
          </button>
          <button
            type="button"
            className="hud-icon-action"
            style={roundIconStyle}
            title="Cất súng"
            aria-label="Cất súng"
            onClick={toggleHolsterAk47}
          >
            ✕
          </button>
        </>
      )}
    </div>
  );
}
