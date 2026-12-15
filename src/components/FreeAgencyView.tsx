import React, { useState, useEffect, useRef } from 'react';
import { Player, Team, Position, MAX_ROSTER_SIZE, CareerSaveData } from '../types';
import { generatePlayer } from '../data/teams';
import { audio } from '../utils/audio';
import { formatPlayerName, formatCrazers } from '../utils/storage';
import { ArrowLeft, DollarSign, UserPlus, Zap, Sparkles, Users } from 'lucide-react';

interface FreeAgencyViewProps {
  team: Team;
  crazers: number;
  season?: number;
  week?: number;
  persistedPool?: CareerSaveData['freeAgentPool'];
  onUpdatePool?: (pool: CareerSaveData['freeAgentPool']) => void;
  onSpendCrazers: (cost: number) => boolean;
  onSignPlayer: (player: Player) => void;
  onBack: () => void;
}

function generateWeeklyFreeAgentPool(): Player[] {
  const list: Player[] = [];
  const positions: Position[] = ['QB', 'RB', 'WR', 'WR', 'TE', 'OL', 'OL', 'DE', 'DT', 'LB', 'CB', 'CB', 'S', 'K', 'P'];
  positions.forEach(pos => {
    const tier = 70 + Math.floor(Math.random() * 14);
    list.push(generatePlayer(pos, tier));
  });
  return list.sort((a, b) => b.overall - a.overall);
}

