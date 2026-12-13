export type PlayerCombatMove = 'punch' | 'kick';

export interface LiveCombatBus {
  /** Currently active angry male NPC confronting the player */
  activeNpcId: string | null;
  targetX: number;
  targetZ: number;

  /** Player-initiated punch or kick strike */
  attackSeq: number;
  attackMove: PlayerCombatMove | null;
  attackStartedAtMs: number;
  attackDurationMs: number;
  /** Tracks which attackSeq has already been applied as an impact on the NPC */
  consumedImpactSeq: number;
  /** Target NPC id locked when player pressed Đấm / Đá */
  attackTargetNpcId: string | null;
}

export const liveCombatBus: LiveCombatBus = {
  activeNpcId: null,
  targetX: 0,
  targetZ: 0,
  attackSeq: 0,
  attackMove: null,
  attackStartedAtMs: -10_000,
  attackDurationMs: 520,
  consumedImpactSeq: 0,
  attackTargetNpcId: null
};

export function triggerPlayerCombatMove(move: PlayerCombatMove, targetNpcId: string | null): boolean {
  const now = performance.now();
  // Prevent overlapping spam mid-swing (allow next hit smoothly after ~340ms)
  if (now - liveCombatBus.attackStartedAtMs < 340) {
    return false;
  }
  liveCombatBus.attackSeq += 1;
  liveCombatBus.attackMove = move;
  liveCombatBus.attackStartedAtMs = now;
  liveCombatBus.attackDurationMs = move === 'kick' ? 580 : 480;
  liveCombatBus.attackTargetNpcId = targetNpcId ?? liveCombatBus.activeNpcId;
  return true;
}
