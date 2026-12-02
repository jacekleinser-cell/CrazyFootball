import {
  CareerSaveData,
  ControlClusterOffset,
  ControlLayoutConfig,
  DefenseButtonId,
  GameSettings,
  GameDifficulty,
  OffenseButtonId,
  SavedMatchSnapshot,
  Team,
  TeamColors,
  WeatherType,
  BallStyle,
  GameplanType
} from '../types';
import { INITIAL_TEAMS } from '../data/teams';
import { INITIAL_HALL_OF_FAME } from '../data/hallOfFame';
import { initializeRivalries } from '../data/rivalries';
import { generateSeasonSchedule, initializeStandings, advancePlayoffOrSeasonState } from '../franchise/schedule';
import { simulateWeek } from '../franchise/simulation';

const SAVE_PREFIX = 'crazyfootball_slot_';
const SETTINGS_KEY = 'crazyfootball_settings';
const CRAZERS_KEY = 'crazyfootball_crazers';
const SLOT_CRAZERS_PREFIX = 'crazyfootball_crazers_slot_';
const SLOT_UNLIMITED_PREFIX = 'crazyfootball_unlimited_slot_';
const MAGIC_CODE_SLOT_PREFIX = 'crazyfootball_magic_v2_slot_';
const ACTIVE_SLOT_KEY = 'crazyfootball_active_slot';
const QUICK_MATCH_SAVE_KEY = 'crazyfootball_quick_match_v1';
const LEGACY_PREFIX = 'gridiron_legends_slot_';
const LEGACY_SETTINGS_KEY = 'gridiron_legends_settings';
const DEFAULT_CRAZERS = 100;
export const APP_VERSION = '1.0.9';
export const UNLIMITED_CRAZERS_AMOUNT = 999999999;
export const FIXED_LEAGUE_SALARY_CAP = 300;
export const MAX_EXPANDED_SALARY_CAP = 1000;

function normalizeSalaryCap(cap: unknown): number {
  const num = typeof cap === 'number' && Number.isFinite(cap) ? Math.round(cap) : FIXED_LEAGUE_SALARY_CAP;
  return Math.max(FIXED_LEAGUE_SALARY_CAP, Math.min(MAX_EXPANDED_SALARY_CAP, num));
}

export const OVERLAY_OFFENSE_BUTTONS: Record<OffenseButtonId, ControlClusterOffset> = {
  STICK: { xPct: 11, yPct: 76 },
  WR1: { xPct: 68, yPct: 64 },
  WR2: { xPct: 80, yPct: 64 },
  TE: { xPct: 91, yPct: 64 },
  PUMP: { xPct: 62, yPct: 85 },
  QBRUN: { xPct: 72, yPct: 85 },
  TRAJ: { xPct: 82, yPct: 85 },
  HURDLE: { xPct: 92, yPct: 85 },
  JUKE_UP: { xPct: 77, yPct: 68 },
  JUKE_DN: { xPct: 77, yPct: 86 },
  STIFF_ARM: { xPct: 64, yPct: 78 },
  SLIDE: { xPct: 91, yPct: 86 }
};

export const OVERLAY_DEFENSE_BUTTONS: Record<DefenseButtonId, ControlClusterOffset> = {
  STICK: { xPct: 11, yPct: 76 },
  SWITCH: { xPct: 76, yPct: 68 },
  PICK: { xPct: 90, yPct: 68 },
  SHED: { xPct: 76, yPct: 86 },
  HIT: { xPct: 90, yPct: 86 }
};

export const ERGONOMIC_OFFENSE_BUTTONS: Record<OffenseButtonId, ControlClusterOffset> = {
  STICK: { xPct: 13, yPct: 73 },
  WR1: { xPct: 88, yPct: 30 },
  WR2: { xPct: 88, yPct: 48 },
  TE: { xPct: 88, yPct: 66 },
  PUMP: { xPct: 12, yPct: 36 },
  QBRUN: { xPct: 26, yPct: 36 },
  TRAJ: { xPct: 68, yPct: 83 },
  HURDLE: { xPct: 89, yPct: 83 },
  JUKE_UP: { xPct: 89, yPct: 46 },
  JUKE_DN: { xPct: 89, yPct: 65 },
  STIFF_ARM: { xPct: 74, yPct: 84 },
  SLIDE: { xPct: 89, yPct: 84 }
};

export const ERGONOMIC_DEFENSE_BUTTONS: Record<DefenseButtonId, ControlClusterOffset> = {
  STICK: { xPct: 13, yPct: 73 },
  SWITCH: { xPct: 13, yPct: 36 },
  PICK: { xPct: 89, yPct: 50 },
  SHED: { xPct: 74, yPct: 84 },
  HIT: { xPct: 89, yPct: 74 }
};

export const DEFAULT_OFFENSE_BUTTONS: Record<OffenseButtonId, ControlClusterOffset> = {
  ...OVERLAY_OFFENSE_BUTTONS
};

export const DEFAULT_DEFENSE_BUTTONS: Record<DefenseButtonId, ControlClusterOffset> = {
  ...OVERLAY_DEFENSE_BUTTONS
};

export const DEFAULT_CONTROL_LAYOUT: ControlLayoutConfig = {
  mode: 'OVERLAY_CORNERS',
  buttonScale: 1.0,
  buttonOpacity: 0.96,
  leftHanded: false,
  showThumbstick: true,
  leftCluster: { xPct: 12, yPct: 80 },
  rightCluster: { xPct: 88, yPct: 80 },
  offenseButtons: { ...DEFAULT_OFFENSE_BUTTONS },
  defenseButtons: { ...DEFAULT_DEFENSE_BUTTONS },
};

