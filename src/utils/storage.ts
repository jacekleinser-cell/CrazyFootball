import {
  CareerSaveData,
  ControlClusterOffset,
  ControlLayoutConfig,
  DefenseButtonId,
  GameSettings,
  GameDifficulty,
  OffenseButtonId,
  PlayerStats,
  SavedMatchSnapshot,
  Team,
  TeamColors,
  WeatherType,
  BallStyle,
  GameplanType
} from '../types';
import { INITIAL_TEAMS, createEmptyStats } from '../data/teams';
import { INITIAL_HALL_OF_FAME } from '../data/hallOfFame';
import { initializeRivalries } from '../data/rivalries';
import { generateSeasonSchedule, initializeStandings, advancePlayoffOrSeasonState } from '../franchise/schedule';
import { simulateWeek } from '../franchise/simulation';
import {
  recordActiveSlotInArchive,
  markSlotDeletedInArchive,
  idbSaveSlotMirror,
  idbRemoveSlotMirror
} from './deviceBackup';

export const SAVE_SLOTS = [1, 2, 3, 4, 5, 6] as const;

export function isValidSlotId(slotId: unknown): slotId is number {
  return typeof slotId === 'number' && Number.isInteger(slotId) && slotId >= 1 && slotId <= 6;
}

const SAVE_PREFIX = 'crazyfootball_slot_';
const SETTINGS_KEY = 'crazyfootball_settings';
const SLOT_SETTINGS_PREFIX = 'crazyfootball_settings_slot_';
const CRAZERS_KEY = 'crazyfootball_crazers';
const SLOT_CRAZERS_PREFIX = 'crazyfootball_crazers_slot_';
const SLOT_UNLIMITED_PREFIX = 'crazyfootball_unlimited_slot_';
const MAGIC_CODE_SLOT_PREFIX = 'crazyfootball_magic_v2_slot_';
const ACTIVE_SLOT_KEY = 'crazyfootball_active_slot';
const QUICK_MATCH_SAVE_KEY = 'crazyfootball_quick_match_v1';
const LEGACY_PREFIX = 'gridiron_legends_slot_';
const LEGACY_SETTINGS_KEY = 'gridiron_legends_settings';
const PLAYBOOK_PREFS_KEY = 'crazyfootball_playbook_prefs_v1';
const SLOT_PLAYBOOK_PREFS_PREFIX = 'crazyfootball_playbook_prefs_slot_';
const DEFAULT_CRAZERS = 100;
export const APP_VERSION = '2.0.0';
export const UNLIMITED_CRAZERS_AMOUNT = 999999999;
export const FIXED_LEAGUE_SALARY_CAP = 300;
export const MAX_EXPANDED_SALARY_CAP = 1000;

const COMPRESSED_PREFIX = 'CFZ1:';

// In-memory hot fallback cache so even restricted origins never lose active slot state
const memorySlotCache = new Map<number, string>();

// =====================================================================
// Pure TypeScript Synchronous LZW/LZ-UTF16 Codec (Zero Dependencies)
// Shrinks ~1.8 MB 32-team franchise JSON down to ~140 KB per slot so
// all 6 independent slots easily fit well inside localStorage (~5 MB).
// =====================================================================
function lzwCompress(uncompressed: string, bitsPerChar: number, getCharFromInt: (code: number) => string): string {
  if (!uncompressed) return '';
  const dictionary: Record<string, number> = Object.create(null);
  const dictionaryToCreate: Record<string, boolean> = Object.create(null);
  let c = '';
  let wc = '';
  let w = '';
  let enlargeIn = 2;
  let dictSize = 3;
  let numBits = 2;
  const data: string[] = [];
  let dataVal = 0;
  let dataPos = 0;

  const writeBits = (numBitsToWrite: number, value: number) => {
    let val = value;
    for (let i = 0; i < numBitsToWrite; i++) {
      dataVal = (dataVal << 1) | (val & 1);
      if (dataPos === bitsPerChar - 1) {
        dataPos = 0;
        data.push(getCharFromInt(dataVal));
        dataVal = 0;
      } else {
        dataPos++;
      }
      val >>= 1;
    }
  };

  const writeCharCode = (code: number) => {
    if (code < 256) {
      writeBits(numBits, 0);
      writeBits(8, code);
    } else {
      writeBits(numBits, 1);
      writeBits(16, code);
    }
    enlargeIn--;
    if (enlargeIn === 0) {
      enlargeIn = Math.pow(2, numBits);
      numBits++;
    }
  };

  for (let ii = 0; ii < uncompressed.length; ii++) {
    c = uncompressed.charAt(ii);
    if (dictionary[c] === undefined) {
      dictionary[c] = dictSize++;
      dictionaryToCreate[c] = true;
    }
    wc = w + c;
    if (dictionary[wc] !== undefined) {
      w = wc;
    } else {
      if (dictionaryToCreate[w]) {
        writeCharCode(w.charCodeAt(0));
        delete dictionaryToCreate[w];
      } else {
        writeBits(numBits, dictionary[w]);
      }
      enlargeIn--;
      if (enlargeIn === 0) {
        enlargeIn = Math.pow(2, numBits);
        numBits++;
      }
      dictionary[wc] = dictSize++;
      w = String(c);
    }
  }

  if (w !== '') {
    if (dictionaryToCreate[w]) {
      writeCharCode(w.charCodeAt(0));
      delete dictionaryToCreate[w];
    } else {
      writeBits(numBits, dictionary[w]);
    }
    enlargeIn--;
    if (enlargeIn === 0) {
      enlargeIn = Math.pow(2, numBits);
      numBits++;
    }
  }

  // End-of-stream marker (2)
  writeBits(numBits, 2);

  while (true) {
    dataVal = dataVal << 1;
    if (dataPos === bitsPerChar - 1) {
      data.push(getCharFromInt(dataVal));
      break;
    }
    dataPos++;
  }
  return data.join('');
}

