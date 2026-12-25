import type { PlayableCharacterId } from '../store/useGameStore';

export const MAX_CHARACTERS: number;
export const MAX_USER_CHARACTERS: number;

export type CharacterGender = 'Nữ' | 'Nam';
export type CharacterBodyType = 'slim' | 'hourglass' | 'curvy' | 'athletic';
export type CharacterFaceShape = 'oval' | 'round' | 'vline' | 'square';
export type CharacterOutfitType = 'dress' | 'tee_shorts';
export type CharacterHandPhone = 'iphone' | 'samsung' | 'none';
export type CharacterWristItem = 'bracelet' | 'watch' | 'none';
export type CharacterFootwear = 'sneaker' | 'heels' | 'crocs' | 'flipflops';

export interface CharacterColorConfig {
  skinTone: string;
  hairColor: string;
  dressColor: string;
  topColor: string;
  bottomColor: string;
  wristColor: string;
  footwearColor: string;
}

export interface CharacterFaceTransform {
  zoom: number;
  offsetX: number;
  offsetY: number;
  brightness: number;
}

export interface AuthSessionUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  isMock: boolean;
}

export interface UserFirestoreRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  lastLoginAt: string;
  characterCount?: number;
}

export interface UserCharacterRecord {
  id: string;
  slotIndex: 0 | 1;
  name: string;
  gender: CharacterGender;
  baseModelId: PlayableCharacterId;
  heightCm: number;
  weightKg: number;
  bustCm: number;
  waistCm: number;
  hipCm: number;
  bodyType: CharacterBodyType;
  faceShape: CharacterFaceShape;
  outfitType: CharacterOutfitType;
  outfitName: string;
  epithet: string;
  colors: CharacterColorConfig;
  handPhone: CharacterHandPhone;
  wristItem: CharacterWristItem;
  footwear: CharacterFootwear;
  accessories: string[];
  faceImageUrl: string | null;
  faceTransform: CharacterFaceTransform;
  externalGlbUrl?: string;
  createdAt: number;
  updatedAt: number;
}

export type PostLoginAuthScreen = 'create_character' | 'manage_characters';

export interface LoginWithGmailOptions {
  mockEmail?: string;
  mockDisplayName?: string;
  simulateError?: 'cancel' | 'network' | null;
}

export interface LoginWithGmailResult {
  user: AuthSessionUser | null;
  redirecting: boolean;
}

export interface PostLoginSyncResult {
  profile: UserFirestoreRecord;
  characters: UserCharacterRecord[];
  nextScreen: PostLoginAuthScreen;
}

export interface CharacterMutationInput {
  slotIndex?: 0 | 1;
  name: string;
  gender?: CharacterGender;
  baseModelId: PlayableCharacterId;
  heightCm?: number;
  weightKg?: number;
  bustCm?: number;
  waistCm?: number;
  hipCm?: number;
  bodyType?: CharacterBodyType;
  faceShape?: CharacterFaceShape;
  outfitType?: CharacterOutfitType;
  outfitName?: string;
  epithet?: string;
  colors?: Partial<CharacterColorConfig>;
  handPhone?: CharacterHandPhone;
  wristItem?: CharacterWristItem;
  footwear?: CharacterFootwear;
  accessories?: string[];
  faceImageUrl?: string | null;
  faceTransform?: Partial<CharacterFaceTransform>;
  externalGlbUrl?: string;
}

export function normalizeAuthUser(rawUser: unknown, isMock?: boolean): AuthSessionUser | null;
export function formatAuthErrorMessage(error: unknown): string;
export function registerLogoutCleanup(callback: () => void): () => void;
export function consumePendingRedirectError(): unknown;
export function loginWithGmail(options?: LoginWithGmailOptions): Promise<LoginWithGmailResult>;
export function subscribeToAuthChanges(
  onChange: (user: AuthSessionUser | null) => void
): () => void;
export function saveOrUpdateUserRecord(authUser: AuthSessionUser): Promise<UserFirestoreRecord>;
export function getUserCharacters(uid: string): Promise<UserCharacterRecord[]>;
export function syncSessionAndResolveCharacterRoute(
  authUser: AuthSessionUser
): Promise<PostLoginSyncResult>;
export function createUserCharacter(
  uid: string,
  payload: CharacterMutationInput
): Promise<UserCharacterRecord>;
export function updateUserCharacter(
  uid: string,
  characterId: string,
  patch: CharacterMutationInput
): Promise<UserCharacterRecord>;
export function deleteUserCharacter(
  uid: string,
  characterId: string
): Promise<UserCharacterRecord[]>;
export function logout(): Promise<void>;
