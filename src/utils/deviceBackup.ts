import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { CareerSaveData, GameSettings } from '../types';
import { PlaybookPrefs } from './storage';

export const BACKUP_FOLDER_NAME = 'CrazyFootball';
export const BACKUP_FILENAME = 'slots.js';

const IDB_NAME = 'crazyfootball_slots_db';
const IDB_VERSION = 1;
const IDB_STORE = 'archives';
const IDB_ARCHIVE_KEY = 'slots_archive_v1';
const IDB_DIR_HANDLE_KEY = 'linked_dir_handle_v1';
const ARCHIVE_LS_KEY = 'crazyfootball_slots_js_archive_v1';

export interface ArchivedSlotEntry {
  slotId: number;
  status: 'ACTIVE' | 'DELETED_IN_GAME';
  updatedAt: string;
  deletedAt?: string;
  summary: {
    teamId: string;
    teamAbbr: string;
    teamCity: string;
    teamName: string;
    coachName: string;
    season: number;
    week: number;
    phase: CareerSaveData['phase'];
    record: string;
    crazers: number;
  };
  settings?: GameSettings;
  playbookPrefs?: PlaybookPrefs;
  backupToken: string; // CF3:... signed encrypted payload
}

export interface SlotsJsArchive {
  format: 'CRAZYFOOTBALL_SLOTS_JS_V1';
  appVersion: string;
  folderName: string;
  updatedAt: string;
  slots: Record<string, ArchivedSlotEntry>;
  deletedHistory: ArchivedSlotEntry[];
}

export interface DeviceBackupStatus {
  targetLabel: string;
  linkedFolderName?: string;
  lastSyncedAt?: string;
  activeCount: number;
  deletedArchivedCount: number;
  canLinkFolder: boolean;
  isNativeMobile: boolean;
  opfsSupported: boolean;
}

const ARCHIVE_START_MARKER = '/*__CF_SLOTS_DATA_START__*/';
const ARCHIVE_END_MARKER = '/*__CF_SLOTS_DATA_END__*/';

let memoryArchive: SlotsJsArchive | null = null;
let lastSyncStatus: { label: string; syncedAt?: string; linkedFolderName?: string } = {
  label: Capacitor.isNativePlatform()
    ? `Documents/${BACKUP_FOLDER_NAME}/${BACKUP_FILENAME}`
    : `Device Storage (${BACKUP_FOLDER_NAME}/${BACKUP_FILENAME})`
};

