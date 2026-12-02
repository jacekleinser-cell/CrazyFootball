import React, { useState } from 'react';
import { Team, TeamStanding, GameScheduleMatch } from '../types';
import { audio } from '../utils/audio';
import {
  CONFERENCE_DIVISIONS,
  DivisionName,
  sortStandings,
  getDivisionStandings,
  calculatePlayoffSeeds
} from '../franchise/schedule';
import { ArrowLeft, ChevronLeft, ChevronRight, Shield } from 'lucide-react';

interface StandingsViewProps {
  teams: Team[];
  standings: Record<string, TeamStanding>;
  schedule: GameScheduleMatch[];
  currentWeek: number;
  userTeamId: string;
  onInspectTeam?: (team: Team) => void;
  onBack: () => void;
}

export const StandingsView: React.FC<StandingsViewProps> = ({
  teams,
  standings,
  schedule,
  currentWeek,
  userTeamId,
  onInspectTeam,
  onBack
}) => {
  const [activeTab, setActiveTab] = useState<'STANDINGS' | 'SCHEDULE'>('STANDINGS');
  const [standingScope, setStandingScope] = useState<'BY_DIVISION' | 'CONFERENCE'>('BY_DIVISION');
  const [selectedConf, setSelectedConf] = useState<'ALL' | 'AFC' | 'NFC'>('ALL');
  const [selectedDivision, setSelectedDivision] = useState<'ALL' | DivisionName>('ALL');

  const maxWeek = Math.min(22, Math.max(18, currentWeek, ...schedule.map(m => m.week)));
  const [selectedWeek, setSelectedWeek] = useState(Math.min(maxWeek, Math.max(1, currentWeek)));

  const teamMap = new Map(teams.map(t => [t.id, t]));
  const userTeam = teamMap.get(userTeamId);

  const afcSeeds = calculatePlayoffSeeds(standings, teams, 'AFC');
  const nfcSeeds = calculatePlayoffSeeds(standings, teams, 'NFC');

  const seedMap = new Map<string, number>();
  afcSeeds.forEach(s => seedMap.set(s.team.id, s.seed));
  nfcSeeds.forEach(s => seedMap.set(s.team.id, s.seed));

  const confForTable: 'AFC' | 'NFC' = selectedConf === 'NFC' ? 'NFC' : 'AFC';
  const sortedList = sortStandings(
    standings,
    teams,
    confForTable,
    selectedDivision === 'ALL' ? undefined : selectedDivision
  );

  const visibleConferences: ('AFC' | 'NFC')[] =
    selectedConf === 'ALL' ? ['AFC', 'NFC'] : [selectedConf];

  const visibleDivisions: DivisionName[] =
    selectedDivision === 'ALL' ? [...CONFERENCE_DIVISIONS] : [selectedDivision];

  const weekMatches = schedule.filter(m => m.week === selectedWeek);

  const getWeekTitle = (w: number) => {
    if (w === 19) return 'WEEK 19 · WILD CARD PLAYOFFS';
    if (w === 20) return 'WEEK 20 · DIVISIONAL PLAYOFFS';
    if (w === 21) return 'WEEK 21 · CONFERENCE CHAMPIONSHIPS';
    if (w === 22) return 'WEEK 22 · GRAND CRAZY BOWL';
    return `WEEK ${w} OF 18`;
  };

  return (
    <div className="retro-panel w-full max-w-6xl mx-auto flex flex-col gap-5 p-4 sm:p-6 bg-slate-950 text-slate-100 rounded-2xl border-2 border-slate-800">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-2 border-slate-800">
        <div className="flex items-center gap-3">
          <button
            onClick={() => { audio.playClick(); onBack(); }}
            className="retro-btn-dark min-h-[44px] min-w-[44px] flex items-center justify-center p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border-2 border-slate-700 text-slate-200"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-black font-athletic text-white">
              DIVISIONS, STANDINGS &amp; SCHEDULE
            </h1>
            <div className="text-xs text-slate-400">
              8 Divisions (4 AFC · 4 NFC) · Top 4 Div Winners + 3 Wild Cards Per Conference
            </div>
          </div>
        </div>

        {/* Tab switch */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-900 border-2 border-slate-800">
          <button
            onClick={() => { audio.playClick(); setActiveTab('STANDINGS'); }}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-bold font-athletic tracking-wider transition ${
              activeTab === 'STANDINGS' ? 'bg-amber-400 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            STANDINGS
          </button>
          <button
            onClick={() => { audio.playClick(); setActiveTab('SCHEDULE'); }}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-bold font-athletic tracking-wider transition ${
              activeTab === 'SCHEDULE' ? 'bg-amber-400 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            SCHEDULE
          </button>
        </div>
      </div>

      {activeTab === 'STANDINGS' ? (
        <div className="flex flex-col gap-4">
          {/* Scope + Conference + Division Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-900 border-2 border-slate-800">
              <button
                onClick={() => { audio.playClick(); setStandingScope('BY_DIVISION'); }}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold font-athletic tracking-wide transition ${
                  standingScope === 'BY_DIVISION'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                BY DIVISION (8)
              </button>
              <button
                onClick={() => {
                  audio.playClick();
                  setStandingScope('CONFERENCE');
                  if (selectedConf === 'ALL') setSelectedConf('AFC');
                }}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold font-athletic tracking-wide transition ${
                  standingScope === 'CONFERENCE'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                CONFERENCE SEEDS
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {standingScope === 'BY_DIVISION' && (
                <button
                  onClick={() => { audio.playClick(); setSelectedConf('ALL'); }}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold font-athletic border-2 transition ${
                    selectedConf === 'ALL'
                      ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  ALL 8 DIVS
                </button>
              )}
              {(['AFC', 'NFC'] as const).map(conf => (
                <button
                  key={conf}
                  onClick={() => { audio.playClick(); setSelectedConf(conf); }}
                  className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-bold font-athletic border-2 transition ${
                    selectedConf === conf
                      ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  {conf}
                </button>
              ))}
            </div>
          </div>

          {/* Quick Division Pill Strip (EAST / NORTH / SOUTH / WEST) */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', ...CONFERENCE_DIVISIONS] as const).map(div => (
              <button
                key={div}
                onClick={() => { audio.playClick(); setSelectedDivision(div); }}
                className={`min-h-[38px] px-3 py-1 rounded-lg text-[11px] font-pixel transition border ${
                  selectedDivision === div
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {div === 'ALL' ? 'ALL DIVISIONS' : div}
              </button>
            ))}
          </div>

          {standingScope === 'BY_DIVISION' ? (
            <div className="space-y-6">
              {visibleConferences.map(conf => (
                <div key={conf} className="space-y-3">
                  <div className="flex items-center justify-between border-b-2 border-slate-800 pb-1.5">
                    <h2 className={`font-pixel text-xs tracking-widest ${
                      conf === 'AFC' ? 'text-rose-400' : 'text-sky-400'
                    }`}>
                      {conf === 'AFC' ? 'AMERICAN FOOTBALL CONFERENCE (AFC)' : 'NATIONAL FOOTBALL CONFERENCE (NFC)'}
                    </h2>
                    <span className="text-[11px] text-slate-400 font-mono">Tap any team for roster</span>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {visibleDivisions.map(div => {
                      const divList = getDivisionStandings(standings, teams, conf, div);
                      const isUserDiv = userTeam?.conference === conf && userTeam?.division === div;

                      return (
                        <div
                          key={`${conf}-${div}`}
                          className={`rounded-xl overflow-hidden ${
                            isUserDiv ? 'retro-card-gold' : 'retro-card'
                          }`}
                        >
                          <div className="px-4 py-2.5 bg-slate-900/95 border-b-2 border-slate-800 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Shield className={`w-3.5 h-3.5 ${conf === 'AFC' ? 'text-rose-400' : 'text-sky-400'}`} />
                              <span className="font-pixel text-[11px] text-amber-300 tracking-wider">
                                {conf} {div}
                              </span>
                            </div>
                            {isUserDiv && (
                              <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-pixel text-[8px] font-bold">
                                YOUR DIVISION
                              </span>
                            )}
                          </div>

                          <div>
                            <table className="w-full table-fixed text-left text-[11px] tabular-nums">
                              <thead className="bg-slate-950/80 text-slate-400 font-pixel text-[8px] border-b border-slate-800">
                                <tr>
                                  <th className="py-1.5 pl-2 pr-0.5 w-5">#</th>
                                  <th className="py-1.5 px-1 w-[34%]">TEAM</th>
                                  <th className="py-1.5 px-0.5 text-center w-[13%]">W-L</th>
                                  <th className="py-1.5 px-0.5 text-center w-[11%]">DIV</th>
                                  <th className="py-1.5 px-0.5 text-center w-[11%]">PCT</th>
                                  <th className="py-1.5 px-0.5 text-center hidden xl:table-cell w-[9%]">PF</th>
                                  <th className="py-1.5 px-0.5 text-center hidden xl:table-cell w-[9%]">PA</th>
                                  <th className="py-1.5 px-0.5 text-center w-[11%]">DIFF</th>
                                  <th className="py-1.5 pl-0.5 pr-2 text-center w-[10%]">STRK</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800/70">
                                {divList.map((item, idx) => {
                                  const seed = seedMap.get(item.team.id);
                                  const isUser = item.team.id === userTeamId;
                                  const diff = item.standing.pointsFor - item.standing.pointsAgainst;
                                  const divRecord = `${item.standing.divisionWins}-${item.standing.divisionLosses}`;

                                  return (
                                    <tr
                                      key={item.team.id}
                                      onClick={() => {
                                        if (onInspectTeam) {
                                          audio.playClick();
                                          onInspectTeam(item.team);
                                        }
                                      }}
                                      className={`hover:bg-slate-800/70 transition cursor-pointer ${
                                        isUser ? 'bg-amber-500/12' : ''
                                      }`}
                                    >
                                      <td className="py-2 pl-2 pr-0.5 font-mono font-bold text-slate-400 text-[10px]">
                                        {idx + 1}
                                      </td>
                                      <td className="py-2 px-1">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <div
                                            className="w-5 h-5 rounded flex items-center justify-center font-bold text-[8px] font-athletic shrink-0"
                                            style={{ backgroundColor: item.team.colors.primary, color: item.team.colors.text }}
                                          >
                                            {item.team.abbreviation}
                                          </div>
                                          <div className="min-w-0 flex-1">
                                            <div className={`font-bold text-[11px] truncate leading-tight ${
                                              isUser ? 'text-amber-300' : 'text-white'
                                            }`}>
                                              {item.team.name}
                                            </div>
                                            <div className="flex items-center gap-1 leading-none mt-0.5">
                                              {idx === 0 && (
                                                <span className="text-[7px] font-pixel text-emerald-400">
                                                  LEAD
                                                </span>
                                              )}
                                              {seed && (
                                                <span className="text-[8px] font-mono text-amber-400">
                                                  #{seed}
                                                </span>
                                              )}
                                              {isUser && (
                                                <span className="text-[7px] font-pixel text-amber-300">YOU</span>
                                              )}
                                            </div>
                                          </div>
                                        </div>
                                      </td>
                                      <td className="py-2 px-0.5 text-center font-mono font-bold text-white whitespace-nowrap text-[10px] sm:text-[11px]">
                                        {item.standing.wins}-{item.standing.losses}
                                        {item.standing.ties > 0 ? `-${item.standing.ties}` : ''}
                                      </td>
                                      <td className="py-2 px-0.5 text-center font-mono text-slate-300 text-[10px]">{divRecord}</td>
                                      <td className="py-2 px-0.5 text-center font-mono text-slate-300 text-[10px]">
                                        {item.winPct.toFixed(3).replace(/^0/, '')}
                                      </td>
                                      <td className="py-2 px-0.5 text-center font-mono text-slate-300 hidden xl:table-cell text-[10px]">
                                        {item.standing.pointsFor}
                                      </td>
                                      <td className="py-2 px-0.5 text-center font-mono text-slate-300 hidden xl:table-cell text-[10px]">
                                        {item.standing.pointsAgainst}
                                      </td>
                                      <td className="py-2 px-0.5 text-center font-mono font-bold text-[10px]">
                                        <span className={diff > 0 ? 'text-emerald-400' : diff < 0 ? 'text-rose-400' : 'text-slate-400'}>
                                          {diff > 0 ? `+${diff}` : diff}
                                        </span>
                                      </td>
                                      <td className="py-2 pl-0.5 pr-2 text-center font-mono font-bold text-[10px]">
                                        {item.standing.streak > 0 ? (
                                          <span className="text-emerald-400">W{item.standing.streak}</span>
                                        ) : item.standing.streak < 0 ? (
                                          <span className="text-rose-400">L{Math.abs(item.standing.streak)}</span>
                                        ) : (
                                          <span className="text-slate-500">-</span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* Conference Playoff Seedings Table */
            <div className="retro-card overflow-x-auto rounded-xl">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="bg-slate-900 text-slate-400 font-pixel uppercase text-[10px] tracking-wider border-b-2 border-slate-800">
                  <tr>
                    <th className="py-3 px-4">SEED</th>
                    <th className="py-3 px-4">TEAM</th>
                    <th className="py-3 px-4">DIVISION</th>
                    <th className="py-3 px-4 text-center">W</th>
                    <th className="py-3 px-4 text-center">L</th>
                    <th className="py-3 px-4 text-center">T</th>
                    <th className="py-3 px-4 text-center">DIV</th>
                    <th className="py-3 px-4 text-center">PCT</th>
                    <th className="py-3 px-4 text-center">PF</th>
                    <th className="py-3 px-4 text-center">PA</th>
                    <th className="py-3 px-4 text-center">DIFF</th>
                    <th className="py-3 px-4 text-center">STRK</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {sortedList.map((item, idx) => {
                    const seed = seedMap.get(item.team.id);
                    const isUser = item.team.id === userTeamId;
                    const diff = item.standing.pointsFor - item.standing.pointsAgainst;

                    return (
                      <tr
                        key={item.team.id}
                        onClick={() => {
                          if (onInspectTeam) {
                            audio.playClick();
                            onInspectTeam(item.team);
                          }
                        }}
                        className={`hover:bg-slate-800/70 transition cursor-pointer group ${isUser ? 'bg-amber-500/12' : ''}`}
                      >
                        <td className="py-3 px-4">
                          {seed ? (
                            <span className={`px-2 py-0.5 rounded font-pixel text-[10px] font-bold ${
                              seed === 1 ? 'bg-amber-400 text-slate-950' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            }`}>
                              #{seed}
                            </span>
                          ) : (
                            <span className="text-slate-600 font-mono text-xs">{idx + 1}</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div
                              className="w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs font-athletic"
                              style={{ backgroundColor: item.team.colors.primary, color: item.team.colors.text }}
                            >
                              {item.team.abbreviation}
                            </div>
                            <div>
                              <span className={`font-bold text-sm group-hover:text-sky-300 transition ${isUser ? 'text-amber-400' : 'text-white'}`}>
                                {item.team.city} {item.team.name}
                              </span>
                              {isUser && <span className="ml-2 text-[10px] text-amber-300 uppercase font-pixel">(YOU)</span>}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-amber-300/90 text-xs">{item.team.conference} {item.team.division}</td>
                        <td className="py-3 px-4 text-center font-bold font-mono text-slate-200">{item.standing.wins}</td>
                        <td className="py-3 px-4 text-center font-bold font-mono text-slate-200">{item.standing.losses}</td>
                        <td className="py-3 px-4 text-center font-mono text-slate-400">{item.standing.ties}</td>
                        <td className="py-3 px-4 text-center font-mono text-slate-300">
                          {item.standing.divisionWins}-{item.standing.divisionLosses}
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-slate-300">
                          {item.winPct.toFixed(3).replace(/^0/, '')}
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-slate-300">{item.standing.pointsFor}</td>
                        <td className="py-3 px-4 text-center font-mono text-slate-300">{item.standing.pointsAgainst}</td>
                        <td className="py-3 px-4 text-center font-mono font-bold">
                          <span className={diff > 0 ? 'text-emerald-400' : diff < 0 ? 'text-rose-400' : 'text-slate-400'}>
                            {diff > 0 ? `+${diff}` : diff}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-xs">
                          {item.standing.streak > 0 ? (
                            <span className="text-emerald-400">W{item.standing.streak}</span>
                          ) : item.standing.streak < 0 ? (
                            <span className="text-rose-400">L{Math.abs(item.standing.streak)}</span>
                          ) : (
                            <span className="text-slate-500">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {/* Week Selector */}
          <div className="retro-card flex items-center justify-between p-3 rounded-xl">
            <button
              disabled={selectedWeek <= 1}
              onClick={() => { audio.playClick(); setSelectedWeek(selectedWeek - 1); }}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center p-2 rounded-lg bg-slate-800 text-slate-200 disabled:opacity-40 hover:bg-slate-700 transition"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="font-athletic font-bold text-lg text-amber-300 tabular-nums">
              {getWeekTitle(selectedWeek)}
            </div>
            <button
              disabled={selectedWeek >= maxWeek}
              onClick={() => { audio.playClick(); setSelectedWeek(selectedWeek + 1); }}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center p-2 rounded-lg bg-slate-800 text-slate-200 disabled:opacity-40 hover:bg-slate-700 transition"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Matches Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {weekMatches.map(match => {
              const home = teamMap.get(match.homeTeamId);
              const away = teamMap.get(match.awayTeamId);
              if (!home || !away) return null;

              const isUserMatch = home.id === userTeamId || away.id === userTeamId;

              return (
                <div
                  key={match.id}
                  className={`p-4 rounded-xl transition ${
                    isUserMatch ? 'retro-card-gold' : 'retro-card'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                    <span className="font-pixel text-[10px]">
                      {match.isPlayed ? 'FINAL' : 'UPCOMING'}
                    </span>
                    {isUserMatch && (
                      <span className="text-amber-400 font-bold uppercase font-pixel text-[9px]">
                        YOUR MATCH
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (onInspectTeam) {
                          audio.playClick();
                          onInspectTeam(away);
                        }
                      }}
                      className="min-h-[40px] w-full flex items-center justify-between px-2 py-1 -mx-2 rounded-lg hover:bg-slate-800/70 transition text-left group"
                    >
                      <div className="flex items-center gap-2">
                        <div
                          className="w-5 h-5 rounded flex items-center justify-center font-bold text-[10px] font-athletic"
                          style={{ backgroundColor: away.colors.primary, color: away.colors.text }}
                        >
                          {away.abbreviation}
                        </div>
                        <span className="font-bold text-sm text-slate-200 group-hover:text-sky-300 transition">
                          {away.city} {away.name}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-sm text-white tabular-nums">
                        {match.isPlayed ? match.awayScore : '-'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (onInspectTeam) {
                          audio.playClick();
                          onInspectTeam(home);
                        }
                      }}
                      className="min-h-[40px] w-full flex items-center justify-between px-2 py-1 -mx-2 rounded-lg hover:bg-slate-800/70 transition text-left group"
                    >
                      <div className="flex items-center gap-2">
                        <div
                          className="w-5 h-5 rounded flex items-center justify-center font-bold text-[10px] font-athletic"
                          style={{ backgroundColor: home.colors.primary, color: home.colors.text }}
                        >
                          {home.abbreviation}
                        </div>
                        <span className="font-bold text-sm text-slate-200 group-hover:text-sky-300 transition">
                          {home.city} {home.name}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-sm text-white tabular-nums">
                        {match.isPlayed ? match.homeScore : '-'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
