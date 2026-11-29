import { CareerSaveData, GameSettings, GameDifficulty, TeamColors } from '../types';
import { INITIAL_TEAMS } from '../data/teams';
import { INITIAL_HALL_OF_FAME } from '../data/hallOfFame';
import { initializeRivalries } from '../data/rivalries';
import { generateSeasonSchedule, initializeStandings, advancePlayoffOrSeasonState } from '../franchise/schedule';
import { simulateWeek } from '../franchise/simulation';

const SAVE_PREFIX = 'crazyfootball_slot_';
const SETTINGS_KEY = 'crazyfootball_settings';
const CRAZERS_KEY = 'crazyfootball_crazers';
const SLOT_CRAZERS_PREFIX = 'crazyfootball_crazers_slot_';
const ACTIVE_SLOT_KEY = 'crazyfootball_active_slot';
const LEGACY_PREFIX = 'gridiron_legends_slot_';
const LEGACY_SETTINGS_KEY = 'gridiron_legends_settings';
const DEFAULT_CRAZERS = 400;

export const DEFAULT_SETTINGS: GameSettings = {
  difficulty: 'Pro',
  quarterLength: 2, // 2 minutes per quarter default
  soundVolume: 65,
  musicVolume: 30,
  crowdVolume: 40,
  weatherFrequency: 'Normal',
  crtFilter: false,
  showPassGuide: true,
  onScreenControls: true,
  gameSpeed: 1.0,
  cpuDefenseOdds: 100,
  cpuOffenseOdds: 100,
  leagueParityOdds: 100,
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

export function getCrazers(slotId?: number | null): number {
  try {
    if (slotId && [1, 2, 3].includes(slotId)) {
      const slotRaw = localStorage.getItem(`${SLOT_CRAZERS_PREFIX}${slotId}`);
      if (slotRaw !== null) {
        const parsed = Number(slotRaw);
        if (Number.isFinite(parsed) && parsed >= 0) return Math.floor(parsed);
      }
      const saveRaw = localStorage.getItem(`${SAVE_PREFIX}${slotId}`);
      if (saveRaw) {
        const parsedSave = JSON.parse(saveRaw) as CareerSaveData;
        if (typeof parsedSave.crazers === 'number' && parsedSave.crazers >= 0) {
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
      if (Number.isFinite(parsed) && parsed >= 0) {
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
  const safe = Math.max(0, Math.floor(amount));
  try {
    if (slotId && [1, 2, 3].includes(slotId)) {
      localStorage.setItem(`${SLOT_CRAZERS_PREFIX}${slotId}`, String(safe));
      const saveRaw = localStorage.getItem(`${SAVE_PREFIX}${slotId}`);
      if (saveRaw) {
        const parsed = JSON.parse(saveRaw) as CareerSaveData;
        parsed.crazers = safe;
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
  return saveCrazers(getCrazers(slotId) + delta, slotId);
}

export function spendCrazers(cost: number, slotId?: number | null): { success: boolean; balance: number } {
  const current = getCrazers(slotId);
  if (cost <= 0) return { success: true, balance: current };
  if (current < cost) return { success: false, balance: current };
  const next = saveCrazers(current - cost, slotId);
  return { success: true, balance: next };
}

export function getSettings(): GameSettings {
  try {
    let raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      raw = localStorage.getItem(LEGACY_SETTINGS_KEY);
    }
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
  } catch (err) {
    console.error('Failed to read settings from storage', err);
  }
  return { ...DEFAULT_SETTINGS };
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
        // Ensure realistic modern NFL salary cap ($275M-$310M) and eliminate starting cap deficits
        parsed.teams = parsed.teams.map(t => {
          const currentPayroll = (t.roster || []).reduce((sum, p) => sum + p.contractSalary, 0);
          const minCap = Math.max(300, Math.ceil(currentPayroll + 35));
          const normalizedCap = Math.max(t.salaryCap || 300, minCap);
          return { ...t, salaryCap: normalizedCap };
        });
        const userTeam = parsed.teams.find(t => t.id === parsed.userTeamId);
        if (userTeam && userTeam.roster) {
          if (!parsed.hallOfFame || parsed.hallOfFame.length === 0) {
            parsed.hallOfFame = [...INITIAL_HALL_OF_FAME];
          }
          if (!parsed.rivalries || Object.keys(parsed.rivalries).length === 0) {
            parsed.rivalries = initializeRivalries(parsed.teams);
          }
          if (typeof parsed.crazers !== 'number') {
            parsed.crazers = getCrazers(slotId);
          } else {
            localStorage.setItem(`${SLOT_CRAZERS_PREFIX}${slotId}`, String(Math.floor(parsed.crazers)));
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
          if (didRepairStats) {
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
    data.version = 2;
    if (typeof data.crazers !== 'number') {
      data.crazers = getCrazers(data.slotId);
    } else {
      localStorage.setItem(`${SLOT_CRAZERS_PREFIX}${data.slotId}`, String(Math.max(0, Math.floor(data.crazers))));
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

  localStorage.setItem(`${SLOT_CRAZERS_PREFIX}${slotId}`, String(DEFAULT_CRAZERS));
  setActiveSlotId(slotId);

  const careerData: CareerSaveData = {
    version: 2,
    slotId,
    userTeamId,
    coachName,
    crazers: DEFAULT_CRAZERS,
    practiceState: {
      week: 0,
      repsUsed: 0,
      playerXp: {}
    },
    season: 2026,
    week: 0,
    phase: 'DRAFT',
    teams,
    schedule,
    standings,
    history: [],
    awards: [],
    hallOfFame: [...INITIAL_HALL_OF_FAME],
    rivalries,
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

export function exportCareerToJson(slotId: number): string {
  const data = loadCareer(slotId);
  if (!data) return '';
  return JSON.stringify(data, null, 2);
}

export function importCareerFromJson(slotId: number, jsonStr: string): boolean {
  try {
    const parsed = JSON.parse(jsonStr) as CareerSaveData;
    if (parsed.teams && parsed.schedule && parsed.userTeamId) {
      parsed.slotId = slotId;
      if (!parsed.hallOfFame || parsed.hallOfFame.length === 0) {
        parsed.hallOfFame = [...INITIAL_HALL_OF_FAME];
      }
      if (!parsed.rivalries || Object.keys(parsed.rivalries).length === 0) {
        parsed.rivalries = initializeRivalries(parsed.teams);
      }
      if (typeof parsed.crazers !== 'number') {
        parsed.crazers = DEFAULT_CRAZERS;
      }
      saveCareer(parsed);
      return true;
    }
  } catch (err) {
    console.error('Import save failed:', err);
  }
  return false;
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