function lzwDecompress(length: number, resetValue: number, getNextValue: (index: number) => number): string {
  const dictionary: string[] = [];
  let enlargeIn = 4;
  let dictSize = 4;
  let numBits = 3;
  let entry = '';
  const result: string[] = [];
  let w = '';
  let resb: number;

  const data = { val: getNextValue(0), position: resetValue, index: 1 };

  const readBits = (numBitsToRead: number) => {
    let bits = 0;
    let maxpower = Math.pow(2, numBitsToRead);
    let power = 1;
    while (power !== maxpower) {
      resb = data.val & data.position;
      data.position >>= 1;
      if (data.position === 0) {
        data.position = resetValue;
        data.val = data.index < length ? getNextValue(data.index++) : 0;
      }
      bits |= (resb > 0 ? 1 : 0) * power;
      power <<= 1;
    }
    return bits;
  };

  for (let i = 0; i < 3; i++) dictionary[i] = String(i);

  const next = readBits(2);
  let cStr = '';
  if (next === 0) {
    cStr = String.fromCharCode(readBits(8));
  } else if (next === 1) {
    cStr = String.fromCharCode(readBits(16));
  } else if (next === 2) {
    return '';
  }
  dictionary[3] = cStr;
  w = cStr;
  result.push(cStr);

  while (true) {
    if (data.index > length) return '';
    const code = readBits(numBits);
    let cc = code;
    if (cc === 0) {
      dictionary[dictSize++] = String.fromCharCode(readBits(8));
      cc = dictSize - 1;
      enlargeIn--;
    } else if (cc === 1) {
      dictionary[dictSize++] = String.fromCharCode(readBits(16));
      cc = dictSize - 1;
      enlargeIn--;
    } else if (cc === 2) {
      return result.join('');
    }

    if (enlargeIn === 0) {
      enlargeIn = Math.pow(2, numBits);
      numBits++;
    }

    if (dictionary[cc] !== undefined) {
      entry = dictionary[cc];
    } else if (cc === dictSize) {
      entry = w + w.charAt(0);
    } else {
      return '';
    }
    result.push(entry);
    dictionary[dictSize++] = w + entry.charAt(0);
    enlargeIn--;
    w = entry;
    if (enlargeIn === 0) {
      enlargeIn = Math.pow(2, numBits);
      numBits++;
    }
  }
}

export function compressToUTF16(input: string): string {
  if (!input) return '';
  return lzwCompress(input, 15, code => String.fromCharCode(code + 32)) + ' ';
}

export function decompressFromUTF16(compressed: string): string {
  if (!compressed) return '';
  return lzwDecompress(compressed.length, 16384, index => compressed.charCodeAt(index) - 32);
}

// Stat dehydration strips 0-value stat fields on write and restores full PlayerStats on load
function stripZeroStats(stats: PlayerStats | undefined): Partial<PlayerStats> {
  if (!stats) return {};
  const out: Partial<PlayerStats> = {};
  (Object.keys(stats) as (keyof PlayerStats)[]).forEach(k => {
    const val = stats[k];
    if (typeof val === 'number' && val !== 0) {
      out[k] = val;
    }
  });
  return out;
}

function dehydrateCareerForStorage(data: CareerSaveData, dropOldBoxScores = false): CareerSaveData {
  const currentWeek = data.week || 1;
  return {
    ...data,
    teams: (data.teams || []).map(t => ({
      ...t,
      roster: (t.roster || []).map(p => ({
        ...p,
        seasonStats: stripZeroStats(p.seasonStats) as PlayerStats,
        careerStats: stripZeroStats(p.careerStats) as PlayerStats
      }))
    })),
    schedule: (data.schedule || []).map(m => {
      if (
        dropOldBoxScores &&
        m.boxScore &&
        m.homeTeamId !== data.userTeamId &&
        m.awayTeamId !== data.userTeamId &&
        m.week < currentWeek - 1
      ) {
        const clone = { ...m };
        delete clone.boxScore;
        return clone;
      }
      return m;
    })
  };
}

