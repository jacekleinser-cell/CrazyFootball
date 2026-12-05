import React from 'react';
import { Team, TeamStanding, GameScheduleMatch, ChampionshipHistory } from '../types';
import { audio } from '../utils/audio';
import { calculatePlayoffSeeds } from '../franchise/schedule';
import { ArrowLeft, Trophy, Play, FastForward, CheckCircle2, Sparkles } from 'lucide-react';

interface PlayoffBracketViewProps {
  teams: Team[];
  standings: Record<string, TeamStanding>;
  schedule: GameScheduleMatch[];
  userTeamId: string;
  season: number;
  week?: number;
  phase?: string;
  history?: ChampionshipHistory[];
  onPlayMatch: (match: GameScheduleMatch) => void;
  onSimulateRound: () => void;
  onStartNextSeason?: () => void;
  onInspectTeam?: (team: Team) => void;
  onBack: () => void;
}

export const PlayoffBracketView: React.FC<PlayoffBracketViewProps> = ({
  teams,
  standings,
  schedule,
  userTeamId,
  season,
  week = 1,
  phase = 'REGULAR_SEASON',
  history = [],
  onPlayMatch,
  onSimulateRound,
  onStartNextSeason,
  onInspectTeam,
  onBack
}) => {
  const teamMap = new Map(teams.map(t => [t.id, t]));
  const userTeam = teamMap.get(userTeamId)!;

  const afcSeeds = calculatePlayoffSeeds(standings, teams, 'AFC');
  const nfcSeeds = calculatePlayoffSeeds(standings, teams, 'NFC');

  const playoffMatches = schedule.filter(m => m.isPlayoff || m.week >= 19);

  const isUserInPlayoffs =
    afcSeeds.some(s => s.team.id === userTeamId) ||
    nfcSeeds.some(s => s.team.id === userTeamId);
  const userSeedEntry = [...afcSeeds, ...nfcSeeds].find(s => s.team.id === userTeamId);
  const userActivePlayoffMatch = playoffMatches.find(
    m => !m.isPlayed && (m.homeTeamId === userTeamId || m.awayTeamId === userTeamId)
  );
  const userActiveOppId = userActivePlayoffMatch
    ? (userActivePlayoffMatch.homeTeamId === userTeamId ? userActivePlayoffMatch.awayTeamId : userActivePlayoffMatch.homeTeamId)
    : null;
  const userActiveOpp = userActiveOppId ? teamMap.get(userActiveOppId) : null;

  const seasonChamp = history.find(h => h.season === season);
  const champTeam = seasonChamp ? teamMap.get(seasonChamp.championTeamId) : null;
  const runnerUpTeam = seasonChamp ? teamMap.get(seasonChamp.runnerUpTeamId) : null;

  const roundConfigs = [
    { week: 19, title: 'WILD CARD ROUND' },
    { week: 20, title: 'DIVISIONAL PLAYOFFS' },
    { week: 21, title: 'CONFERENCE CHAMPIONSHIPS' },
    { week: 22, title: 'GRAND CRAZY BOWL' }
  ];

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
              <Trophy className="w-5 h-5 text-amber-400" />
              <h1 className="text-2xl font-black font-athletic text-white">
                THE {season} CRAZY BOWL PLAYOFFS
              </h1>
            </div>
            <div className="text-xs text-slate-400">
              14 Teams · AFC vs NFC · Single Elimination Road to the Crazy Bowl
            </div>
          </div>
        </div>

        {/* Playoff status & actions */}
        <div className="flex flex-wrap items-center gap-2">
          {isUserInPlayoffs ? (
            <div className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-bold font-athletic flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>{userTeam.city} {userTeam.name} #{userSeedEntry?.seed} Seed</span>
            </div>
          ) : (
            <div className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 text-xs">
              Outside Top 7 Seed Cutline
            </div>
          )}

          {phase !== 'OFFSEASON' && (
            <button
              onClick={() => {
                audio.playSelect();
                onSimulateRound();
              }}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black font-athletic flex items-center gap-1.5 transition shadow"
            >
              <FastForward className="w-4 h-4" />
              <span>{week < 19 ? 'SIMULATE TO PLAYOFFS' : userActivePlayoffMatch ? 'SIMULATE ROUND' : 'SIMULATE CURRENT ROUND'}</span>
            </button>
          )}

          {phase === 'OFFSEASON' && onStartNextSeason && (
            <button
              onClick={() => {
                audio.playSelect();
                onStartNextSeason();
              }}
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black font-athletic flex items-center gap-1.5 transition shadow-lg"
            >
              <Sparkles className="w-4 h-4" />
              <span>START SEASON {season + 1}</span>
            </button>
          )}
        </div>
      </div>

      {/* User Playoff Road Hero Strip (Play Every Playoff Game Directly) */}
      {phase !== 'OFFSEASON' && week >= 19 && isUserInPlayoffs && (
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-amber-500/18 via-amber-500/10 to-slate-900 border-2 border-amber-400/70 flex flex-wrap items-center justify-between gap-4 shadow-xl">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-pixel text-[9px] font-black">
                #{userSeedEntry?.seed} {userTeam.conference} SEED
              </span>
              <span className="text-xs font-pixel text-amber-300 uppercase tracking-wider">
                YOUR PLAYOFF ROAD · {roundConfigs.find(r => r.week === week)?.title || `WEEK ${week}`}
              </span>
            </div>
            <div className="text-base sm:text-lg font-black font-athletic text-white mt-1">
              {userActivePlayoffMatch && userActiveOpp
                ? `${userActivePlayoffMatch.homeTeamId === userTeamId ? 'Hosting' : 'Visiting'} ${userActiveOpp.city} ${userActiveOpp.name}`
                : week === 19 && userSeedEntry?.seed === 1
                  ? 'First-Round Bye Earned — Advancing to Divisional Playoffs'
                  : 'Playoff Elimination Complete — Remainder of Bracket Simulated'}
            </div>
          </div>

          {userActivePlayoffMatch ? (
            <button
              type="button"
              onClick={() => {
                audio.playSelect();
                onPlayMatch(userActivePlayoffMatch);
              }}
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm font-athletic flex items-center gap-2 shadow-lg transition"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>PLAY PLAYOFF GAME</span>
            </button>
          ) : week === 19 && userSeedEntry?.seed === 1 ? (
            <button
              type="button"
              onClick={() => {
                audio.playSelect();
                onSimulateRound();
              }}
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm font-athletic flex items-center gap-2 shadow-lg transition"
            >
              <FastForward className="w-4 h-4" />
              <span>ADVANCE PAST BYE TO DIVISIONAL</span>
            </button>
          ) : null}
        </div>
      )}

      {/* Champion Banner when Crazy Bowl finished */}
      {phase === 'OFFSEASON' && champTeam && seasonChamp && (
        <div className="p-6 rounded-2xl bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-slate-900 border border-amber-400/50 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center font-black text-xl font-athletic shadow-lg"
              style={{
                backgroundColor: champTeam.colors.primary,
                color: champTeam.colors.text,
                border: `2px solid ${champTeam.colors.accent}`
              }}
            >
              {champTeam.abbreviation}
            </div>
            <div>
              <div className="text-[10px] text-amber-400 font-pixel uppercase">
                SEASON {season} CRAZY BOWL CHAMPIONS
              </div>
              <h2 className="text-2xl font-black font-athletic text-white">
                {champTeam.city} {champTeam.name}
              </h2>
              <div className="text-xs text-slate-300 font-mono tabular-nums mt-0.5">
                Defeated {runnerUpTeam?.city} {runnerUpTeam?.name} · {seasonChamp.championScore}–{seasonChamp.runnerUpScore} · MVP: {seasonChamp.mvpName}
              </div>
            </div>
          </div>

          {onStartNextSeason && (
            <button
              onClick={() => {
                audio.playSelect();
                onStartNextSeason();
              }}
              className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm font-athletic shadow-xl transition"
            >
              ADVANCE TO SEASON {season + 1}
            </button>
          )}
        </div>
      )}

      {/* Active Playoff Matchups by Round (Weeks 19-22) */}
      {playoffMatches.length > 0 && (
        <div className="space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-400 font-pixel">
            PLAYOFF BRACKET MATCHUPS
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {roundConfigs.map(rc => {
              const roundMatches = playoffMatches.filter(m => m.week === rc.week);
              if (roundMatches.length === 0) return null;
              return (
                <div key={rc.week} className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="text-[10px] font-pixel text-amber-400 font-bold">{rc.title}</span>
                    <span className="text-[11px] font-mono text-slate-400">Week {rc.week}</span>
                  </div>
                  <div className="space-y-2.5">
                    {roundMatches.map(match => {
                      const home = teamMap.get(match.homeTeamId);
                      const away = teamMap.get(match.awayTeamId);
                      if (!home || !away) return null;
                      const isUserMatch = home.id === userTeamId || away.id === userTeamId;
                      return (
                        <div
                          key={match.id}
                          className={`p-3 rounded-xl border ${
                            isUserMatch ? 'border-amber-400/80 bg-amber-500/10' : 'border-slate-800 bg-slate-950/70'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (onInspectTeam) {
                                audio.playClick();
                                onInspectTeam(away);
                              }
                            }}
                            className="w-full flex items-center justify-between text-xs mb-1 px-1.5 py-1 -mx-1.5 rounded hover:bg-slate-800/70 transition text-left group"
                            title={`View ${away.city} ${away.name} roster`}
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className="px-1.5 py-0.5 rounded font-black text-[10px] font-athletic"
                                style={{ backgroundColor: away.colors.primary, color: away.colors.text }}
                              >
                                {away.abbreviation}
                              </span>
                              <span className="font-bold text-slate-200 group-hover:text-sky-300 transition">
                                {away.city} {away.name}
                              </span>
                            </div>
                            <span className="font-mono font-bold text-white tabular-nums">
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
                            className="w-full flex items-center justify-between text-xs px-1.5 py-1 -mx-1.5 rounded hover:bg-slate-800/70 transition text-left group"
                            title={`View ${home.city} ${home.name} roster`}
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className="px-1.5 py-0.5 rounded font-black text-[10px] font-athletic"
                                style={{ backgroundColor: home.colors.primary, color: home.colors.text }}
                              >
                                {home.abbreviation}
                              </span>
                              <span className="font-bold text-slate-200 group-hover:text-sky-300 transition">
                                {home.city} {home.name}
                              </span>
                            </div>
                            <span className="font-mono font-bold text-white tabular-nums">
                              {match.isPlayed ? match.homeScore : '-'}
                            </span>
                          </button>
                          {!match.isPlayed && isUserMatch && (
                            <button
                              onClick={() => {
                                audio.playSelect();
                                onPlayMatch(match);
                              }}
                              className="mt-2.5 w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs font-athletic flex items-center justify-center gap-1.5 transition"
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>PLAY PLAYOFF GAME</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Conference Seeds Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* AFC Side */}
        <div className="flex flex-col gap-4 p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <span className="text-xs font-bold text-amber-400 font-pixel uppercase">
              AFC CONFERENCE SEEDS
            </span>
            <span className="text-xs text-slate-400 font-mono">7 Qualified</span>
          </div>

          <div className="space-y-2">
            {afcSeeds.map(s => {
              const isUser = s.team.id === userTeamId;
              return (
                <button
                  type="button"
                  key={s.team.id}
                  onClick={() => {
                    if (onInspectTeam) {
                      audio.playClick();
                      onInspectTeam(s.team);
                    }
                  }}
                  className={`w-full flex items-center justify-between p-3 rounded-xl border transition text-left group ${
                    isUser ? 'border-amber-400/80 bg-amber-500/10 hover:bg-amber-500/15' : 'border-slate-800 bg-slate-900 hover:border-sky-500/60'
                  }`}
                  title={`View ${s.team.city} ${s.team.name} roster`}
                >
                  <div className="flex items-center gap-3">
                    <span className={`px-2 py-0.5 rounded font-pixel text-[10px] font-bold ${
                      s.seed === 1 ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-amber-400 border border-slate-700'
                    }`}>
                      #{s.seed}
                    </span>
                    <div
                      className="w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs font-athletic"
                      style={{ backgroundColor: s.team.colors.primary, color: s.team.colors.text }}
                    >
                      {s.team.abbreviation}
                    </div>
                    <div>
                      <span className={`font-bold text-sm group-hover:text-sky-300 transition ${isUser ? 'text-amber-400' : 'text-white'}`}>
                        {s.team.city} {s.team.name}
                      </span>
                      {s.seed === 1 && (
                        <span className="ml-2 text-[9px] text-amber-300 font-pixel uppercase">
                          [1ST ROUND BYE]
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {s.standing.wins}-{s.standing.losses}{s.standing.ties > 0 ? `-${s.standing.ties}` : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* NFC Side */}
        <div className="flex flex-col gap-4 p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <span className="text-xs font-bold text-sky-400 font-pixel uppercase">
              NFC CONFERENCE SEEDS
            </span>
            <span className="text-xs text-slate-400 font-mono">7 Qualified</span>
          </div>

          <div className="space-y-2">
            {nfcSeeds.map(s => {
              const isUser = s.team.id === userTeamId;
              return (
                <button
                  type="button"
                  key={s.team.id}
                  onClick={() => {
                    if (onInspectTeam) {
                      audio.playClick();
                      onInspectTeam(s.team);
                    }
                  }}
                  className={`w-full flex items-center justify-between p-3 rounded-xl border transition text-left group ${
                    isUser ? 'border-amber-400/80 bg-amber-500/10 hover:bg-amber-500/15' : 'border-slate-800 bg-slate-900 hover:border-sky-500/60'
                  }`}
                  title={`View ${s.team.city} ${s.team.name} roster`}
                >
                  <div className="flex items-center gap-3">
                    <span className={`px-2 py-0.5 rounded font-pixel text-[10px] font-bold ${
                      s.seed === 1 ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-sky-400 border border-slate-700'
                    }`}>
                      #{s.seed}
                    </span>
                    <div
                      className="w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs font-athletic"
                      style={{ backgroundColor: s.team.colors.primary, color: s.team.colors.text }}
                    >
                      {s.team.abbreviation}
                    </div>
                    <div>
                      <span className={`font-bold text-sm group-hover:text-sky-300 transition ${isUser ? 'text-amber-400' : 'text-white'}`}>
                        {s.team.city} {s.team.name}
                      </span>
                      {s.seed === 1 && (
                        <span className="ml-2 text-[9px] text-amber-300 font-pixel uppercase">
                          [1ST ROUND BYE]
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {s.standing.wins}-{s.standing.losses}{s.standing.ties > 0 ? `-${s.standing.ties}` : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* The Grand Crazy Bowl Preview Card */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-500/30 text-center flex flex-col items-center">
        <Trophy className="w-10 h-10 text-amber-400 mb-2" />
        <h2 className="text-2xl font-black font-athletic text-white tracking-wider">
          THE {season} GRAND CRAZY BOWL
        </h2>
        <p className="text-xs text-slate-300 max-w-md mt-1">
          The ultimate championship showdown between the AFC Champion and the NFC Champion.
        </p>
      </div>
    </div>
  );
};

