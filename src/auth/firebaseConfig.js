import { getApp, getApps, initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

/**
 * Cấu hình Firebase cho Web Game 3D AEON MALL (GTA-Kjjm).
 *
 * Điền khóa thật thông qua biến môi trường Vite (.env.local):
 *   VITE_FIREBASE_API_KEY=...
 *   VITE_FIREBASE_AUTH_DOMAIN=...
 *   VITE_FIREBASE_PROJECT_ID=...
 *   VITE_FIREBASE_STORAGE_BUCKET=...
 *   VITE_FIREBASE_MESSAGING_SENDER_ID=...
 *   VITE_FIREBASE_APP_ID=...
 *
 * Nếu chưa cấu hình key thật (hoặc đặt VITE_FORCE_MOCK_AUTH=true),
 * hệ thống tự động kích hoạt chế độ Local Mock Auth để chạy thử trọn vẹn
 * luồng Đăng nhập Gmail -> Lưu users/{uid} -> Tạo / Quản lý nhân vật -> Logout.
 */
const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};

export const firebaseConfig = {
  apiKey: String(env.VITE_FIREBASE_API_KEY || '').trim(),
  authDomain: String(env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
  projectId: String(env.VITE_FIREBASE_PROJECT_ID || '').trim(),
  storageBucket: String(env.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
  messagingSenderId: String(env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
  appId: String(env.VITE_FIREBASE_APP_ID || '').trim()
};

function isRealValue(val) {
  if (!val || typeof val !== 'string') return false;
  const upper = val.trim().toUpperCase();
  if (!upper) return false;
  if (
    upper.includes('YOUR_') ||
    upper.includes('REPLACE_') ||
    upper.includes('PLACEHOLDER') ||
    upper.startsWith('<')
  ) {
    return false;
  }
  return true;
}

const forceMock = String(env.VITE_FORCE_MOCK_AUTH || '').toLowerCase() === 'true';

export const isFirebaseConfigured =
  !forceMock &&
  isRealValue(firebaseConfig.apiKey) &&
  isRealValue(firebaseConfig.authDomain) &&
  isRealValue(firebaseConfig.projectId) &&
  isRealValue(firebaseConfig.appId);

export const isMockAuthMode = !isFirebaseConfigured;

let firebaseApp = null;
let auth = null;
let db = null;
let googleProvider = null;

if (isFirebaseConfigured) {
  firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  auth = getAuth(firebaseApp);
  db = getFirestore(firebaseApp);
  googleProvider = new GoogleAuthProvider();
  googleProvider.addScope('email');
  googleProvider.addScope('profile');
  googleProvider.setCustomParameters({
    prompt: 'select_account'
  });
}

export { firebaseApp, auth, db, googleProvider };
