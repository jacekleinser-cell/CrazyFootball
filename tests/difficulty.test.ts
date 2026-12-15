import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANONICAL_DIFFICULTIES,
  normalizeDifficulty,
  isMatchDifficultyLocked,
  coerceSettingsWithDifficultyLock,
} from '../src/game/difficulty';
import { GameSettings } from '../src/types';

const baseSettings: GameSettings = {
  difficulty: 'Pro',
  soundVolume: 65,
  musicVolume: 30,
  crowdVolume: 40,
  quarterLength: 3,
  weatherFrequency: 'Normal',
  crtFilter: false,
  onScreenControls: true,
  gameSpeed: 1.0,
  showPassGuide: true,
  alternateFieldSides: true,
  cpuDefenseOdds: 100,
  cpuOffenseOdds: 100,
  leagueParityOdds: 100,
};

test('difficulty canonicalization maps legacy and standard difficulty names cleanly', () => {
  assert.deepEqual(CANONICAL_DIFFICULTIES, ['Rookie', 'Pro', 'All-Star', 'Legend']);
  assert.equal(normalizeDifficulty('Easy'), 'Rookie');
  assert.equal(normalizeDifficulty('Normal'), 'Pro');
  assert.equal(normalizeDifficulty('Hard'), 'All-Star');
  assert.equal(normalizeDifficulty('Expert'), 'Legend');
  assert.equal(normalizeDifficulty('Legend'), 'Legend');
  assert.equal(normalizeDifficulty(undefined), 'Pro');
});

test('isMatchDifficultyLocked locks during active or in-progress matches and unlocks when match ends', () => {
  assert.equal(
    isMatchDifficultyLocked({ hasActiveMatch: false, hasInProgressCareerMatch: false }),
    false
  );
  assert.equal(
    isMatchDifficultyLocked({ hasActiveMatch: true, isMatchEnded: false, hasInProgressCareerMatch: false }),
    true
  );
  assert.equal(
    isMatchDifficultyLocked({ hasActiveMatch: false, isMatchEnded: false, hasInProgressCareerMatch: true }),
    true
  );
  assert.equal(
    isMatchDifficultyLocked({ hasActiveMatch: true, isMatchEnded: true, hasInProgressCareerMatch: false }),
    false
  );
});

test('coerceSettingsWithDifficultyLock prevents mid-match difficulty overrides while preserving other settings', () => {
  const lockedCurrent: GameSettings = { ...baseSettings, difficulty: 'All-Star' };
  const attemptedChange: GameSettings = {
    ...baseSettings,
    difficulty: 'Rookie',
    soundVolume: 15,
    crtFilter: true,
  };

  const coercedLocked = coerceSettingsWithDifficultyLock(lockedCurrent, attemptedChange, true, 'All-Star');
  assert.equal(coercedLocked.difficulty, 'All-Star');
  assert.equal(coercedLocked.soundVolume, 15);
  assert.equal(coercedLocked.crtFilter, true);

  const coercedUnlocked = coerceSettingsWithDifficultyLock(lockedCurrent, attemptedChange, false);
  assert.equal(coercedUnlocked.difficulty, 'Rookie');
});
