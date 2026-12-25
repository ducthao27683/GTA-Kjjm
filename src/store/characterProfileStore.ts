import { create } from 'zustand';
import type { PlayableCharacterId } from './useGameStore';

export type ProfileCharKey = 'kjj';

export interface CharacterVitals {
  /** Điểm Thể trạng / Thể lực (0-100) */
  stamina: number;
  /** Điểm Hưng phấn / Tinh thần (0-100) */
  spirit: number;
  /** Số giờ đã ngủ gần nhất (0-10) */
  hoursSlept: number;
  /** Số giờ cần ngủ chuẩn mỗi chu kỳ (8h) */
  sleepTarget: number;
  /** Chỉ số Đói (0 = no bụng, 100 = rất đói) */
  hunger: number;
  /** Chỉ số Khát (0 = đủ nước, 100 = rất khát) */
  thirst: number;
  /** Chỉ số buồn Vệ sinh (0 = thoải mái, 100 = rất buồn) */
  bladder: number;
  /** Thời điểm lưu/logout gần nhất */
  lastLogoutLabel: string;
}

export interface CharacterSkillEntry {
  id: string;
  name: string;
  category: string;
  level: number;
  maxLevel: number;
  xpPercent: number;
  icon: string;
  color: string;
}

export interface CharacterProfileSnapshot {
  vitals: CharacterVitals;
  skills: CharacterSkillEntry[];
}

const STORAGE_KEY = 'gta_kjjm_character_profiles_v1';

export function normalizeProfileKey(_id: PlayableCharacterId | string): ProfileCharKey {
  return 'kjj';
}

function formatNowShort(): string {
  try {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const mo = String(now.getMonth() + 1).padStart(2, '0');
    return `${hh}:${mm} · ${dd}/${mo}`;
  } catch {
    return 'Vừa xong';
  }
}

function createDefaultProfiles(): Record<ProfileCharKey, CharacterProfileSnapshot> {
  return {
    kjj: {
      vitals: {
        stamina: 86,
        spirit: 84,
        hoursSlept: 6.5,
        sleepTarget: 8,
        hunger: 24,
        thirst: 18,
        bladder: 15,
        lastLogoutLabel: 'Gần nhất'
      },
      skills: [
        { id: 'cooking', name: 'Nấu ăn / Pha chế', category: 'Ẩm thực', level: 4, maxLevel: 10, xpPercent: 68, icon: '🍳', color: '#f59e0b' },
        { id: 'combat', name: 'Học võ / Bắn súng', category: 'Chiến đấu', level: 3, maxLevel: 10, xpPercent: 45, icon: '🥋', color: '#ef4444' },
        { id: 'fashion', name: 'Làm đẹp / Thời trang', category: 'Phong cách', level: 6, maxLevel: 10, xpPercent: 82, icon: '💄', color: '#ec4899' },
        { id: 'teaching', name: 'Giảng dạy', category: 'Tri thức', level: 3, maxLevel: 10, xpPercent: 35, icon: '📚', color: '#3b82f6' },
        { id: 'medical', name: 'Khám chữa bệnh', category: 'Y tế', level: 2, maxLevel: 10, xpPercent: 52, icon: '🩺', color: '#10b981' },
        { id: 'repair', name: 'Sửa chữa', category: 'Kỹ thuật', level: 2, maxLevel: 10, xpPercent: 28, icon: '🔧', color: '#64748b' },
        { id: 'gambling', name: 'Cờ bạc', category: 'Giải trí', level: 3, maxLevel: 10, xpPercent: 60, icon: '🎲', color: '#a855f7' },
        { id: 'piloting', name: 'Lái xe / Điều khiển', category: 'Di chuyển', level: 5, maxLevel: 10, xpPercent: 74, icon: '🚁', color: '#06b6d4' }
      ]
    }
  };
}

function loadStoredProfiles(): Record<ProfileCharKey, CharacterProfileSnapshot> {
  const defaults = createDefaultProfiles();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<ProfileCharKey, Partial<CharacterProfileSnapshot>>>;
    const mergeOne = (key: ProfileCharKey): CharacterProfileSnapshot => {
      const p = parsed[key];
      if (!p) return defaults[key];
      return {
        vitals: { ...defaults[key].vitals, ...(p.vitals ?? {}) },
        skills: Array.isArray(p.skills) && p.skills.length > 0 ? p.skills : defaults[key].skills
      };
    };
    return {
      kjj: mergeOne('kjj')
    };
  } catch {
    return defaults;
  }
}

function persistProfiles(profiles: Record<ProfileCharKey, CharacterProfileSnapshot>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // ignore quota errors
  }
}

interface CharacterProfileState {
  profiles: Record<ProfileCharKey, CharacterProfileSnapshot>;
  updateVitals: (charId: PlayableCharacterId, patch: Partial<CharacterVitals>) => void;
  recordLogoutSnapshot: (charId: PlayableCharacterId) => void;
  tickActiveVitals: (charId: PlayableCharacterId) => void;
}

export const useCharacterProfileStore = create<CharacterProfileState>((set, get) => ({
  profiles: loadStoredProfiles(),

  updateVitals: (charId, patch) => {
    const key = normalizeProfileKey(charId);
    const cur = get().profiles;
    const prev = cur[key];
    const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(v * 10) / 10));
    const nextVitals: CharacterVitals = {
      ...prev.vitals,
      ...patch,
      stamina: clamp(patch.stamina ?? prev.vitals.stamina),
      spirit: clamp(patch.spirit ?? prev.vitals.spirit),
      hunger: clamp(patch.hunger ?? prev.vitals.hunger),
      thirst: clamp(patch.thirst ?? prev.vitals.thirst),
      bladder: clamp(patch.bladder ?? prev.vitals.bladder),
      hoursSlept: clamp(patch.hoursSlept ?? prev.vitals.hoursSlept, 0, 12)
    };
    const nextProfiles = {
      ...cur,
      [key]: { ...prev, vitals: nextVitals }
    };
    persistProfiles(nextProfiles);
    set({ profiles: nextProfiles });
  },

  recordLogoutSnapshot: (charId) => {
    const key = normalizeProfileKey(charId);
    const cur = get().profiles;
    const prev = cur[key];
    const nextProfiles = {
      ...cur,
      [key]: {
        ...prev,
        vitals: {
          ...prev.vitals,
          lastLogoutLabel: formatNowShort()
        }
      }
    };
    persistProfiles(nextProfiles);
    set({ profiles: nextProfiles });
  },

  tickActiveVitals: (charId) => {
    const key = normalizeProfileKey(charId);
    const cur = get().profiles;
    const prev = cur[key];
    const v = prev.vitals;
    // Very gentle natural gameplay drift every ~60s
    const nextVitals: CharacterVitals = {
      ...v,
      stamina: Math.max(15, Math.round((v.stamina - 0.3) * 10) / 10),
      hunger: Math.min(95, Math.round((v.hunger + 0.5) * 10) / 10),
      thirst: Math.min(95, Math.round((v.thirst + 0.6) * 10) / 10),
      bladder: Math.min(95, Math.round((v.bladder + 0.4) * 10) / 10),
      lastLogoutLabel: formatNowShort()
    };
    const nextProfiles = {
      ...cur,
      [key]: { ...prev, vitals: nextVitals }
    };
    persistProfiles(nextProfiles);
    set({ profiles: nextProfiles });
  }
}));