function rehydrateCareer(parsed: CareerSaveData): CareerSaveData {
  if (!parsed || !Array.isArray(parsed.teams)) return parsed;
  return {
    ...parsed,
    teams: parsed.teams.map(t => ({
      ...t,
      roster: (t.roster || []).map(p => ({
        ...p,
        personality: (p.experience > 0 && p.personality === 'Ambitious Rookie')
          ? (p.experience >= 4 ? 'Veteran Leader' : 'Competitive')
          : (p.firstName?.toLowerCase() === 'josh' && p.lastName?.toLowerCase() === 'allen')
            ? 'Veteran Leader'
            : p.personality || 'Team Player',
        seasonStats: { ...createEmptyStats(), ...(p.seasonStats || {}) },
        careerStats: { ...createEmptyStats(), ...(p.careerStats || {}) }
      }))
    }))
  };
}

function serializeCareerCompressed(data: CareerSaveData, dropOldBoxScores = false): string {
  const dehydrated = dehydrateCareerForStorage(data, dropOldBoxScores);
  const json = JSON.stringify(dehydrated);
  return `${COMPRESSED_PREFIX}${compressToUTF16(json)}`;
}

function deserializeCareerRaw(raw: string): CareerSaveData | null {
  try {
    if (!raw) return null;
    if (raw.startsWith(COMPRESSED_PREFIX)) {
      const json = decompressFromUTF16(raw.slice(COMPRESSED_PREFIX.length));
      if (!json) return null;
      return rehydrateCareer(JSON.parse(json) as CareerSaveData);
    }
    return rehydrateCareer(JSON.parse(raw) as CareerSaveData);
  } catch {
    return null;
  }
}

function readRawCareerSlot(slotId: number): CareerSaveData | null {
  if (!isValidSlotId(slotId)) return null;
  try {
    const mem = memorySlotCache.get(slotId);
    let raw = localStorage.getItem(`${SAVE_PREFIX}${slotId}`);
    if (!raw) {
      raw = localStorage.getItem(`${LEGACY_PREFIX}${slotId}`);
      if (raw) {
        const legacyParsed = deserializeCareerRaw(raw);
        if (legacyParsed) {
          const compressed = serializeCareerCompressed(legacyParsed);
          try {
            localStorage.setItem(`${SAVE_PREFIX}${slotId}`, compressed);
            localStorage.removeItem(`${LEGACY_PREFIX}${slotId}`);
          } catch {
            // ignore
          }
          memorySlotCache.set(slotId, compressed);
          return legacyParsed;
        }
      }
    }
    if (raw) {
      memorySlotCache.set(slotId, raw);
      const parsed = deserializeCareerRaw(raw);
      // Auto-migrate legacy uncompressed saves in localStorage so existing bloated slots immediately shrink by ~8x!
      if (parsed && !raw.startsWith(COMPRESSED_PREFIX)) {
        try {
          const compressed = serializeCareerCompressed(parsed);
          localStorage.setItem(`${SAVE_PREFIX}${slotId}`, compressed);
          memorySlotCache.set(slotId, compressed);
        } catch {
          // ignore
        }
      }
      return parsed;
    }
    if (mem) {
      return deserializeCareerRaw(mem);
    }
  } catch (err) {
    console.error(`Failed reading slot ${slotId}`, err);
  }
  return null;
}

function writeRawCareerSlot(slotId: number, data: CareerSaveData): boolean {
  if (!isValidSlotId(slotId)) return false;
  const compressed = serializeCareerCompressed(data, false);
  memorySlotCache.set(slotId, compressed);
  void idbSaveSlotMirror(slotId, compressed);

  try {
    localStorage.setItem(`${SAVE_PREFIX}${slotId}`, compressed);
    return true;
  } catch (err) {
    console.warn(`Primary write hit storage limit on slot ${slotId}, compacting historical box scores & migrating older slots...`, err);
    // Compact any uncompressed legacy/other slots first
    for (const otherSlot of SAVE_SLOTS) {
      try {
        const existingRaw = localStorage.getItem(`${SAVE_PREFIX}${otherSlot}`);
        if (existingRaw && !existingRaw.startsWith(COMPRESSED_PREFIX)) {
          const otherObj = deserializeCareerRaw(existingRaw);
          if (otherObj) {
            localStorage.setItem(`${SAVE_PREFIX}${otherSlot}`, serializeCareerCompressed(otherObj, true));
          }
        }
      } catch {
        // continue
      }
    }
    // Retry with historical CPU boxScores trimmed
    try {
      const compact = serializeCareerCompressed(data, true);
      memorySlotCache.set(slotId, compact);
      localStorage.setItem(`${SAVE_PREFIX}${slotId}`, compact);
      return true;
    } catch (retryErr) {
      console.warn(`Slot ${slotId} kept in IndexedDB + CrazyFootball/slots.js fallback due to browser localStorage quota:`, retryErr);
      return false;
    }
  }
}

