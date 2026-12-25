import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc
} from 'firebase/firestore';
import { auth, db, googleProvider, isMockAuthMode } from './firebaseConfig.js';

export const MAX_CHARACTERS = 2;
export const MAX_USER_CHARACTERS = MAX_CHARACTERS;

const MOCK_SESSION_KEY = 'aeon_auth_mock_session_v1';
const MOCK_USERS_COLLECTION_KEY = 'aeon_mock_firestore_users_v1';
const MOCK_CHARS_SUBCOLLECTION_PREFIX = 'aeon_mock_firestore_characters_v1:';
const DEFAULT_MOCK_EMAIL = 'kjjm.player@gmail.com';

/** @type {Set<(user: any) => void>} */
const mockAuthListeners = new Set();

/** @type {Set<() => void>} */
const logoutCleanupCallbacks = new Set();

let pendingRedirectError = null;
let redirectCheckPromise = null;

/**
 * Chuẩn hóa đối tượng user từ Firebase Auth hoặc Local Mock Auth.
 */
export function normalizeAuthUser(rawUser, isMock = false) {
  if (!rawUser) return null;
  const email = String(rawUser.email || '').trim();
  const fallbackName = email ? email.split('@')[0].replace(/[._-]+/g, ' ') : 'Người chơi AEON';
  return {
    uid: String(rawUser.uid),
    email,
    displayName: String(rawUser.displayName || fallbackName).trim(),
    photoURL: rawUser.photoURL ? String(rawUser.photoURL) : null,
    isMock: Boolean(isMock || rawUser.isMock)
  };
}

/**
 * Tạo avatar SVG data-URI gọn đẹp cho chế độ Local Mock Auth (không cần mạng ngoài).
 */
function buildMockAvatarDataUrl(displayName, email) {
  const seedText = (displayName || email || 'G').trim();
  const initial = (seedText[0] || 'G').toUpperCase();
  let hash = 0;
  for (let i = 0; i < seedText.length; i += 1) {
    hash = (hash * 31 + seedText.charCodeAt(i)) | 0;
  }
  const palettes = [
    ['#be123c', '#f59e0b'],
    ['#1d4ed8', '#06b6d4'],
    ['#7e22ce', '#ec4899'],
    ['#0f766e', '#eab308']
  ];
  const [c1, c2] = palettes[Math.abs(hash) % palettes.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="96" height="96" rx="48" fill="url(#g)"/><text x="48" y="61" text-anchor="middle" font-family="system-ui,sans-serif" font-size="40" font-weight="800" fill="#ffffff">${initial}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Chuyển mã lỗi Firebase Auth / mạng sang thông báo tiếng Việt rõ ràng cho người chơi.
 */
export function formatAuthErrorMessage(error) {
  if (!error) {
    return 'Đã xảy ra lỗi không xác định khi đăng nhập. Vui lòng thử lại.';
  }
  if (typeof error === 'object' && error.userMessage) {
    return String(error.userMessage);
  }
  const code = typeof error === 'object' && error.code ? String(error.code) : '';
  const msg = typeof error === 'object' && error.message ? String(error.message) : String(error);

  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất. Nhấn "Đăng nhập bằng Gmail" để thử lại.';
    case 'auth/popup-blocked':
      return 'Trình duyệt đã chặn cửa sổ bật lên (Popup). Hệ thống đang chuyển sang đăng nhập toàn trang...';
    case 'auth/network-request-failed':
      return 'Không thể kết nối mạng tới máy chủ xác thực Google. Vui lòng kiểm tra kết nối Internet và thử lại.';
    case 'auth/unauthorized-domain':
      return 'Tên miền hiện tại chưa được cấp phép trong Firebase Console (Authentication -> Settings -> Authorized domains).';
    case 'auth/too-many-requests':
      return 'Bạn đã thử đăng nhập quá nhiều lần liên tiếp. Vui lòng đợi ít phút rồi thử lại.';
    case 'auth/user-disabled':
      return 'Tài khoản Gmail này hiện đã bị vô hiệu hóa.';
    case 'auth/invalid-email':
      return 'Địa chỉ Gmail không hợp lệ. Vui lòng nhập đúng định dạng email (ví dụ: tenban@gmail.com).';
    default:
      if (/network|offline|failed to fetch/i.test(msg)) {
        return 'Mất kết nối mạng trong quá trình đăng nhập. Vui lòng kiểm tra Wi-Fi / 4G và thử lại.';
      }
      return msg || 'Đăng nhập thất bại. Vui lòng thử lại.';
  }
}

function isMobileOrRestrictedWebView() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|Instagram|Line\/|Zalo|WebView|wv\)/i.test(ua);
}

