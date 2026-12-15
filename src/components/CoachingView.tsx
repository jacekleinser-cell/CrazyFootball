import React, { useState } from 'react';
import { Coach, Team } from '../types';
import { audio } from '../utils/audio';
import { formatCrazers } from '../utils/storage';
import { ArrowLeft, Briefcase, Star, Zap, Pencil, Check } from 'lucide-react';

interface CoachingViewProps {
  team: Team;
  crazers: number;
  onSpendCrazers: (cost: number) => boolean;
  onUpdateCoaches: (updatedCoaches: Coach[]) => void;
  onBack: () => void;
}

export const CoachingView: React.FC<CoachingViewProps> = ({
  team,
  crazers,
  onSpendCrazers,
  onUpdateCoaches,
  onBack
}) => {
  const [replacingRole, setReplacingRole] = useState<Coach['role'] | null>(null);
  const [editingHcName, setEditingHcName] = useState(false);
  const [hcNameDraft, setHcNameDraft] = useState('');
  const [notice, setNotice] = useState<{ text: string; type: 'error' | 'success' } | null>(null);

  const getHireCost = (rating: number) => {
    if (rating >= 5) return 150;
    if (rating === 4) return 95;
    return 50;
  };

  const availableHires: Record<Coach['role'], Coach[]> = {
    HEAD_COACH: [
      { id: 'hire-hc-1', name: 'Sean McVay', role: 'HEAD_COACH', rating: 5, perk: 'Play Action Mastery: +5 Big Play Chance', salary: 7.5 },
      { id: 'hire-hc-2', name: 'Mike Vrabel', role: 'HEAD_COACH', rating: 4, perk: 'Grit & Physicality: +4 Tackling & Morale', salary: 5.5 },
      { id: 'hire-hc-3', name: 'Brian Daboll', role: 'HEAD_COACH', rating: 3, perk: 'QB Development: +4 Young QB XP', salary: 3.8 }
    ],
    OFFENSIVE_COORD: [
      { id: 'hire-oc-1', name: 'Kliff Kingsbury', role: 'OFFENSIVE_COORD', rating: 5, perk: 'Air Raid Surge: +5 Pass Yards Per Game', salary: 4.5 },
      { id: 'hire-oc-2', name: 'Arthur Smith', role: 'OFFENSIVE_COORD', rating: 4, perk: 'Heavy Ground Game: +4 Run Block', salary: 3.4 },
      { id: 'hire-oc-3', name: 'Joe Brady', role: 'OFFENSIVE_COORD', rating: 3, perk: 'Redzone Efficiency: +3 TD Conversion', salary: 2.5 }
    ],
    DEFENSIVE_COORD: [
      { id: 'hire-dc-1', name: 'Vic Fangio', role: 'DEFENSIVE_COORD', rating: 5, perk: 'Two-High Shell: +5 Pass Interceptions', salary: 4.8 },
      { id: 'hire-dc-2', name: 'Brian Flores', role: 'DEFENSIVE_COORD', rating: 4, perk: 'Cover 0 All-Out Blitz: +4 Sacks', salary: 3.8 },
      { id: 'hire-dc-3', name: 'Ejiro Evero', role: 'DEFENSIVE_COORD', rating: 3, perk: 'Bend Don\'t Break: +3 Redzone Stops', salary: 2.8 }
    ],
    SPECIAL_TEAMS: [
      { id: 'hire-st-1', name: 'Dave Toub', role: 'SPECIAL_TEAMS', rating: 5, perk: 'All-Pro Kicking: +5 Field Goal Range', salary: 2.5 },
      { id: 'hire-st-2', name: 'John Fassel', role: 'SPECIAL_TEAMS', rating: 4, perk: 'Trick Specialists: +4 Fake Punts & Tackles', salary: 1.9 },
      { id: 'hire-st-3', name: 'Rich Bisaccia', role: 'SPECIAL_TEAMS', rating: 3, perk: 'Safe Returns: -3 Return Fumbles', salary: 1.4 }
    ]
  };

  const handleHireCoach = (newCoach: Coach) => {
    const cost = getHireCost(newCoach.rating);
    if (!onSpendCrazers(cost)) {
      audio.playClick();
      setNotice({
        text: `Need ${cost} Crazers to hire ${newCoach.name} (you have ${formatCrazers(crazers)}).`,
        type: 'error'
      });
      return;
    }

    audio.playSelect();
    const updated = team.coaches.map(c => (c.role === newCoach.role ? newCoach : c));
    onUpdateCoaches(updated);
    setReplacingRole(null);
    setNotice({
      text: `Hired ${newCoach.name} (${newCoach.rating}-Star) for ${cost} Crazers!`,
      type: 'success'
    });
  };

  return (
    <div className="w-full max-w-6xl mx-auto flex flex-col gap-6 p-6 bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-2xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <button
            onClick={() => { audio.playClick(); onBack(); }}
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-orange-400" />
              <h1 className="text-2xl font-black font-athletic text-white">COACHING STAFF</h1>
            </div>
            <div className="text-xs text-slate-400">
              Hire elite coordinators using Crazers to unlock strategic team perks
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/40 text-xs">
          <Zap className="w-4 h-4 text-amber-400" />
          <strong className="text-amber-200 font-mono">{formatCrazers(crazers)} CRAZERS</strong>
        </div>
      </div>

      {notice && (
        <div className={`px-4 py-2.5 rounded-xl border text-xs font-bold ${
          notice.type === 'success'
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
        }`}>
          {notice.text}
        </div>
      )}

      {/* Staff Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {team.coaches.map(coach => (
          <div
            key={coach.id}
            className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-amber-400 font-pixel uppercase">
                  {coach.role.replace('_', ' ')}
                </span>
                <div className="flex items-center gap-0.5 text-amber-400">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={`w-3.5 h-3.5 ${i < coach.rating ? 'fill-current' : 'opacity-20'}`}
                    />
                  ))}
                </div>
              </div>

              {coach.role === 'HEAD_COACH' && editingHcName ? (
                <div className="flex items-center gap-2 mt-1.5">
                  <input
                    type="text"
                    value={hcNameDraft}
                    onChange={e => setHcNameDraft(e.target.value)}
                    placeholder="Enter Head Coach Name"
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-amber-400 text-sm font-bold text-white outline-none"
                  />
                  <button
                    onClick={() => {
                      const trimmed = hcNameDraft.trim();
                      if (!trimmed) return;
                      audio.playSelect();
                      const updated = team.coaches.map(c =>
                        c.role === 'HEAD_COACH' ? { ...c, name: trimmed } : c
                      );
                      onUpdateCoaches(updated);
                      setEditingHcName(false);
                      setNotice({ text: `Head Coach updated to ${trimmed} across your franchise!`, type: 'success' });
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 mt-1">
                  <div className="font-bold text-lg text-white">{coach.name}</div>
                  {coach.role === 'HEAD_COACH' && (
                    <button
                      onClick={() => {
                        audio.playClick();
                        setHcNameDraft(coach.name);
                        setEditingHcName(true);
                      }}
                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold flex items-center gap-1"
                      title="Rename Head Coach"
                    >
                      <Pencil className="w-3 h-3 text-amber-400" />
                      <span>Rename</span>
                    </button>
                  )}
                </div>
              )}
              <div className="text-xs text-slate-400 mt-0.5">Salary: ${coach.salary}M / year</div>

              {/* Perk Box */}
              <div className="mt-3 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                <div className="text-slate-400 text-[10px] uppercase font-pixel">ACTIVE PERK</div>
                <div className="font-semibold text-emerald-300 mt-1">{coach.perk}</div>
              </div>
            </div>

            <button
              onClick={() => { setNotice(null); setReplacingRole(coach.role); }}
              className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold font-athletic transition"
            >
              HIRE REPLACEMENT (CRAZERS)
            </button>
          </div>
        ))}
      </div>

      {/* Hire Coordinator Modal */}
      {replacingRole && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-lg font-bold font-athletic text-white">
                  AVAILABLE {replacingRole.replace('_', ' ')} CANDIDATES
                </h3>
                <div className="text-xs text-amber-300 font-mono">Balance: {formatCrazers(crazers)} Crazers</div>
              </div>
              <button
                onClick={() => setReplacingRole(null)}
                className="px-3 py-1 rounded bg-slate-800 text-xs text-slate-300"
              >
                Cancel
              </button>
            </div>

            <div className="space-y-3">
              {availableHires[replacingRole].map(candidate => {
                const cost = getHireCost(candidate.rating);
                return (
                  <div
                    key={candidate.id}
                    className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-white text-sm">{candidate.name}</div>
                      <div className="flex items-center gap-1 text-amber-400 my-1">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3 h-3 ${i < candidate.rating ? 'fill-current' : 'opacity-20'}`}
                          />
                        ))}
                      </div>
                      <div className="text-xs text-emerald-400 font-medium">{candidate.perk}</div>
                      <div className="text-[11px] text-slate-400 font-mono mt-0.5">${candidate.salary}M / yr</div>
                    </div>

                    <button
                      disabled={crazers < cost}
                      onClick={() => handleHireCoach(candidate)}
                      className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-black text-xs font-athletic flex items-center gap-1 transition shrink-0"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>{cost} CRAZERS</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