function normalizeSalaryCap(cap: unknown): number {
  const num = typeof cap === 'number' && Number.isFinite(cap) ? Math.round(cap) : FIXED_LEAGUE_SALARY_CAP;
  return Math.max(FIXED_LEAGUE_SALARY_CAP, Math.min(MAX_EXPANDED_SALARY_CAP, num));
}

export const OVERLAY_OFFENSE_BUTTONS: Record<OffenseButtonId, ControlClusterOffset> = {
  STICK: { xPct: 12, yPct: 75 },
  WR1: { xPct: 65, yPct: 24 },
  WR2: { xPct: 79, yPct: 24 },
  TE: { xPct: 92, yPct: 24 },
  PUMP: { xPct: 65, yPct: 45 },
  QBRUN: { xPct: 79, yPct: 45 },
  TRAJ: { xPct: 92, yPct: 45 },
  STIFF_ARM: { xPct: 64, yPct: 78 },
  JUKE_UP: { xPct: 78, yPct: 67 },
  JUKE_DN: { xPct: 78, yPct: 86 },
  HURDLE: { xPct: 92, yPct: 67 },
  SLIDE: { xPct: 92, yPct: 86 }
};

export const OVERLAY_DEFENSE_BUTTONS: Record<DefenseButtonId, ControlClusterOffset> = {
  STICK: { xPct: 12, yPct: 75 },
  SWITCH: { xPct: 76, yPct: 60 },
  PICK: { xPct: 91, yPct: 60 },
  SHED: { xPct: 76, yPct: 84 },
  HIT: { xPct: 91, yPct: 84 }
};

export const ERGONOMIC_OFFENSE_BUTTONS: Record<OffenseButtonId, ControlClusterOffset> = {
  STICK: { xPct: 13, yPct: 74 },
  PUMP: { xPct: 12, yPct: 30 },
  QBRUN: { xPct: 27, yPct: 30 },
  WR1: { xPct: 66, yPct: 24 },
  WR2: { xPct: 80, yPct: 24 },
  TE: { xPct: 93, yPct: 24 },
  TRAJ: { xPct: 64, yPct: 54 },
  JUKE_UP: { xPct: 79, yPct: 54 },
  HURDLE: { xPct: 93, yPct: 54 },
  STIFF_ARM: { xPct: 64, yPct: 82 },
  JUKE_DN: { xPct: 79, yPct: 82 },
  SLIDE: { xPct: 93, yPct: 82 }
};

export const ERGONOMIC_DEFENSE_BUTTONS: Record<DefenseButtonId, ControlClusterOffset> = {
  STICK: { xPct: 13, yPct: 74 },
  SWITCH: { xPct: 13, yPct: 32 },
  PICK: { xPct: 91, yPct: 48 },
  SHED: { xPct: 76, yPct: 82 },
  HIT: { xPct: 91, yPct: 82 }
};

export const DEFAULT_OFFENSE_BUTTONS: Record<OffenseButtonId, ControlClusterOffset> = {
  ...OVERLAY_OFFENSE_BUTTONS
};

export const DEFAULT_DEFENSE_BUTTONS: Record<DefenseButtonId, ControlClusterOffset> = {
  ...OVERLAY_DEFENSE_BUTTONS
};

export function deconflictButtonMap<T extends string>(
  raw: Partial<Record<T, ControlClusterOffset>> | undefined,
  defaults: Record<T, ControlClusterOffset>
): Record<T, ControlClusterOffset> {
  const keys = Object.keys(defaults) as T[];
  const out = {} as Record<T, ControlClusterOffset>;
  const placed: ControlClusterOffset[] = [];

  for (const k of keys) {
    const src = raw?.[k] ?? defaults[k];
    let x = Math.max(8, Math.min(93, Number.isFinite(src?.xPct) ? src.xPct : defaults[k].xPct));
    let y = Math.max(14, Math.min(88, Number.isFinite(src?.yPct) ? src.yPct : defaults[k].yPct));

    const collides = (cx: number, cy: number) =>
      placed.some(p => Math.abs(p.xPct - cx) < 11.5 && Math.abs(p.yPct - cy) < 15.5);

    if (collides(x, y)) {
      const def = defaults[k];
      if (!collides(def.xPct, def.yPct)) {
        x = def.xPct;
        y = def.yPct;
      } else {
        outer: for (let ring = 1; ring <= 6; ring++) {
          const stepY = ring * 16;
          const stepX = ring * 12;
          const candidates = [
            { cx: x, cy: y - stepY },
            { cx: x, cy: y + stepY },
            { cx: x - stepX, cy: y },
            { cx: x + stepX, cy: y },
            { cx: x - stepX, cy: y - stepY },
            { cx: x + stepX, cy: y + stepY }
          ];
          for (const c of candidates) {
            const clampedX = Math.max(8, Math.min(93, c.cx));
            const clampedY = Math.max(14, Math.min(88, c.cy));
            if (!collides(clampedX, clampedY)) {
              x = clampedX;
              y = clampedY;
              break outer;
            }
          }
        }
      }
    }

    const finalPos = { xPct: Math.round(x), yPct: Math.round(y) };
    out[k] = finalPos;
    placed.push(finalPos);
  }

  return out;
}