function readJsonStorage(key, fallbackValue) {
  if (typeof window === 'undefined') return fallbackValue;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallbackValue;
    return JSON.parse(raw);
  } catch {
    return fallbackValue;
  }
}

function writeJsonStorage(key, value) {
  if (typeof window === 'undefined') return;
  try {
    if (value === null || value === undefined) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Bỏ qua lỗi quota trên chế độ ẩn danh nghiêm ngặt
  }
}

function notifyMockAuthListeners(user) {
  mockAuthListeners.forEach((cb) => {
    try {
      cb(user);
    } catch {
      // Giữ an toàn vòng lặp listener
    }
  });
}

function deriveMockUidFromEmail(email) {
  const clean = email.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return `mock_${clean || 'player'}`;
}

function formatDisplayNameFromEmail(email) {
  const local = email.split('@')[0] || 'Player';
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function waitMs(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Đăng ký callback dọn dẹp state cục bộ của game khi gọi logout().
 */
export function registerLogoutCleanup(callback) {
  logoutCleanupCallbacks.add(callback);
  return () => {
    logoutCleanupCallbacks.delete(callback);
  };
}

/**
 * Lấy và xóa lỗi đăng nhập redirect (nếu trình duyệt mobile vừa quay về từ Google OAuth).
 */
export function consumePendingRedirectError() {
  const err = pendingRedirectError;
  pendingRedirectError = null;
  return err;
}

/**
 * Đăng nhập bằng tài khoản Gmail (Google Provider).
 * - Firebase thật: dùng signInWithPopup + tự động fallback sang signInWithRedirect trên mobile bị chặn popup.
 * - Local Mock Auth: giả lập xác thực bằng email test để chạy thử toàn bộ luồng.
 */
export async function loginWithGmail(options = {}) {
  const simulateError = options.simulateError || null;

  if (simulateError === 'network') {
    await waitMs(320);
    const err = new Error('Simulated network failure');
    err.code = 'auth/network-request-failed';
    throw err;
  }

  if (simulateError === 'cancel') {
    await waitMs(280);
    const err = new Error('Simulated popup closed by user');
    err.code = 'auth/popup-closed-by-user';
    throw err;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const offlineErr = new Error('Browser offline');
    offlineErr.code = 'auth/network-request-failed';
    throw offlineErr;
  }

  if (isMockAuthMode || !auth || !googleProvider) {
    const candidateEmail = String(options.mockEmail || DEFAULT_MOCK_EMAIL)
      .trim()
      .toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(candidateEmail)) {
      const invalidErr = new Error('Invalid email');
      invalidErr.code = 'auth/invalid-email';
      throw invalidErr;
    }

    await waitMs(420);

    const displayName =
      String(options.mockDisplayName || '').trim() || formatDisplayNameFromEmail(candidateEmail);
    const mockUser = normalizeAuthUser(
      {
        uid: deriveMockUidFromEmail(candidateEmail),
        email: candidateEmail,
        displayName,
        photoURL: buildMockAvatarDataUrl(displayName, candidateEmail),
        isMock: true
      },
      true
    );

    writeJsonStorage(MOCK_SESSION_KEY, mockUser);
    notifyMockAuthListeners(mockUser);
    return { user: mockUser, redirecting: false };
  }

  // Trên trình duyệt in-app mobile chặn popup cứng, ưu tiên redirect trực tiếp
  if (isMobileOrRestrictedWebView()) {
    await signInWithRedirect(auth, googleProvider);
    return { user: null, redirecting: true };
  }

  try {
    const result = await signInWithPopup(auth, googleProvider);
    return {
      user: normalizeAuthUser(result.user, false),
      redirecting: false
    };
  } catch (err) {
    const code = err && typeof err === 'object' ? String(err.code || '') : '';
    const shouldFallbackRedirect =
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment';

    if (shouldFallbackRedirect) {
      await signInWithRedirect(auth, googleProvider);
      return { user: null, redirecting: true };
    }
    throw err;
  }
}

/**
 * Lắng nghe trạng thái phiên đăng nhập (onAuthStateChanged) để tự động giữ phiên khi tải lại trang.
 */
export function subscribeToAuthChanges(onChange) {
  if (isMockAuthMode || !auth) {
    mockAuthListeners.add(onChange);

    const timerId = setTimeout(() => {
      const savedUser = readJsonStorage(MOCK_SESSION_KEY, null);
      onChange(savedUser ? normalizeAuthUser(savedUser, true) : null);
    }, 30);

    const handleStorageEvent = (event) => {
      if (event.key === MOCK_SESSION_KEY) {
        const nextUser = readJsonStorage(MOCK_SESSION_KEY, null);
        onChange(nextUser ? normalizeAuthUser(nextUser, true) : null);
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', handleStorageEvent);
    }

    return () => {
      clearTimeout(timerId);
      mockAuthListeners.delete(onChange);
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', handleStorageEvent);
      }
    };
  }

  if (!redirectCheckPromise) {
    redirectCheckPromise = getRedirectResult(auth).catch((err) => {
      pendingRedirectError = err;
      return null;
    });
  }

  const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
    onChange(firebaseUser ? normalizeAuthUser(firebaseUser, false) : null);
  });

  return unsubscribe;
}

