import React, { useState } from 'react';
import { Team, Player, Position } from '../types';
import { audio } from '../utils/audio';
import { formatPlayerName } from '../utils/storage';
import { DollarSign, FileText, AlertTriangle, Check, X, Shield, Clock, TrendingUp, UserMinus } from 'lucide-react';
import confetti from 'canvas-confetti';

interface ContractModalProps {
  team: Team;
  onUpdateTeam: (updatedTeam: Team) => void;
  onClose: () => void;
}

export const ContractModal: React.FC<ContractModalProps> = ({
  team,
  onUpdateTeam,
  onClose
}) => {
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [extendYears, setExtendYears] = useState<number>(2);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const capLimit = team.salaryCap || 300;
  const currentPayroll = team.roster.reduce((sum, p) => sum + (p.contractSalary || 0), 0);
  const currentCapSpace = +(capLimit - currentPayroll).toFixed(1);

  // Sort: 0 years (expired) first, then 1 year (contract year), then by overall
  const sortedRoster = [...team.roster].sort((a, b) => {
    const aUrgency = a.contractYears <= 0 ? 0 : a.contractYears === 1 ? 1 : 2;
    const bUrgency = b.contractYears <= 0 ? 0 : b.contractYears === 1 ? 1 : 2;
    if (aUrgency !== bUrgency) return aUrgency - bUrgency;
    return b.overall - a.overall;
  });

  const expiringCount = team.roster.filter(p => p.contractYears <= 1).length;

  const calculateProposedSalary = (player: Player): number => {
    const base = Math.max(1.5, (player.overall - 52) * 0.48);
    const posMultiplier =
      player.position === 'QB' ? 1.35
      : (player.position === 'WR' || player.position === 'DE' || player.position === 'CB') ? 1.15
      : (player.position === 'K' || player.position === 'P') ? 0.35
      : 1.0;
    const ageMultiplier = player.age >= 34 ? 0.75 : player.age <= 25 ? 1.08 : 1.0;
    return +Math.max(1.2, Math.min(48, base * posMultiplier * ageMultiplier)).toFixed(1);
  };

  const handleConfirmExtension = (player: Player) => {
    const newSalary = calculateProposedSalary(player);
    const salaryDelta = newSalary - (player.contractSalary || 0);
    const newPayroll = +(currentPayroll + salaryDelta).toFixed(1);

    if (newPayroll > capLimit) {
      audio.playWhistle();
      return;
    }

    audio.playSelect();
    confetti({
      particleCount: 50,
      spread: 60,
      origin: { y: 0.6 }
    });

    const updatedRoster = team.roster.map(p => {
      if (p.id === player.id) {
        return {
          ...p,
          contractYears: p.contractYears + extendYears,
          contractSalary: newSalary
        };
      }
      return p;
    });

    onUpdateTeam({
      ...team,
      roster: updatedRoster
    });

    setSuccessMessage(`Successfully re-signed ${formatPlayerName(player)} to a ${extendYears}-year extension at $${newSalary}M/yr!`);
    setSelectedPlayer(null);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const handleReleasePlayer = (player: Player) => {
    if (team.roster.length <= 16) {
      audio.playWhistle();
      return;
    }
    audio.playClick();
    const updatedRoster = team.roster.filter(p => p.id !== player.id);
    onUpdateTeam({
      ...team,
      roster: updatedRoster
    });
    setSuccessMessage(`Released ${formatPlayerName(player)}. Freed $${player.contractSalary}M in salary cap space.`);
    setSelectedPlayer(null);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-4xl bg-slate-900 border-2 border-slate-700 rounded-2xl shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-slate-950 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <div className="text-[10px] font-mono text-amber-400 uppercase tracking-widest">
                FRANCHISE CONTRACTS &amp; SALARY CAP
              </div>
              <h2 className="text-lg sm:text-xl font-black font-athletic text-white">
                Player Contract Management
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              audio.playClick();
              onClose();
            }}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
            aria-label="Close contract modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Salary Cap Status Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-950/70 border-b border-slate-800 text-xs tabular-nums">
          <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-slate-400 text-[10px] uppercase font-pixel">Salary Cap</div>
            <div className="text-lg font-black font-athletic text-white mt-0.5">${capLimit}M</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-slate-400 text-[10px] uppercase font-pixel">Total Payroll</div>
            <div className="text-lg font-black font-athletic text-amber-300 mt-0.5">${currentPayroll.toFixed(1)}M</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-slate-400 text-[10px] uppercase font-pixel">Cap Room</div>
            <div className={`text-lg font-black font-athletic mt-0.5 ${currentCapSpace >= 10 ? 'text-emerald-400' : currentCapSpace > 0 ? 'text-amber-300' : 'text-rose-400'}`}>
              ${currentCapSpace}M
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-slate-400 text-[10px] uppercase font-pixel">Expiring Contracts</div>
            <div className="text-lg font-black font-athletic text-rose-400 mt-0.5">{expiringCount} Players</div>
          </div>
        </div>

        {/* Success Alert */}
        {successMessage && (
          <div className="mx-4 mt-3 p-3 rounded-xl bg-emerald-950/80 border border-emerald-500/70 text-emerald-200 text-xs font-bold flex items-center gap-2 shadow">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Body Roster List */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-2">
          {sortedRoster.map(player => {
            const isExpiring = player.contractYears <= 1;
            const isExpired = player.contractYears <= 0;
            const proposedSalary = calculateProposedSalary(player);
            const isSelected = selectedPlayer?.id === player.id;
            const salaryDelta = proposedSalary - (player.contractSalary || 0);
            const canAfford = currentCapSpace >= salaryDelta;

            return (
              <div
                key={player.id}
                className={`p-3 rounded-xl border transition ${
                  isExpired
                    ? 'bg-rose-950/40 border-rose-500/80 shadow-md'
                    : isExpiring
                      ? 'bg-amber-950/25 border-amber-500/60'
                      : 'bg-slate-950/60 border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-lg bg-slate-800 flex items-center justify-center font-bold text-xs font-athletic text-amber-400 border border-slate-700 shrink-0">
                      {player.position}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-white truncate">
                          #{player.number} {formatPlayerName(player)}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-slate-400">
                          {player.overall} OVR · Age {player.age}
                        </span>
                        {isExpired && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white font-pixel text-[8px] font-black uppercase">
                            EXPIRED
                          </span>
                        )}
                        {!isExpired && isExpiring && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-pixel text-[8px] font-black uppercase">
                            CONTRACT YEAR
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                        Current: <strong className="text-slate-200">${player.contractSalary}M/yr</strong> ·
                        Years Left: <strong className={isExpiring ? 'text-amber-300 font-bold' : 'text-slate-200'}>{player.contractYears}y</strong>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        audio.playClick();
                        setSelectedPlayer(isSelected ? null : player);
                      }}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-lg font-athletic font-bold text-xs transition cursor-pointer ${
                        isSelected
                          ? 'bg-slate-800 text-white border border-slate-700'
                          : isExpiring
                            ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 font-black'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                      }`}
                    >
                      {isSelected ? 'CANCEL' : isExpiring ? 'OFFER EXTENSION' : 'RE-STRUCTURE'}
                    </button>
                    {team.roster.length > 18 && (
                      <button
                        type="button"
                        onClick={() => handleReleasePlayer(player)}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/80 border border-slate-800 hover:border-rose-500 text-slate-400 hover:text-rose-300 text-xs transition cursor-pointer"
                        title="Release to free cap space"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Extension Negotiation Drawer */}
                {isSelected && (
                  <div className="mt-3 pt-3 border-t border-slate-800 bg-slate-900/80 p-3 rounded-lg space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="text-slate-300 font-semibold">
                          Contract Negotiation for {formatPlayerName(player)}
                        </div>
                        <div className="text-slate-400 text-[11px] mt-0.5">
                          Market Asking Salary: <strong className="text-emerald-400 font-mono">${proposedSalary}M/yr</strong>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-400 font-pixel">TERM:</span>
                        {[1, 2, 3, 4].map(yr => (
                          <button
                            key={yr}
                            onClick={() => { audio.playClick(); setExtendYears(yr); }}
                            className={`min-h-[32px] px-2.5 py-1 rounded text-xs font-mono font-bold transition cursor-pointer ${
                              extendYears === yr
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-slate-800 text-slate-300 border border-slate-700'
                            }`}
                          >
                            +{yr} Yr{yr > 1 ? 's' : ''}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-800/80 text-xs">
                      <div className="tabular-nums">
                        <span className="text-slate-400">Cap Space After Extension: </span>
                        <strong className={canAfford ? 'text-emerald-400 font-mono font-bold' : 'text-rose-400 font-mono font-bold'}>
                          ${(currentCapSpace - salaryDelta).toFixed(1)}M
                        </strong>
                        {!canAfford && (
                          <span className="ml-2 text-rose-400 font-bold">
                            ⚠️ (Exceeds Salary Cap!)
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => handleConfirmExtension(player)}
                        className={`min-h-[38px] px-5 py-2 rounded-xl font-athletic font-black text-xs transition cursor-pointer ${
                          canAfford
                            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md'
                            : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                        }`}
                      >
                        SIGN EXTENSION (${proposedSalary}M / {extendYears}Y)
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-950 border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={() => {
              audio.playSelect();
              onClose();
            }}
            className="min-h-[42px] px-6 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-athletic font-bold text-xs transition cursor-pointer"
          >
            DONE
          </button>
        </div>
      </div>
    </div>
  );
};
