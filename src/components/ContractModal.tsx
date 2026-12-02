import React, { useState } from 'react';
import { Team, Player, TeamStanding } from '../types';
import { audio } from '../utils/audio';
import { formatPlayerName } from '../utils/storage';
import { FileText, Check, X, TrendingUp, UserMinus, Minus, Plus, MessageSquare } from 'lucide-react';
import confetti from 'canvas-confetti';

interface ContractModalProps {
  team: Team;
  teamStanding?: TeamStanding;
  onUpdateTeam: (updatedTeam: Team) => void;
  onClose: () => void;
}

export const ContractModal: React.FC<ContractModalProps> = ({
  team,
  teamStanding,
  onUpdateTeam,
  onClose
}) => {
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [extendYears, setExtendYears] = useState<number>(2);
  const [offeredSalary, setOfferedSalary] = useState<number>(5.0);
  const [negotiationMsg, setNegotiationMsg] = useState<{ accepted: boolean; quote: string; detail: string } | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const capLimit = team.salaryCap || 300;
  const currentPayroll = team.roster.reduce((sum, p) => sum + (p.contractSalary || 0), 0);
  const currentCapSpace = +(capLimit - currentPayroll).toFixed(1);

  const gamesPlayed = teamStanding ? teamStanding.wins + teamStanding.losses + teamStanding.ties : 0;
  const teamWinPct = gamesPlayed > 0 && teamStanding
    ? (teamStanding.wins + teamStanding.ties * 0.5) / gamesPlayed
    : 0.5;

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
    const ageMultiplier = player.age >= 34 ? 0.75 : player.age >= 31 ? 0.88 : player.age <= 25 ? 1.08 : 1.0;
    return +Math.max(1.2, Math.min(48, base * posMultiplier * ageMultiplier)).toFixed(1);
  };

  // Compute the player's true reservation floor & 5 clear reasons salary raises or lowers
  const evaluatePlayerNegotiation = (player: Player, years: number) => {
    const marketAsk = calculateProposedSalary(player);

    // 1) Overall rating pressure
    const ovrImpact = player.overall >= 88 ? '+12% Superstar Premium' : player.overall < 74 ? '-10% Depth Discount' : 'Market Tier';
    // 2) Position scarcity
    const posImpact =
      player.position === 'QB' ? '+35% QB Premium'
      : (player.position === 'WR' || player.position === 'DE' || player.position === 'CB') ? '+15% Skill/Edge Demand'
      : (player.position === 'K' || player.position === 'P') ? '-65% Specialist Rate'
      : 'Standard Positional Rate';
    // 3) Age & longevity
    const ageImpact = player.age >= 34 ? '-25% Veteran Twilight' : player.age >= 31 ? '-12% Veteran Age Curve' : player.age <= 25 ? '+8% Rising Prime' : 'Prime Years (Even)';
    // 4) Contract length / security factor (longer deals allow slightly lower AAV)
    const termMult = years >= 5 ? 0.91 : years === 4 ? 0.94 : years === 3 ? 0.97 : years === 1 ? 1.04 : 1.0;
    const termImpact =
      years >= 4
        ? `${years} Yrs Long-Term Security (-${Math.round((1 - termMult) * 100)}% AAV accepted)`
        : years === 1
          ? '1 Yr Prove-It Deal (+4% AAV demanded)'
          : `${years} Yrs Standard Term`;
    // 5) Team record & player morale factor
    const morale = player.morale ?? 80;
    let recordMoraleMult = 1.0;
    if (gamesPlayed >= 3 && teamWinPct >= 0.625) recordMoraleMult -= 0.05;
    else if (gamesPlayed >= 3 && teamWinPct <= 0.35) recordMoraleMult += 0.06;
    if (morale >= 85) recordMoraleMult -= 0.04;
    else if (morale < 60) recordMoraleMult += 0.07;

    const recordImpact =
      recordMoraleMult < 0.98
        ? `${gamesPlayed >= 3 && teamWinPct >= 0.6 ? 'Contender' : 'High Morale'} Discount (${Math.round((recordMoraleMult - 1) * 100)}%)`
        : recordMoraleMult > 1.02
          ? `Low Record/Morale Premium (+${Math.round((recordMoraleMult - 1) * 100)}%)`
          : 'Neutral Club Prestige';

    const adjustedAsk = +Math.max(1.0, marketAsk * termMult * recordMoraleMult).toFixed(1);
    const minAcceptFloor = +Math.max(1.0, adjustedAsk * 0.9).toFixed(1);

    return {
      marketAsk,
      adjustedAsk,
      minAcceptFloor,
      reasons: [
        { label: '1. OVR Rating', value: `${player.overall} OVR (${ovrImpact})` },
        { label: '2. Position Value', value: `${player.position} (${posImpact})` },
        { label: '3. Age Curve', value: `Age ${player.age} (${ageImpact})` },
        { label: '4. Term Length', value: termImpact },
        { label: '5. Team Record & Morale', value: `${morale}% Morale · ${recordImpact}` }
      ]
    };
  };

  const openNegotiationDrawer = (player: Player) => {
    const ask = calculateProposedSalary(player);
    setSelectedPlayer(player);
    setExtendYears(player.contractYears <= 0 ? 3 : 2);
    setOfferedSalary(ask);
    setNegotiationMsg(null);
  };

  const handleSubmitOffer = (player: Player) => {
    const salaryDelta = +(offeredSalary - (player.contractSalary || 0)).toFixed(1);
    const newPayroll = +(currentPayroll + salaryDelta).toFixed(1);

    if (newPayroll > capLimit) {
      audio.playWhistle();
      setNegotiationMsg({
        accepted: false,
        quote: 'Deal blocked by Salary Cap limit.',
        detail: `You need $${(newPayroll - capLimit).toFixed(1)}M more cap room or expand cap in the Crazers Shop.`
      });
      return;
    }

    const evalRes = evaluatePlayerNegotiation(player, extendYears);
    if (offeredSalary < evalRes.minAcceptFloor) {
      audio.playWhistle();
      const gap = +(evalRes.minAcceptFloor - offeredSalary).toFixed(1);
      setNegotiationMsg({
        accepted: false,
        quote: `"$${offeredSalary}M/yr for ${extendYears} yr${extendYears > 1 ? 's' : ''} is too low for my market value."`,
        detail: `Offer rejected! Come up by ~$${gap}M/yr (aim near $${evalRes.adjustedAsk}M/yr) or add contract years (4–5 Yrs) for lower annual pay.`
      });
      return;
    }

    audio.playSelect();
    confetti({
      particleCount: 55,
      spread: 65,
      origin: { y: 0.6 }
    });

    const moraleBump = offeredSalary >= evalRes.adjustedAsk ? 5 : 2;
    const updatedRoster = team.roster.map(p => {
      if (p.id === player.id) {
        const baseYears = Math.max(0, p.contractYears);
        return {
          ...p,
          contractYears: baseYears + extendYears,
          contractSalary: +offeredSalary.toFixed(1),
          morale: Math.min(100, (p.morale ?? 80) + moraleBump)
        };
      }
      return p;
    });

    onUpdateTeam({
      ...team,
      roster: updatedRoster
    });

    setSuccessMessage(
      `ACCEPTED! ${formatPlayerName(player)} signed a ${extendYears}-year deal at $${offeredSalary.toFixed(1)}M/yr!`
    );
    setSelectedPlayer(null);
    setNegotiationMsg(null);
    setTimeout(() => setSuccessMessage(null), 4500);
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
                FRANCHISE CONTRACTS &amp; NEGOTIATIONS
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
            const isSelected = selectedPlayer?.id === player.id;
            const evalRes = isSelected ? evaluatePlayerNegotiation(player, extendYears) : null;
            const salaryDelta = +((isSelected ? offeredSalary : player.contractSalary) - (player.contractSalary || 0)).toFixed(1);
            const canAfford = currentCapSpace >= salaryDelta;
            const maxSliderSalary = evalRes ? Math.max(55, Math.ceil(evalRes.marketAsk * 1.45)) : 55;
            const dealStatus = evalRes
              ? offeredSalary >= evalRes.adjustedAsk
                ? { label: 'LIKELY ACCEPT', cls: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/40' }
                : offeredSalary >= evalRes.minAcceptFloor
                  ? { label: 'FAIR / BORDERLINE', cls: 'text-amber-300 bg-amber-500/15 border-amber-500/40' }
                  : { label: 'TOO LOW (REJECT RISK)', cls: 'text-rose-300 bg-rose-500/15 border-rose-500/40' }
              : null;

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
                        if (isSelected) {
                          setSelectedPlayer(null);
                          setNegotiationMsg(null);
                        } else {
                          openNegotiationDrawer(player);
                        }
                      }}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-lg font-athletic font-bold text-xs transition cursor-pointer ${
                        isSelected
                          ? 'bg-slate-800 text-white border border-slate-700'
                          : isExpiring
                            ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 font-black'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                      }`}
                    >
                      {isSelected ? 'CANCEL' : isExpiring ? 'NEGOTIATE DEAL' : 'RE-STRUCTURE'}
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
                {isSelected && evalRes && dealStatus && (
                  <div className="mt-3 pt-3 border-t border-slate-800 bg-slate-900/90 p-3.5 rounded-xl space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="text-slate-200 font-bold">
                          Contract Offer to {formatPlayerName(player)}
                        </div>
                        <div className="text-slate-400 text-[11px] mt-0.5 tabular-nums">
                          Base Market Ask: <strong className="text-slate-200 font-mono">${evalRes.marketAsk}M/yr</strong> · Adjusted Target ({extendYears}Y):{' '}
                          <strong className="text-emerald-400 font-mono">${evalRes.adjustedAsk}M/yr</strong>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[10px] text-slate-400 font-pixel mr-1">YEARS:</span>
                        {[1, 2, 3, 4, 5].map(yr => (
                          <button
                            key={yr}
                            type="button"
                            onClick={() => {
                              audio.playClick();
                              setExtendYears(yr);
                              setNegotiationMsg(null);
                            }}
                            className={`min-h-[32px] px-2.5 py-1 rounded text-xs font-mono font-bold transition cursor-pointer ${
                              extendYears === yr
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-slate-800 text-slate-300 border border-slate-700 hover:border-slate-500'
                            }`}
                          >
                            +{yr}Y
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Interactive Raise / Lower Salary Controls */}
                    <div className="p-3 rounded-lg bg-slate-950/80 border border-slate-800 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-pixel text-amber-400">YOUR SALARY OFFER:</span>
                          <span className="text-base font-black font-mono text-white tabular-nums">
                            ${offeredSalary.toFixed(1)}M / YR
                          </span>
                        </div>
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${dealStatus.cls}`}>
                          {dealStatus.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            audio.playClick();
                            setOfferedSalary(s => +Math.max(1.0, s - 0.5).toFixed(1));
                            setNegotiationMsg(null);
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/50 text-xs font-mono font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                          <span>$0.5M</span>
                        </button>

                        <input
                          type="range"
                          min={1.0}
                          max={maxSliderSalary}
                          step={0.5}
                          value={offeredSalary}
                          onChange={e => {
                            setOfferedSalary(parseFloat(e.target.value));
                            setNegotiationMsg(null);
                          }}
                          className="flex-1 accent-amber-400 cursor-pointer"
                        />

                        <button
                          type="button"
                          onClick={() => {
                            audio.playClick();
                            setOfferedSalary(s => +Math.min(maxSliderSalary, s + 0.5).toFixed(1));
                            setNegotiationMsg(null);
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg bg-slate-800 hover:bg-emerald-500/20 border border-slate-700 hover:border-emerald-500/50 text-xs font-mono font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>$0.5M</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            audio.playClick();
                            setOfferedSalary(evalRes.adjustedAsk);
                            setNegotiationMsg(null);
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                        >
                          MATCH ASK
                        </button>
                      </div>
                    </div>

                    {/* 5 Reasons Salary Raises or Lowers Breakdown */}
                    <div className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800/90 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[9px] font-pixel text-amber-300 uppercase">
                        <TrendingUp className="w-3 h-3" />
                        <span>5 REASONS SALARY CHANGES (RAISE OR LOWER)</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                        {evalRes.reasons.map(r => (
                          <div key={r.label} className="flex items-center justify-between gap-2 border-b border-slate-800/50 pb-0.5">
                            <span className="text-slate-400 font-semibold">{r.label}:</span>
                            <span className="text-slate-200 font-mono text-[10px] text-right truncate">{r.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Player Rejection / Feedback Banner */}
                    {negotiationMsg && !negotiationMsg.accepted && (
                      <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-500/60 text-xs space-y-0.5">
                        <div className="flex items-center gap-1.5 font-bold text-rose-300">
                          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                          <span>{negotiationMsg.quote}</span>
                        </div>
                        <div className="text-[11px] text-rose-200/90">{negotiationMsg.detail}</div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-800/80 text-xs">
                      <div className="tabular-nums">
                        <span className="text-slate-400">Cap Space After Deal: </span>
                        <strong className={canAfford ? 'text-emerald-400 font-mono font-bold' : 'text-rose-400 font-mono font-bold'}>
                          ${(currentCapSpace - salaryDelta).toFixed(1)}M
                        </strong>
                        {!canAfford && (
                          <span className="ml-2 text-rose-400 font-bold">
                            (Exceeds Salary Cap)
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => handleSubmitOffer(player)}
                        className={`min-h-[38px] px-5 py-2 rounded-xl font-athletic font-black text-xs transition cursor-pointer ${
                          canAfford
                            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md'
                            : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                        }`}
                      >
                        SUBMIT OFFER (${offeredSalary.toFixed(1)}M / {extendYears}Y)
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