/**
 * Lưu / cập nhật thông tin cơ bản vào Firestore collection `users/{uid}`:
 * uid, email, displayName, photoURL, lastLoginAt.
 */
export async function saveOrUpdateUserRecord(authUser) {
  if (!authUser || !authUser.uid) {
    throw new Error('Thiếu thông tin người dùng khi đồng bộ hồ sơ.');
  }

  const nowIso = new Date().toISOString();
  const baseRecord = {
    uid: authUser.uid,
    email: authUser.email || '',
    displayName: authUser.displayName || 'Người chơi AEON',
    photoURL: authUser.photoURL || null
  };

  if (isMockAuthMode || !db || authUser.isMock) {
    const allUsers = readJsonStorage(MOCK_USERS_COLLECTION_KEY, {});
    const mergedRecord = {
      ...(allUsers[authUser.uid] || {}),
      ...baseRecord,
      lastLoginAt: nowIso
    };
    allUsers[authUser.uid] = mergedRecord;
    writeJsonStorage(MOCK_USERS_COLLECTION_KEY, allUsers);
    return mergedRecord;
  }

  const userRef = doc(db, 'users', authUser.uid);
  await setDoc(
    userRef,
    {
      ...baseRecord,
      lastLoginAt: serverTimestamp()
    },
    { merge: true }
  );

  return {
    ...baseRecord,
    lastLoginAt: nowIso
  };
}

const DEFAULT_CHAR_COLORS = {
  huong: {
    skinTone: '#f4cbb8',
    hairColor: '#3a221d',
    dressColor: '#c81e51',
    topColor: '#9f1239',
    bottomColor: '#f5f5f4',
    wristColor: '#d97706',
    footwearColor: '#f8fafc'
  },
  kjj: {
    skinTone: '#f3c6b2',
    hairColor: '#241c1a',
    dressColor: '#2563eb',
    topColor: '#1f2937',
    bottomColor: '#3b6695',
    wristColor: '#334155',
    footwearColor: '#1e293b'
  }
};

const ALLOWED_BODY_TYPES = ['slim', 'hourglass', 'curvy', 'athletic'];
const ALLOWED_FACE_SHAPES = ['oval', 'round', 'vline', 'square'];
const ALLOWED_OUTFIT_TYPES = ['dress', 'tee_shorts'];
const ALLOWED_PHONES = ['iphone', 'samsung', 'none'];
const ALLOWED_WRIST_ITEMS = ['bracelet', 'watch', 'none'];
const ALLOWED_FOOTWEAR = ['sneaker', 'heels', 'crocs', 'flipflops'];

function sanitizeHexColor(raw, fallback) {
  const s = String(raw || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : fallback;
}

function clampNumber(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function clampFloat(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Number(num.toFixed(3))));
}

function sanitizeEnum(val, allowed, fallback) {
  const s = String(val || '').trim();
  return allowed.includes(s) ? s : fallback;
}