export const DEFAULT_CONTROL_LAYOUT: ControlLayoutConfig = {
  mode: 'OVERLAY_CORNERS',
  buttonScale: 1.0,
  buttonOpacity: 0.96,
  leftHanded: false,
  showThumbstick: true,
  floatingThumbstick: true,
  leftCluster: { xPct: 12, yPct: 80 },
  rightCluster: { xPct: 88, yPct: 80 },
  offenseButtons: { ...DEFAULT_OFFENSE_BUTTONS },
  defenseButtons: { ...DEFAULT_DEFENSE_BUTTONS },
};

function createFreshDefaultSettings(): GameSettings {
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

export function normalizeGameSettings(parsed?: Partial<GameSettings> | null): GameSettings {
  if (!parsed) return createFreshDefaultSettings();
  const rawMode = parsed.controlLayout?.mode;
  const normalizedMode = !rawMode || rawMode === 'DOCK_OUTSIDE' ? 'OVERLAY_CORNERS' : rawMode;
  const offDefaults = normalizedMode === 'ERGONOMIC_SPLIT' ? ERGONOMIC_OFFENSE_BUTTONS : DEFAULT_OFFENSE_BUTTONS;
  const defDefaults = normalizedMode === 'ERGONOMIC_SPLIT' ? ERGONOMIC_DEFENSE_BUTTONS : DEFAULT_DEFENSE_BUTTONS;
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
      offenseButtons: deconflictButtonMap(parsed.controlLayout?.offenseButtons, offDefaults),
      defenseButtons: deconflictButtonMap(parsed.controlLayout?.defenseButtons, defDefaults)
    }
  };
}

