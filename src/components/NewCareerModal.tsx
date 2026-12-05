import React, { useState, useMemo } from 'react';
import { INITIAL_TEAMS } from '../data/teams';
import { CONFERENCE_DIVISIONS } from '../franchise/schedule';
import { GameDifficulty } from '../types';
import { listSaveSlots } from '../utils/storage';
import { audio } from '../utils/audio';
import { ArrowLeft, AlertCircle } from 'lucide-react';

interface NewCareerModalProps {
  initialSlotId?: number;
  defaultQuarterLength?: number;
  onConfirm: (slotId: number, teamId: string, coachName: string, difficulty: GameDifficulty, quarterLength: number) => void;
  onCancel: () => void;
}

export const NewCareerModal: React.FC<NewCareerModalProps> = ({
  initialSlotId = 1,
  defaultQuarterLength = 3,
  onConfirm,
  onCancel
}) => {
  const getTeamHcName = (teamId: string) =>
    INITIAL_TEAMS.find(t => t.id === teamId)?.coaches.find(c => c.role === 'HEAD_COACH')?.name || 'Head Coach';

  const slotsMeta = useMemo(() => listSaveSlots(), []);
  const [selectedSlotId, setSelectedSlotId] = useState(() => {
    const requested = slotsMeta.find(s => s.slotId === initialSlotId);
    if (requested && requested.empty) return initialSlotId;
    const firstEmpty = slotsMeta.find(s => s.empty);
    return firstEmpty ? firstEmpty.slotId : initialSlotId;
  });
  const [selectedTeamId, setSelectedTeamId] = useState(INITIAL_TEAMS[0].id);
  const [coachName, setCoachName] = useState(() => getTeamHcName(INITIAL_TEAMS[0].id));
  const [hasCustomCoachName, setHasCustomCoachName] = useState(false);
  const [difficulty, setDifficulty] = useState<GameDifficulty>('Pro');
  const [quarterLength, setQuarterLength] = useState<number>(
    [1, 2, 3, 5].includes(defaultQuarterLength) ? defaultQuarterLength : 3
  );
  const [confFilter, setConfFilter] = useState<'AFC' | 'NFC'>('AFC');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedSlotMeta = slotsMeta.find(s => s.slotId === selectedSlotId);
  const chosenTeam = INITIAL_TEAMS.find(t => t.id === selectedTeamId) || INITIAL_TEAMS[0];
  const teamActualHc = getTeamHcName(selectedTeamId);

  const handleSelectTeam = (teamId: string) => {
    audio.playClick();
    setSelectedTeamId(teamId);
    if (!hasCustomCoachName) {
      setCoachName(getTeamHcName(teamId));
    }
  };

  const handleStart = () => {
    if (!coachName.trim()) {
      setErrorMsg('Please enter a Head Coach name to launch your dynasty.');
      return;
    }
    setErrorMsg(null);
    audio.playSelect();
    onConfirm(selectedSlotId, selectedTeamId, coachName.trim(), difficulty, quarterLength);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/92 flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div className="retro-panel bg-slate-900 border-2 border-slate-700 rounded-2xl max-w-4xl w-full p-5 sm:p-6 flex flex-col gap-5 my-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b-2 border-slate-800">
          <div className="flex items-center gap-3">
            <button
              onClick={onCancel}
              className="retro-btn-dark min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h2 className="text-2xl font-black font-athletic text-white">NEW FRANCHISE CAREER</h2>
              <div className="text-xs text-slate-400">
                Sorted by Conference &amp; Division · Choose your franchise, coach &amp; difficulty
              </div>
            </div>
          </div>

          {/* Slot selector */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400">Save Slot:</span>
            <div className="flex flex-wrap gap-1.5">
              {slotsMeta.map(meta => (
                <button
                  key={meta.slotId}
                  onClick={() => { audio.playClick(); setSelectedSlotId(meta.slotId); }}
                  className={`min-h-[36px] px-2.5 rounded-lg font-pixel text-[10px] font-bold transition flex items-center gap-1.5 ${
                    selectedSlotId === meta.slotId
                      ? 'bg-amber-400 text-slate-950 shadow'
                      : 'bg-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  <span>#{meta.slotId}</span>
                  <span className={`font-sans text-[10px] font-bold ${
                    selectedSlotId === meta.slotId ? 'text-slate-900' : meta.empty ? 'text-emerald-400' : 'text-amber-300'
                  }`}>
                    {meta.empty ? 'Empty' : meta.teamAbbr}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {selectedSlotMeta && !selectedSlotMeta.empty && (
          <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Notice: <strong>Slot #{selectedSlotMeta.slotId}</strong> currently holds{' '}
              <strong>{selectedSlotMeta.teamCity} {selectedSlotMeta.teamName} ({selectedSlotMeta.record})</strong>. Starting here will replace only Slot #{selectedSlotMeta.slotId}.
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Coach Details, Difficulty & Quarter Length */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-slate-300">Head Coach Name</label>
              {hasCustomCoachName && coachName.trim() !== teamActualHc && (
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setCoachName(teamActualHc);
                    setHasCustomCoachName(false);
                  }}
                  className="text-[10px] text-amber-400 hover:text-amber-300 font-bold"
                >
                  Use {chosenTeam.abbreviation} Coach ({teamActualHc})
                </button>
              )}
            </div>
            <input
              type="text"
              value={coachName}
              onChange={e => {
                setCoachName(e.target.value);
                setHasCustomCoachName(true);
                if (errorMsg) setErrorMsg(null);
              }}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border-2 border-slate-800 text-sm font-bold text-white outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-300 block mb-1">League Difficulty</label>
            <div className="grid grid-cols-4 gap-2">
              {(['Rookie', 'Pro', 'All-Star', 'Legend'] as GameDifficulty[]).map(d => (
                <button
                  key={d}
                  onClick={() => { audio.playClick(); setDifficulty(d); }}
                  className={`min-h-[44px] py-2 rounded-xl text-xs font-bold font-athletic transition ${
                    difficulty === d
                      ? 'bg-amber-400 text-slate-950 shadow-md font-black'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-300 block mb-1">Quarter Length</label>
            <div className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 5].map(mins => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => { audio.playClick(); setQuarterLength(mins); }}
                  className={`min-h-[44px] py-2 rounded-xl text-xs font-bold font-mono transition ${
                    quarterLength === mins
                      ? 'bg-amber-400 text-slate-950 shadow-md font-black'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Conference Selector */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t-2 border-slate-800">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-400 font-pixel mr-2">
            SELECT FRANCHISE
          </span>
          <button
            onClick={() => { audio.playClick(); setConfFilter('AFC'); }}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-bold font-athletic tracking-wide transition ${
              confFilter === 'AFC' ? 'bg-amber-400 text-slate-950 shadow' : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            AFC CONFERENCE
          </button>
          <button
            onClick={() => { audio.playClick(); setConfFilter('NFC'); }}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-bold font-athletic tracking-wide transition ${
              confFilter === 'NFC' ? 'bg-amber-400 text-slate-950 shadow' : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            NFC CONFERENCE
          </button>
        </div>

        {/* Teams Grouped Cleanly By Division (EAST, NORTH, SOUTH, WEST) */}
        <div className="space-y-4 max-h-80 overflow-y-auto pr-1">
          {CONFERENCE_DIVISIONS.map(division => {
            const divTeams = INITIAL_TEAMS.filter(
              t => t.conference === confFilter && t.division === division
            );
            return (
              <div key={division} className="space-y-2">
                <div className="flex items-center justify-between px-2.5 py-1 rounded bg-slate-950 border border-slate-800">
                  <span className="font-pixel text-[10px] text-amber-400 tracking-wider">
                    {confFilter} {division}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">4 TEAMS</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {divTeams.map(t => {
                    const isSelected = selectedTeamId === t.id;
                    const hc = t.coaches.find(c => c.role === 'HEAD_COACH')?.name || 'Coach';
                    return (
                      <div
                        key={t.id}
                        onClick={() => handleSelectTeam(t.id)}
                        className={`p-3 rounded-xl border-2 cursor-pointer transition flex flex-col justify-between gap-2 ${
                          isSelected
                            ? 'border-amber-400 bg-amber-500/15 shadow-md'
                            : 'border-slate-800 bg-slate-950/80 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div
                            className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs font-athletic shadow"
                            style={{ backgroundColor: t.colors.primary, color: t.colors.text }}
                          >
                            {t.abbreviation}
                          </div>
                          <span className="text-[9px] text-slate-400 font-pixel uppercase">{t.division}</span>
                        </div>

                        <div>
                          <div className="font-bold text-sm text-white truncate">{t.city} {t.name}</div>
                          <div className="text-[11px] text-amber-300/90 font-mono truncate">HC: {hc}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Start Button */}
        <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-300">
            Selected: <strong className="text-amber-400 font-bold">{chosenTeam.city} {chosenTeam.name}</strong> ({chosenTeam.conference} {chosenTeam.division}) · HC: <strong className="text-white">{coachName || teamActualHc}</strong>
          </div>

          <button
            onClick={handleStart}
            className="px-8 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm tracking-wider font-athletic transition shadow-xl"
          >
            START FRANCHISE DYNASTY
          </button>
        </div>
      </div>
    </div>
  );
};