export const DEFAULT_SETTINGS: GameSettings = {
  difficulty: 'Pro',
  quarterLength: 5, // 5 minutes per quarter default
  soundVolume: 65,
  musicVolume: 30,
  crowdVolume: 40,
  weatherFrequency: 'Normal',
  crtFilter: false,
  showPassGuide: true,
  onScreenControls: true,
  gameSpeed: 1.0,
  alternateFieldSides: true,
  cpuDefenseOdds: 100,
  cpuOffenseOdds: 100,
  leagueParityOdds: 100,
  controlLayout: { ...DEFAULT_CONTROL_LAYOUT },
};

export function getActiveSlotId(): number | null {
  try {
    const raw = localStorage.getItem(ACTIVE_SLOT_KEY);
    if (raw) {
      const parsed = Number(raw);
      if ([1, 2, 3].includes(parsed)) return parsed;
    }
  } catch (err) {
    console.error('Failed to read active slot id', err);
  }
  return null;
}

export function setActiveSlotId(slotId: number | null): void {
  try {
    if (slotId === null) {
      localStorage.removeItem(ACTIVE_SLOT_KEY);
    } else if ([1, 2, 3].includes(slotId)) {
      localStorage.setItem(ACTIVE_SLOT_KEY, String(slotId));
    }
  } catch (err) {
    console.error('Failed to persist active slot id', err);
  }
}

function computeMagicUnlockToken(slotId: number, createdAt: string): string {
  const input = `CF_MAGIC|${CF3_ROOT_SECRET}|${slotId}|${createdAt || 'slot'}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ ((ch + h1) >>> 0), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

function isSlotMagicVerified(parsed: CareerSaveData | null | undefined, slotId: number): boolean {
  if (!parsed || ![1, 2, 3].includes(slotId)) return false;
  if (parsed.magicCodeUnlocked !== true || !parsed.magicCodeToken) return false;
  const expected = computeMagicUnlockToken(slotId, parsed.createdAt || '');
  if (parsed.magicCodeToken !== expected) return false;
  try {
    return localStorage.getItem(`${MAGIC_CODE_SLOT_PREFIX}${slotId}`) === expected;
  } catch {
    return false;
  }
}

export function isUnlimitedCrazers(slotId?: number | null): boolean {
  try {
    if (slotId && [1, 2, 3].includes(slotId)) {
      const saveRaw = localStorage.getItem(`${SAVE_PREFIX}${slotId}`);
      if (!saveRaw) return false;
      const parsed = JSON.parse(saveRaw) as CareerSaveData;
      return isSlotMagicVerified(parsed, slotId);
    }
  } catch {
    return false;
  }
  return false;
}

export function formatCrazers(amount: number, slotId?: number | null): string {
  const resolvedSlot = slotId ?? getActiveSlotId();
  if (resolvedSlot && isUnlimitedCrazers(resolvedSlot)) {
    return 'UNLIMITED';
  }
  const safe = Math.max(0, Math.floor(amount));
  if (safe >= UNLIMITED_CRAZERS_AMOUNT) {
    return String(DEFAULT_CRAZERS);
  }
  return String(safe);
}

export function getCrazers(slotId?: number | null): number {
  try {
    if (isUnlimitedCrazers(slotId)) {
      return UNLIMITED_CRAZERS_AMOUNT;
    }
    if (slotId && [1, 2, 3].includes(slotId)) {
      const slotRaw = localStorage.getItem(`${SLOT_CRAZERS_PREFIX}${slotId}`);
      if (slotRaw !== null) {
        const parsed = Number(slotRaw);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed < UNLIMITED_CRAZERS_AMOUNT) {
          return Math.floor(parsed);
        }
        if (Number.isFinite(parsed) && parsed >= UNLIMITED_CRAZERS_AMOUNT) {
          localStorage.setItem(`${SLOT_CRAZERS_PREFIX}${slotId}`, String(DEFAULT_CRAZERS));
          return DEFAULT_CRAZERS;
        }
      }
      const saveRaw = localStorage.getItem(`${SAVE_PREFIX}${slotId}`);
      if (saveRaw) {
        const parsedSave = JSON.parse(saveRaw) as CareerSaveData;
        if (typeof parsedSave.crazers === 'number' && parsedSave.crazers >= 0 && parsedSave.crazers < UNLIMITED_CRAZERS_AMOUNT) {
          const val = Math.floor(parsedSave.crazers);
          localStorage.setItem(`${SLOT_CRAZERS_PREFIX}${slotId}`, String(val));
          return val;
        }
      }
      localStorage.setItem(`${SLOT_CRAZERS_PREFIX}${slotId}`, String(DEFAULT_CRAZERS));
      return DEFAULT_CRAZERS;
    }

    const raw = localStorage.getItem(CRAZERS_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed < UNLIMITED_CRAZERS_AMOUNT) {
        return Math.floor(parsed);
      }
    }
    localStorage.setItem(CRAZERS_KEY, String(DEFAULT_CRAZERS));
  } catch (err) {
    console.error('Failed to read crazers from storage', err);
  }
  return DEFAULT_CRAZERS;
}

export function saveCrazers(amount: number, slotId?: number | null): number {
  if (isUnlimitedCrazers(slotId)) {
    return UNLIMITED_CRAZERS_AMOUNT;
  }
  const safe = Math.min(UNLIMITED_CRAZERS_AMOUNT - 1, Math.max(0, Math.floor(amount)));
  try {
    if (slotId && [1, 2, 3].includes(slotId)) {
      localStorage.setItem(`${SLOT_CRAZERS_PREFIX}${slotId}`, String(safe));
      const saveRaw = localStorage.getItem(`${SAVE_PREFIX}${slotId}`);
      if (saveRaw) {
        const parsed = JSON.parse(saveRaw) as CareerSaveData;
        parsed.crazers = safe;
        parsed.unlimitedCrazers = false;
        parsed.magicCodeUnlocked = false;
        delete parsed.magicCodeToken;
        localStorage.setItem(`${SAVE_PREFIX}${slotId}`, JSON.stringify(parsed));
      }
    } else {
      localStorage.setItem(CRAZERS_KEY, String(safe));
    }
  } catch (err) {
    console.error('Failed to save crazers to storage', err);
  }
  return safe;
}

export function addCrazers(delta: number, slotId?: number | null): number {
  if (isUnlimitedCrazers(slotId)) return UNLIMITED_CRAZERS_AMOUNT;
  return saveCrazers(getCrazers(slotId) + delta, slotId);
}

export function spendCrazers(cost: number, slotId?: number | null): { success: boolean; balance: number } {
  if (isUnlimitedCrazers(slotId)) {
    return { success: true, balance: UNLIMITED_CRAZERS_AMOUNT };
  }
  const current = getCrazers(slotId);
  if (cost <= 0) return { success: true, balance: current };
  if (current < cost) return { success: false, balance: current };
  const next = saveCrazers(current - cost, slotId);
  return { success: true, balance: next };
}

export function redeemSecretCode(
  rawCode: string,
  targetSlotId?: number | null
): { ok: boolean; message: string; slotId?: number } {
  const normalized = rawCode.replace(/\s+/g, '').toLowerCase();
  if (normalized !== 'crazyjace') {
    return { ok: false, message: 'Invalid code.' };
  }

  const resolvedSlot = targetSlotId && [1, 2, 3].includes(targetSlotId) ? targetSlotId : getActiveSlotId();
  if (!resolvedSlot || ![1, 2, 3].includes(resolvedSlot)) {
    return {
      ok: false,
      message: 'Pick Save Slot 1, 2, or 3 first to apply a code to that slot.'
    };
  }

  try {
    const raw = localStorage.getItem(`${SAVE_PREFIX}${resolvedSlot}`);
    if (!raw) {
      return {
        ok: false,
        message: `Slot #${resolvedSlot} is empty. Start a New Career in Slot #${resolvedSlot} first, then tap CODE.`
      };
    }

    const parsed = JSON.parse(raw) as CareerSaveData;
    if (!parsed.createdAt) {
      parsed.createdAt = new Date().toISOString();
    }
    const token = computeMagicUnlockToken(resolvedSlot, parsed.createdAt);
    localStorage.setItem(`${MAGIC_CODE_SLOT_PREFIX}${resolvedSlot}`, token);
    localStorage.setItem(`${SLOT_UNLIMITED_PREFIX}${resolvedSlot}`, '1');
    localStorage.setItem(`${SLOT_CRAZERS_PREFIX}${resolvedSlot}`, String(UNLIMITED_CRAZERS_AMOUNT));

    parsed.magicCodeUnlocked = true;
    parsed.magicCodeToken = token;
    parsed.unlimitedCrazers = true;
    parsed.crazers = UNLIMITED_CRAZERS_AMOUNT;
    const uTeam = parsed.teams?.find(t => t.id === parsed.userTeamId);
    if (uTeam) {
      uTeam.facilities = {
        stadium: 5,
        training: 5,
        medical: 5,
        scouting: 5,
        headquarters: 5
      };
      uTeam.fanApproval = 100;
      uTeam.chemistry = 100;
      uTeam.budget = Math.max(uTeam.budget || 0, 250);
      uTeam.roster = uTeam.roster.map(p => {
        const cleaned = { ...p, morale: 100 };
        delete cleaned.injuryStatus;
        return cleaned;
      });
    }
    if (parsed.teams) {
      parsed.teams = parsed.teams.map(t => ({ ...t, salaryCap: normalizeSalaryCap(t.salaryCap) }));
    }
    localStorage.setItem(`${SAVE_PREFIX}${resolvedSlot}`, JSON.stringify(parsed));

    return {
      ok: true,
      slotId: resolvedSlot,
      message: `Slot #${resolvedSlot} unlocked! Unlimited Crazers & full franchise boosts active for Slot #${resolvedSlot} only.`
    };
  } catch (err) {
    console.error('Failed redeeming code:', err);
    return { ok: false, message: 'Could not activate code in storage.' };
  }
}

