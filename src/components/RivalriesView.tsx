import React from 'react';
import { GameScheduleMatch, RivalryRecord, Team } from '../types';
import { getRivalryKey } from '../data/rivalries';
import { audio } from '../utils/audio';
import { ArrowLeft, Flame, Trophy, Calendar, Users } from 'lucide-react';

interface RivalriesViewProps {
  teams: Team[];
  userTeamId: string;
  rivalries: Record<string, RivalryRecord>;
  schedule: GameScheduleMatch[];
  currentWeek: number;
  onInspectTeam?: (team: Team) => void;
  onBack: () => void;
}

export const RivalriesView: React.FC<RivalriesViewProps> = ({
  teams,
  userTeamId,
  rivalries,
  schedule,
  currentWeek,
  onInspectTeam,
  onBack
}) => {
  const teamMap = new Map(teams.map(t => [t.id, t]));
  const userTeam = teamMap.get(userTeamId);
  const allRecords = Object.values(rivalries);

  const userRivalries = allRecords
    .filter(r => r.teamAId === userTeamId || r.teamBId === userTeamId)
    .sort((a, b) => b.intensity - a.intensity);

  const leagueMarquee = allRecords
    .filter(r => r.teamAId !== userTeamId && r.teamBId !== userTeamId)
    .sort((a, b) => {
      const gamesA = a.winsA + a.winsB + a.ties;
      const gamesB = b.winsA + b.winsB + b.ties;
      if (b.intensity !== a.intensity) return b.intensity - a.intensity;
      return gamesB - gamesA;
    })
    .slice(0, 10);

  const findNextMeetingWeek = (teamAId: string, teamBId: string): number | null => {
    const upcoming = schedule
      .filter(
        m =>
          !m.isPlayed &&
          m.week >= Math.max(1, currentWeek) &&
          ((m.homeTeamId === teamAId && m.awayTeamId === teamBId) ||
            (m.homeTeamId === teamBId && m.awayTeamId === teamAId))
      )
      .sort((a, b) => a.week - b.week);
    return upcoming.length > 0 ? upcoming[0].week : null;
  };

  return (
    <div className="w-full max-w-6xl mx-auto flex flex-col gap-6 p-4 sm:p-6 bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-2xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              audio.playClick();
              onBack();
            }}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <Flame className="w-5 h-5 text-rose-400" />
              <h1 className="text-xl sm:text-2xl font-black font-athletic text-white">
                FRANCHISE RIVALRIES &amp; TROPHIES
              </h1>
            </div>
            <div className="text-xs text-slate-400">
              Divisional grudges &amp; historic trophies · Win Rivalry Weeks for +100 Bonus Crazers
            </div>
          </div>
        </div>

        {userTeam && (
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
            <span
              className="px-2 py-0.5 rounded font-athletic font-black"
              style={{ backgroundColor: userTeam.colors.primary, color: userTeam.colors.text }}
            >
              {userTeam.abbreviation}
            </span>
            <span className="text-slate-300 font-bold">
              {userRivalries.length} Active Rivalries
            </span>
          </div>
        )}
      </div>

      {/* Your Franchise Rivalries */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-pixel text-amber-400 uppercase">
            {userTeam ? `${userTeam.city} ${userTeam.name}` : 'YOUR'} RIVALRIES
          </h2>
          <span className="text-[11px] text-slate-400">Tap any rival to scout roster</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {userRivalries.map(riv => {
            const isUserA = riv.teamAId === userTeamId;
            const oppId = isUserA ? riv.teamBId : riv.teamAId;
            const opp = teamMap.get(oppId);
            if (!opp || !userTeam) return null;

            const userWins = isUserA ? riv.winsA : riv.winsB;
            const oppWins = isUserA ? riv.winsB : riv.winsA;
            const nextWeek = findNextMeetingWeek(userTeam.id, opp.id);
            const isUpcomingNow = nextWeek === currentWeek && currentWeek > 0;
            const leaderText =
              userWins > oppWins
                ? `${userTeam.abbreviation} leads ${userWins}-${oppWins}${riv.ties ? `-${riv.ties}` : ''}`
                : oppWins > userWins
                  ? `${opp.abbreviation} leads ${oppWins}-${userWins}${riv.ties ? `-${riv.ties}` : ''}`
                  : `Series tied ${userWins}-${oppWins}${riv.ties ? `-${riv.ties}` : ''}`;

            return (
              <div
                key={riv.key}
                className={`p-4 rounded-2xl border-2 flex flex-col gap-3 transition ${
                  isUpcomingNow
                    ? 'border-rose-500/70 bg-gradient-to-br from-rose-950/35 to-slate-900'
                    : 'border-slate-800 bg-slate-900/75'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        audio.playClick();
                        onInspectTeam?.(opp);
                      }}
                      className="w-12 h-12 rounded-xl flex items-center justify-center font-athletic font-black text-base shrink-0 shadow hover:scale-105 transition"
                      style={{
                        backgroundColor: opp.colors.primary,
                        color: opp.colors.text,
                        border: `2px solid ${opp.colors.accent}`
                      }}
                      title="Inspect opponent roster"
                    >
                      {opp.abbreviation}
                    </button>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-pixel text-rose-400 uppercase">
                          {riv.rivalryName}
                        </span>
                        {isUpcomingNow && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[9px] font-pixel">
                            THIS WEEK
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          onInspectTeam?.(opp);
                        }}
                        className="font-black text-base text-white hover:text-amber-300 transition truncate block text-left"
                      >
                        vs {opp.city} {opp.name}
                      </button>
                      <div className="text-[11px] text-amber-300 flex items-center gap-1 mt-0.5 font-semibold">
                        <Trophy className="w-3 h-3 shrink-0" />
                        <span>{riv.trophyName}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      onInspectTeam?.(opp);
                    }}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-sky-300 text-[11px] font-bold flex items-center gap-1 shrink-0 transition"
                  >
                    <Users className="w-3 h-3" />
                    <span>Roster</span>
                  </button>
                </div>

                {/* Intensity bar */}
                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                    <span>Rivalry Intensity</span>
                    <span className="font-mono font-bold text-rose-300 tabular-nums">{riv.intensity}/100</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-500"
                      style={{ width: `${riv.intensity}%` }}
                    />
                  </div>
                </div>

                {/* Series Record & Next Match */}
                <div className="pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                  <span className="font-mono font-bold text-slate-200">{leaderText}</span>
                  <div className="flex items-center gap-2 text-slate-400">
                    {riv.lastScore && <span className="text-slate-300">Last: {riv.lastScore}</span>}
                    {nextWeek && (
                      <span className="flex items-center gap-1 text-amber-300 font-bold">
                        <Calendar className="w-3 h-3" />
                        <span>Wk {nextWeek}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* League-Wide Marquee Rivalries */}
      <div className="space-y-3 pt-3 border-t border-slate-800">
        <h2 className="text-xs font-pixel text-slate-400 uppercase">
          LEAGUE MARQUEE RIVALRIES
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {leagueMarquee.map(riv => {
            const teamA = teamMap.get(riv.teamAId);
            const teamB = teamMap.get(riv.teamBId);
            if (!teamA || !teamB) return null;
            return (
              <div
                key={getRivalryKey(teamA.id, teamB.id)}
                className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-pixel text-amber-400 truncate">{riv.trophyName}</span>
                  <span className="text-[11px] font-mono font-bold text-rose-400 tabular-nums">
                    HEAT {riv.intensity}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => { audio.playClick(); onInspectTeam?.(teamA); }}
                    className="flex items-center gap-1.5 text-left hover:opacity-85 transition min-w-0"
                  >
                    <span
                      className="px-1.5 py-0.5 rounded font-athletic font-black text-[11px]"
                      style={{ backgroundColor: teamA.colors.primary, color: teamA.colors.text }}
                    >
                      {teamA.abbreviation}
                    </span>
                    <span className="font-mono font-bold text-sm text-white tabular-nums">{riv.winsA}</span>
                  </button>

                  <span className="text-[10px] text-slate-500 font-pixel">VS</span>

                  <button
                    type="button"
                    onClick={() => { audio.playClick(); onInspectTeam?.(teamB); }}
                    className="flex items-center gap-1.5 text-right hover:opacity-85 transition min-w-0"
                  >
                    <span className="font-mono font-bold text-sm text-white tabular-nums">{riv.winsB}</span>
                    <span
                      className="px-1.5 py-0.5 rounded font-athletic font-black text-[11px]"
                      style={{ backgroundColor: teamB.colors.primary, color: teamB.colors.text }}
                    >
                      {teamB.abbreviation}
                    </span>
                  </button>
                </div>
                <div className="text-[11px] text-slate-400 truncate">{riv.rivalryName}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
