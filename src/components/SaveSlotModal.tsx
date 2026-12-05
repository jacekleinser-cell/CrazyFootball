import React, { useRef, useState } from 'react';
import {
  listSaveSlots,
  loadCareer,
  deleteCareer,
  exportCareerToJson,
  importCareerFromJson,
  formatCrazers,
  redeemSecretCode,
  APP_VERSION
} from '../utils/storage';
import {
  ArchivedSlotEntry,
  BACKUP_FILENAME,
  BACKUP_FOLDER_NAME,
  clearDeletedBackups,
  deleteArchivedEntry,
  getArchivedEntries,
  getDeviceBackupStatus,
  getSlotsJsDownloadText,
  linkDeviceBackupFolder,
  parseSlotsJsContent
} from '../utils/deviceBackup';
import { CareerSaveData } from '../types';
import { audio } from '../utils/audio';
import {
  Play,
  Trash2,
  Download,
  Upload,
  X,
  Shield,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  FolderOpen,
  HardDrive,
  History,
  RotateCcw
} from 'lucide-react';

interface SaveSlotModalProps {
  activeSlotId?: number | null;
  onSelectSlot: (data: CareerSaveData) => void;
  onNewCareerInSlot: (slotId: number) => void;
  onSlotDeleted?: (slotId: number) => void;
  onSlotUpdated?: (slotId: number) => void;
  onClose: () => void;
}