export function getSettings(): GameSettings {
  try {
    let raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      raw = localStorage.getItem(LEGACY_SETTINGS_KEY);
    }
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      const rawMode = parsed.controlLayout?.mode;
      const normalizedMode = !rawMode || rawMode === 'DOCK_OUTSIDE' ? 'OVERLAY_CORNERS' : rawMode;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        controlLayout: {
          ...DEFAULT_CONTROL_LAYOUT,
          ...(parsed.controlLayout || {}),
          mode: normalizedMode,
          leftCluster: {
            ...DEFAULT_CONTROL_LAYOUT.leftCluster,
            ...(parsed.controlLayout?.leftCluster || {})
          },
          rightCluster: {
            ...DEFAULT_CONTROL_LAYOUT.rightCluster,
            ...(parsed.controlLayout?.rightCluster || {})
          },
          offenseButtons: {
            ...DEFAULT_OFFENSE_BUTTONS,
            ...(parsed.controlLayout?.offenseButtons || {})
          },
          defenseButtons: {
            ...DEFAULT_DEFENSE_BUTTONS,
            ...(parsed.controlLayout?.defenseButtons || {})
          }
        }
      };
    }
  } catch (err) {
    console.error('Failed to read settings from storage', err);
  }
  return {
    ...DEFAULT_SETTINGS,
    controlLayout: {
      ...DEFAULT_CONTROL_LAYOUT,
      leftCluster: { ...DEFAULT_CONTROL_LAYOUT.leftCluster },
      rightCluster: { ...DEFAULT_CONTROL_LAYOUT.rightCluster },
      offenseButtons: { ...DEFAULT_OFFENSE_BUTTONS },
      defenseButtons: { ...DEFAULT_DEFENSE_BUTTONS }
    }
  };
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    console.error('Failed to save settings to storage', err);
  }
}