function buildAccessorySummaryList(handPhone, wristItem, footwear, fallbackList) {
  const labels = [];
  if (handPhone === 'iphone') labels.push('iPhone');
  else if (handPhone === 'samsung') labels.push('Samsung Galaxy');

  if (wristItem === 'watch') labels.push('Đồng hồ');
  else if (wristItem === 'bracelet') labels.push('Vòng tay');

  if (footwear === 'sneaker') labels.push('Giày Sneaker');
  else if (footwear === 'heels') labels.push('Dép cao gót');
  else if (footwear === 'crocs') labels.push('Dép Crocs');
  else if (footwear === 'flipflops') labels.push('Dép Tông');

  if (labels.length > 0) return labels;
  return Array.isArray(fallbackList)
    ? fallbackList
        .map((x) => String(x || '').trim())
        .filter(Boolean)
        .slice(0, 6)
    : [];
}

function resolveOutfitDisplayName(outfitType, customOutfitName) {
  const trimmed = String(customOutfitName || '').trim();
  if (trimmed) return trimmed;
  return outfitType === 'dress' ? 'Váy cơ bản' : 'Quần sóc + Áo phông cộc tay';
}

function normalizeCharacterDoc(id, data, fallbackSlotIndex = 0) {
  const rawBase = String(data?.baseModelId || 'huong');
  const baseModelId = rawBase === 'kjj' ? 'kjj' : 'huong';
  const gender = String(data?.gender || 'Nữ').trim() === 'Nam' ? 'Nam' : 'Nữ';
  const defaultName = gender === 'Nam' ? 'Minh' : baseModelId === 'huong' ? 'Hương' : 'Kjjm';
  const defaultEpithet =
    baseModelId === 'huong' ? 'Thanh lịch · Dịu dàng' : 'Cá tính · Năng động';
  const paletteDefaults = DEFAULT_CHAR_COLORS[baseModelId];
  const rawColors = data?.colors && typeof data.colors === 'object' ? data.colors : {};

  const slotIndex =
    data?.slotIndex === 1 || String(id) === 'slot_1'
      ? 1
      : data?.slotIndex === 0 || String(id) === 'slot_0'
        ? 0
        : fallbackSlotIndex === 1
          ? 1
          : 0;

  const outfitType = sanitizeEnum(data?.outfitType, ALLOWED_OUTFIT_TYPES, 'tee_shorts');
  const handPhone = sanitizeEnum(data?.handPhone, ALLOWED_PHONES, 'iphone');
  const wristItem = sanitizeEnum(data?.wristItem, ALLOWED_WRIST_ITEMS, 'watch');
  const footwear = sanitizeEnum(data?.footwear, ALLOWED_FOOTWEAR, 'sneaker');

  const rawFaceTransform =
    data?.faceTransform && typeof data.faceTransform === 'object' ? data.faceTransform : {};
  const faceTransform = {
    zoom: clampFloat(rawFaceTransform.zoom, 0.65, 2.4, 1.0),
    offsetX: clampFloat(rawFaceTransform.offsetX, -0.5, 0.5, 0),
    offsetY: clampFloat(rawFaceTransform.offsetY, -0.5, 0.5, 0),
    brightness: clampFloat(rawFaceTransform.brightness, 0.6, 1.5, 1.0)
  };

  const rawFace = data?.faceImageUrl ? String(data.faceImageUrl).trim() : '';
  const faceImageUrl = rawFace && rawFace.length <= 240000 ? rawFace : null;

  const accessories = buildAccessorySummaryList(
    handPhone,
    wristItem,
    footwear,
    data?.accessories
  );

  const rawName = String(data?.name || defaultName).trim() || defaultName;

  return {
    id: String(id),
    slotIndex,
    name: rawName.slice(0, 20),
    gender,
    baseModelId,
    heightCm: clampNumber(data?.heightCm, 145, 195, gender === 'Nam' ? 175 : 165),
    weightKg: clampNumber(data?.weightKg, 40, 110, gender === 'Nam' ? 68 : 49),
    bustCm: clampNumber(data?.bustCm, 65, 125, gender === 'Nam' ? 96 : 86),
    waistCm: clampNumber(data?.waistCm, 50, 110, gender === 'Nam' ? 78 : 62),
    hipCm: clampNumber(data?.hipCm, 70, 130, gender === 'Nam' ? 94 : 90),
    bodyType: sanitizeEnum(
      data?.bodyType,
      ALLOWED_BODY_TYPES,
      gender === 'Nam' ? 'athletic' : 'hourglass'
    ),
    faceShape: sanitizeEnum(data?.faceShape, ALLOWED_FACE_SHAPES, 'oval'),
    outfitType,
    outfitName: resolveOutfitDisplayName(outfitType, data?.outfitName),
    epithet: String(data?.epithet || defaultEpithet).trim() || defaultEpithet,
    colors: {
      skinTone: sanitizeHexColor(rawColors.skinTone, paletteDefaults.skinTone),
      hairColor: sanitizeHexColor(rawColors.hairColor, paletteDefaults.hairColor),
      dressColor: sanitizeHexColor(rawColors.dressColor, paletteDefaults.dressColor),
      topColor: sanitizeHexColor(rawColors.topColor, paletteDefaults.topColor),
      bottomColor: sanitizeHexColor(rawColors.bottomColor, paletteDefaults.bottomColor),
      wristColor: sanitizeHexColor(rawColors.wristColor, paletteDefaults.wristColor),
      footwearColor: sanitizeHexColor(rawColors.footwearColor, paletteDefaults.footwearColor)
    },
    handPhone,
    wristItem,
    footwear,
    accessories,
    faceImageUrl,
    faceTransform,
    externalGlbUrl: data?.externalGlbUrl ? String(data.externalGlbUrl).trim() : '',
    createdAt: typeof data?.createdAt === 'number' ? data.createdAt : Date.now(),
    updatedAt: typeof data?.updatedAt === 'number' ? data.updatedAt : Date.now()
  };
}