export const DEFAULT_SETTINGS: GameSettings = {
  difficulty: 'Pro',
  quarterLength: 3,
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

export function formatTeamRecord(wins: number, losses: number, ties?: number): string {
  const t = typeof ties === 'number' && Number.isFinite(ties) ? ties : 0;
  return t > 0 ? `${wins}-${losses}-${t}` : `${wins}-${losses}`;
}

export function getActiveSlotId(): number | null {
  try {
    const raw = localStorage.getItem(ACTIVE_SLOT_KEY);
    if (raw) {
      const parsed = Number(raw);
      if (isValidSlotId(parsed)) return parsed;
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
    } else if (isValidSlotId(slotId)) {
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
  if (!parsed || !isValidSlotId(slotId)) return false;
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
    if (isValidSlotId(slotId)) {
      const parsed = readRawCareerSlot(slotId);
      return isSlotMagicVerified(parsed, slotId);
    }
  } catch {
    return false;
  }
  return false;
}

export function formatCrazers(amount: number, slotId?: number | null): string {
  const resolvedSlot = isValidSlotId(slotId) ? slotId : getActiveSlotId();
  if (isValidSlotId(resolvedSlot) && isUnlimitedCrazers(resolvedSlot)) {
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
    if (isValidSlotId(slotId)) {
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
      const parsedSave = readRawCareerSlot(slotId);
      if (parsedSave) {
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
    if (isValidSlotId(slotId)) {
      localStorage.setItem(`${SLOT_CRAZERS_PREFIX}${slotId}`, String(safe));
      const parsed = readRawCareerSlot(slotId);
      if (parsed) {
        parsed.crazers = safe;
        parsed.unlimitedCrazers = false;
        parsed.magicCodeUnlocked = false;
        delete parsed.magicCodeToken;
        writeRawCareerSlot(slotId, parsed);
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

  const resolvedSlot = isValidSlotId(targetSlotId) ? targetSlotId : getActiveSlotId();
  if (!isValidSlotId(resolvedSlot)) {
    return {
      ok: false,
      message: 'Pick Save Slot 1–6 first to apply a code to that slot.'
    };
  }

  try {
    const parsed = readRawCareerSlot(resolvedSlot);
    if (!parsed) {
      return {
        ok: false,
        message: `Slot #${resolvedSlot} is empty. Start a New Career in Slot #${resolvedSlot} first, then tap CODE.`
      };
    }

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
    saveCareer(parsed);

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

// =====================================================================
// Strictly Isolated Per-Slot Settings & Playbook Preferences
// =====================================================================
export function getSettings(slotId?: number | null): GameSettings {
  try {
    if (isValidSlotId(slotId)) {
      const slotRaw = localStorage.getItem(`${SLOT_SETTINGS_PREFIX}${slotId}`);
      if (slotRaw) {
        return normalizeGameSettings(JSON.parse(slotRaw) as Partial<GameSettings>);
      }
      const slotCareer = readRawCareerSlot(slotId);
      if (slotCareer?.settings) {
        const normalized = normalizeGameSettings(slotCareer.settings);
        localStorage.setItem(`${SLOT_SETTINGS_PREFIX}${slotId}`, JSON.stringify(normalized));
        return normalized;
      }
      return createFreshDefaultSettings();
    }

    let raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      raw = localStorage.getItem(LEGACY_SETTINGS_KEY);
    }
    if (raw) {
      return normalizeGameSettings(JSON.parse(raw) as Partial<GameSettings>);
    }
  } catch (err) {
    console.error('Failed to read settings from storage', err);
  }
  return createFreshDefaultSettings();
}

export function saveSettings(settings: GameSettings, slotId?: number | null): void {
  const normalized = normalizeGameSettings(settings);
  try {
    if (isValidSlotId(slotId)) {
      localStorage.setItem(`${SLOT_SETTINGS_PREFIX}${slotId}`, JSON.stringify(normalized));
      const existingCareer = readRawCareerSlot(slotId);
      if (existingCareer) {
        existingCareer.settings = normalized;
        writeRawCareerSlot(slotId, existingCareer);
        const token = buildCareerBackupToken(existingCareer);
        recordActiveSlotInArchive(existingCareer, token, APP_VERSION, normalized, getPlaybookPrefs(slotId));
      }
    } else {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(normalized));
    }
  } catch (err) {
    console.error('Failed to save settings to storage', err);
  }
}

export function loadCareer(slotId: number): CareerSaveData | null {
  if (!isValidSlotId(slotId)) return null;
  try {
    const parsed = readRawCareerSlot(slotId);
    if (parsed && parsed.teams && parsed.schedule && parsed.userTeamId) {
      parsed.slotId = slotId;
      // Ensure strictly isolated slot settings (migrate from save if missing in slot settings store)
      const existingSlotSettingsRaw = localStorage.getItem(`${SLOT_SETTINGS_PREFIX}${slotId}`);
      if (existingSlotSettingsRaw) {
        parsed.settings = normalizeGameSettings(JSON.parse(existingSlotSettingsRaw) as Partial<GameSettings>);
      } else {
        parsed.settings = normalizeGameSettings(parsed.settings);
        try {
          localStorage.setItem(`${SLOT_SETTINGS_PREFIX}${slotId}`, JSON.stringify(parsed.settings));
        } catch {
          // ignore
        }
      }

      // Migrate legacy conference names
      parsed.teams = parsed.teams.map(t => {
        const conf = t.conference as string;
        if (conf === 'LEGENDS') return { ...t, conference: 'AFC' as const };
        if (conf === 'CHAMPIONS') return { ...t, conference: 'NFC' as const };
        return t;
      });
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

        // Only run old-schedule self-heal for saves that weren't created with real 2026 schedule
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
          const freshSchedule = generateSeasonSchedule(repairedData.teams, repairedData.season);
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
          writeRawCareerSlot(slotId, repairedData);
        }
        return repairedData;
      }
    }
  } catch (err) {
    console.error(`Failed to load save slot ${slotId}`, err);
  }
  return null;
}

export function saveCareer(data: CareerSaveData): void {
  if (!isValidSlotId(data?.slotId)) return;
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

    const slotSettings = normalizeGameSettings(data.settings || getSettings(data.slotId));
    data.settings = slotSettings;
    try {
      localStorage.setItem(`${SLOT_SETTINGS_PREFIX}${data.slotId}`, JSON.stringify(slotSettings));
    } catch {
      // ignore
    }

    writeRawCareerSlot(data.slotId, data);

    const token = buildCareerBackupToken(data);
    recordActiveSlotInArchive(data, token, APP_VERSION, slotSettings, getPlaybookPrefs(data.slotId));
  } catch (err) {
    console.error(`Failed to save slot ${data.slotId}`, err);
  }
}

export function deleteCareer(slotId: number): void {
  if (!isValidSlotId(slotId)) return;
  try {
    // Archive snapshot before removing in-game so CrazyFootball/slots.js ALWAYS keeps the backup!
    const existing = readRawCareerSlot(slotId);
    const existingSettings = existing ? getSettings(slotId) : undefined;
    const existingPlaybook = existing ? getPlaybookPrefs(slotId) : undefined;
    const existingToken = existing ? buildCareerBackupToken(existing) : undefined;
    markSlotDeletedInArchive(slotId, APP_VERSION, existing, existingToken, existingSettings, existingPlaybook);

    memorySlotCache.delete(slotId);
    void idbRemoveSlotMirror(slotId);

    localStorage.removeItem(`${SAVE_PREFIX}${slotId}`);
    localStorage.removeItem(`${LEGACY_PREFIX}${slotId}`);
    localStorage.removeItem(`${SLOT_CRAZERS_PREFIX}${slotId}`);
    localStorage.removeItem(`${SLOT_UNLIMITED_PREFIX}${slotId}`);
    localStorage.removeItem(`${MAGIC_CODE_SLOT_PREFIX}${slotId}`);
    localStorage.removeItem(`${SLOT_SETTINGS_PREFIX}${slotId}`);
    localStorage.removeItem(`${SLOT_PLAYBOOK_PREFS_PREFIX}${slotId}`);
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
  return SAVE_SLOTS.map(slotId => {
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
  difficulty: GameDifficulty = 'Pro',
  quarterLength: number = 5
): CareerSaveData {
  const teams = JSON.parse(JSON.stringify(INITIAL_TEAMS)) as CareerSaveData['teams'];
  const userTeam = teams.find(t => t.id === userTeamId);
  if (userTeam && coachName.trim()) {
    const hc = userTeam.coaches.find(c => c.role === 'HEAD_COACH');
    if (hc) hc.name = coachName.trim();
  }
  const schedule = generateSeasonSchedule(teams, 2026);
  const standings = initializeStandings(teams);
  const rivalries = initializeRivalries(teams);

  // Completely isolate every new slot: fresh Crazers, fresh DEFAULT_SETTINGS, fresh playbook prefs
  localStorage.removeItem(`${SLOT_UNLIMITED_PREFIX}${slotId}`);
  localStorage.removeItem(`${MAGIC_CODE_SLOT_PREFIX}${slotId}`);
  localStorage.removeItem(`${SLOT_PLAYBOOK_PREFS_PREFIX}${slotId}`);
  localStorage.setItem(`${SLOT_CRAZERS_PREFIX}${slotId}`, String(DEFAULT_CRAZERS));
  setActiveSlotId(slotId);

  const normalizedTeams = teams.map(t => ({
    ...t,
    salaryCap: FIXED_LEAGUE_SALARY_CAP
  }));

  const validQuarterLen = [1, 2, 3, 5].includes(quarterLength) ? quarterLength : 5;
  const isolatedSettings: GameSettings = {
    ...createFreshDefaultSettings(),
    difficulty,
    quarterLength: validQuarterLen
  };
  localStorage.setItem(`${SLOT_SETTINGS_PREFIX}${slotId}`, JSON.stringify(isolatedSettings));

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
    settings: isolatedSettings,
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

function encodeProtectedPayloadV3(plainText: string): { salt: string; payload: string; sig: string } {
  const saltBytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(saltBytes);
  } else {
    for (let i = 0; i < saltBytes.length; i++) {
      saltBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const utf8Bytes = new TextEncoder().encode(plainText);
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
  const decoded = new TextDecoder().decode(plain);
  if (decoded.startsWith(COMPRESSED_PREFIX)) {
    return decompressFromUTF16(decoded.slice(COMPRESSED_PREFIX.length));
  }
  return decoded;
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
  const rehydrated = rehydrateCareer(parsed);
  const clamp = (v: unknown, min: number, max: number, fb: number) => {
    const n = typeof v === 'number' && Number.isFinite(v) ? v : fb;
    return Math.max(min, Math.min(max, n));
  };

  const sanitizedTeams = rehydrated.teams.map(t => ({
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
    ...rehydrated,
    slotId,
    settings: normalizeGameSettings(rehydrated.settings),
    teams: sanitizedTeams,
    hallOfFame: rehydrated.hallOfFame && rehydrated.hallOfFame.length > 0 ? rehydrated.hallOfFame : [...INITIAL_HALL_OF_FAME],
    rivalries: rehydrated.rivalries && Object.keys(rehydrated.rivalries).length > 0 ? rehydrated.rivalries : initializeRivalries(sanitizedTeams)
  };

  const sourceSlot = rehydrated.slotId || slotId;
  const sourceTokenValid =
    rehydrated.magicCodeUnlocked === true &&
    typeof rehydrated.magicCodeToken === 'string' &&
    rehydrated.magicCodeToken === computeMagicUnlockToken(sourceSlot, rehydrated.createdAt || '');

  if (sourceTokenValid) {
    const reboundToken = computeMagicUnlockToken(slotId, rehydrated.createdAt || '');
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

export function buildCareerBackupToken(data: CareerSaveData): string {
  const compressed = serializeCareerCompressed(data, false);
  const { salt, payload, sig } = encodeProtectedPayloadV3(compressed);
  return `CF3:${salt}.${payload}.${sig}`;
}

export function exportCareerToJson(slotId: number): string {
  const data = loadCareer(slotId);
  if (!data) return '';
  const compressed = serializeCareerCompressed(data, false);
  const { salt, payload, sig } = encodeProtectedPayloadV3(compressed);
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
  return buildCareerBackupToken(data);
}

export function importCareerFromJson(
  slotId: number,
  rawInput: string,
  extraSettings?: GameSettings,
  extraPlaybookPrefs?: PlaybookPrefs
): { ok: boolean; error?: string } {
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
      if (extraSettings) {
        sanitized.settings = normalizeGameSettings(extraSettings);
      }
      if (extraPlaybookPrefs && isValidSlotId(slotId)) {
        try {
          localStorage.setItem(`${SLOT_PLAYBOOK_PREFS_PREFIX}${slotId}`, JSON.stringify(extraPlaybookPrefs));
        } catch {
          // ignore
        }
      }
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

export interface PlaybookPrefs {
  recentOffenseIds: string[];
  favoriteOffenseIds: string[];
  recentDefenseIds: string[];
  favoriteDefenseIds: string[];
}

const DEFAULT_PLAYBOOK_PREFS: PlaybookPrefs = {
  recentOffenseIds: [],
  favoriteOffenseIds: [],
  recentDefenseIds: [],
  favoriteDefenseIds: []
};

export function getPlaybookPrefs(slotId?: number | null): PlaybookPrefs {
  try {
    const key = isValidSlotId(slotId) ? `${SLOT_PLAYBOOK_PREFS_PREFIX}${slotId}` : PLAYBOOK_PREFS_KEY;
    const raw = localStorage.getItem(key);
    if (!raw) return { ...DEFAULT_PLAYBOOK_PREFS };
    const parsed = JSON.parse(raw) as Partial<PlaybookPrefs>;
    return {
      recentOffenseIds: Array.isArray(parsed.recentOffenseIds) ? parsed.recentOffenseIds : [],
      favoriteOffenseIds: Array.isArray(parsed.favoriteOffenseIds) ? parsed.favoriteOffenseIds : [],
      recentDefenseIds: Array.isArray(parsed.recentDefenseIds) ? parsed.recentDefenseIds : [],
      favoriteDefenseIds: Array.isArray(parsed.favoriteDefenseIds) ? parsed.favoriteDefenseIds : []
    };
  } catch {
    return { ...DEFAULT_PLAYBOOK_PREFS };
  }
}

function savePlaybookPrefs(prefs: PlaybookPrefs, slotId?: number | null): PlaybookPrefs {
  try {
    const key = isValidSlotId(slotId) ? `${SLOT_PLAYBOOK_PREFS_PREFIX}${slotId}` : PLAYBOOK_PREFS_KEY;
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    // ignore
  }
  return prefs;
}

export function recordRecentOffensePlay(playId: string, slotId?: number | null): PlaybookPrefs {
  if (!playId || playId.startsWith('special-')) return getPlaybookPrefs(slotId);
  const prefs = getPlaybookPrefs(slotId);
  prefs.recentOffenseIds = [playId, ...prefs.recentOffenseIds.filter(id => id !== playId)].slice(0, 8);
  return savePlaybookPrefs(prefs, slotId);
}

export function toggleFavoriteOffensePlay(playId: string, slotId?: number | null): PlaybookPrefs {
  const prefs = getPlaybookPrefs(slotId);
  if (prefs.favoriteOffenseIds.includes(playId)) {
    prefs.favoriteOffenseIds = prefs.favoriteOffenseIds.filter(id => id !== playId);
  } else {
    prefs.favoriteOffenseIds = [playId, ...prefs.favoriteOffenseIds].slice(0, 24);
  }
  return savePlaybookPrefs(prefs, slotId);
}

export function recordRecentDefenseScheme(schemeId: string, slotId?: number | null): PlaybookPrefs {
  if (!schemeId) return getPlaybookPrefs(slotId);
  const prefs = getPlaybookPrefs(slotId);
  prefs.recentDefenseIds = [schemeId, ...prefs.recentDefenseIds.filter(id => id !== schemeId)].slice(0, 6);
  return savePlaybookPrefs(prefs, slotId);
}

export function toggleFavoriteDefenseScheme(schemeId: string, slotId?: number | null): PlaybookPrefs {
  const prefs = getPlaybookPrefs(slotId);
  if (prefs.favoriteDefenseIds.includes(schemeId)) {
    prefs.favoriteDefenseIds = prefs.favoriteDefenseIds.filter(id => id !== schemeId);
  } else {
    prefs.favoriteDefenseIds = [schemeId, ...prefs.favoriteDefenseIds].slice(0, 12);
  }
  return savePlaybookPrefs(prefs, slotId);
}
