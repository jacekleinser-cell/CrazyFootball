import React, { useState } from 'react';
import { GameSettings, GameDifficulty } from '../types';
import { audio } from '../utils/audio';
import { saveSettings } from '../utils/storage';
import { Sliders, Gamepad2, X, Volume2, ChevronDown, ChevronUp, Target } from 'lucide-react';

interface SettingsModalProps {
  currentSettings: GameSettings;
  onUpdateSettings: (settings: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  currentSettings,
  onUpdateSettings,
  onClose
}) => {
  const [settings, setSettings] = useState<GameSettings>({ ...currentSettings });
  const [showOddsDrawer, setShowOddsDrawer] = useState(false);

  const commitSettings = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    onUpdateSettings(next);
    audio.setVolumes(next.soundVolume, next.musicVolume, next.crowdVolume);
  };

  const handleVolumeChange = (type: 'sfx' | 'music' | 'crowd', val: number) => {
    const updated = {
      ...settings,
      soundVolume: type === 'sfx' ? val : settings.soundVolume,
      musicVolume: type === 'music' ? val : settings.musicVolume,
      crowdVolume: type === 'crowd' ? val : settings.crowdVolume,
    };
    commitSettings(updated);
    if (type === 'music' && val === 0 && audio.isMusicActive()) {
      audio.stopMenuMusic();
    }
  };

  const applyAudioPreset = (preset: 'BALANCED' | 'SFX_ONLY' | 'MUTE') => {
    let next: GameSettings;
    if (preset === 'BALANCED') {
      next = { ...settings, soundVolume: 65, musicVolume: 30, crowdVolume: 40 };
      commitSettings(next);
      audio.playSelect();
    } else if (preset === 'SFX_ONLY') {
      next = { ...settings, soundVolume: 65, musicVolume: 0, crowdVolume: 25 };
      if (audio.isMusicActive()) audio.stopMenuMusic();
      commitSettings(next);
      audio.playSelect();
    } else {
      next = { ...settings, soundVolume: 0, musicVolume: 0, crowdVolume: 0 };
      if (audio.isMusicActive()) audio.stopMenuMusic();
      commitSettings(next);
    }
  };

  const DIFFICULTY_ODDS_PRESETS: Record<string, { def: number; off: number; par: number }> = {
    Rookie: { def: 75, off: 80, par: 90 },
    Easy: { def: 75, off: 80, par: 90 },
    Pro: { def: 100, off: 100, par: 100 },
    Normal: { def: 100, off: 100, par: 100 },
    'All-Star': { def: 115, off: 115, par: 105 },
    Hard: { def: 115, off: 115, par: 105 },
    Legend: { def: 130, off: 130, par: 115 },
    Expert: { def: 130, off: 130, par: 115 }
  };

  const handleSelectDifficulty = (d: GameDifficulty) => {
    audio.playClick();
    const preset = DIFFICULTY_ODDS_PRESETS[d] || { def: 100, off: 100, par: 100 };
    commitSettings({
      ...settings,
      difficulty: d,
      cpuDefenseOdds: preset.def,
      cpuOffenseOdds: preset.off,
      leagueParityOdds: preset.par
    });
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

  return (
    <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 z-50">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl flex flex-col gap-5">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-xl font-black font-athletic text-white">SETTINGS</h2>
              <div className="text-[11px] text-slate-400">Changes apply &amp; save instantly</div>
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

        {/* Audio Presets & Sliders */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[10px] text-amber-400 font-pixel uppercase">AUDIO MIXER</div>
            <button
              type="button"
              onClick={() => audio.playSelect()}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-amber-300 flex items-center gap-1.5"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Test Sound</span>
            </button>
          </div>

          {/* 1-Tap Mobile Audio Presets */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => applyAudioPreset('BALANCED')}
              className="min-h-[44px] px-2.5 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-bold font-athletic text-slate-200 transition"
            >
              BALANCED
            </button>
            <button
              type="button"
              onClick={() => applyAudioPreset('SFX_ONLY')}
              className="min-h-[44px] px-2.5 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-bold font-athletic text-sky-300 transition"
            >
              SFX ONLY
            </button>
            <button
              type="button"
              onClick={() => applyAudioPreset('MUTE')}
              className="min-h-[44px] px-2.5 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-bold font-athletic text-rose-300 transition"
            >
              MUTE ALL
            </button>
          </div>

          <div className="space-y-3 p-3.5 rounded-xl bg-slate-950 border border-slate-800">
            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                <span>Game SFX (Tackles, Snaps, UI)</span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">{settings.soundVolume}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={settings.soundVolume}
                onChange={e => handleVolumeChange('sfx', Number(e.target.value))}
                className="w-full h-2 accent-amber-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                <span>Chill Menu Music</span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">{settings.musicVolume}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={settings.musicVolume}
                onChange={e => handleVolumeChange('music', Number(e.target.value))}
                className="w-full h-2 accent-amber-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                <span>Stadium Crowd Ambience</span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">{settings.crowdVolume}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={settings.crowdVolume}
                onChange={e => handleVolumeChange('crowd', Number(e.target.value))}
                className="w-full h-2 accent-amber-500 cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Gameplay & Mobile Rules */}
        <div className="space-y-3 pt-3 border-t border-slate-800">
          <div className="text-[10px] text-amber-400 font-pixel uppercase">GAMEPLAY &amp; RULES</div>

          <div>
            <label className="text-xs text-slate-300 block mb-1.5">Difficulty</label>
            <div className="grid grid-cols-4 gap-2">
              {(['Rookie', 'Pro', 'All-Star', 'Legend'] as GameDifficulty[]).map(d => {
                const isSelected = settings.difficulty === d ||
                  (d === 'Pro' && (settings.difficulty as string) === 'Normal') ||
                  (d === 'Rookie' && (settings.difficulty as string) === 'Easy') ||
                  (d === 'All-Star' && (settings.difficulty as string) === 'Hard') ||
                  (d === 'Legend' && (settings.difficulty as string) === 'Expert');
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleSelectDifficulty(d)}
                    className={`min-h-[44px] py-2 rounded-xl text-xs font-bold font-athletic transition ${
                      isSelected
                        ? 'bg-amber-500 text-slate-950 shadow-md font-black'
                        : 'bg-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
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

          {/* Toggle Rows */}
          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <Gamepad2 className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <div className="text-slate-200 font-bold">On-Screen Controls</div>
                <div className="text-[11px] text-slate-400">
                  Show quick-pass &amp; dive buttons on screen
                </div>
              </div>
            </div>
            {renderTogglePair(settings.onScreenControls, (val) =>
              commitSettings({ ...settings, onScreenControls: val })
            )}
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
            <div>
              <div className="text-slate-200 font-bold">CRT Retro Scanline Filter</div>
              <div className="text-[11px] text-slate-400">Classic arcade television scanlines</div>
            </div>
            {renderTogglePair(settings.crtFilter, (val) =>
              commitSettings({ ...settings, crtFilter: val })
            )}
          </div>

          {/* Collapsible League Odds Drawer */}
          <div className="rounded-xl bg-slate-950 border border-slate-800 overflow-hidden">
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                setShowOddsDrawer(!showOddsDrawer);
              }}
              className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-slate-200 hover:bg-slate-900 transition"
            >
              <span className="text-[10px] text-amber-400 font-pixel uppercase">
                LEAGUE DIFFICULTY &amp; ODDS ({settings.cpuDefenseOdds ?? 100}% / {settings.cpuOffenseOdds ?? 100}%)
              </span>
              {showOddsDrawer ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
            </button>

            {showOddsDrawer && (
              <div className="p-3.5 pt-1 space-y-3 border-t border-slate-800/80">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      commitSettings({
                        ...settings,
                        cpuDefenseOdds: 100,
                        cpuOffenseOdds: 100,
                        leagueParityOdds: 100
                      });
                    }}
                    className="min-h-[32px] text-[10px] px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold transition"
                  >
                    Reset 100%
                  </button>
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>CPU Defense / Pass Rush Odds</span>
                    <span className="font-mono font-bold text-amber-300 tabular-nums">{settings.cpuDefenseOdds ?? 100}%</span>
                  </div>
                  <input
                    type="range"
                    min="60"
                    max="140"
                    step="5"
                    value={settings.cpuDefenseOdds ?? 100}
                    onChange={e => commitSettings({ ...settings, cpuDefenseOdds: Number(e.target.value) })}
                    className="w-full h-2 accent-amber-500 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>CPU Offense Strength Odds</span>
                    <span className="font-mono font-bold text-sky-300 tabular-nums">{settings.cpuOffenseOdds ?? 100}%</span>
                  </div>
                  <input
                    type="range"
                    min="60"
                    max="140"
                    step="5"
                    value={settings.cpuOffenseOdds ?? 100}
                    onChange={e => commitSettings({ ...settings, cpuOffenseOdds: Number(e.target.value) })}
                    className="w-full h-2 accent-sky-500 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>League Upset &amp; Sim Parity</span>
                    <span className="font-mono font-bold text-emerald-300 tabular-nums">{settings.leagueParityOdds ?? 100}%</span>
                  </div>
                  <input
                    type="range"
                    min="60"
                    max="140"
                    step="5"
                    value={settings.leagueParityOdds ?? 100}
                    onChange={e => commitSettings({ ...settings, leagueParityOdds: Number(e.target.value) })}
                    className="w-full h-2 accent-emerald-500 cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Touch Controls Reference */}
        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 space-y-1">
          <div className="font-bold text-slate-200 uppercase font-pixel text-[9px] mb-1">MOBILE TOUCH CONTROLS</div>
          <div><strong className="text-slate-300">Pull-Back Pass:</strong> Drag BACK anywhere to aim downfield &amp; lead receivers</div>
          <div><strong className="text-slate-300">Run / Defend:</strong> Drag anywhere on turf with your thumb to steer</div>
          <div><strong className="text-slate-300">Dive / Tackle:</strong> Swipe forward · <strong className="text-slate-300">Juke / Shed Block:</strong> Swipe up or down</div>
        </div>

        <button
          onClick={() => {
            audio.playSelect();
            onClose();
          }}
          className="min-h-[48px] w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm font-athletic tracking-wide transition shadow-lg"
        >
          DONE
        </button>
      </div>
    </div>
  );
};
