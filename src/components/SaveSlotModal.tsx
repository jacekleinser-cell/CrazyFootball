import React, { useRef, useState } from 'react';
import {
  listSaveSlots,
  loadCareer,
  deleteCareer,
  exportCareerToJson,
  importCareerFromJson,
  formatCrazers,
  redeemSecretCode
} from '../utils/storage';
import { CareerSaveData } from '../types';
import { audio } from '../utils/audio';
import { TeamLogo } from './TeamLogo';
import {
  Play,
  Trash2,
  Download,
  Upload,
  X,
  Shield,
  CheckCircle2,
  AlertCircle,
  KeyRound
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
  const [confirmDeleteSlotId, setConfirmDeleteSlotId] = useState<number | null>(null);
  const [uploadTargetSlotId, setUploadTargetSlotId] = useState<number | null>(null);
  const [slotNotice, setSlotNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const [codeDrawer, setCodeDrawer] = useState<{ slotId: number; input: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshSlots = () => {
    setSlots(listSaveSlots());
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
    showNotice(`Deleted Save Slot #${slotId}.`, true);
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
                  isActive ? 'border-amber-400/90 bg-slate-900/90' : 'border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {slot.teamId && slot.colors ? (
                    <TeamLogo
                      team={{
                        id: slot.teamId,
                        abbreviation: slot.teamAbbr || slot.teamName?.substring(0, 3).toUpperCase() || 'TM',
                        colors: slot.colors,
                        city: slot.teamCity || '',
                        name: slot.teamName || ''
                      }}
                      size={44}
                      className="shrink-0"
                    />
                  ) : slot.colors ? (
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
                          title="Delete Slot"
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
                        title="Upload .json Backup"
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

        {/* Hidden native file input for backup upload */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json,text/plain"
          onChange={handleFileSelected}
          className="hidden"
        />
      </div>
    </div>
  );
};
