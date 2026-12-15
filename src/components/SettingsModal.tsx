import React, { useEffect, useRef, useState } from 'react';
import {
  GameSettings,
  GameDifficulty,
  ControlLayoutConfig,
  ControlLayoutMode,
  OffenseButtonId,
  DefenseButtonId,
  ControlClusterOffset,
  Team,
} from '../types';
import { audio } from '../utils/audio';
import {
  DEFAULT_CONTROL_LAYOUT,
  DEFAULT_OFFENSE_BUTTONS,
  DEFAULT_DEFENSE_BUTTONS,
  ERGONOMIC_OFFENSE_BUTTONS,
  ERGONOMIC_DEFENSE_BUTTONS,
  OVERLAY_OFFENSE_BUTTONS,
  OVERLAY_DEFENSE_BUTTONS,
  deconflictButtonMap,
  saveSettings,
  APP_VERSION
} from '../utils/storage';
import {
  isNotificationSupported,
  getNotificationPermission,
  requestNotificationPermission
} from '../utils/notifications';
import {
  Lock, Sliders, Gamepad2, X, Volume2, VolumeX, Target, RotateCcw, Gauge, Hand, Move,
  ArrowLeftRight, Shield, Bell
} from 'lucide-react';
import { coerceSettingsWithDifficultyLock, normalizeDifficulty } from '../game/difficulty';

interface SettingsModalProps {
  slotId?: number | null;
  careerTeam?: Team;
  allTeams?: Team[];
  currentSettings: GameSettings;
  isDifficultyLocked?: boolean;
  lockedDifficulty?: GameDifficulty;
  initialTab?: 'GENERAL' | 'CONTROLS';
  onUpdateSettings: (settings: GameSettings) => void;
  onClose: () => void;
}

const OFFENSE_BUTTON_META: { id: OffenseButtonId; label: string; colorClass: string }[] = [
  { id: 'STICK', label: 'STICK', colorClass: 'border-amber-400 text-amber-300' },
  { id: 'WR1', label: 'WR1', colorClass: 'border-amber-400 text-amber-300' },
  { id: 'WR2', label: 'WR2', colorClass: 'border-amber-400 text-amber-300' },
  { id: 'TE', label: 'TE', colorClass: 'border-amber-400 text-amber-300' },
  { id: 'WR3', label: 'WR3', colorClass: 'border-amber-400 text-amber-300' },
  { id: 'PUMP', label: 'PUMP', colorClass: 'border-indigo-400 text-indigo-200' },
  { id: 'QBRUN', label: 'QB RUN', colorClass: 'border-amber-400 text-amber-200' },
  { id: 'TRAJ', label: 'TRAJ', colorClass: 'border-cyan-400 text-cyan-200' },
  { id: 'HURDLE', label: 'HURDLE', colorClass: 'border-amber-300 text-amber-200' },
  { id: 'JUKE_UP', label: 'JUKE ▲', colorClass: 'border-sky-400 text-sky-200' },
  { id: 'JUKE_DN', label: 'JUKE ▼', colorClass: 'border-sky-400 text-sky-200' },
  { id: 'STIFF_ARM', label: 'STIFF ARM', colorClass: 'border-orange-400 text-orange-200' },
  { id: 'SLIDE', label: 'SLIDE', colorClass: 'border-emerald-400 text-emerald-200' }
];