export function loadCareer(slotId: number): CareerSaveData | null {
  try {
    let raw = localStorage.getItem(`${SAVE_PREFIX}${slotId}`);
    if (!raw) {
      raw = localStorage.getItem(`${LEGACY_PREFIX}${slotId}`);
      if (raw) {
        localStorage.setItem(`${SAVE_PREFIX}${slotId}`, raw);
        localStorage.removeItem(`${LEGACY_PREFIX}${slotId}`);
      }
    }

    if (raw) {
      const parsed = JSON.parse(raw) as CareerSaveData;
      if (parsed.teams && parsed.schedule && parsed.userTeamId) {
        parsed.slotId = slotId;
        // Migrate legacy conference names ('LEGENDS'/'CHAMPIONS' -> 'AFC'/'NFC')
        parsed.teams = parsed.teams.map(t => {
          const conf = t.conference as string;
          if (conf === 'LEGENDS') return { ...t, conference: 'AFC' as const };
          if (conf === 'CHAMPIONS') return { ...t, conference: 'NFC' as const };
          return t;
        });
        // Preserve base $300M cap plus any earned/shop salary cap expansions (up to $500M)
        parsed.teams = parsed.teams.map(t => ({
          ...t,
          salaryCap: normalizeSalaryCap(t.salaryCap)
        }));
        const userTeam = parsed.teams.find(t => t.id === parsed.userTeamId);
        if (userTeam && userTeam.roster) {
          if (!parsed.hallOfFame || parsed.hallOfFame.length === 0) {
            parsed.hallOfFame = [...INITIAL_HALL_OF_FAME];
          }
          if (!parsed.rivalries || Object.keys(parsed.rivalries).length === 0) {
            parsed.rivalries = initializeRivalries(parsed.teams);
          }
          let didNormalizeCrazers = false;
          if (!isSlotMagicVerified(parsed, slotId)) {
            if (parsed.unlimitedCrazers || parsed.magicCodeUnlocked || (typeof parsed.crazers === 'number' && parsed.crazers >= UNLIMITED_CRAZERS_AMOUNT)) {
              parsed.unlimitedCrazers = false;
              parsed.magicCodeUnlocked = false;
              delete parsed.magicCodeToken;
              parsed.crazers = DEFAULT_CRAZERS;
              localStorage.setItem(`${SLOT_CRAZERS_PREFIX}${slotId}`, String(DEFAULT_CRAZERS));
              localStorage.removeItem(`${SLOT_UNLIMITED_PREFIX}${slotId}`);
              localStorage.removeItem(`${MAGIC_CODE_SLOT_PREFIX}${slotId}`);
              didNormalizeCrazers = true;
            } else if (typeof parsed.crazers !== 'number') {
              parsed.crazers = getCrazers(slotId);
            } else {
              localStorage.setItem(`${SLOT_CRAZERS_PREFIX}${slotId}`, String(Math.floor(parsed.crazers)));
            }
          } else {
            parsed.unlimitedCrazers = true;
            parsed.crazers = UNLIMITED_CRAZERS_AMOUNT;
            localStorage.setItem(`${SLOT_CRAZERS_PREFIX}${slotId}`, String(UNLIMITED_CRAZERS_AMOUNT));
          }
          // Migrate legacy 3-round saves to full 7-round draft picks
          const anyRound4Plus = parsed.teams.some(t => (t.draftPicks || []).some(pk => pk.round >= 4));
          if (!anyRound4Plus) {
            const draftYear = parsed.teams[0]?.draftPicks?.[0]?.year || (parsed.season + 1);
            parsed.teams = parsed.teams.map(t => {
              const existing = t.draftPicks || [];
              const extraRounds = [4, 5, 6, 7].map(r => ({
                id: `${t.id}-${draftYear}-r${r}`,
                round: r,
                year: draftYear,
                originalTeamId: t.id
              }));
              return { ...t, draftPicks: [...existing, ...extraRounds] };
            });
          }
          // Self-heal partially simulated weeks (e.g. from Week 1 played while career.week was still 0)
          let repairedData = parsed;
          let didRepairStats = false;
          const playedWeeks = new Set(
            repairedData.schedule.filter(m => m.isPlayed).map(m => m.week)
          );
          const sortedPlayedWeeks = Array.from(playedWeeks).sort((a, b) => a - b);
          for (const w of sortedPlayedWeeks) {
            const weekMatches = repairedData.schedule.filter(m => m.week === w);
            if (weekMatches.some(m => m.isPlayed) && weekMatches.some(m => !m.isPlayed)) {
              simulateWeek(
                w,
                repairedData.schedule,
                repairedData.teams,
                repairedData.standings,
                undefined,
                undefined,
                repairedData.rivalries
              );
              didRepairStats = true;
            }
          }
          if (sortedPlayedWeeks.length > 0 && (repairedData.week === 0 || repairedData.phase === 'DRAFT')) {
            const latestPlayed = sortedPlayedWeeks[sortedPlayedWeeks.length - 1];
            repairedData = advancePlayoffOrSeasonState({
              ...repairedData,
              week: Math.max(1, repairedData.week, latestPlayed),
              phase: latestPlayed >= 22 ? 'CHAMPIONSHIP' : latestPlayed >= 19 ? 'PLAYOFFS' : 'REGULAR_SEASON'
            });
            didRepairStats = true;
          }

          // Self-heal corrupted repetitive regular-season schedules from older versions
          const regMatches = repairedData.schedule.filter(m => m.week >= 1 && m.week <= 18);
          const oppCountsByTeam: Record<string, Record<string, number>> = {};
          const prevOppByTeam: Record<string, string> = {};
          let hasConsecutiveRepeat = false;
          let hasOverRepeatedOpponent = false;
          for (let w = 1; w <= 18; w++) {
            const wk = regMatches.filter(m => m.week === w);
            for (const m of wk) {
              if (!oppCountsByTeam[m.homeTeamId]) oppCountsByTeam[m.homeTeamId] = {};
              if (!oppCountsByTeam[m.awayTeamId]) oppCountsByTeam[m.awayTeamId] = {};
              oppCountsByTeam[m.homeTeamId][m.awayTeamId] = (oppCountsByTeam[m.homeTeamId][m.awayTeamId] || 0) + 1;
              oppCountsByTeam[m.awayTeamId][m.homeTeamId] = (oppCountsByTeam[m.awayTeamId][m.homeTeamId] || 0) + 1;
              if (oppCountsByTeam[m.homeTeamId][m.awayTeamId] > 2 || oppCountsByTeam[m.awayTeamId][m.homeTeamId] > 2) {
                hasOverRepeatedOpponent = true;
              }
              if (prevOppByTeam[m.homeTeamId] === m.awayTeamId || prevOppByTeam[m.awayTeamId] === m.homeTeamId) {
                hasConsecutiveRepeat = true;
              }
            }
            for (const m of wk) {
              prevOppByTeam[m.homeTeamId] = m.awayTeamId;
              prevOppByTeam[m.awayTeamId] = m.homeTeamId;
            }
          }

          if (hasConsecutiveRepeat || hasOverRepeatedOpponent) {
            const freshSchedule = generateSeasonSchedule(repairedData.teams);
            const playedByWeek = new Map<number, typeof repairedData.schedule>();
            for (const m of repairedData.schedule) {
              if (m.isPlayed) {
                const list = playedByWeek.get(m.week) || [];
                list.push(m);
                playedByWeek.set(m.week, list);
              }
            }
            const playoffMatches = repairedData.schedule.filter(m => m.week > 18);
            const rebuiltReg: typeof repairedData.schedule = [];
            for (let w = 1; w <= 18; w++) {
              const existingPlayed = playedByWeek.get(w) || [];
              if (existingPlayed.length >= Math.floor(repairedData.teams.length / 2)) {
                rebuiltReg.push(...existingPlayed);
              } else {
                const playedTeams = new Set<string>();
                existingPlayed.forEach(m => {
                  playedTeams.add(m.homeTeamId);
                  playedTeams.add(m.awayTeamId);
                });
                rebuiltReg.push(...existingPlayed);
                for (const fm of freshSchedule.filter(m => m.week === w)) {
                  if (!playedTeams.has(fm.homeTeamId) && !playedTeams.has(fm.awayTeamId)) {
                    rebuiltReg.push(fm);
                  }
                }
              }
            }
            repairedData = {
              ...repairedData,
              schedule: [...rebuiltReg, ...playoffMatches]
            };
            didRepairStats = true;
          }

          if (didRepairStats || didNormalizeCrazers) {
            localStorage.setItem(`${SAVE_PREFIX}${slotId}`, JSON.stringify(repairedData));
          }
          return repairedData;
        }
      }
    }
  } catch (err) {
    console.error(`Failed to load save slot ${slotId}`, err);
  }
  return null;
}

