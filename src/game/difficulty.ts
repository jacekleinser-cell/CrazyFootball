import { GameDifficulty, GameSettings } from '../types';

export type CanonicalDifficulty = 'Rookie' | 'Pro' | 'All-Star' | 'Legend';

export const CANONICAL_DIFFICULTIES: CanonicalDifficulty[] = [
  'Rookie',
  'Pro',
  'All-Star',
  'Legend'
];

export function normalizeDifficulty(difficulty?: GameDifficulty | string | null): CanonicalDifficulty {
  switch (difficulty) {
    case 'Rookie':
    case 'Easy':
      return 'Rookie';
    case 'Pro':
    case 'Normal':
      return 'Pro';
    case 'All-Star':
    case 'Hard':
      return 'All-Star';
    case 'Legend':
    case 'Expert':
      return 'Legend';
    default:
      return 'Pro';
  }
}

export interface DifficultyLockContext {
  hasActiveMatch: boolean;
  isMatchEnded?: boolean;
  hasInProgressCareerMatch: boolean;
}

export function isMatchDifficultyLocked(ctx: DifficultyLockContext): boolean {
  if (ctx.hasActiveMatch && !ctx.isMatchEnded) return true;
  if (ctx.hasInProgressCareerMatch) return true;
  return false;
}

export function coerceSettingsWithDifficultyLock(
  current: GameSettings,
  incoming: GameSettings,
  locked: boolean,
  lockedDifficulty?: GameDifficulty | null
): GameSettings {
  if (!locked) {
    return {
      ...incoming,
      difficulty: normalizeDifficulty(incoming.difficulty)
    };
  }
  const preserved = normalizeDifficulty(lockedDifficulty || current.difficulty);
  return {
    ...incoming,
    difficulty: preserved
  };
}