function validateAndSanitizeCharacterPayload(payload, preferredSlotIndex = 0) {
  const trimmedName = String(payload?.name || '').trim();
  if (!trimmedName) {
    throw new Error('Vui lòng nhập tên nhân vật (bắt buộc, 2–20 ký tự).');
  }
  if (trimmedName.length < 2 || trimmedName.length > 20) {
    throw new Error('Tên nhân vật bắt buộc từ 2 đến 20 ký tự.');
  }

  const gender = String(payload?.gender || 'Nữ').trim() === 'Nam' ? 'Nam' : 'Nữ';
  const baseModelId = payload?.baseModelId === 'kjj' ? 'kjj' : 'huong';
  const heightCm = clampNumber(payload?.heightCm, 145, 195, gender === 'Nam' ? 175 : 165);
  const weightKg = clampNumber(payload?.weightKg, 40, 110, gender === 'Nam' ? 68 : 49);
  const bustCm = clampNumber(payload?.bustCm, 65, 125, gender === 'Nam' ? 96 : 86);
  const waistCm = clampNumber(payload?.waistCm, 50, 110, gender === 'Nam' ? 78 : 62);
  const hipCm = clampNumber(payload?.hipCm, 70, 130, gender === 'Nam' ? 94 : 90);
  const bodyType = sanitizeEnum(
    payload?.bodyType,
    ALLOWED_BODY_TYPES,
    gender === 'Nam' ? 'athletic' : 'hourglass'
  );
  const faceShape = sanitizeEnum(payload?.faceShape, ALLOWED_FACE_SHAPES, 'oval');
  const outfitType = sanitizeEnum(payload?.outfitType, ALLOWED_OUTFIT_TYPES, 'tee_shorts');
  const outfitName = resolveOutfitDisplayName(
    outfitType,
    outfitType === 'dress' ? 'Váy cơ bản' : 'Quần sóc + Áo phông cộc tay'
  );
  const epithet =
    String(payload?.epithet || '').trim() ||
    (baseModelId === 'huong' ? 'Thanh lịch · Dịu dàng' : 'Cá tính · Năng động');

  const paletteDefaults = DEFAULT_CHAR_COLORS[baseModelId];
  const rawColors = payload?.colors && typeof payload.colors === 'object' ? payload.colors : {};
  const colors = {
    skinTone: sanitizeHexColor(rawColors.skinTone, paletteDefaults.skinTone),
    hairColor: sanitizeHexColor(rawColors.hairColor, paletteDefaults.hairColor),
    dressColor: sanitizeHexColor(rawColors.dressColor, paletteDefaults.dressColor),
    topColor: sanitizeHexColor(rawColors.topColor, paletteDefaults.topColor),
    bottomColor: sanitizeHexColor(rawColors.bottomColor, paletteDefaults.bottomColor),
    wristColor: sanitizeHexColor(rawColors.wristColor, paletteDefaults.wristColor),
    footwearColor: sanitizeHexColor(rawColors.footwearColor, paletteDefaults.footwearColor)
  };

  const handPhone = sanitizeEnum(payload?.handPhone, ALLOWED_PHONES, 'iphone');
  const wristItem = sanitizeEnum(payload?.wristItem, ALLOWED_WRIST_ITEMS, 'watch');
  const footwear = sanitizeEnum(payload?.footwear, ALLOWED_FOOTWEAR, 'sneaker');
  const accessories = buildAccessorySummaryList(
    handPhone,
    wristItem,
    footwear,
    payload?.accessories
  );

  const rawFaceTransform =
    payload?.faceTransform && typeof payload.faceTransform === 'object'
      ? payload.faceTransform
      : {};
  const faceTransform = {
    zoom: clampFloat(rawFaceTransform.zoom, 0.65, 2.4, 1.0),
    offsetX: clampFloat(rawFaceTransform.offsetX, -0.5, 0.5, 0),
    offsetY: clampFloat(rawFaceTransform.offsetY, -0.5, 0.5, 0),
    brightness: clampFloat(rawFaceTransform.brightness, 0.6, 1.5, 1.0)
  };

  const rawFace = payload?.faceImageUrl ? String(payload.faceImageUrl).trim() : '';
  if (rawFace.length > 240000) {
    throw new Error('Ảnh khuôn mặt quá lớn. Vui lòng dùng ảnh đã nén WebP 256x256.');
  }
  const slotIndex =
    payload?.slotIndex === 1 ? 1 : payload?.slotIndex === 0 ? 0 : preferredSlotIndex === 1 ? 1 : 0;

  return {
    slotIndex,
    name: trimmedName,
    gender,
    baseModelId,
    heightCm,
    weightKg,
    bustCm,
    waistCm,
    hipCm,
    bodyType,
    faceShape,
    outfitType,
    outfitName,
    epithet,
    colors,
    handPhone,
    wristItem,
    footwear,
    accessories,
    faceImageUrl: rawFace || null,
    faceTransform
  };
}