export function saveCareer(data: CareerSaveData): void {
  try {
    data.lastPlayedAt = new Date().toISOString();
    data.version = 3;
    if (Array.isArray(data.teams)) {
      data.teams = data.teams.map(t => ({ ...t, salaryCap: normalizeSalaryCap(t.salaryCap) }));
    }
    if (isSlotMagicVerified(data, data.slotId)) {
      data.magicCodeUnlocked = true;
      data.unlimitedCrazers = true;
      data.crazers = UNLIMITED_CRAZERS_AMOUNT;
      localStorage.setItem(`${SLOT_CRAZERS_PREFIX}${data.slotId}`, String(UNLIMITED_CRAZERS_AMOUNT));
    } else {
      data.magicCodeUnlocked = false;
      data.unlimitedCrazers = false;
      delete data.magicCodeToken;
      if (typeof data.crazers !== 'number' || data.crazers >= UNLIMITED_CRAZERS_AMOUNT) {
        data.crazers = getCrazers(data.slotId);
      } else {
        localStorage.setItem(`${SLOT_CRAZERS_PREFIX}${data.slotId}`, String(Math.max(0, Math.floor(data.crazers))));
      }
    }
    localStorage.setItem(`${SAVE_PREFIX}${data.slotId}`, JSON.stringify(data));
  } catch (err) {
    console.error(`Failed to save slot ${data.slotId}`, err);
  }
}

export function deleteCareer(slotId: number): void {
  try {
    localStorage.removeItem(`${SAVE_PREFIX}${slotId}`);
    localStorage.removeItem(`${LEGACY_PREFIX}${slotId}`);
    localStorage.removeItem(`${SLOT_CRAZERS_PREFIX}${slotId}`);
    localStorage.removeItem(`${SLOT_UNLIMITED_PREFIX}${slotId}`);
    localStorage.removeItem(`${MAGIC_CODE_SLOT_PREFIX}${slotId}`);
    if (getActiveSlotId() === slotId) {
      setActiveSlotId(null);
    }
  } catch (err) {
    console.error(`Failed to delete slot ${slotId}`, err);
  }
}

export function listSaveSlots(): {
  slotId: number;
  empty: boolean;
  teamId?: string;
  teamAbbr?: string;
  teamName?: string;
  teamCity?: string;
  colors?: TeamColors;
  logoIcon?: string;
  season?: number;
  week?: number;
  phase?: CareerSaveData['phase'];
  coachName?: string;
  record?: string;
  crazers?: number;
  championships?: number;
  difficulty?: GameDifficulty;
  lastPlayedAt?: string;
}[] {
  const slots = [1, 2, 3];
  return slots.map(slotId => {
    const data = loadCareer(slotId);
    if (!data) {
      return { slotId, empty: true };
    }
    const userTeam = data.teams.find(t => t.id === data.userTeamId);
    const standing = data.standings ? data.standings[data.userTeamId] : null;
    const wins = standing?.wins || 0;
    const losses = standing?.losses || 0;
    const ties = standing?.ties || 0;
    const championships = (data.history || []).filter(h => h.championTeamId === data.userTeamId).length;

    return {
      slotId,
      empty: false,
      teamId: userTeam?.id,
      teamAbbr: userTeam?.abbreviation || 'TM',
      teamName: userTeam ? userTeam.name : 'Team',
      teamCity: userTeam ? userTeam.city : 'City',
      colors: userTeam?.colors,
      logoIcon: userTeam?.logoIcon || 'shield',
      season: data.season,
      week: data.week,
      phase: data.phase,
      coachName: data.coachName,
      record: `${wins}-${losses}${ties > 0 ? `-${ties}` : ''}`,
      crazers: typeof data.crazers === 'number' ? data.crazers : getCrazers(slotId),
      championships,
      difficulty: data.settings?.difficulty || 'Pro',
      lastPlayedAt: data.lastPlayedAt,
    };
  });
}

