import React, { useEffect, useState } from 'react';
import { Player, Team, TeamStanding } from '../types';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';
import { calculateTeamRating } from '../franchise/simulation';
import { audio } from '../utils/audio';
import { formatPlayerName } from '../utils/storage';
import { ArrowLeft, Users, Shield, Award, ChevronDown, ChevronUp } from 'lucide-react';

interface TeamRosterModalProps {
  team: Team;
  standing?: TeamStanding;
  isUserTeam?: boolean;
  onClose: () => void;
}

export const TeamRosterModal: React.FC<TeamRosterModalProps> = ({
  team,
  standing,
  isUserTeam = false,
  onClose
}) => {
  const [filter, setFilter] = useState<'ALL' | 'OFFENSE' | 'DEFENSE' | 'SPECIAL'>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const ratings = calculateTeamRating(team);
  const headCoach = team.coaches.find(c => c.role === 'HEAD_COACH');
  const payroll = team.roster.reduce((sum, p) => sum + p.contractSalary, 0);

  const filtered = team.roster.filter(p => {
    if (filter === 'ALL') return true;
    if (filter === 'OFFENSE') return ['QB', 'RB', 'WR', 'TE', 'OL', 'LT', 'LG', 'C', 'RG', 'RT'].includes(p.position);
    if (filter === 'DEFENSE') return ['DE', 'DT', 'LB', 'CB', 'S'].includes(p.position);
    return ['K', 'P'].includes(p.position);
  });

  const getTopAttributes = (p: Player): { label: string; value: number }[] => {
    const base = [
      { label: 'SPD', value: p.attributes.speed },
      { label: 'STR', value: p.attributes.strength },
      { label: 'AGI', value: p.attributes.agility },
      { label: 'AWR', value: p.attributes.awareness }
    ];
    if (p.position === 'QB') {
      return [
        { label: 'THP', value: p.attributes.throwPower ?? 75 },
        { label: 'THA', value: p.attributes.throwAccuracy ?? 75 },
        { label: 'MOB', value: p.attributes.mobility ?? 70 },
        { label: 'AWR', value: p.attributes.awareness }
      ];
    }
    if (['RB', 'WR', 'TE'].includes(p.position)) {
      return [
        { label: 'SPD', value: p.attributes.speed },
        { label: 'AGI', value: p.attributes.agility },
        { label: p.position === 'RB' ? 'CAR' : 'CTH', value: (p.position === 'RB' ? p.attributes.carrying : p.attributes.catching) ?? 75 },
        { label: 'STR', value: p.attributes.strength }
      ];
    }
    if (['K', 'P'].includes(p.position)) {
      return [
        { label: 'KPW', value: p.attributes.kickPower ?? 75 },
        { label: 'KAC', value: p.attributes.kickAccuracy ?? 75 },
        { label: 'AWR', value: p.attributes.awareness }
      ];
    }
    return base;
  };

  return (
    <div
      className="fixed inset-0 z-[85] bg-slate-950/88 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border-2 border-slate-700 rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Franchise Banner Header */}
        <div
          className="p-4 sm:p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4"
          style={{
            background: `linear-gradient(120deg, ${team.colors.primary}33 0%, #0f172a 65%)`
          }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <TeamLogo team={team} size={52} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-2xl font-black font-athletic text-white truncate">
                  {team.city} {team.name}
                </h2>
                {isUserTeam && (
                  <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-pixel text-[9px] font-bold">
                    YOUR TEAM
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300 mt-0.5 font-mono tabular-nums">
                <span>{team.conference} {team.division}</span>
                <span>·</span>
                <span>HC: <strong className="text-amber-300">{headCoach?.name || 'Head Coach'}</strong></span>
                {standing && (
                  <>
                    <span>·</span>
                    <span>Record: <strong className="text-emerald-300">{standing.wins}-{standing.losses}{standing.ties > 0 ? `-${standing.ties}` : ''}</strong></span>
                  </>
                )}
                <span>·</span>
                <span>{team.stadiumName}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="grid grid-cols-3 gap-2 text-center bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-1.5 tabular-nums">
              <div>
                <div className="text-[9px] font-pixel text-slate-400">OVR</div>
                <div className="font-mono font-black text-amber-400 text-sm">{ratings.overall}</div>
              </div>
              <div>
                <div className="text-[9px] font-pixel text-slate-400">OFF</div>
                <div className="font-mono font-black text-emerald-400 text-sm">{ratings.offense}</div>
              </div>
              <div>
                <div className="text-[9px] font-pixel text-slate-400">DEF</div>
                <div className="font-mono font-black text-sky-400 text-sm">{ratings.defense}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => { audio.playClick(); onClose(); }}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-bold font-athletic flex items-center gap-1.5 transition cursor-pointer"
              aria-label="Go back"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>BACK</span>
            </button>
          </div>
        </div>

        {/* Sub-bar Filters & Payroll */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-800 bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'OFFENSE', 'DEFENSE', 'SPECIAL'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => { audio.playClick(); setFilter(tab); }}
                className={`px-3 py-1 rounded-lg text-xs font-bold font-athletic transition ${
                  filter === tab
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-400 font-mono tabular-nums">
            <span className="flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-amber-400" />
              {team.roster.length} Players
            </span>
            <span>·</span>
            <span>Payroll: <strong className="text-slate-200">${payroll.toFixed(1)}M</strong> / ${team.salaryCap}M</span>
          </div>
        </div>

        {/* Roster Cards */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filtered.map(player => {
            const isExpanded = expandedId === player.id;
            const attrs = getTopAttributes(player);

            return (
              <div
                key={player.id}
                onClick={() => {
                  audio.playClick();
                  setExpandedId(isExpanded ? null : player.id);
                }}
                className="p-3 rounded-xl bg-slate-950/80 hover:bg-slate-800/70 border border-slate-800 hover:border-amber-500/40 cursor-pointer transition flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerPortrait
                      portrait={player.portrait}
                      jerseyNumber={player.number}
                      teamColors={team.colors}
                      size={48}
                      playerName={formatPlayerName(player)}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 font-pixel text-[9px] text-amber-400">
                          {player.position}
                        </span>
                        <span className="font-bold text-sm text-white truncate">
                          {formatPlayerName(player)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                        #{player.number} · Age {player.age} · {player.height} · ${player.contractSalary}M
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right tabular-nums">
                      <div className="font-mono font-black text-base text-amber-400 leading-none">{player.overall}</div>
                      <div className="text-[9px] text-slate-400 font-mono mt-0.5">POT {player.potential}</div>
                    </div>
                    {isExpanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
                  </div>
                </div>

                {isExpanded && (() => {
                  const s = player.seasonStats;
                  const c = player.careerStats || player.seasonStats;
                  const isDef = ['DE', 'DT', 'LB', 'CB', 'S'].includes(player.position);
                  const isKicker = ['K', 'P'].includes(player.position);
                  const statRows = isDef
                    ? [
                        { label: 'GP', sea: s.games, car: c.games },
                        { label: 'TKL', sea: s.tackles, car: c.tackles },
                        { label: 'TFL', sea: s.tacklesForLoss, car: c.tacklesForLoss },
                        { label: 'SCK', sea: s.sacks, car: c.sacks },
                        { label: 'INT', sea: s.interceptions, car: c.interceptions },
                        { label: 'FF', sea: s.forcedFumbles, car: c.forcedFumbles },
                        { label: 'TD', sea: s.defensiveTds, car: c.defensiveTds }
                      ]
                    : player.position === 'QB'
                      ? [
                          { label: 'GP', sea: s.games, car: c.games },
                          { label: 'CMP/ATT', sea: `${s.passCompletions}/${s.passAttempts}`, car: `${c.passCompletions}/${c.passAttempts}` },
                          { label: 'PASS YDS', sea: s.passYards, car: c.passYards },
                          { label: 'PASS TD', sea: s.passTds, car: c.passTds },
                          { label: 'INT', sea: s.interceptionsThrown, car: c.interceptionsThrown },
                          { label: 'RUSH YDS', sea: s.rushYards, car: c.rushYards },
                          { label: 'RUSH TD', sea: s.rushTds, car: c.rushTds }
                        ]
                      : player.position === 'RB'
                        ? [
                            { label: 'GP', sea: s.games, car: c.games },
                            { label: 'CAR', sea: s.rushCarries, car: c.rushCarries },
                            { label: 'RUSH YDS', sea: s.rushYards, car: c.rushYards },
                            { label: 'RUSH TD', sea: s.rushTds, car: c.rushTds },
                            { label: 'REC', sea: s.receptions, car: c.receptions },
                            { label: 'REC YDS', sea: s.recYards, car: c.recYards },
                            { label: 'FUM', sea: s.fumbles, car: c.fumbles }
                          ]
                        : isKicker
                          ? [
                              { label: 'GP', sea: s.games, car: c.games },
                              { label: 'FG', sea: `${s.fgMade}/${s.fgAttempts}`, car: `${c.fgMade}/${c.fgAttempts}` },
                              { label: 'PUNTS', sea: s.punts, car: c.punts },
                              { label: 'PUNT YDS', sea: s.puntYards, car: c.puntYards }
                            ]
                          : [
                              { label: 'GP', sea: s.games, car: c.games },
                              { label: 'REC', sea: s.receptions, car: c.receptions },
                              { label: 'TGT', sea: s.targets, car: c.targets },
                              { label: 'REC YDS', sea: s.recYards, car: c.recYards },
                              { label: 'REC TD', sea: s.recTds, car: c.recTds },
                              { label: 'TKL', sea: s.tackles, car: c.tackles }
                            ];

                  return (
                    <div className="pt-2.5 border-t border-slate-800/80 space-y-2.5">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                        {attrs.map(a => (
                          <div key={a.label} className="px-2 py-1 rounded bg-slate-900 border border-slate-800 flex items-center justify-between font-mono tabular-nums">
                            <span className="text-slate-400">{a.label}</span>
                            <strong className={a.value >= 85 ? 'text-emerald-400' : a.value >= 75 ? 'text-amber-300' : 'text-slate-200'}>
                              {a.value}
                            </strong>
                          </div>
                        ))}
                      </div>

                      <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-2 text-[10px] font-mono tabular-nums overflow-x-auto">
                        <div className="text-[9px] font-pixel text-amber-400 mb-1.5">SEASON VS CAREER STATS</div>
                        <table className="w-full text-center">
                          <thead className="text-slate-400 border-b border-slate-800">
                            <tr>
                              <th className="text-left pb-1 pr-2">SPLIT</th>
                              {statRows.map(col => (
                                <th key={col.label} className="pb-1 px-1.5">{col.label}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            <tr className="text-slate-100 border-b border-slate-800/60">
                              <td className="text-left py-1 pr-2 text-amber-300 font-bold">SEA</td>
                              {statRows.map(col => (
                                <td key={col.label} className="py-1 px-1.5">{col.sea}</td>
                              ))}
                            </tr>
                            <tr className="text-emerald-300">
                              <td className="text-left py-1 pr-2 font-bold">CAR</td>
                              {statRows.map(col => (
                                <td key={col.label} className="py-1 px-1.5 font-bold">{col.car}</td>
                              ))}
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>

        {/* Coaching Footer */}
        {headCoach && (
          <div className="px-4 sm:px-5 py-2.5 border-t border-slate-800 bg-slate-950 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-amber-400" />
              <span>Coach Bonus: <strong className="text-emerald-300">{headCoach.perk}</strong></span>
            </span>
            <span className="flex items-center gap-1 text-[11px]">
              <Shield className="w-3.5 h-3.5 text-sky-400" />
              <span>Tap any player card for ratings, season &amp; career stats</span>
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