/**
 * Lấy danh sách nhân vật trong sub-collection `users/{uid}/characters` (tối đa 2 slot).
 */
export async function getUserCharacters(uid) {
  if (!uid) return [];

  const assignDistinctSlots = (rawItems) => {
    const sorted = [...rawItems].sort((a, b) => {
      if (a.slotIndex !== b.slotIndex) return a.slotIndex - b.slotIndex;
      return a.createdAt - b.createdAt;
    });
    const usedSlots = new Set();
    return sorted.slice(0, MAX_CHARACTERS).map((item) => {
      let slot = item.slotIndex === 1 ? 1 : 0;
      if (usedSlots.has(slot)) {
        slot = slot === 0 ? 1 : 0;
      }
      usedSlots.add(slot);
      return { ...item, slotIndex: slot };
    });
  };

  if (isMockAuthMode || !db || String(uid).startsWith('mock_')) {
    const list = readJsonStorage(`${MOCK_CHARS_SUBCOLLECTION_PREFIX}${uid}`, []);
    if (!Array.isArray(list)) return [];
    const normalized = list.map((item, idx) => normalizeCharacterDoc(item.id, item, idx));
    return assignDistinctSlots(normalized);
  }

  const charsCol = collection(db, 'users', uid, 'characters');
  const snap = await getDocs(charsCol);
  const items = [];
  let idx = 0;
  snap.forEach((docSnap) => {
    const raw = docSnap.data() || {};
    items.push(
      normalizeCharacterDoc(
        docSnap.id,
        {
          ...raw,
          createdAt:
            typeof raw.createdAtMs === 'number'
              ? raw.createdAtMs
              : raw.createdAt?.toMillis?.() ?? Date.now(),
          updatedAt:
            typeof raw.updatedAtMs === 'number'
              ? raw.updatedAtMs
              : raw.updatedAt?.toMillis?.() ?? Date.now()
        },
        idx
      )
    );
    idx += 1;
  });
  return assignDistinctSlots(items);
}

/**
 * Xử lý trọn gói sau khi đăng nhập thành công:
 * 1) Upsert `users/{uid}`
 * 2) Đọc `users/{uid}/characters`
 * 3) Quyết định màn hình tiếp theo:
 *    - count === 0 -> 'create_character' (Tạo nhân vật mới)
 *    - count >= 1 (1 hoặc 2 nhân vật) -> 'manage_characters' (Quản lý nhân vật)
 */
export async function syncSessionAndResolveCharacterRoute(authUser) {
  const profile = await saveOrUpdateUserRecord(authUser);
  const characters = await getUserCharacters(authUser.uid);
  const nextScreen = characters.length === 0 ? 'create_character' : 'manage_characters';
  return {
    profile,
    characters,
    nextScreen
  };
}