export function createNewCareer(
  slotId: number,
  userTeamId: string,
  coachName: string,
  difficulty: GameDifficulty = 'Pro'
): CareerSaveData {
  // Deep clone initial teams so every save slot is completely independent
  const teams = JSON.parse(JSON.stringify(INITIAL_TEAMS)) as CareerSaveData['teams'];
  const userTeam = teams.find(t => t.id === userTeamId);
  if (userTeam && coachName.trim()) {
    const hc = userTeam.coaches.find(c => c.role === 'HEAD_COACH');
    if (hc) hc.name = coachName.trim();
  }
  const schedule = generateSeasonSchedule(teams);
  const standings = initializeStandings(teams);
  const rivalries = initializeRivalries(teams);

  // Every new franchise strictly starts with default Crazers (never unlimited without code)
  localStorage.removeItem(`${SLOT_UNLIMITED_PREFIX}${slotId}`);
  localStorage.removeItem(`${MAGIC_CODE_SLOT_PREFIX}${slotId}`);
  localStorage.setItem(`${SLOT_CRAZERS_PREFIX}${slotId}`, String(DEFAULT_CRAZERS));
  setActiveSlotId(slotId);

  const normalizedTeams = teams.map(t => ({
    ...t,
    salaryCap: FIXED_LEAGUE_SALARY_CAP
  }));

  const careerData: CareerSaveData = {
    version: 3,
    slotId,
    userTeamId,
    coachName,
    crazers: DEFAULT_CRAZERS,
    unlimitedCrazers: false,
    magicCodeUnlocked: false,
    practiceState: {
      week: 0,
      repsUsed: 0,
      playerXp: {}
    },
    season: 2026,
    week: 0,
    phase: 'DRAFT',
    teams: normalizedTeams,
    schedule,
    standings,
    history: [],
    awards: [],
    hallOfFame: [...INITIAL_HALL_OF_FAME],
    rivalries,
    needsFirstGameGuide: true,
    settings: {
      ...getSettings(),
      difficulty,
    },
    createdAt: new Date().toISOString(),
    lastPlayedAt: new Date().toISOString(),
  };

  saveCareer(careerData);
  return careerData;
}

const CF_SEAL_KEY = [0x43, 0x72, 0x61, 0x7a, 0x79, 0x46, 0x6f, 0x6f, 0x74, 0x62, 0x61, 0x6c, 0x6c, 0x5f, 0x56, 0x32, 0x5f, 0x53, 0x65, 0x61, 0x6c];
const CF3_ROOT_SECRET = 'CrazyFootball_V3_Dynasty_Shield_89f4c2a1e7b039d5';

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x4000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function deriveV3KeystreamByte(state: Uint32Array, idx: number): number {
  const p = idx & 7;
  const q = (idx + 3) & 7;
  state[p] = (Math.imul(state[p] ^ state[q] ^ ((idx * 0x9e3779b1) >>> 0), 0x85ebca6b) + 0xc2b2ae35) >>> 0;
  state[q] = (((state[q] << 13) | (state[q] >>> 19)) ^ state[p]) >>> 0;
  return ((state[p] >>> 24) ^ (state[q] >>> 8) ^ (idx * 73)) & 0xff;
}

function initV3CipherState(saltBytes: Uint8Array): Uint32Array {
  const state = new Uint32Array(8);
  state[0] = 0x243f6a88;
  state[1] = 0x85a308d3;
  state[2] = 0x13198a2e;
  state[3] = 0x03707344;
  state[4] = 0xa4093822;
  state[5] = 0x299f31d0;
  state[6] = 0x082efa98;
  state[7] = 0xec4e6c89;
  for (let i = 0; i < CF3_ROOT_SECRET.length; i++) {
    const k = i & 7;
    state[k] = (Math.imul(state[k] ^ CF3_ROOT_SECRET.charCodeAt(i), 0x01000193) + (i * 0x9e3779b9)) >>> 0;
  }
  for (let i = 0; i < saltBytes.length; i++) {
    const k = i & 7;
    state[k] = (Math.imul(state[k] ^ saltBytes[i] ^ state[(k + 5) & 7], 0x45d9f3b) + (i * 0x517cc1b7)) >>> 0;
  }
  // 16 warmup rounds to diffuse salt cleanly across all state words
  for (let r = 0; r < 16; r++) {
    deriveV3KeystreamByte(state, r);
  }
  return state;
}

function computeV3Mac(saltB64: string, payloadB64: string): string {
  const input = `CF3_SEAL|${CF3_ROOT_SECRET}|${saltB64}|${payloadB64}|END`;
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  let c = 0x85ebca6b;
  let d = 0xc2b2ae35;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    a = Math.imul(a ^ ch, 0x01000193) >>> 0;
    b = Math.imul(b ^ ((ch + a) >>> 0), 0x45d9f3b) >>> 0;
    c = ((c << 11) | (c >>> 21)) ^ b;
    c = Math.imul(c >>> 0, 0x27d4eb2f) >>> 0;
    d = (d ^ Math.imul(a + c + i, 0x165667b1)) >>> 0;
  }
  for (let r = 0; r < 6; r++) {
    a = Math.imul(a ^ d, 0x85ebca6b) >>> 0;
    b = Math.imul(b ^ a, 0xc2b2ae35) >>> 0;
    c = Math.imul(c ^ b, 0x27d4eb2f) >>> 0;
    d = Math.imul(d ^ c, 0x165667b1) >>> 0;
  }
  return (
    a.toString(16).padStart(8, '0') +
    b.toString(16).padStart(8, '0') +
    c.toString(16).padStart(8, '0') +
    d.toString(16).padStart(8, '0')
  );
}