export const SaveSlotModal: React.FC<SaveSlotModalProps> = ({
  activeSlotId = null,
  onSelectSlot,
  onNewCareerInSlot,
  onSlotDeleted,
  onSlotUpdated,
  onClose
}) => {
  const [slots, setSlots] = useState(listSaveSlots());
  const [backupStatus, setBackupStatus] = useState(() => getDeviceBackupStatus());
  const [archivedEntries, setArchivedEntries] = useState<ArchivedSlotEntry[]>(() => getArchivedEntries());
  const [confirmDeleteSlotId, setConfirmDeleteSlotId] = useState<number | null>(null);
  const [uploadTargetSlotId, setUploadTargetSlotId] = useState<number | null>(null);
  const [slotNotice, setSlotNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const [codeDrawer, setCodeDrawer] = useState<{ slotId: number; input: string } | null>(null);
  const [showArchiveDrawer, setShowArchiveDrawer] = useState(false);
  const [confirmClearAllBackups, setConfirmClearAllBackups] = useState(false);
  const [pendingArchivePicker, setPendingArchivePicker] = useState<{
    targetSlotId: number;
    fileName: string;
    entries: ArchivedSlotEntry[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshSlots = () => {
    setSlots(listSaveSlots());
    setBackupStatus(getDeviceBackupStatus());
    setArchivedEntries(getArchivedEntries());
  };

  const showNotice = (text: string, ok = true) => {
    setSlotNotice({ text, ok });
  };

  const handleLoad = (slotId: number) => {
    audio.playSelect();
    const data = loadCareer(slotId);
    if (data) {
      onSelectSlot(data);
    } else {
      showNotice(`Could not load Save Slot #${slotId}.`, false);
    }
  };

  const handleConfirmDelete = (slotId: number) => {
    audio.playClick();
    deleteCareer(slotId);
    setConfirmDeleteSlotId(null);
    if (uploadTargetSlotId === slotId) {
      setUploadTargetSlotId(null);
    }
    refreshSlots();
    onSlotDeleted?.(slotId);
    showNotice(
      `Deleted Save Slot #${slotId} in-game. Backup stays preserved inside ${BACKUP_FOLDER_NAME}/${BACKUP_FILENAME}.`,
      true
    );
  };

  const triggerTextFileDownload = async (content: string, fileName: string, mimeType: string, title: string) => {
    const isTouchDevice = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches;
    if (isTouchDevice && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const file = new File([content], fileName, { type: mimeType });
        if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title });
          return true;
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return false;
      }
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    return true;
  };

  const handleExport = async (slotId: number) => {
    audio.playClick();
    const jsonStr = exportCareerToJson(slotId);
    if (!jsonStr) return;

    try {
      const ok = await triggerTextFileDownload(
        jsonStr,
        `crazyfootball_slot_${slotId}_backup.json`,
        'application/json',
        `CrazyFootball Slot #${slotId} Backup`
      );
      if (ok) {
        showNotice(`Exported signed backup (.json) for Save Slot #${slotId}.`, true);
      }
    } catch {
      showNotice(`Could not export backup file for Slot #${slotId}.`, false);
    }
  };

  const handleExportSlotsJs = async () => {
    audio.playClick();
    try {
      const jsText = getSlotsJsDownloadText(APP_VERSION);
      const ok = await triggerTextFileDownload(
        jsText,
        BACKUP_FILENAME,
        'application/javascript',
        'CrazyFootball slots.js Backup'
      );
      if (ok) {
        showNotice(`Saved ${BACKUP_FILENAME} archive (all active + deleted slots).`, true);
      }
    } catch {
      showNotice(`Could not export ${BACKUP_FILENAME}.`, false);
    }
  };

  const handleLinkDeviceFolder = async () => {
    audio.playClick();
    const res = await linkDeviceBackupFolder();
    refreshSlots();
    if (res.ok) {
      showNotice(`Linked device folder! Auto-saving ${res.path || `${BACKUP_FOLDER_NAME}/${BACKUP_FILENAME}`}.`, true);
    } else if (res.error) {
      showNotice(res.error, false);
    }
  };

  const handleRestoreArchivedEntry = (entry: ArchivedSlotEntry, targetSlotId: number) => {
    if (!entry.backupToken) {
      showNotice('Backup payload unavailable for this archived record.', false);
      return;
    }
    const res = importCareerFromJson(targetSlotId, entry.backupToken, entry.settings, entry.playbookPrefs);
    if (res.ok) {
      audio.playSelect();
      refreshSlots();
      onSlotUpdated?.(targetSlotId);
      setPendingArchivePicker(null);
      setShowArchiveDrawer(false);
      showNotice(
        `Restored ${entry.summary.teamCity} ${entry.summary.teamName} (from ${BACKUP_FILENAME}) into Slot #${targetSlotId}!`,
        true
      );
    } else {
      showNotice(res.error || 'Could not restore archived slot.', false);
    }
  };

  const handleDeleteBackupEntry = (entry: ArchivedSlotEntry) => {
    audio.playClick();
    deleteArchivedEntry(entry);
    setConfirmClearAllBackups(false);
    refreshSlots();
    showNotice(
      `Permanently deleted backup for Old Slot #${entry.slotId} (${entry.summary.teamCity} ${entry.summary.teamName}) from ${BACKUP_FILENAME}.`,
      true
    );
  };

  const handleClearAllBackups = () => {
    audio.playClick();
    clearDeletedBackups();
    setConfirmClearAllBackups(false);
    setShowArchiveDrawer(false);
    refreshSlots();
    showNotice(`Deleted all old backup slots from ${BACKUP_FILENAME}.`, true);
  };

  const handleRedeemSlotCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeDrawer) return;
    const res = redeemSecretCode(codeDrawer.input, codeDrawer.slotId);
    if (res.ok) {
      audio.playSelect();
      refreshSlots();
      onSlotUpdated?.(codeDrawer.slotId);
      setCodeDrawer(null);
      showNotice(res.message, true);
    } else {
      audio.playClick();
      showNotice(res.message, false);
    }
  };

  const handleTriggerFileUpload = (slotId: number) => {
    audio.playClick();
    setUploadTargetSlotId(slotId);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetSlot = uploadTargetSlotId;
    if (!file || !targetSlot) return;

    try {
      const content = await file.text();
      const slotsJsArchive = parseSlotsJsContent(content);
      if (slotsJsArchive) {
        const entries = [
          ...Object.values(slotsJsArchive.slots || {}),
          ...(slotsJsArchive.deletedHistory || [])
        ].filter(entry => Boolean(entry.backupToken));

        const uniqueByToken = Array.from(
          new Map(entries.map(item => [`${item.slotId}_${item.updatedAt}`, item])).values()
        );

        if (uniqueByToken.length === 0) {
          showNotice(`No restorable franchises found inside "${file.name}".`, false);
        } else if (uniqueByToken.length === 1) {
          handleRestoreArchivedEntry(uniqueByToken[0], targetSlot);
        } else {
          setPendingArchivePicker({
            targetSlotId: targetSlot,
            fileName: file.name,
            entries: uniqueByToken
          });
        }
        return;
      }

      const res = importCareerFromJson(targetSlot, content);
      if (res.ok) {
        audio.playSelect();
        refreshSlots();
        onSlotUpdated?.(targetSlot);
        showNotice(`Backup "${file.name}" verified & restored into Slot #${targetSlot}!`, true);
      } else {
        showNotice(res.error || 'Invalid or tampered CrazyFootball backup file.', false);
      }
    } catch {
      showNotice('Could not read selected backup file.', false);
    } finally {
      setUploadTargetSlotId(null);
      e.target.value = '';
    }
  };

  const deletedArchivedOnly = archivedEntries.filter(
    e => e.status === 'DELETED_IN_GAME'
  );

  return (
    <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-4xl w-full p-4 sm:p-6 shadow-2xl flex flex-col gap-4 my-4 max-h-[94vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-xl font-black font-athletic text-white tracking-wide">
                CRAZYFOOTBALL SAVES · 6 ISOLATED SLOTS
              </h2>
              <p className="text-[11px] text-slate-400">
                Each slot keeps completely separate settings, on-field controls, teams, Crazers &amp; rosters
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                audio.playClick();
                onClose();
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold font-athletic transition whitespace-nowrap"
            >
              Main Menu
            </button>
            <button
              onClick={() => {
                audio.playClick();
                onClose();
              }}
              aria-label="Close save slots"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {slotNotice && (
          <div
            className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold font-athletic flex items-center justify-between gap-2 ${
              slotNotice.ok
                ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/35 text-rose-300'
            }`}
          >
            <div className="flex items-center gap-2">
              {slotNotice.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{slotNotice.text}</span>
            </div>
            <button
              onClick={() => setSlotNotice(null)}
              className="text-slate-400 hover:text-white p-0.5"
              aria-label="Dismiss notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 6 Isolated Slot Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {slots.map(slot => {
            const isConfirmingDelete = confirmDeleteSlotId === slot.slotId;
            const isActive = activeSlotId === slot.slotId && !slot.empty;
            return (
              <div
                key={slot.slotId}
                className={`p-3.5 rounded-xl bg-slate-950 border-2 flex flex-col justify-between gap-3 transition ${
                  isActive ? 'border-amber-400/80 shadow-[0_0_20px_rgba(245,158,11,0.12)]' : 'border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {slot.colors ? (
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center font-black text-xs font-athletic shadow shrink-0"
                      style={{
                        backgroundColor: slot.colors.primary,
                        color: slot.colors.text,
                        border: `2px solid ${slot.colors.accent}`
                      }}
                    >
                      {slot.teamAbbr || slot.teamName?.substring(0, 3).toUpperCase()}
                    </div>
                  ) : (
                    <div className="w-11 h-11 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-600 font-pixel text-xs shrink-0">
                      #{slot.slotId}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-pixel text-[10px] text-amber-400 font-bold">
                        SLOT {slot.slotId}
                      </span>
                      {isActive && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-pixel">
                          ACTIVE
                        </span>
                      )}
                      {!slot.empty && (
                        <span className="text-sm font-bold text-white font-athletic truncate">
                          {slot.teamCity} {slot.teamName}
                        </span>
                      )}
                      {!slot.empty && slot.difficulty && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-pixel">
                          {slot.difficulty}
                        </span>
                      )}
                    </div>

                    {!slot.empty ? (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400 mt-1 tabular-nums">
                        <span>S{slot.season} {slot.week === 0 ? 'DRAFT' : `W${slot.week}`}</span>
                        <span>·</span>
                        <span className="text-slate-200 font-mono font-bold">{slot.record}</span>
                        <span>·</span>
                        <span className="truncate max-w-[110px]">HC {slot.coachName}</span>
                        <span>·</span>
                        <span className="text-amber-300 font-mono font-bold">
                          {formatCrazers(slot.crazers ?? 100, slot.slotId)}⚡
                        </span>
                        {Number(slot.championships) > 0 && (
                          <>
                            <span>·</span>
                            <span className="text-amber-400 font-bold">
                              {slot.championships} {Number(slot.championships) === 1 ? 'Bowl' : 'Bowls'}
                            </span>
                          </>
                        )}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500 italic mt-1">
                        Empty Slot — Isolated Settings, Controls &amp; Dynasty
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-slate-900">
                  {!slot.empty ? (
                    isConfirmingDelete ? (
                      <div className="flex items-center gap-1.5 w-full justify-end">
                        <button
                          onClick={() => handleConfirmDelete(slot.slotId)}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs font-athletic transition"
                        >
                          CONFIRM DELETE
                        </button>
                        <button
                          onClick={() => {
                            audio.playClick();
                            setConfirmDeleteSlotId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          onClick={() => handleLoad(slot.slotId)}
                          className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs font-athletic flex items-center justify-center gap-1 shadow transition"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>LOAD</span>
                        </button>
                        <button
                          onClick={() => {
                            audio.playClick();
                            setCodeDrawer({ slotId: slot.slotId, input: '' });
                          }}
                          title={`Redeem code for Slot #${slot.slotId}`}
                          className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/60 text-emerald-300 font-black text-xs font-athletic flex items-center gap-1 transition"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>CODE</span>
                        </button>
                        <button
                          onClick={() => handleExport(slot.slotId)}
                          title="Download / Share Signed Backup (.json)"
                          className="min-h-[38px] p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            audio.playClick();
                            setConfirmDeleteSlotId(slot.slotId);
                            setSlotNotice(null);
                          }}
                          title="Delete Slot (keeps backup in slots.js)"
                          className="min-h-[38px] p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 w-full">
                      <button
                        onClick={() => {
                          audio.playSelect();
                          onNewCareerInSlot(slot.slotId);
                        }}
                        className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs font-athletic transition"
                      >
                        NEW CAREER
                      </button>
                      <button
                        onClick={() => handleTriggerFileUpload(slot.slotId)}
                        title="Upload slots.js or .json Backup"
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold font-athletic flex items-center gap-1.5 transition"
                      >
                        <Upload className="w-3.5 h-3.5 text-amber-400" />
                        <span>Upload</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Multi-Slot Archive Picker Modal inside SaveSlots when uploading slots.js */}
        {pendingArchivePicker && (
          <div className="p-4 rounded-xl bg-slate-950 border-2 border-amber-400/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-black font-athletic text-amber-300">
                  CHOOSE FRANCHISE FROM {pendingArchivePicker.fileName.toUpperCase()} -&gt; SLOT #{pendingArchivePicker.targetSlotId}
                </div>
                <div className="text-[11px] text-slate-400">
                  Select which backed-up franchise (active or deleted) to restore into Slot #{pendingArchivePicker.targetSlotId}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingArchivePicker(null)}
                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {pendingArchivePicker.entries.map((entry, idx) => (
                <button
                  key={`${entry.slotId}-${idx}`}
                  type="button"
                  onClick={() => handleRestoreArchivedEntry(entry, pendingArchivePicker.targetSlotId)}
                  className="p-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-left flex items-center justify-between gap-2 transition"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white truncate">
                      Slot #{entry.slotId}: {entry.summary.teamCity} {entry.summary.teamName}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      S{entry.summary.season} W{entry.summary.week} · {entry.summary.record} · {entry.status === 'DELETED_IN_GAME' ? 'DELETED ARCHIVE' : 'ACTIVE'}
                    </div>
                  </div>
                  <RotateCcw className="w-4 h-4 text-emerald-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Per-Slot Secret Code Drawer */}
        {codeDrawer && (
          <form onSubmit={handleRedeemSlotCode} className="p-4 rounded-xl bg-slate-950 border-2 border-emerald-500/60 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-black font-athletic text-white">
                  SLOT #{codeDrawer.slotId} · ENTER CODE
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCodeDrawer(null)}
                className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                autoFocus
                value={codeDrawer.input}
                onChange={(e) => setCodeDrawer({ ...codeDrawer, input: e.target.value })}
                placeholder="Enter code..."
                className="flex-1 min-w-[180px] px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-700 focus:border-emerald-400 text-white font-mono text-xs focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[38px] px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs font-athletic"
              >
                REDEEM
              </button>
            </div>
          </form>
        )}

        {/* Auto-Created Device Folder (CrazyFootball/slots.js) Status & Recovery */}
        <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <HardDrive className="w-4 h-4 text-sky-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-black font-athletic text-white flex flex-wrap items-center gap-2">
                  <span>AUTO BACKUP FOLDER: {BACKUP_FOLDER_NAME}/{BACKUP_FILENAME}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/40 text-sky-300 font-mono">
                    {backupStatus.activeCount} Active · {backupStatus.deletedArchivedCount} Deleted Kept
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  Sync target: <strong className="text-slate-200">{backupStatus.targetLabel}</strong> · Deleted slots remain archived in {BACKUP_FILENAME}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {backupStatus.canLinkFolder && (
                <button
                  type="button"
                  onClick={handleLinkDeviceFolder}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 text-xs font-bold font-athletic flex items-center gap-1.5 transition"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>{backupStatus.linkedFolderName ? 'Change Folder' : 'Link Device Folder'}</span>
                </button>
              )}
              {deletedArchivedOnly.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setShowArchiveDrawer(prev => !prev);
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-300 text-xs font-bold font-athletic flex items-center gap-1.5 transition"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Recover Deleted ({deletedArchivedOnly.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleExportSlotsJs}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold font-athletic flex items-center gap-1.5 transition"
              >
                <Download className="w-3.5 h-3.5 text-amber-400" />
                <span>Download slots.js</span>
              </button>
            </div>
          </div>

          {showArchiveDrawer && deletedArchivedOnly.length > 0 && (
            <div className="pt-2.5 border-t border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold font-athletic text-slate-300">
                  Saved Deleted Backups ({deletedArchivedOnly.length}) — Restore or Delete Permanently
                </span>
                {confirmClearAllBackups ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleClearAllBackups}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-black font-athletic"
                    >
                      CONFIRM DELETE ALL
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audio.playClick();
                        setConfirmClearAllBackups(false);
                      }}
                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      setConfirmClearAllBackups(true);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-[11px] font-bold font-athletic flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete All Backups</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {deletedArchivedOnly.map((entry, idx) => {
                  const firstOpen = slots.find(s => s.empty)?.slotId || entry.slotId;
                  return (
                    <div
                      key={`${entry.slotId}-${entry.deletedAt || idx}`}
                      className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          Old Slot #{entry.slotId} · {entry.summary.teamCity} {entry.summary.teamName}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          S{entry.summary.season} W{entry.summary.week} · {entry.summary.record} · HC {entry.summary.coachName}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {entry.backupToken && (
                          <button
                            type="button"
                            onClick={() => handleRestoreArchivedEntry(entry, firstOpen)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold font-athletic flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restore #{firstOpen}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteBackupEntry(entry)}
                          title="Permanently delete this backup slot"
                          aria-label={`Delete backup for Old Slot #${entry.slotId}`}
                          className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/35 text-rose-300 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Hidden native file input for device backup upload (slots.js or .json) */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".js,.json,application/json,text/javascript,application/javascript,text/plain"
          onChange={handleFileSelected}
          className="hidden"
        />
      </div>
    </div>
  );
};