function openSlotsDb(): Promise<IDBDatabase | null> {
  return new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openSlotsDb();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet(key: string, val: unknown): Promise<boolean> {
  const db = await openSlotsDb();
  if (!db) return false;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const req = store.put(val, key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbSaveSlotMirror(slotId: number, payload: string): Promise<void> {
  await idbSet(`slot_mirror_${slotId}`, payload);
}

export async function idbRemoveSlotMirror(slotId: number): Promise<void> {
  const db = await openSlotsDb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(`slot_mirror_${slotId}`);
  } catch {
    // ignore
  }
}

function createEmptyArchive(appVersion: string): SlotsJsArchive {
  return {
    format: 'CRAZYFOOTBALL_SLOTS_JS_V1',
    appVersion,
    folderName: BACKUP_FOLDER_NAME,
    updatedAt: new Date().toISOString(),
    slots: {},
    deletedHistory: []
  };
}

export function loadLocalArchiveSync(appVersion = '2.0.0'): SlotsJsArchive {
  if (memoryArchive) return memoryArchive;
  try {
    const raw = localStorage.getItem(ARCHIVE_LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SlotsJsArchive;
      if (parsed && parsed.format === 'CRAZYFOOTBALL_SLOTS_JS_V1' && parsed.slots) {
        memoryArchive = {
          ...createEmptyArchive(appVersion),
          ...parsed,
          deletedHistory: Array.isArray(parsed.deletedHistory) ? parsed.deletedHistory : []
        };
        return memoryArchive;
      }
    }
  } catch {
    // ignore
  }
  const fresh = createEmptyArchive(appVersion);
  memoryArchive = fresh;
  return fresh;
}

export async function hydrateArchiveFromDevice(): Promise<SlotsJsArchive> {
  const local = loadLocalArchiveSync();
  const idbArch = await idbGet<SlotsJsArchive>(IDB_ARCHIVE_KEY);
  if (idbArch && idbArch.format === 'CRAZYFOOTBALL_SLOTS_JS_V1') {
    const mergedSlots: Record<string, ArchivedSlotEntry> = { ...(idbArch.slots || {}) };
    for (const [key, localEntry] of Object.entries(local.slots || {})) {
      const idbEntry = mergedSlots[key];
      if (!idbEntry) {
        mergedSlots[key] = localEntry;
      } else {
        const useLocalMeta = new Date(localEntry.updatedAt).getTime() >= new Date(idbEntry.updatedAt).getTime();
        mergedSlots[key] = useLocalMeta
          ? { ...localEntry, backupToken: localEntry.backupToken || idbEntry.backupToken }
          : { ...idbEntry, backupToken: idbEntry.backupToken || localEntry.backupToken };
      }
    }
    const mergedHistoryMap = new Map<string, ArchivedSlotEntry>();
    for (const item of [...(local.deletedHistory || []), ...(idbArch.deletedHistory || [])]) {
      const mapKey = `${item.slotId}__${item.deletedAt || item.updatedAt}`;
      const existing = mergedHistoryMap.get(mapKey);
      if (!existing || (!existing.backupToken && item.backupToken)) {
        mergedHistoryMap.set(mapKey, item);
      }
    }
    const merged: SlotsJsArchive = {
      ...idbArch,
      slots: mergedSlots,
      deletedHistory: Array.from(mergedHistoryMap.values()).slice(0, 24)
    };
    memoryArchive = merged;
    return merged;
  }
  return local;
}

export function buildSlotsJsContent(archive: SlotsJsArchive): string {
  const json = JSON.stringify(archive).replace(/\//g, '\\/');
  return `// CrazyFootball Device Backup Archive (${BACKUP_FOLDER_NAME}/${BACKUP_FILENAME})
// Automatically created and updated whenever any save slot is created, played, or deleted.
// Deleted in-game slots remain preserved inside this file so your franchises are never lost.
(function (root) {
  var CRAZYFOOTBALL_SLOTS = ${ARCHIVE_START_MARKER}${json}${ARCHIVE_END_MARKER};
  if (root) {
    root.CRAZYFOOTBALL_SLOTS_BACKUP = CRAZYFOOTBALL_SLOTS;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CRAZYFOOTBALL_SLOTS;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
`;
}

export function parseSlotsJsContent(rawText: string): SlotsJsArchive | null {
  try {
    const trimmed = rawText.trim();
    if (!trimmed) return null;

    const startIdx = trimmed.indexOf(ARCHIVE_START_MARKER);
    const endIdx = trimmed.indexOf(ARCHIVE_END_MARKER);
    if (startIdx !== -1 && endIdx > startIdx) {
      const jsonStr = trimmed.slice(startIdx + ARCHIVE_START_MARKER.length, endIdx).trim();
      const parsed = JSON.parse(jsonStr) as SlotsJsArchive;
      if (parsed && parsed.format === 'CRAZYFOOTBALL_SLOTS_JS_V1' && parsed.slots) {
        return parsed;
      }
    }

    // Fallback: allow parsing raw JSON or extracting var CRAZYFOOTBALL_SLOTS = {...};
    if (trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed) as SlotsJsArchive;
      if (parsed && parsed.format === 'CRAZYFOOTBALL_SLOTS_JS_V1' && parsed.slots) {
        return parsed;
      }
    }

    const eqIdx = trimmed.indexOf('CRAZYFOOTBALL_SLOTS =');
    if (eqIdx !== -1) {
      const braceStart = trimmed.indexOf('{', eqIdx);
      if (braceStart !== -1) {
        let depth = 0;
        let inStr = false;
        let escape = false;
        let braceEnd = -1;
        for (let i = braceStart; i < trimmed.length; i++) {
          const ch = trimmed[i];
          if (escape) { escape = false; continue; }
          if (inStr) {
            if (ch === '\\') escape = true;
            else if (ch === '"') inStr = false;
            continue;
          }
          if (ch === '"') inStr = true;
          else if (ch === '{') depth++;
          else if (ch === '}') {
            depth--;
            if (depth === 0) { braceEnd = i; break; }
          }
        }
        if (braceEnd > braceStart) {
          const parsed = JSON.parse(trimmed.slice(braceStart, braceEnd + 1)) as SlotsJsArchive;
          if (parsed && parsed.slots) {
            return parsed;
          }
        }
      }
    }
  } catch (err) {
    console.warn('Could not parse slots.js archive:', err);
  }
  return null;
}

async function writeArchiveToNativeMobile(jsContent: string): Promise<string | null> {
  try {
    if (!Capacitor.isNativePlatform()) return null;
    try {
      await Filesystem.mkdir({
        path: BACKUP_FOLDER_NAME,
        directory: Directory.Documents,
        recursive: true
      });
    } catch {
      // Directory may already exist
    }
    await Filesystem.writeFile({
      path: `${BACKUP_FOLDER_NAME}/${BACKUP_FILENAME}`,
      data: jsContent,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true
    });
    return `Documents/${BACKUP_FOLDER_NAME}/${BACKUP_FILENAME}`;
  } catch (err) {
    console.warn('Native mobile CrazyFootball/slots.js write failed:', err);
    return null;
  }
}

async function writeArchiveToOpfs(jsContent: string): Promise<boolean> {
  try {
    const storageApi = typeof navigator !== 'undefined' ? (navigator.storage as StorageManager & { getDirectory?: () => Promise<FileSystemDirectoryHandle> }) : undefined;
    if (!storageApi || typeof storageApi.getDirectory !== 'function') return false;
    const rootDir = await storageApi.getDirectory();
    const cfDir = await rootDir.getDirectoryHandle(BACKUP_FOLDER_NAME, { create: true });
    const fileHandle = await cfDir.getFileHandle(BACKUP_FILENAME, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(jsContent);
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

interface DirHandleWithPermission extends FileSystemDirectoryHandle {
  queryPermission?: (desc: { mode: 'readwrite' | 'read' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (desc: { mode: 'readwrite' | 'read' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

async function writeArchiveToLinkedFolder(jsContent: string): Promise<string | null> {
  try {
    const dirHandle = await idbGet<DirHandleWithPermission>(IDB_DIR_HANDLE_KEY);
    if (!dirHandle) return null;

    if (typeof dirHandle.queryPermission === 'function') {
      const state = await dirHandle.queryPermission({ mode: 'readwrite' });
      if (state !== 'granted') return null;
    }

    const targetDir =
      dirHandle.name === BACKUP_FOLDER_NAME
        ? dirHandle
        : await dirHandle.getDirectoryHandle(BACKUP_FOLDER_NAME, { create: true });
    const fileHandle = await targetDir.getFileHandle(BACKUP_FILENAME, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(jsContent);
    await writable.close();
    return `${dirHandle.name === BACKUP_FOLDER_NAME ? '' : `${dirHandle.name}/`}${BACKUP_FOLDER_NAME}/${BACKUP_FILENAME}`;
  } catch {
    return null;
  }
}

let writeQueue: Promise<void> = Promise.resolve();
let debounceWriteTimer: ReturnType<typeof setTimeout> | null = null;
let pendingArchiveToWrite: SlotsJsArchive | null = null;

async function performSyncArchiveToDeviceFolders(archive: SlotsJsArchive): Promise<void> {
  const jsContent = buildSlotsJsContent(archive);
  await idbSet(IDB_ARCHIVE_KEY, archive);
  const nativePath = await writeArchiveToNativeMobile(jsContent);
  const linkedPath = await writeArchiveToLinkedFolder(jsContent);
  const opfsOk = await writeArchiveToOpfs(jsContent);

  const syncedAt = new Date().toISOString();
  if (nativePath) {
    lastSyncStatus = { label: nativePath, syncedAt, linkedFolderName: BACKUP_FOLDER_NAME };
  } else if (linkedPath) {
    lastSyncStatus = { label: linkedPath, syncedAt, linkedFolderName: linkedPath };
  } else if (opfsOk) {
    lastSyncStatus = { label: `Browser App Folder (${BACKUP_FOLDER_NAME}/${BACKUP_FILENAME})`, syncedAt };
  } else {
    lastSyncStatus = { label: `IndexedDB (${BACKUP_FOLDER_NAME}/${BACKUP_FILENAME})`, syncedAt };
  }
}

export function flushDeviceBackupSync(): Promise<void> {
  if (debounceWriteTimer) {
    clearTimeout(debounceWriteTimer);
    debounceWriteTimer = null;
  }
  if (pendingArchiveToWrite) {
    const target = pendingArchiveToWrite;
    pendingArchiveToWrite = null;
    writeQueue = writeQueue.then(() => performSyncArchiveToDeviceFolders(target)).catch(() => {});
  }
  return writeQueue;
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { void flushDeviceBackupSync(); });
  window.addEventListener('beforeunload', () => { void flushDeviceBackupSync(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      void flushDeviceBackupSync();
    }
  });
}

export function syncArchiveToDeviceFolders(archive: SlotsJsArchive, immediate = false): Promise<void> {
  pendingArchiveToWrite = archive;

  // Keep full slots.js in memory + IndexedDB + OPFS + Linked Folder + Native Documents.
  // Store lightweight localStorage mirror (keep recent tokens if small, otherwise strip tokens in LS mirror only).
  try {
    localStorage.setItem(ARCHIVE_LS_KEY, JSON.stringify(archive));
  } catch {
    try {
      const compactMirror: SlotsJsArchive = {
        ...archive,
        slots: Object.fromEntries(
          Object.entries(archive.slots).map(([k, v]) => [k, { ...v, backupToken: '' }])
        ),
        deletedHistory: (archive.deletedHistory || []).map(h => ({ ...h, backupToken: '' }))
      };
      localStorage.setItem(ARCHIVE_LS_KEY, JSON.stringify(compactMirror));
    } catch {
      try {
        localStorage.removeItem(ARCHIVE_LS_KEY);
      } catch {
        // ignore
      }
    }
  }

  if (immediate) {
    return flushDeviceBackupSync();
  }

  if (debounceWriteTimer) {
    clearTimeout(debounceWriteTimer);
  }

  debounceWriteTimer = setTimeout(() => {
    debounceWriteTimer = null;
    void flushDeviceBackupSync();
  }, 700);

  return writeQueue;
}

export async function linkDeviceBackupFolder(): Promise<{ ok: boolean; path?: string; error?: string }> {
  try {
    const win = window as unknown as {
      showDirectoryPicker?: (opts?: { id?: string; mode?: 'read' | 'readwrite'; startIn?: string }) => Promise<DirHandleWithPermission>;
    };
    if (typeof win.showDirectoryPicker !== 'function') {
      return {
        ok: false,
        error: 'This browser uses automatic app-folder storage; use "Download slots.js" to save a visible copy directly to your Files/Downloads.'
      };
    }
    const handle = await win.showDirectoryPicker({
      id: 'crazyfootball_backup_folder',
      mode: 'readwrite',
      startIn: 'documents'
    });
    if (typeof handle.requestPermission === 'function') {
      const perm = await handle.requestPermission({ mode: 'readwrite' });
      if (perm !== 'granted') {
        return { ok: false, error: 'Folder write permission was declined.' };
      }
    }
    await idbSet(IDB_DIR_HANDLE_KEY, handle);
    const arch = await hydrateArchiveFromDevice();
    await syncArchiveToDeviceFolders(arch);
    return { ok: true, path: lastSyncStatus.label };
  } catch (err) {
    const name = (err as { name?: string })?.name;
    if (name === 'AbortError') {
      return { ok: false, error: 'Folder selection cancelled.' };
    }
    return { ok: false, error: 'Could not link folder on this browser.' };
  }
}

export function buildSlotSummaryFromCareer(data: CareerSaveData): ArchivedSlotEntry['summary'] {
  const userTeam = data.teams.find(t => t.id === data.userTeamId);
  const st = data.standings?.[data.userTeamId];
  const wins = st?.wins || 0;
  const losses = st?.losses || 0;
  const ties = st?.ties || 0;
  return {
    teamId: data.userTeamId,
    teamAbbr: userTeam?.abbreviation || 'TM',
    teamCity: userTeam?.city || '',
    teamName: userTeam?.name || 'Franchise',
    coachName: data.coachName || 'Coach',
    season: data.season || 2026,
    week: data.week || 0,
    phase: data.phase || 'DRAFT',
    record: `${wins}-${losses}${ties > 0 ? `-${ties}` : ''}`,
    crazers: typeof data.crazers === 'number' ? data.crazers : 100
  };
}

export function recordActiveSlotInArchive(
  data: CareerSaveData,
  backupToken: string,
  appVersion: string,
  slotSettings?: GameSettings,
  playbookPrefs?: PlaybookPrefs
): void {
  if (!backupToken) return;
  const archive = loadLocalArchiveSync(appVersion);
  const key = String(data.slotId);
  archive.appVersion = appVersion;
  archive.updatedAt = new Date().toISOString();
  archive.slots[key] = {
    slotId: data.slotId,
    status: 'ACTIVE',
    updatedAt: archive.updatedAt,
    summary: buildSlotSummaryFromCareer(data),
    settings: slotSettings ? JSON.parse(JSON.stringify(slotSettings)) : undefined,
    playbookPrefs: playbookPrefs ? JSON.parse(JSON.stringify(playbookPrefs)) : undefined,
    backupToken
  };
  memoryArchive = archive;
  void syncArchiveToDeviceFolders(archive);
}

export function markSlotDeletedInArchive(
  slotId: number,
  appVersion: string,
  fallbackCareer?: CareerSaveData | null,
  fallbackBackupToken?: string,
  fallbackSettings?: GameSettings,
  fallbackPlaybookPrefs?: PlaybookPrefs
): void {
  const archive = loadLocalArchiveSync(appVersion);
  const key = String(slotId);
  const now = new Date().toISOString();
  const existing = archive.slots[key];

  let deletedEntry: ArchivedSlotEntry | null = null;
  if (existing) {
    deletedEntry = {
      ...existing,
      status: 'DELETED_IN_GAME',
      updatedAt: now,
      deletedAt: now
    };
  } else if (fallbackCareer && fallbackBackupToken) {
    deletedEntry = {
      slotId,
      status: 'DELETED_IN_GAME',
      updatedAt: now,
      deletedAt: now,
      summary: buildSlotSummaryFromCareer(fallbackCareer),
      settings: fallbackSettings ? JSON.parse(JSON.stringify(fallbackSettings)) : undefined,
      playbookPrefs: fallbackPlaybookPrefs ? JSON.parse(JSON.stringify(fallbackPlaybookPrefs)) : undefined,
      backupToken: fallbackBackupToken
    };
  }

  if (deletedEntry) {
    // Keep the deleted slot inside archive.slots[key] AND record it in deletedHistory so even if the user overwrites the slot later, the deleted save stays in slots.js!
    archive.slots[key] = deletedEntry;
    const deduped = (archive.deletedHistory || []).filter(
      h => !(h.slotId === slotId && h.backupToken === deletedEntry!.backupToken)
    );
    archive.deletedHistory = [deletedEntry, ...deduped].slice(0, 24);
  }

  archive.appVersion = appVersion;
  archive.updatedAt = now;
  memoryArchive = archive;
  void syncArchiveToDeviceFolders(archive, true);
}

export function getArchivedEntries(): ArchivedSlotEntry[] {
  const archive = loadLocalArchiveSync();
  const slotEntries = Object.values(archive.slots || {});
  const deletedOnly = (archive.deletedHistory || []).filter(
    h => !slotEntries.some(s => s.backupToken === h.backupToken)
  );
  return [...slotEntries, ...deletedOnly].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export function deleteArchivedEntry(target: {
  slotId: number;
  backupToken?: string;
  updatedAt?: string;
  deletedAt?: string;
}): void {
  const archive = loadLocalArchiveSync();
  const key = String(target.slotId);
  const slotRecord = archive.slots?.[key];

  if (slotRecord && slotRecord.status === 'DELETED_IN_GAME') {
    const tokenMatches = target.backupToken
      ? slotRecord.backupToken === target.backupToken
      : slotRecord.updatedAt === target.updatedAt && slotRecord.deletedAt === target.deletedAt;
    if (tokenMatches) {
      delete archive.slots[key];
    }
  }

  archive.deletedHistory = (archive.deletedHistory || []).filter(h => {
    if (target.backupToken && h.backupToken) {
      return !(h.slotId === target.slotId && h.backupToken === target.backupToken);
    }
    return !(
      h.slotId === target.slotId &&
      h.updatedAt === target.updatedAt &&
      h.deletedAt === target.deletedAt
    );
  });

  archive.updatedAt = new Date().toISOString();
  memoryArchive = archive;
  void syncArchiveToDeviceFolders(archive, true);
}

export function clearDeletedBackups(): void {
  const archive = loadLocalArchiveSync();
  for (const key of Object.keys(archive.slots || {})) {
    if (archive.slots[key]?.status === 'DELETED_IN_GAME') {
      delete archive.slots[key];
    }
  }
  archive.deletedHistory = [];
  archive.updatedAt = new Date().toISOString();
  memoryArchive = archive;
  void syncArchiveToDeviceFolders(archive, true);
}

export function getDeviceBackupStatus(): DeviceBackupStatus {
  const archive = loadLocalArchiveSync();
  const slotValues = Object.values(archive.slots || {});
  const activeCount = slotValues.filter(s => s.status === 'ACTIVE').length;
  const deletedArchivedCount =
    slotValues.filter(s => s.status === 'DELETED_IN_GAME').length +
    (archive.deletedHistory || []).filter(
      h => !slotValues.some(s => s.backupToken === h.backupToken && s.status === 'DELETED_IN_GAME')
    ).length;

  const isNativeMobile = Capacitor.isNativePlatform();
  const canLinkFolder =
    !isNativeMobile &&
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
  const opfsSupported =
    typeof navigator !== 'undefined' &&
    typeof (navigator.storage as StorageManager & { getDirectory?: unknown })?.getDirectory === 'function';

  return {
    targetLabel: lastSyncStatus.label,
    linkedFolderName: lastSyncStatus.linkedFolderName,
    lastSyncedAt: lastSyncStatus.syncedAt || archive.updatedAt,
    activeCount,
    deletedArchivedCount,
    canLinkFolder,
    isNativeMobile,
    opfsSupported
  };
}

export function getSlotsJsDownloadText(appVersion = '2.0.0'): string {
  void flushDeviceBackupSync();
  const archive = loadLocalArchiveSync(appVersion);
  return buildSlotsJsContent(archive);
}

export async function initializeDeviceBackupFolder(appVersion = '2.0.0'): Promise<void> {
  const archive = await hydrateArchiveFromDevice();
  archive.appVersion = appVersion;
  await syncArchiveToDeviceFolders(archive, true);
}