function constantTimeEq(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function encodeProtectedPayloadV3(plainJson: string): { salt: string; payload: string; sig: string } {
  const saltBytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(saltBytes);
  } else {
    for (let i = 0; i < saltBytes.length; i++) {
      saltBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const utf8Bytes = new TextEncoder().encode(plainJson);
  const cipher = new Uint8Array(utf8Bytes.length);
  const state = initV3CipherState(saltBytes);
  for (let i = 0; i < utf8Bytes.length; i++) {
    cipher[i] = utf8Bytes[i] ^ deriveV3KeystreamByte(state, i);
  }
  const salt = toBase64(saltBytes);
  const payload = toBase64(cipher);
  const sig = computeV3Mac(salt, payload);
  return { salt, payload, sig };
}

function decodeProtectedPayloadV3(saltB64: string, payloadB64: string, sig: string): string | null {
  if (!saltB64 || !payloadB64 || !sig) return null;
  const expected = computeV3Mac(saltB64, payloadB64);
  if (!constantTimeEq(sig, expected)) return null;
  const saltBytes = fromBase64(saltB64);
  const cipher = fromBase64(payloadB64);
  const state = initV3CipherState(saltBytes);
  const plain = new Uint8Array(cipher.length);
  for (let i = 0; i < cipher.length; i++) {
    plain[i] = cipher[i] ^ deriveV3KeystreamByte(state, i);
  }
  return new TextDecoder().decode(plain);
}

function computeSaveSignatureV2(encodedPayload: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  const full = `CF_V2|${encodedPayload}|SEAL_9472`;
  for (let i = 0; i < full.length; i++) {
    const ch = full.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ ((ch + i) & 0xff), 0x85ebca6b) >>> 0;
    h2 = ((h2 << 13) | (h2 >>> 19)) >>> 0;
  }
  let h3 = (h1 ^ h2) >>> 0;
  h3 = Math.imul(h3 ^ (h3 >>> 16), 0xc2b2ae35) >>> 0;
  return (
    h1.toString(16).padStart(8, '0') +
    h2.toString(16).padStart(8, '0') +
    h3.toString(16).padStart(8, '0')
  );
}

function decodeProtectedPayloadV2(payload: string, sig: string): string | null {
  if (!payload || !sig || !constantTimeEq(sig, computeSaveSignatureV2(payload))) {
    return null;
  }
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    const k = CF_SEAL_KEY[i % CF_SEAL_KEY.length] ^ ((i * 31 + 17) & 0xff);
    bytes[i] = binary.charCodeAt(i) ^ k;
  }
  return new TextDecoder().decode(bytes);
}

function sanitizeImportedCareer(parsed: CareerSaveData, slotId: number): CareerSaveData | null {
  if (!Array.isArray(parsed.teams) || parsed.teams.length === 0 || !Array.isArray(parsed.schedule) || !parsed.userTeamId) {
    return null;
  }
  const clamp = (v: unknown, min: number, max: number, fb: number) => {
    const n = typeof v === 'number' && Number.isFinite(v) ? v : fb;
    return Math.max(min, Math.min(max, n));
  };

  const sanitizedTeams = parsed.teams.map(t => ({
    ...t,
    salaryCap: normalizeSalaryCap(t.salaryCap),
    fanApproval: Math.round(clamp(t.fanApproval, 0, 100, 65)),
    chemistry: Math.round(clamp(t.chemistry, 0, 100, 75)),
    budget: Math.round(clamp(t.budget, 0, 5000, 50)),
    facilities: {
      stadium: Math.round(clamp(t.facilities?.stadium, 1, 5, 2)),
      training: Math.round(clamp(t.facilities?.training, 1, 5, 2)),
      medical: Math.round(clamp(t.facilities?.medical, 1, 5, 2)),
      scouting: Math.round(clamp(t.facilities?.scouting, 1, 5, 2)),
      headquarters: Math.round(clamp(t.facilities?.headquarters, 1, 5, 2)),
    },
    roster: (t.roster || []).map(p => ({
      ...p,
      overall: Math.round(clamp(p.overall, 40, 99, 72)),
      potential: Math.round(clamp(p.potential, 45, 99, 78)),
      morale: Math.round(clamp(p.morale, 0, 100, 80)),
      contractSalary: Number(clamp(p.contractSalary, 0.5, 80, 3).toFixed(1)),
      attributes: Object.fromEntries(
        Object.entries(p.attributes || {}).map(([k, val]) => [
          k,
          typeof val === 'number' ? Math.round(clamp(val, 1, 99, 70)) : val
        ])
      ) as CareerSaveData['teams'][number]['roster'][number]['attributes']
    }))
  }));

  const cleaned: CareerSaveData = {
    ...parsed,
    slotId,
    teams: sanitizedTeams,
    hallOfFame: parsed.hallOfFame && parsed.hallOfFame.length > 0 ? parsed.hallOfFame : [...INITIAL_HALL_OF_FAME],
    rivalries: parsed.rivalries && Object.keys(parsed.rivalries).length > 0 ? parsed.rivalries : initializeRivalries(sanitizedTeams)
  };

  const sourceSlot = parsed.slotId || slotId;
  const sourceTokenValid =
    parsed.magicCodeUnlocked === true &&
    typeof parsed.magicCodeToken === 'string' &&
    parsed.magicCodeToken === computeMagicUnlockToken(sourceSlot, parsed.createdAt || '');

  if (sourceTokenValid) {
    const reboundToken = computeMagicUnlockToken(slotId, parsed.createdAt || '');
    cleaned.magicCodeUnlocked = true;
    cleaned.magicCodeToken = reboundToken;
    cleaned.unlimitedCrazers = true;
    cleaned.crazers = UNLIMITED_CRAZERS_AMOUNT;
    localStorage.setItem(`${MAGIC_CODE_SLOT_PREFIX}${slotId}`, reboundToken);
    localStorage.setItem(`${SLOT_UNLIMITED_PREFIX}${slotId}`, '1');
  } else {
    cleaned.magicCodeUnlocked = false;
    delete cleaned.magicCodeToken;
    cleaned.unlimitedCrazers = false;
    cleaned.crazers = Math.round(clamp(cleaned.crazers, 0, 1000000, DEFAULT_CRAZERS));
    localStorage.removeItem(`${MAGIC_CODE_SLOT_PREFIX}${slotId}`);
    localStorage.removeItem(`${SLOT_UNLIMITED_PREFIX}${slotId}`);
  }
  return cleaned;
}

