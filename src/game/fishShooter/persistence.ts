import type { FishShooterPersistedData, LeaderboardEntry } from './types';

const STORAGE_KEY = 'aeon_fish_shooter_3d_v1';
const RELIEF_COOLDOWN_MS = 60 * 1000; // 1 minute cooldown for demo/relief rescue coins
const RELIEF_AMOUNT = 100;

const DEFAULT_LEADERBOARD: LeaderboardEntry[] = [
  { id: 'lb-1', playerName: 'Thợ Săn Biển Cả', score: 18500, coins: 4200, updatedAt: Date.now() - 86400000 * 2 },
  { id: 'lb-2', playerName: 'Hương AEON', score: 12400, coins: 2900, updatedAt: Date.now() - 86400000 },
  { id: 'lb-3', playerName: 'Kjjm Pro', score: 9850, coins: 2150, updatedAt: Date.now() - 43200000 },
  { id: 'lb-4', playerName: 'Vua Cá Mập', score: 7200, coins: 1580, updatedAt: Date.now() - 21600000 },
  { id: 'lb-5', playerName: 'Nàng Tiên Cá', score: 5400, coins: 1200, updatedAt: Date.now() - 7200000 }
];

export function createDefaultPersistedData(): FishShooterPersistedData {
  return {
    version: 1,
    coins: 0,
    highScore: 0,
    unlockedLevel: 7,
    soundEnabled: true,
    lastReliefAt: 0,
    updatedAt: Date.now(),
    leaderboard: [...DEFAULT_LEADERBOARD]
  };
}

export function loadFishShooterData(): FishShooterPersistedData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultPersistedData();
    const parsed = JSON.parse(raw) as Partial<FishShooterPersistedData>;
    if (!parsed || typeof parsed !== 'object') return createDefaultPersistedData();
    return {
      version: 1,
      coins: Number.isFinite(parsed.coins) && (parsed.coins as number) >= 0 ? Math.floor(parsed.coins as number) : 0,
      highScore:
        Number.isFinite(parsed.highScore) && (parsed.highScore as number) >= 0
          ? Math.floor(parsed.highScore as number)
          : 0,
      unlockedLevel:
        Number.isFinite(parsed.unlockedLevel) && (parsed.unlockedLevel as number) >= 1
          ? Math.min(7, Math.floor(parsed.unlockedLevel as number))
          : 7,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      lastReliefAt: Number.isFinite(parsed.lastReliefAt) ? (parsed.lastReliefAt as number) : 0,
      updatedAt: Number.isFinite(parsed.updatedAt) ? (parsed.updatedAt as number) : Date.now(),
      leaderboard:
        Array.isArray(parsed.leaderboard) && parsed.leaderboard.length > 0
          ? parsed.leaderboard.slice(0, 30)
          : [...DEFAULT_LEADERBOARD]
    };
  } catch {
    return createDefaultPersistedData();
  }
}

export function saveFishShooterData(data: FishShooterPersistedData): void {
  try {
    const payload: FishShooterPersistedData = {
      ...data,
      updatedAt: Date.now()
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota errors in restricted storage environments
  }
}

export function resetFishShooterData(): FishShooterPersistedData {
  const fresh = createDefaultPersistedData();
  saveFishShooterData(fresh);
  return fresh;
}

export function recordLeaderboardScore(
  data: FishShooterPersistedData,
  playerName: string,
  score: number,
  coins: number
): FishShooterPersistedData {
  if (score <= 0) return data;
  const cleanName = playerName.trim() || 'Người chơi';
  const existingIdx = data.leaderboard.findIndex((e) => e.playerName === cleanName);
  const nextBoard = [...data.leaderboard];
  if (existingIdx >= 0) {
    if (score > nextBoard[existingIdx].score) {
      nextBoard[existingIdx] = {
        ...nextBoard[existingIdx],
        score,
        coins,
        updatedAt: Date.now()
      };
    }
  } else {
    nextBoard.push({
      id: `lb-${Date.now()}`,
      playerName: cleanName,
      score,
      coins,
      updatedAt: Date.now()
    });
  }
  nextBoard.sort((a, b) => b.score - a.score);
  const next: FishShooterPersistedData = {
    ...data,
    highScore: Math.max(data.highScore, score),
    coins,
    leaderboard: nextBoard.slice(0, 30),
    updatedAt: Date.now()
  };
  saveFishShooterData(next);
  return next;
}

export function claimReliefCoins(data: FishShooterPersistedData): {
  granted: boolean;
  waitSec: number;
  nextData: FishShooterPersistedData;
} {
  const now = Date.now();
  const elapsed = now - data.lastReliefAt;
  if (elapsed < RELIEF_COOLDOWN_MS) {
    return {
      granted: false,
      waitSec: Math.ceil((RELIEF_COOLDOWN_MS - elapsed) / 1000),
      nextData: data
    };
  }
  const nextData: FishShooterPersistedData = {
    ...data,
    coins: data.coins + RELIEF_AMOUNT,
    lastReliefAt: now,
    updatedAt: now
  };
  saveFishShooterData(nextData);
  return { granted: true, waitSec: 0, nextData };
}