const DEFENSE_BUTTON_META: { id: DefenseButtonId; label: string; colorClass: string }[] = [
  { id: 'STICK', label: 'STICK', colorClass: 'border-amber-400 text-amber-300' },
  { id: 'SWITCH', label: 'SWITCH', colorClass: 'border-sky-400 text-sky-200' },
  { id: 'PICK', label: 'PICK', colorClass: 'border-cyan-400 text-cyan-200' },
  { id: 'SHED', label: 'SHED', colorClass: 'border-amber-400 text-amber-300' },
  { id: 'HIT', label: 'HIT', colorClass: 'border-rose-400 text-rose-200' }
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  slotId = null,
  currentSettings,
  isDifficultyLocked = false,
  lockedDifficulty,
  initialTab = 'GENERAL',
  onUpdateSettings,
  onClose
}) => {
  const effectiveLockedDiff = lockedDifficulty ? normalizeDifficulty(lockedDifficulty) : normalizeDifficulty(currentSettings.difficulty);
  const [settings, setSettings] = useState<GameSettings>(() =>
    coerceSettingsWithDifficultyLock(currentSettings, currentSettings, isDifficultyLocked, effectiveLockedDiff)
  );
  const [activeTab, setActiveTab] = useState<'GENERAL' | 'CONTROLS'>(initialTab);
  const [previewSide, setPreviewSide] = useState<'OFFENSE' | 'DEFENSE'>('OFFENSE');
  const [offenseSubFilter, setOffenseSubFilter] = useState<'ALL' | 'PASS' | 'RUN'>('ALL');
  const [draggingButton, setDraggingButton] = useState<{ side: 'OFFENSE' | 'DEFENSE'; id: OffenseButtonId | DefenseButtonId } | null>(null);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission>(() => getNotificationPermission());
  const previewRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setSettings(
      coerceSettingsWithDifficultyLock(currentSettings, currentSettings, isDifficultyLocked, effectiveLockedDiff)
    );
  }, [currentSettings, slotId, isDifficultyLocked, effectiveLockedDiff]);

  const rawLayoutMode = settings.controlLayout?.mode;
  const controlLayout: ControlLayoutConfig = {
    ...DEFAULT_CONTROL_LAYOUT,
    ...(settings.controlLayout || {}),
    mode: !rawLayoutMode || rawLayoutMode === 'DOCK_OUTSIDE' ? 'OVERLAY_CORNERS' : rawLayoutMode,
    leftCluster: {
      ...DEFAULT_CONTROL_LAYOUT.leftCluster,
      ...(settings.controlLayout?.leftCluster || {})
    },
    rightCluster: {
      ...DEFAULT_CONTROL_LAYOUT.rightCluster,
      ...(settings.controlLayout?.rightCluster || {})
    },
    offenseButtons: {
      ...DEFAULT_OFFENSE_BUTTONS,
      ...(settings.controlLayout?.offenseButtons || {})
    },
    defenseButtons: {
      ...DEFAULT_DEFENSE_BUTTONS,
      ...(settings.controlLayout?.defenseButtons || {})
    }
  };

  const commitSettings = (nextRaw: GameSettings) => {
    const next = coerceSettingsWithDifficultyLock(settings, nextRaw, isDifficultyLocked, effectiveLockedDiff);
    setSettings(next);
    saveSettings(next, slotId);
    onUpdateSettings(next);

    audio.setMixerVolumes({
      sfx: next.soundVolume,
      music: next.musicVolume,
      crowd: next.crowdVolume,
    });
  };

  const updateControlLayout = (patch: Partial<ControlLayoutConfig>) => {
    commitSettings({
      ...settings,
      controlLayout: {
        ...controlLayout,
        ...patch
      }
    });
  };

  const isSoundEnabled = settings.soundVolume > 0 || settings.musicVolume > 0 || settings.crowdVolume > 0;

  const handleToggleSound = () => {
    if (isSoundEnabled) {
      if (audio.isMusicActive()) audio.stopMenuMusic();
      commitSettings({ ...settings, soundVolume: 0, musicVolume: 0, crowdVolume: 0 });
    } else {
      const next = {
        ...settings,
        soundVolume: 65,
        musicVolume: 30,
        crowdVolume: 40,
      };
      commitSettings(next);
      audio.playSelect();
    }
  };

  const handleSelectDifficulty = (d: GameDifficulty) => {
    if (isDifficultyLocked) return;
    audio.playClick();
    commitSettings({
      ...settings,
      difficulty: d,
      cpuDefenseOdds: 100,
      cpuOffenseOdds: 100,
      leagueParityOdds: 100
    });
  };

  const handleSelectLayoutMode = (mode: ControlLayoutMode) => {
    audio.playClick();
    if (mode === 'ERGONOMIC_SPLIT') {
      updateControlLayout({
        mode,
        offenseButtons: { ...ERGONOMIC_OFFENSE_BUTTONS },
        defenseButtons: { ...ERGONOMIC_DEFENSE_BUTTONS }
      });
    } else if (mode === 'OVERLAY_CORNERS') {
      updateControlLayout({
        mode,
        offenseButtons: { ...OVERLAY_OFFENSE_BUTTONS },
        defenseButtons: { ...OVERLAY_DEFENSE_BUTTONS }
      });
    } else {
      updateControlLayout({ mode });
    }
  };

  const handlePreviewPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingButton || !previewRef.current) return;
    const rect = previewRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const rawXPct = Math.round(Math.max(7, Math.min(93, ((e.clientX - rect.left) / rect.width) * 100)));
    const yPct = Math.round(Math.max(12, Math.min(88, ((e.clientY - rect.top) / rect.height) * 100)));
    const savedXPct = controlLayout.leftHanded ? 100 - rawXPct : rawXPct;

    if (draggingButton.side === 'OFFENSE') {
      updateControlLayout({
        mode: 'CUSTOM',
        offenseButtons: {
          ...(controlLayout.offenseButtons || DEFAULT_OFFENSE_BUTTONS),
          [draggingButton.id]: { xPct: savedXPct, yPct }
        }
      });
    } else {
      updateControlLayout({
        mode: 'CUSTOM',
        defenseButtons: {
          ...(controlLayout.defenseButtons || DEFAULT_DEFENSE_BUTTONS),
          [draggingButton.id]: { xPct: savedXPct, yPct }
        }
      });
    }
  };

  const renderTogglePair = (
    active: boolean,
    onSet: (val: boolean) => void
  ) => (
    <div className="flex items-center p-0.5 rounded-xl bg-slate-900 border border-slate-800 shrink-0">
      <button
        type="button"
        onClick={() => {
          audio.playClick();
          onSet(true);
        }}
        className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-black font-athletic transition ${
          active
            ? 'bg-emerald-500 text-slate-950 shadow'
            : 'text-slate-400 hover:text-white'
        }`}
      >
        ON
      </button>
      <button
        type="button"
        onClick={() => {
          audio.playClick();
          onSet(false);
        }}
        className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-black font-athletic transition ${
          !active
            ? 'bg-rose-500 text-white shadow'
            : 'text-slate-400 hover:text-white'
        }`}
      >
        OFF
      </button>
    </div>
  );

  const activeOffenseMap: Record<OffenseButtonId, ControlClusterOffset> = deconflictButtonMap(
    controlLayout.mode === 'ERGONOMIC_SPLIT'
      ? { ...ERGONOMIC_OFFENSE_BUTTONS, ...(controlLayout.offenseButtons || {}) }
      : controlLayout.mode === 'OVERLAY_CORNERS'
        ? { ...OVERLAY_OFFENSE_BUTTONS, ...(controlLayout.offenseButtons || {}) }
        : { ...DEFAULT_OFFENSE_BUTTONS, ...(controlLayout.offenseButtons || {}) },
    controlLayout.mode === 'ERGONOMIC_SPLIT' ? ERGONOMIC_OFFENSE_BUTTONS : DEFAULT_OFFENSE_BUTTONS
  );

  const activeDefenseMap: Record<DefenseButtonId, ControlClusterOffset> = deconflictButtonMap(
    controlLayout.mode === 'ERGONOMIC_SPLIT'
      ? { ...ERGONOMIC_DEFENSE_BUTTONS, ...(controlLayout.defenseButtons || {}) }
      : controlLayout.mode === 'OVERLAY_CORNERS'
        ? { ...OVERLAY_DEFENSE_BUTTONS, ...(controlLayout.defenseButtons || {}) }
        : { ...DEFAULT_DEFENSE_BUTTONS, ...(controlLayout.defenseButtons || {}) },
    controlLayout.mode === 'ERGONOMIC_SPLIT' ? ERGONOMIC_DEFENSE_BUTTONS : DEFAULT_DEFENSE_BUTTONS
  );

  return (
    <div className="fixed inset-0 bg-slate-950/92 flex items-center justify-center p-3 sm:p-4 z-[70]">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl flex flex-col gap-4">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-amber-400" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-black font-athletic text-white">SETTINGS</h2>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-amber-300 font-pixel">
                  v{APP_VERSION}
                </span>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/40 text-sky-300 font-pixel">
                  {slotId ? `SLOT #${slotId} ONLY` : 'QUICK MATCH / MENU'}
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                {slotId ? `Saved exclusively to Save Slot #${slotId}` : 'Changes apply & save instantly'}
              </div>
            </div>
          </div>
          <button
            onClick={() => {
              audio.playClick();
              onClose();
            }}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white"
            aria-label="Close Settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Settings Tab Switcher */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950 border border-slate-800">
          <button
            type="button"
            onClick={() => {
              audio.playClick();
              setActiveTab('GENERAL');
            }}
            className={`min-h-[44px] rounded-lg text-xs font-black font-athletic flex items-center justify-center gap-1.5 transition ${
              activeTab === 'GENERAL'
                ? 'bg-amber-500 text-slate-950 shadow'
                : 'text-slate-300 hover:text-white hover:bg-slate-900'
            }`}
          >
            <Sliders className="w-4 h-4 shrink-0" />
            <span>GENERAL &amp; AUDIO</span>
          </button>
          <button
            type="button"
            onClick={() => {
              audio.playClick();
              setActiveTab('CONTROLS');
            }}
            className={`min-h-[44px] rounded-lg text-xs font-black font-athletic flex items-center justify-center gap-1.5 transition ${
              activeTab === 'CONTROLS'
                ? 'bg-amber-500 text-slate-950 shadow'
                : 'text-slate-300 hover:text-white hover:bg-slate-900'
            }`}
          >
            <Gamepad2 className="w-4 h-4 shrink-0" />
            <span>CONTROLS &amp; SPEED</span>
          </button>
        </div>

        {activeTab === 'GENERAL' ? (
          <>
            {/* Audio Mixer Controls */}
            <div className="space-y-3">
              <div className="text-[10px] text-amber-400 font-pixel uppercase">AUDIO</div>
              <button
                type="button"
                onClick={handleToggleSound}
                className={`min-h-[54px] w-full px-4 py-3 rounded-xl border-2 flex items-center justify-between gap-3 transition shadow ${
                  isSoundEnabled
                    ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/70 text-emerald-200'
                    : 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-400/70 text-rose-200'
                }`}
              >
                <div className="flex items-center gap-3">
                  {isSoundEnabled ? (
                    <Volume2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  ) : (
                    <VolumeX className="w-5 h-5 text-rose-400 shrink-0" />
                  )}
                  <div className="text-left">
                    <div className="text-sm font-black font-athletic text-white">Turn Sound On and Off</div>
                    <div className="text-[11px] text-slate-300">
                      {isSoundEnabled ? 'Game SFX, stadium crowd & music active' : 'All game audio muted'}
                    </div>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-lg font-black text-xs font-athletic ${
                    isSoundEnabled ? 'bg-emerald-400 text-slate-950' : 'bg-rose-500 text-white'
                  }`}
                >
                  {isSoundEnabled ? 'SOUND: ON' : 'SOUND: OFF'}
                </span>
              </button>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                {([
                  { label: 'On-Field Sound Effects (SFX)', key: 'soundVolume' as const, val: settings.soundVolume, color: 'accent-amber-500' },
                  { label: 'Stadium Crowd Ambience', key: 'crowdVolume' as const, val: settings.crowdVolume, color: 'accent-emerald-400' },
                  { label: 'Menu & Stadium Music', key: 'musicVolume' as const, val: settings.musicVolume, color: 'accent-sky-400' },
                ]).map((row) => (
                  <div key={row.key}>
                    <div className="flex justify-between text-xs text-slate-300 mb-1">
                      <span>{row.label}</span>
                      <span className="font-mono font-bold text-amber-300 tabular-nums">{row.val}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="2"
                      value={row.val}
                      onChange={(e) => commitSettings({ ...settings, [row.key]: Number(e.target.value) })}
                      className={`w-full h-2 cursor-pointer ${row.color}`}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Gameplay & Mobile Rules */}
            <div className="space-y-3 pt-3 border-t border-slate-800">
              <div className="text-[10px] text-amber-400 font-pixel uppercase">GAMEPLAY &amp; RULES</div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs text-slate-300">Difficulty</label>
                  {isDifficultyLocked && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/50 text-[10px] font-bold text-amber-300">
                      <Lock className="w-3 h-3 shrink-0" />
                      <span>LOCKED ({effectiveLockedDiff.toUpperCase()}) UNTIL MATCH ENDS</span>
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {(['Rookie', 'Pro', 'All-Star', 'Legend'] as GameDifficulty[]).map(d => {
                    const activeDiff = isDifficultyLocked ? effectiveLockedDiff : settings.difficulty;
                    const isSelected = activeDiff === d ||
                      (d === 'Pro' && (activeDiff as string) === 'Normal') ||
                      (d === 'Rookie' && (activeDiff as string) === 'Easy') ||
                      (d === 'All-Star' && (activeDiff as string) === 'Hard') ||
                      (d === 'Legend' && (activeDiff as string) === 'Expert');
                    return (
                      <button
                        key={d}
                        type="button"
                        disabled={isDifficultyLocked}
                        onClick={() => handleSelectDifficulty(d)}
                        title={isDifficultyLocked ? 'Difficulty is locked once a match begins and unlocks after the match ends.' : `Set difficulty to ${d}`}
                        className={`min-h-[44px] py-2 rounded-xl text-xs font-bold font-athletic transition ${
                          isSelected
                            ? 'bg-amber-500 text-slate-950 shadow-md font-black'
                            : isDifficultyLocked
                              ? 'bg-slate-900 text-slate-600 border border-slate-800 cursor-not-allowed'
                              : 'bg-slate-800 text-slate-300 hover:text-white'
                        } ${isDifficultyLocked && isSelected ? 'ring-2 ring-amber-300/60 cursor-not-allowed' : ''}`}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
                {isDifficultyLocked && (
                  <p className="text-[11px] text-slate-400 mt-1">
                    Match difficulty is locked during play to keep scoring fair. It can be changed again once this match finishes.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-300 block mb-1.5">Quarter Length</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[1, 2, 3, 5].map(mins => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          commitSettings({ ...settings, quarterLength: mins });
                        }}
                        className={`min-h-[44px] rounded-xl text-xs font-bold font-mono transition ${
                          settings.quarterLength === mins
                            ? 'bg-amber-500 text-slate-950 font-black'
                            : 'bg-slate-950 border border-slate-800 text-slate-300'
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-300 block mb-1.5">Weather Frequency</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['Low', 'Normal', 'High'] as const).map(freq => (
                      <button
                        key={freq}
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          commitSettings({ ...settings, weatherFrequency: freq });
                        }}
                        className={`min-h-[44px] rounded-xl text-xs font-bold font-athletic transition ${
                          settings.weatherFrequency === freq
                            ? 'bg-amber-500 text-slate-950 font-black'
                            : 'bg-slate-950 border border-slate-800 text-slate-300'
                        }`}
                      >
                        {freq}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Target className="w-4 h-4 text-sky-400 shrink-0" />
                  <div>
                    <div className="text-slate-200 font-bold">Pass Aim Guide &amp; Arm Arc</div>
                    <div className="text-[11px] text-slate-400">
                      Display throw trajectory dots &amp; QB throw limit arc
                    </div>
                  </div>
                </div>
                {renderTogglePair(settings.showPassGuide !== false, (val) =>
                  commitSettings({ ...settings, showPassGuide: val })
                )}
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ArrowLeftRight className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-slate-200 font-bold">Two-Sided Field (Switch Sides)</div>
                    <div className="text-[11px] text-slate-400">
                      Flip driving direction on possession change (OFF = always Left → Right)
                    </div>
                  </div>
                </div>
                {renderTogglePair(settings.alternateFieldSides !== false, (val) =>
                  commitSettings({ ...settings, alternateFieldSides: val })
                )}
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                <div>
                  <div className="text-slate-200 font-bold">CRT Retro Scanline Filter</div>
                  <div className="text-[11px] text-slate-400">Classic arcade television scanlines</div>
                </div>
                {renderTogglePair(settings.crtFilter, (val) =>
                  commitSettings({ ...settings, crtFilter: val })
                )}
              </div>

              {isNotificationSupported() && (
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Bell className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-slate-200 font-bold">3-Day Come Back Alerts</div>
                      <div className="text-[11px] text-slate-400">
                        Offline gameday reminders every 3 days even when app is closed
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      audio.playClick();
                      const granted = await requestNotificationPermission();
                      setNotifPerm(getNotificationPermission());
                      if (granted) audio.playSelect();
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-black font-athletic transition shrink-0 ${
                      notifPerm === 'granted'
                        ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                        : notifPerm === 'denied'
                          ? 'bg-rose-500/20 border border-rose-400/40 text-rose-300'
                          : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                    }`}
                  >
                    {notifPerm === 'granted' ? 'ENABLED' : notifPerm === 'denied' ? 'BLOCKED' : 'ENABLE'}
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="space-y-4">
            {/* Game Pace / Speed */}
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center gap-2 text-[10px] text-amber-400 font-pixel uppercase">
                <Gauge className="w-3.5 h-3.5" />
                <span>ON-FIELD GAME SPEED</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { val: 0.85, label: '0.85x Slow', sub: 'Extra reaction time' },
                  { val: 1.0, label: '1.0x Sim', sub: 'Balanced pacing' },
                  { val: 1.15, label: '1.15x Fast', sub: 'Arcade blitz' }
                ].map(opt => {
                  const selected = Math.abs((settings.gameSpeed ?? 1.0) - opt.val) < 0.03;
                  return (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => {
                        audio.playClick();
                        commitSettings({ ...settings, gameSpeed: opt.val });
                      }}
                      className={`min-h-[52px] px-2.5 py-2 rounded-xl border text-center transition ${
                        selected
                          ? 'bg-amber-500 border-amber-300 text-slate-950 shadow-md'
                          : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      <div className="text-xs font-black font-athletic">{opt.label}</div>
                      <div className={`text-[10px] ${selected ? 'text-slate-900 font-semibold' : 'text-slate-400'}`}>
                        {opt.sub}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Control Placement Mode */}
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[10px] text-amber-400 font-pixel uppercase">BUTTON PLACEMENT</div>
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    commitSettings({
                      ...settings,
                      onScreenControls: false,
                      controlLayout: { ...DEFAULT_CONTROL_LAYOUT }
                    });
                  }}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Layout</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'ERGONOMIC_SPLIT', label: 'Ergonomic Split', sub: 'Thumb Reach' },
                  { id: 'OVERLAY_CORNERS', label: 'Overlay Corners', sub: 'Arcade Edges' },
                  { id: 'CUSTOM', label: 'Custom Drag', sub: 'Every Button' }
                ] as { id: ControlLayoutMode; label: string; sub: string }[]).map(m => {
                  const selected = controlLayout.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSelectLayoutMode(m.id)}
                      className={`min-h-[52px] px-2 py-2 rounded-xl border text-center transition ${
                        selected
                          ? 'bg-emerald-500 border-emerald-300 text-slate-950 shadow'
                          : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      <div className="text-xs font-black font-athletic">{m.label}</div>
                      <div className={`text-[10px] ${selected ? 'text-slate-900 font-semibold' : 'text-slate-400'}`}>
                        {m.sub}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Offense / Defense Preview Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setPreviewSide('OFFENSE');
                  }}
                  className={`min-h-[38px] rounded-lg text-xs font-black font-athletic flex items-center justify-center gap-1.5 transition ${
                    previewSide === 'OFFENSE'
                      ? 'bg-amber-400 text-slate-950 shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <span>OFFENSE BUTTONS</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setPreviewSide('DEFENSE');
                  }}
                  className={`min-h-[38px] rounded-lg text-xs font-black font-athletic flex items-center justify-center gap-1.5 transition ${
                    previewSide === 'DEFENSE'
                      ? 'bg-sky-400 text-slate-950 shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>DEFENSE BUTTONS</span>
                </button>
              </div>

              {previewSide === 'OFFENSE' && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-[11px] text-slate-400 shrink-0 font-medium">View Controls:</span>
                  {(['ALL', 'PASS', 'RUN'] as const).map(tab => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => { audio.playClick(); setOffenseSubFilter(tab); }}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold font-athletic transition ${
                        offenseSubFilter === tab
                          ? 'bg-amber-500 text-slate-950 shadow font-black'
                          : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
                      }`}
                    >
                      {tab === 'ALL' ? 'All (11)' : tab === 'PASS' ? 'Passing / QB' : 'Rushing & Jukes'}
                    </button>
                  ))}
                </div>
              )}

              {/* Interactive Field Layout Preview */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="flex items-center gap-1">
                    <Move className="w-3.5 h-3.5 text-amber-400" />
                    <span>
                      {`Drag any ${previewSide === 'OFFENSE' ? 'Offense' : 'Defense'} button directly where you want it`}
                    </span>
                  </span>
                </div>

                <div className="rounded-xl overflow-hidden border-2 border-slate-700 bg-slate-950 select-none">
                  <div
                    ref={previewRef}
                    onPointerMove={handlePreviewPointerMove}
                    onPointerUp={() => {
                      if (draggingButton) {
                        if (draggingButton.side === 'OFFENSE') {
                          updateControlLayout({
                            offenseButtons: deconflictButtonMap(controlLayout.offenseButtons, DEFAULT_OFFENSE_BUTTONS)
                          });
                        } else {
                          updateControlLayout({
                            defenseButtons: deconflictButtonMap(controlLayout.defenseButtons, DEFAULT_DEFENSE_BUTTONS)
                          });
                        }
                      }
                      setDraggingButton(null);
                    }}
                    onPointerCancel={() => setDraggingButton(null)}
                    className="relative w-full h-52 sm:h-56 bg-gradient-to-b from-emerald-900 via-emerald-800 to-emerald-900 overflow-hidden touch-none"
                  >
                    {/* Yard lines */}
                    {[15, 30, 50, 70, 85].map(x => (
                      <div
                        key={x}
                        style={{ left: `${x}%` }}
                        className="absolute inset-y-0 w-px bg-white/25"
                      />
                    ))}
                    <div className="absolute inset-y-0 left-0 w-3 bg-sky-900/70 border-r border-white/30" />
                    <div className="absolute inset-y-0 right-0 w-3 bg-rose-900/70 border-l border-white/30" />
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <span className="text-[10px] font-pixel text-white/30 tracking-widest">
                        {`DRAG ${previewSide} BUTTONS ANYWHERE`}
                      </span>
                    </div>

                    {previewSide === 'OFFENSE' ? (
                      <>
                        {OFFENSE_BUTTON_META.map(btn => {
                          if (btn.id === 'STICK' && !controlLayout.showThumbstick) return null;
                          const isPassBtn = ['WR1', 'WR2', 'TE', 'WR3', 'PUMP', 'QBRUN', 'TRAJ'].includes(btn.id);
                          const isRunBtn = ['JUKE_UP', 'JUKE_DN', 'STIFF_ARM', 'HURDLE', 'SLIDE'].includes(btn.id);
                          if (offenseSubFilter === 'PASS' && isRunBtn) return null;
                          if (offenseSubFilter === 'RUN' && isPassBtn) return null;

                          const pos = activeOffenseMap[btn.id] || DEFAULT_OFFENSE_BUTTONS[btn.id];
                          const dispX = controlLayout.leftHanded ? 100 - pos.xPct : pos.xPct;
                          return (
                            <div
                              key={btn.id}
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                e.currentTarget.setPointerCapture(e.pointerId);
                                setDraggingButton({ side: 'OFFENSE', id: btn.id });
                              }}
                              style={{
                                left: `${dispX}%`,
                                top: `${pos.yPct}%`,
                                opacity: controlLayout.buttonOpacity,
                                transform: `translate(-50%, -50%) scale(${Math.min(1.05, controlLayout.buttonScale)})`
                              }}
                              className={`absolute cursor-grab active:cursor-grabbing ${
                                btn.id === 'STICK'
                                  ? 'w-9 h-9 rounded-full flex items-center justify-center'
                                  : 'px-1.5 py-0.5 rounded-md'
                              } bg-slate-950/92 border-2 ${btn.colorClass} text-[8px] font-black font-athletic shadow-lg whitespace-nowrap`}
                            >
                              {btn.label}
                            </div>
                          );
                        })}
                      </>
                    ) : (
                      <>
                        {DEFENSE_BUTTON_META.map(btn => {
                          if (btn.id === 'STICK' && !controlLayout.showThumbstick) return null;
                          const pos = activeDefenseMap[btn.id] || DEFAULT_DEFENSE_BUTTONS[btn.id];
                          const dispX = controlLayout.leftHanded ? 100 - pos.xPct : pos.xPct;
                          return (
                            <div
                              key={btn.id}
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                e.currentTarget.setPointerCapture(e.pointerId);
                                setDraggingButton({ side: 'DEFENSE', id: btn.id });
                              }}
                              style={{
                                left: `${dispX}%`,
                                top: `${pos.yPct}%`,
                                opacity: controlLayout.buttonOpacity,
                                transform: `translate(-50%, -50%) scale(${Math.min(1.05, controlLayout.buttonScale)})`
                              }}
                              className={`absolute cursor-grab active:cursor-grabbing ${
                                btn.id === 'STICK'
                                  ? 'w-9 h-9 rounded-full flex items-center justify-center'
                                  : 'px-1.5 py-0.5 rounded-md'
                              } bg-slate-950/92 border-2 ${btn.colorClass} text-[8px] font-black font-athletic shadow-lg whitespace-nowrap`}
                            >
                              {btn.label}
                            </div>
                          );
                        })}
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Control Toggles */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Gamepad2 className="w-4 h-4 text-amber-400 shrink-0" />
                  <div>
                    <div className="text-slate-200 font-bold">On-Screen Action Buttons</div>
                    <div className="text-[11px] text-slate-400">Show quick pass, hurdle, slide &amp; defense buttons</div>
                  </div>
                </div>
                {renderTogglePair(settings.onScreenControls, (val) =>
                  commitSettings({ ...settings, onScreenControls: val })
                )}
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                <div>
                  <div className="text-slate-200 font-bold">Virtual Analog Thumbstick</div>
                  <div className="text-[11px] text-slate-400">Works independently even when On-Screen Action Buttons are OFF</div>
                </div>
                {renderTogglePair(controlLayout.showThumbstick, (val) =>
                  updateControlLayout({ showThumbstick: val })
                )}
              </div>

              {controlLayout.showThumbstick && (
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                  <div>
                    <div className="text-slate-200 font-bold">Floating Thumbstick</div>
                    <div className="text-[11px] text-slate-400">Anchors stick at your touch point on the steering side without chasing swipes</div>
                  </div>
                  {renderTogglePair(controlLayout.floatingThumbstick !== false, (val) =>
                    updateControlLayout({ floatingThumbstick: val })
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Hand className="w-4 h-4 text-sky-400 shrink-0" />
                  <div>
                    <div className="text-slate-200 font-bold">Left-Handed Flip</div>
                    <div className="text-[11px] text-slate-400">Swap left steering/passing pad with right action pad</div>
                  </div>
                </div>
                {renderTogglePair(controlLayout.leftHanded, (val) =>
                  updateControlLayout({ leftHanded: val })
                )}
              </div>
            </div>

            {/* Button Scale & Opacity */}
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Button Size Scale</span>
                  <span className="font-mono font-bold text-amber-300 tabular-nums">
                    {Math.round(controlLayout.buttonScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0.80"
                  max="1.35"
                  step="0.05"
                  value={controlLayout.buttonScale}
                  onChange={e => updateControlLayout({ buttonScale: Number(e.target.value) })}
                  className="w-full h-2 accent-amber-500 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Overlay Button Opacity</span>
                  <span className="font-mono font-bold text-sky-300 tabular-nums">
                    {Math.round(controlLayout.buttonOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0.45"
                  max="1.00"
                  step="0.05"
                  value={controlLayout.buttonOpacity}
                  onChange={e => updateControlLayout({ buttonOpacity: Number(e.target.value) })}
                  className="w-full h-2 accent-sky-500 cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}

        <button
          onClick={() => {
            audio.playSelect();
            onClose();
          }}
          className="min-h-[48px] w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm font-athletic tracking-wide transition shadow-lg shrink-0"
        >
          DONE
        </button>
      </div>
    </div>
  );
};