export function exportCareerToJson(slotId: number): string {
  const data = loadCareer(slotId);
  if (!data) return '';
  const { salt, payload, sig } = encodeProtectedPayloadV3(JSON.stringify(data));
  return JSON.stringify(
    {
      _format: 'CF_PROTECTED_SAVE_V3',
      v: 3,
      salt,
      payload,
      sig
    },
    null,
    2
  );
}

export function exportCareerBackupCode(slotId: number): string {
  const data = loadCareer(slotId);
  if (!data) return '';
  const { salt, payload, sig } = encodeProtectedPayloadV3(JSON.stringify(data));
  return `CF3:${salt}.${payload}.${sig}`;
}

export function importCareerFromJson(slotId: number, rawInput: string): { ok: boolean; error?: string } {
  try {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return { ok: false, error: 'Backup data is empty.' };
    }

    let decodedJsonStr: string | null = null;

    if (trimmed.startsWith('CF3:')) {
      const parts = trimmed.slice(4).split('.');
      if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
        return { ok: false, error: 'Invalid CF3 backup code format.' };
      }
      decodedJsonStr = decodeProtectedPayloadV3(parts[0], parts[1], parts[2]);
      if (!decodedJsonStr) {
        return { ok: false, error: 'Tamper check failed: backup code was altered or corrupted.' };
      }
    } else if (trimmed.startsWith('CF2:')) {
      const body = trimmed.slice(4);
      const dotIdx = body.lastIndexOf('.');
      if (dotIdx <= 0) {
        return { ok: false, error: 'Invalid backup code format.' };
      }
      decodedJsonStr = decodeProtectedPayloadV2(body.slice(0, dotIdx), body.slice(dotIdx + 1));
      if (!decodedJsonStr) {
        return { ok: false, error: 'Tamper check failed: backup code was altered or corrupted.' };
      }
    } else {
      const envelope = JSON.parse(trimmed) as {
        _format?: string;
        salt?: string;
        payload?: string;
        sig?: string;
      };
      if (envelope?._format === 'CF_PROTECTED_SAVE_V3' && envelope.salt && envelope.payload && envelope.sig) {
        decodedJsonStr = decodeProtectedPayloadV3(envelope.salt, envelope.payload, envelope.sig);
      } else if (envelope?._format === 'CF_PROTECTED_SAVE_V2' && envelope.payload && envelope.sig) {
        decodedJsonStr = decodeProtectedPayloadV2(envelope.payload, envelope.sig);
      } else {
        return {
          ok: false,
          error: 'Unverified save blocked: only signed CrazyFootball backups are accepted.'
        };
      }
      if (!decodedJsonStr) {
        return {
          ok: false,
          error: 'Tamper check failed: backup file was modified outside the game.'
        };
      }
    }

    const parsed = JSON.parse(decodedJsonStr) as CareerSaveData;
    const sanitized = sanitizeImportedCareer(parsed, slotId);
    if (sanitized) {
      saveCareer(sanitized);
      return { ok: true };
    }
    return { ok: false, error: 'Backup is missing franchise roster or schedule.' };
  } catch (err) {
    console.error('Import save failed:', err);
    return { ok: false, error: 'Could not verify or decode backup file.' };
  }
}

export function formatPlayerName(player?: { firstName?: string; lastName?: string; name?: string } | null): string {
  if (!player) return 'Player';
  if (player.firstName && player.lastName) {
    const initial = player.firstName.trim().charAt(0).toUpperCase();
    const last = player.lastName.trim();
    return `${initial}. ${last}`;
  }
  if (player.name) {
    const parts = player.name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0].charAt(0)}. ${parts.slice(1).join(' ')}`;
    }
    return player.name;
  }
  return 'Player';
}

export function formatMoney(amount: number): string {
  const isNeg = amount < -0.001;
  const abs = Math.abs(amount).toFixed(1);
  return isNeg ? `-$${abs}M` : `$${abs}M`;
}

export interface SavedQuickMatch {
  homeTeam: Team;
  awayTeam: Team;
  userTeamId: string;
  isUserHome: boolean;
  weather: WeatherType;
  ballStyle: BallStyle;
  gameplan: GameplanType;
  quarterLength?: number;
  difficulty?: GameDifficulty;
  liveState: SavedMatchSnapshot;
  updatedAt: string;
}

export function saveQuickMatchProgress(data: SavedQuickMatch): void {
  try {
    localStorage.setItem(QUICK_MATCH_SAVE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('Could not save quick match progress:', err);
  }
}

export function loadQuickMatchProgress(): SavedQuickMatch | null {
  try {
    const raw = localStorage.getItem(QUICK_MATCH_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedQuickMatch;
    if (!parsed?.homeTeam || !parsed?.awayTeam || !parsed?.liveState) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearQuickMatchProgress(): void {
  try {
    localStorage.removeItem(QUICK_MATCH_SAVE_KEY);
  } catch {
    // ignore
  }
}


