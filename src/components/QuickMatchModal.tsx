import React, { useState } from 'react';
import { INITIAL_TEAMS } from '../data/teams';
import { DIVISION_ORDER } from '../franchise/schedule';
import { Team, WeatherType, GameDifficulty } from '../types';
import { audio } from '../utils/audio';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { ArrowLeft, Globe, WifiOff, Zap } from 'lucide-react';
import { TeamLogo } from './TeamLogo';

interface QuickMatchModalProps {
  defaultDifficulty?: GameDifficulty;
  defaultQuarterLength?: number;
  onStartMatch: (
    homeTeam: Team,
    awayTeam: Team,
    difficulty: GameDifficulty,
    quarterLength: number,
    weather: WeatherType,
    isSuperBowl?: boolean
  ) => void;
  onInspectTeam?: (team: Team) => void;
  onCancel: () => void;
}

export const QuickMatchModal: React.FC<QuickMatchModalProps> = ({
  defaultDifficulty = 'Pro',
  defaultQuarterLength = 3,
  onStartMatch,
  onInspectTeam,
  onCancel
}) => {
  const { isOnline, statusLoaded, onlineCount } = useOnlineStatus(8000);
  const [homeTeamId, setHomeTeamId] = useState(INITIAL_TEAMS[0].id);
  const [awayTeamId, setAwayTeamId] = useState(INITIAL_TEAMS[1].id);
  const [difficulty, setDifficulty] = useState<GameDifficulty>(defaultDifficulty);
  const [quarterLength, setQuarterLength] = useState(
    [1, 2, 3, 5].includes(defaultQuarterLength) ? defaultQuarterLength : 3
  );
  const [weather, setWeather] = useState<WeatherType>('CLEAR');
  const [isSuperBowl, setIsSuperBowl] = useState(false);

  const homeTeam = INITIAL_TEAMS.find(t => t.id === homeTeamId) || INITIAL_TEAMS[0];
  const awayTeam = INITIAL_TEAMS.find(t => t.id === awayTeamId) || INITIAL_TEAMS[1];

  const handleStart = () => {
    audio.playSelect();
    onStartMatch(homeTeam, awayTeam, difficulty, quarterLength, weather, isSuperBowl);
  };

  const renderDivisionOptions = () =>
    DIVISION_ORDER.map(div => (
      <optgroup key={div.label} label={div.label}>
        {INITIAL_TEAMS.filter(t => t.conference === div.conference && t.division === div.division).map(t => (
          <option key={t.id} value={t.id}>
            {t.city} {t.name} ({t.abbreviation})
          </option>
        ))}
      </optgroup>
    ));

  return (
    <div className="fixed inset-0 bg-slate-950/92 flex items-center justify-center p-4 z-50">
      <div className="retro-panel bg-slate-900 border-2 border-slate-700 rounded-2xl max-w-xl w-full p-5 sm:p-6 flex flex-col gap-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-slate-800">
          <div className="flex items-center gap-3">
            <button
              onClick={onCancel}
              className="retro-btn-dark min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h2 className="text-xl sm:text-2xl font-black font-athletic text-white">QUICK EXHIBITION MATCH</h2>
              <div className="text-xs text-slate-400">
                All 32 AFC &amp; NFC franchises sorted by division
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isOnline ? (
              <div
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-950/75 border border-emerald-500/45 text-emerald-300 text-[11px] font-mono font-bold"
                title="Players connected online"
              >
                <Globe className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {statusLoaded ? `${onlineCount} Online` : 'Online'}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-400 text-[11px] font-mono font-bold">
                <WifiOff className="w-3 h-3" />
                <span>Offline</span>
              </div>
            )}
            <Zap className="w-5 h-5 text-amber-400" />
          </div>
        </div>

        {/* Team Matchup Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Away Team */}
          <div className="retro-card p-4 rounded-xl">
            <label className="text-[10px] text-slate-400 font-pixel uppercase block mb-1">AWAY TEAM (AI)</label>
            <select
              value={awayTeamId}
              onChange={e => setAwayTeamId(e.target.value)}
              className="w-full min-h-[40px] px-2 py-1.5 rounded-lg bg-slate-900 border-2 border-slate-700 text-xs font-bold text-white outline-none"
            >
              {renderDivisionOptions()}
            </select>

            <button
              type="button"
              onClick={() => {
                if (onInspectTeam) {
                  audio.playClick();
                  onInspectTeam(awayTeam);
                }
              }}
              className="w-full flex items-center justify-between gap-2 mt-3 p-2 -mx-2 rounded-lg hover:bg-slate-900 transition text-left group"
              title="Inspect Away Team Roster"
            >
              <div className="flex items-center gap-2">
                <TeamLogo team={awayTeam} size={36} />
                <div>
                  <div className="text-xs font-bold text-white group-hover:text-sky-300 transition">
                    {awayTeam.city} {awayTeam.name}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">{awayTeam.conference} {awayTeam.division}</div>
                </div>
              </div>
              {onInspectTeam && (
                <span className="text-[10px] font-bold text-sky-400 font-mono shrink-0">Roster</span>
              )}
            </button>
          </div>

          {/* Home Team */}
          <div className="retro-card p-4 rounded-xl">
            <label className="text-[10px] text-amber-400 font-pixel uppercase block mb-1">HOME TEAM (YOU)</label>
            <select
              value={homeTeamId}
              onChange={e => setHomeTeamId(e.target.value)}
              className="w-full min-h-[40px] px-2 py-1.5 rounded-lg bg-slate-900 border-2 border-slate-700 text-xs font-bold text-white outline-none"
            >
              {renderDivisionOptions()}
            </select>

            <button
              type="button"
              onClick={() => {
                if (onInspectTeam) {
                  audio.playClick();
                  onInspectTeam(homeTeam);
                }
              }}
              className="w-full flex items-center justify-between gap-2 mt-3 p-2 -mx-2 rounded-lg hover:bg-slate-900 transition text-left group"
              title="Inspect Home Team Roster"
            >
              <div className="flex items-center gap-2">
                <TeamLogo team={homeTeam} size={36} />
                <div>
                  <div className="text-xs font-bold text-white group-hover:text-amber-300 transition">
                    {homeTeam.city} {homeTeam.name}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">{homeTeam.conference} {homeTeam.division}</div>
                </div>
              </div>
              {onInspectTeam && (
                <span className="text-[10px] font-bold text-amber-400 font-mono shrink-0">Roster</span>
              )}
            </button>
          </div>
        </div>

        {/* Match Settings */}
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1">Difficulty</label>
            <select
              value={difficulty}
              onChange={e => setDifficulty(e.target.value as GameDifficulty)}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs font-bold text-white outline-none"
            >
              <option value="Rookie">Rookie</option>
              <option value="Pro">Pro</option>
              <option value="All-Star">All-Star</option>
              <option value="Legend">Legend</option>
            </select>
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Quarter Length</label>
            <select
              value={quarterLength}
              onChange={e => setQuarterLength(Number(e.target.value))}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs font-bold text-white outline-none"
            >
              <option value={1}>1 Minute</option>
              <option value={2}>2 Minutes</option>
              <option value={3}>3 Minutes</option>
              <option value={5}>5 Minutes</option>
            </select>
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Weather</label>
            <select
              value={weather}
              onChange={e => setWeather(e.target.value as WeatherType)}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs font-bold text-white outline-none"
            >
              <option value="CLEAR">Sunny Clear</option>
              <option value="CLOUDY">Overcast</option>
              <option value="RAIN">Rainstorm</option>
              <option value="FOG">Dense Fog</option>
              <option value="WINDY">Gale Winds</option>
              <option value="SNOW">Frozen Snow</option>
              <option value="NIGHT">Night Lights</option>
            </select>
          </div>
        </div>

        {/* Bowl Stage Option */}
        <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
          <div>
            <div className="text-xs font-bold text-white">Super Bowl / Championship Field</div>
            <div className="text-[11px] text-slate-400">Uses the classic NFL shield at the 50-yard line instead of the home team logo</div>
          </div>
          <input
            type="checkbox"
            checked={isSuperBowl}
            onChange={(e) => {
              audio.playClick();
              setIsSuperBowl(e.target.checked);
            }}
            className="w-5 h-5 accent-amber-400 rounded cursor-pointer"
          />
        </label>

        {/* Start Match Button */}
        <button
          onClick={handleStart}
          className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm tracking-wider font-athletic shadow-xl transition"
        >
          NEXT: BALL &amp; STRATEGY SETUP
        </button>
      </div>
    </div>
  );
};