/**
 * Tạo nhân vật mới trong `users/{uid}/characters/{charId}` (Ràng buộc cứng MAX_CHARACTERS = 2).
 * Kiểm tra chặt chẽ ở cả phía Frontend/Client lẫn Transaction ghi Firestore để không bao giờ
 * cho phép tạo nhân vật thứ 3 nếu `characters.length >= 2`.
 */
export async function createUserCharacter(uid, payload) {
  if (!uid) {
    throw new Error('Phiên đăng nhập không hợp lệ.');
  }
  const existing = await getUserCharacters(uid);
  if (existing.length >= MAX_CHARACTERS) {
    throw new Error(
      `Đã đạt giới hạn tối đa ${MAX_CHARACTERS}/${MAX_CHARACTERS} nhân vật. Không thể tạo nhân vật thứ 3.`
    );
  }

  const occupiedSlots = new Set(existing.map((c) => c.slotIndex));
  const preferredSlot =
    payload?.slotIndex === 1 && !occupiedSlots.has(1)
      ? 1
      : payload?.slotIndex === 0 && !occupiedSlots.has(0)
        ? 0
        : !occupiedSlots.has(0)
          ? 0
          : 1;

  const clean = validateAndSanitizeCharacterPayload(payload, preferredSlot);
  const charId = `slot_${clean.slotIndex}`;
  const now = Date.now();

  if (isMockAuthMode || !db || String(uid).startsWith('mock_')) {
    if (existing.length >= MAX_CHARACTERS || existing.some((c) => c.id === charId)) {
      throw new Error(
        `Đã đạt giới hạn tối đa ${MAX_CHARACTERS}/${MAX_CHARACTERS} nhân vật. Không thể tạo thêm.`
      );
    }
    const newDoc = normalizeCharacterDoc(
      charId,
      {
        ...clean,
        createdAt: now,
        updatedAt: now
      },
      clean.slotIndex
    );
    const updatedList = [...existing, newDoc].sort((a, b) => a.slotIndex - b.slotIndex);
    writeJsonStorage(`${MOCK_CHARS_SUBCOLLECTION_PREFIX}${uid}`, updatedList);

    const allUsers = readJsonStorage(MOCK_USERS_COLLECTION_KEY, {});
    if (allUsers[uid]) {
      allUsers[uid].characterCount = updatedList.length;
      writeJsonStorage(MOCK_USERS_COLLECTION_KEY, allUsers);
    }
    return newDoc;
  }

  // Ghi Firestore thông qua Transaction nguyên tử kiểm tra cả 2 slot (`slot_0`, `slot_1`)
  const userRef = doc(db, 'users', uid);
  const slot0Ref = doc(db, 'users', uid, 'characters', 'slot_0');
  const slot1Ref = doc(db, 'users', uid, 'characters', 'slot_1');

  let finalSlotIndex = clean.slotIndex;
  let finalCharId = charId;

  await runTransaction(db, async (transaction) => {
    const [snap0, snap1] = await Promise.all([
      transaction.get(slot0Ref),
      transaction.get(slot1Ref)
    ]);
    const currentCount = (snap0.exists() ? 1 : 0) + (snap1.exists() ? 1 : 0);
    if (currentCount >= MAX_CHARACTERS) {
      throw new Error(
        `Đã đạt giới hạn tối đa ${MAX_CHARACTERS}/${MAX_CHARACTERS} nhân vật. Không thể tạo nhân vật thứ 3.`
      );
    }

    if (finalSlotIndex === 0 && snap0.exists()) {
      finalSlotIndex = 1;
    } else if (finalSlotIndex === 1 && snap1.exists()) {
      finalSlotIndex = 0;
    }
    finalCharId = `slot_${finalSlotIndex}`;
    const targetRef = finalSlotIndex === 0 ? slot0Ref : slot1Ref;

    transaction.set(targetRef, {
      ...clean,
      slotIndex: finalSlotIndex,
      createdAtMs: now,
      updatedAtMs: now,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    transaction.set(
      userRef,
      {
        uid,
        characterCount: currentCount + 1
      },
      { merge: true }
    );
  });

  return normalizeCharacterDoc(
    finalCharId,
    {
      ...clean,
      slotIndex: finalSlotIndex,
      createdAt: now,
      updatedAt: now
    },
    finalSlotIndex
  );
}

/**
 * Cập nhật (lưu đè) toàn bộ thông số, màu sắc, phụ kiện và ảnh mặt của nhân vật
 * trong `users/{uid}/characters/{characterId}` (mode = 'edit').
 */
export async function updateUserCharacter(uid, characterId, patch) {
  if (!uid || !characterId) {
    throw new Error('Thiếu mã nhân vật cần cập nhật.');
  }

  const existing = await getUserCharacters(uid);
  const currentTarget = existing.find((item) => item.id === characterId);
  if (!currentTarget) {
    throw new Error('Không tìm thấy nhân vật cần chỉnh sửa.');
  }

  const clean = validateAndSanitizeCharacterPayload(
    {
      ...currentTarget,
      ...patch,
      slotIndex: currentTarget.slotIndex
    },
    currentTarget.slotIndex
  );
  const now = Date.now();

  if (isMockAuthMode || !db || String(uid).startsWith('mock_')) {
    const updatedTarget = normalizeCharacterDoc(
      currentTarget.id,
      {
        ...currentTarget,
        ...clean,
        updatedAt: now
      },
      currentTarget.slotIndex
    );
    const nextList = existing.map((item) =>
      item.id === characterId ? updatedTarget : item
    );
    writeJsonStorage(`${MOCK_CHARS_SUBCOLLECTION_PREFIX}${uid}`, nextList);
    return updatedTarget;
  }

  const charRef = doc(db, 'users', uid, 'characters', characterId);
  await updateDoc(charRef, {
    ...clean,
    updatedAtMs: now,
    updatedAt: serverTimestamp()
  });

  return normalizeCharacterDoc(
    characterId,
    {
      ...currentTarget,
      ...clean,
      updatedAt: now
    },
    currentTarget.slotIndex
  );
}

/**
 * Xóa một nhân vật khỏi `users/{uid}/characters/{characterId}` và trả về danh sách còn lại.
 */
export async function deleteUserCharacter(uid, characterId) {
  if (!uid || !characterId) {
    throw new Error('Thiếu mã nhân vật cần xóa.');
  }

  if (isMockAuthMode || !db || String(uid).startsWith('mock_')) {
    const existing = await getUserCharacters(uid);
    const nextList = existing.filter((item) => item.id !== characterId);
    writeJsonStorage(`${MOCK_CHARS_SUBCOLLECTION_PREFIX}${uid}`, nextList);

    const allUsers = readJsonStorage(MOCK_USERS_COLLECTION_KEY, {});
    if (allUsers[uid]) {
      allUsers[uid].characterCount = nextList.length;
      writeJsonStorage(MOCK_USERS_COLLECTION_KEY, allUsers);
    }
    return nextList;
  }

  const userRef = doc(db, 'users', uid);
  const charRef = doc(db, 'users', uid, 'characters', characterId);
  const slot0Ref = doc(db, 'users', uid, 'characters', 'slot_0');
  const slot1Ref = doc(db, 'users', uid, 'characters', 'slot_1');

  await runTransaction(db, async (transaction) => {
    const [snap0, snap1, targetSnap] = await Promise.all([
      transaction.get(slot0Ref),
      transaction.get(slot1Ref),
      transaction.get(charRef)
    ]);
    let count = (snap0.exists() ? 1 : 0) + (snap1.exists() ? 1 : 0);
    if (targetSnap.exists()) {
      transaction.delete(charRef);
      if (characterId === 'slot_0' || characterId === 'slot_1') {
        count = Math.max(0, count - 1);
      }
    }
    transaction.set(
      userRef,
      {
        uid,
        characterCount: count
      },
      { merge: true }
    );
  });

  return getUserCharacters(uid);
}

/**
 * Đăng xuất an toàn: đăng xuất Firebase / xóa phiên Mock Auth,
 * gọi toàn bộ callback xóa state cục bộ và quay về màn hình Đăng nhập.
 */
export async function logout() {
  writeJsonStorage(MOCK_SESSION_KEY, null);

  if (!isMockAuthMode && auth) {
    try {
      await signOut(auth);
    } catch {
      // Đảm bảo vẫn xóa sạch state phía client ngay cả khi rớt mạng lúc đăng xuất
    }
  }

  notifyMockAuthListeners(null);

  logoutCleanupCallbacks.forEach((cleanup) => {
    try {
      cleanup();
    } catch {
      // Giữ an toàn chuỗi dọn dẹp
    }
  });
}
