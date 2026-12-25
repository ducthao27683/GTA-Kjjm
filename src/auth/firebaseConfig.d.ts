import type { FirebaseApp } from 'firebase/app';
import type { Auth, GoogleAuthProvider } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export const firebaseConfig: FirebaseWebConfig;
export const isFirebaseConfigured: boolean;
export const isMockAuthMode: boolean;
export const firebaseApp: FirebaseApp | null;
export const auth: Auth | null;
export const db: Firestore | null;
export const googleProvider: GoogleAuthProvider | null;