export const FreeAgencyView: React.FC<FreeAgencyViewProps> = ({
  team,
  crazers,
  season = 2026,
  week = 1,
  persistedPool,
  onUpdatePool,
  onSpendCrazers,
  onSignPlayer,
  onBack
}) => {
  const hasPersisted = Boolean(
    persistedPool &&
      persistedPool.season === season &&
      persistedPool.week === week &&
      Array.isArray(persistedPool.players)
  );

  const [freeAgents, setFreeAgents] = useState<Player[]>(() =>
    hasPersisted ? persistedPool!.players : generateWeeklyFreeAgentPool()
  );

  const initializedSaveRef = useRef(false);
  useEffect(() => {
    if (!onUpdatePool) return;
    if (!hasPersisted && !initializedSaveRef.current) {
      initializedSaveRef.current = true;
      onUpdatePool({ season, week, players: freeAgents });
    }
  }, [hasPersisted, season, week]);

  const [posFilter, setPosFilter] = useState('ALL');
  const [notice, setNotice] = useState<{ text: string; type: 'error' | 'success' } | null>(null);

  const totalPayroll = team.roster.reduce((acc, p) => acc + p.contractSalary, 0);
  const capSpace = team.salaryCap - totalPayroll;

  const filtered = freeAgents.filter(p => posFilter === 'ALL' || p.position === posFilter);

  const getCrazersBuyCost = (player: Player) => Math.max(70, Math.round(player.overall * 1.4));

  const handleSignCap = (player: Player) => {
    if (team.roster.length >= MAX_ROSTER_SIZE) {
      audio.playClick();
      setNotice({
        text: `Roster is full (${team.roster.length}/${MAX_ROSTER_SIZE} max)! Release or trade a player before signing free agents.`,
        type: 'error'
      });
      return;
    }

    if (player.contractSalary > capSpace) {
      audio.playClick();
      setNotice({
        text: `Not enough cap space for ${formatPlayerName(player)} ($${player.contractSalary}M needed, $${capSpace.toFixed(1)}M left). Try buying with Crazers!`,
        type: 'error'
      });
      return;
    }

    audio.playSelect();
    const signedPlayer: Player = {
      ...player,
      isBenched: true
    };
    onSignPlayer(signedPlayer);
    const remaining = freeAgents.filter(p => p.id !== player.id);
    setFreeAgents(remaining);
    onUpdatePool?.({ season, week, players: remaining });
    setNotice({
      text: `Signed ${formatPlayerName(player)} (${player.overall} OVR) to a ${player.contractYears}-year deal — placed on bench depth!`,
      type: 'success'
    });
  };

  const handleBuyWithCrazers = (player: Player) => {
    if (team.roster.length >= MAX_ROSTER_SIZE) {
      audio.playClick();
      setNotice({
        text: `Roster is full (${team.roster.length}/${MAX_ROSTER_SIZE} max)! Release or trade a player before signing free agents.`,
        type: 'error'
      });
      return;
    }

    const cost = getCrazersBuyCost(player);
    if (player.contractSalary > capSpace) {
      audio.playClick();
      setNotice({
        text: `Not enough Salary Cap space! ${formatPlayerName(player)} needs $${player.contractSalary}M Cap Space ($${capSpace.toFixed(1)}M remaining). Buying with Crazers also uses Cap Space!`,
        type: 'error'
      });
      return;
    }

    if (!onSpendCrazers(cost)) {
      audio.playClick();
      setNotice({
        text: `Need ${cost} Crazers to sign ${formatPlayerName(player)} (you have ${formatCrazers(crazers)}).`,
        type: 'error'
      });
      return;
    }

    audio.playSelect();
    const boughtPlayer: Player = {
      ...player,
      isBenched: true,
      upgradesUsed: 0,
      maxUpgrades: 5
    };
    onSignPlayer(boughtPlayer);
    const remaining = freeAgents.filter(p => p.id !== player.id);
    setFreeAgents(remaining);
    onUpdatePool?.({ season, week, players: remaining });
    setNotice({
      text: `Signed ${formatPlayerName(player)} (${player.overall} OVR) for ${cost} Crazers + $${player.contractSalary}M Cap — placed on bench depth!`,
      type: 'success'
    });
  };

  const handleScoutEliteAgent = () => {
    const cost = 60;
    if (!onSpendCrazers(cost)) {
      audio.playClick();
      setNotice({
        text: `Need ${cost} Crazers to scout an elite free agent.`,
        type: 'error'
      });
      return;
    }

    const pool: Position[] = ['QB', 'RB', 'WR', 'TE', 'DE', 'LB', 'CB', 'S'];
    const pos = pool[Math.floor(Math.random() * pool.length)];
    const elite = generatePlayer(pos, 84 + Math.floor(Math.random() * 8));
    const nextList = [elite, ...freeAgents];
    setFreeAgents(nextList);
    onUpdatePool?.({ season, week, players: nextList });
    audio.playSelect();
    setNotice({
      text: `Scouted Elite Free Agent: ${elite.position} ${formatPlayerName(elite)} (${elite.overall} OVR)!`,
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
              <DollarSign className="w-5 h-5 text-emerald-400" />
              <h1 className="text-2xl font-black font-athletic text-white">FREE AGENCY MARKET</h1>
            </div>
            <div className="text-xs text-slate-400">
              Sign veterans with Salary Cap or instant-sign with Crazers (both require Cap Space)
            </div>
          </div>
        </div>

        {/* Crazers & Cap Tracker */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/40 text-xs">
            <Zap className="w-4 h-4 text-amber-400" />
            <strong className="text-amber-200 font-mono">{formatCrazers(crazers)} CRAZERS</strong>
          </div>

          <button
            onClick={handleScoutEliteAgent}
            disabled={crazers < 60}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-bold text-xs font-athletic transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>SCOUT ELITE FA (60 CRAZERS)</span>
          </button>

          <div className="flex items-center gap-3 px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
            <span className="text-slate-400">Cap Space:</span>
            <strong className={`font-mono text-sm ${capSpace > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              ${capSpace.toFixed(1)}M
            </strong>
          </div>

          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
            <Users className="w-4 h-4 text-slate-400" />
            <span className="text-slate-400">Roster:</span>
            <strong className={`font-mono text-sm ${team.roster.length >= MAX_ROSTER_SIZE ? 'text-rose-400' : 'text-emerald-400'}`}>
              {team.roster.length}/{MAX_ROSTER_SIZE}
            </strong>
          </div>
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

      {/* Position Filters */}
      <div className="flex flex-wrap items-center gap-2 p-1 rounded-xl bg-slate-900 border border-slate-800 w-fit">
        {['ALL', 'QB', 'RB', 'WR', 'TE', 'OL', 'DE', 'DT', 'LB', 'CB', 'S', 'K', 'P'].map(pos => (
          <button
            key={pos}
            onClick={() => { audio.playClick(); setPosFilter(pos); }}
            className={`px-3 py-1 rounded-lg text-xs font-bold font-athletic transition ${
              posFilter === pos ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            {pos}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-900 text-slate-400 font-pixel uppercase text-[10px] tracking-wider border-b border-slate-800">
            <tr>
              <th className="py-3 px-4">POS</th>
              <th className="py-3 px-4">PLAYER</th>
              <th className="py-3 px-4 text-center">AGE</th>
              <th className="py-3 px-4 text-center">OVR</th>
              <th className="py-3 px-4 text-center">POT</th>
              <th className="py-3 px-4 text-right">SALARY</th>
              <th className="py-3 px-4 text-center">TERM</th>
              <th className="py-3 px-4 text-right">SIGN OR BUY</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {filtered.map(player => {
              const crazersCost = getCrazersBuyCost(player);
              return (
                <tr key={player.id} className="hover:bg-slate-800/50 transition">
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded font-pixel text-[10px] bg-slate-800 text-amber-400 border border-slate-700">
                      {player.position}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-bold text-white text-sm">
                      {formatPlayerName(player)}
                    </div>
                    <div className="text-[11px] text-slate-400">{player.experience} yrs experience</div>
                  </td>
                  <td className="py-3 px-4 text-center font-mono text-slate-300">{player.age}</td>
                  <td className="py-3 px-4 text-center font-bold font-mono text-amber-400 text-sm">{player.overall}</td>
                  <td className="py-3 px-4 text-center font-bold font-mono text-emerald-400 text-sm">{player.potential}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-slate-200">
                    ${player.contractSalary}M / yr
                  </td>
                  <td className="py-3 px-4 text-center font-mono text-slate-400">{player.contractYears} yrs</td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => handleSignCap(player)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs font-athletic flex items-center gap-1 transition shadow"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>CAP SIGN</span>
                      </button>
                      <button
                        disabled={crazers < crazersCost}
                        onClick={() => handleBuyWithCrazers(player)}
                        className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-black text-xs font-athletic flex items-center gap-1 transition shadow"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span>{crazersCost}</span>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
