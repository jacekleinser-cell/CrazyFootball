import React, { useState } from 'react';
import { GameScheduleMatch, Team, MatchBoxScore } from '../types';
import { audio } from '../utils/audio';
import { Trophy, ChevronDown, ChevronUp, FastForward, Activity, ArrowRight, Shield, Award, Users, X } from 'lucide-react';

interface SimulationRecapModalProps {
  week: number;
  matches: GameScheduleMatch[];
  teams: Team[];
  userTeamId: string;
  onDismiss: () => void;
  onOpenStandings?: () => void;
  onInspectTeam?: (team: Team) => void;
}

export const SimulationRecapModal: React.FC<SimulationRecapModalProps> = ({
  week,
  matches,
  teams,
  userTeamId,
  onDismiss,
  onOpenStandings,
  onInspectTeam
}) => {
  const teamMap = new Map(teams.map(t => [t.id, t]));
  const userTeam = teamMap.get(userTeamId);

  // Find user team's match in this week if played
  const userMatch = matches.find(
    m => m.week === week && (m.homeTeamId === userTeamId || m.awayTeamId === userTeamId)
  );

  const [activeTab, setActiveTab] = useState<'USER_MATCH' | 'LEAGUE_SCORES'>('USER_MATCH');
  const [expandedMatchId, setExpandedMatchId] = useState<string | null>(userMatch?.id || null);

  const isUserHome = userMatch?.homeTeamId === userTeamId;
  const userScore = userMatch ? (isUserHome ? userMatch.homeScore ?? 0 : userMatch.awayScore ?? 0) : 0;
  const oppScore = userMatch ? (isUserHome ? userMatch.awayScore ?? 0 : userMatch.homeScore ?? 0) : 0;
  const userWon = userScore > oppScore;
  const userTied = userScore === oppScore;

  const opponentTeam = userMatch
    ? teamMap.get(isUserHome ? userMatch.awayTeamId : userMatch.homeTeamId)
    : null;

  const otherMatches = matches.filter(
    m => m.week === week && m.id !== userMatch?.id
  );

  const renderBoxScoreDetails = (box?: MatchBoxScore, homeTeam?: Team, awayTeam?: Team) => {
    if (!box) {
      return (
        <div className="p-3 text-xs text-slate-400 italic text-center">
          Standard drive simulation stats recorded to team player cards.
        </div>
      );
    }

    return (
      <div className="space-y-3 p-3.5 bg-slate-950/80 rounded-xl border border-slate-800 text-xs tabular-nums">
        {/* Team Yardage & Turnovers Comparison */}
        <div className="grid grid-cols-3 gap-2 text-center border-b border-slate-800/80 pb-2.5">
          <div className="text-left font-bold" style={{ color: awayTeam?.colors.accent || '#38bdf8' }}>
            {awayTeam?.abbreviation || 'AWAY'}
          </div>
          <div className="text-slate-400 font-pixel text-[10px]">TEAM TOTALS</div>
          <div className="text-right font-bold" style={{ color: homeTeam?.colors.accent || '#facc15' }}>
            {homeTeam?.abbreviation || 'HOME'}
          </div>

          <div className="text-left font-mono text-slate-200">{box.awayTotalYards} YDS</div>
          <div className="text-slate-400 text-[11px]">Total Yards</div>
          <div className="text-right font-mono text-slate-200">{box.homeTotalYards} YDS</div>

          <div className="text-left font-mono text-slate-300">{box.awayPassYards} Yds</div>
          <div className="text-slate-400 text-[11px]">Passing</div>
          <div className="text-right font-mono text-slate-300">{box.homePassYards} Yds</div>

          <div className="text-left font-mono text-slate-300">{box.awayRushYards} Yds</div>
          <div className="text-slate-400 text-[11px]">Rushing</div>
          <div className="text-right font-mono text-slate-300">{box.homeRushYards} Yds</div>

          <div className={`text-left font-mono ${box.awayTurnovers > 0 ? 'text-rose-400 font-bold' : 'text-slate-400'}`}>
            {box.awayTurnovers} TO
          </div>
          <div className="text-slate-400 text-[11px]">Turnovers</div>
          <div className={`text-right font-mono ${box.homeTurnovers > 0 ? 'text-rose-400 font-bold' : 'text-slate-400'}`}>
            {box.homeTurnovers} TO
          </div>
        </div>

        {/* Top Performers by Category */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {/* Away Team Leaders */}
          <div className="space-y-2 p-2.5 rounded-lg bg-slate-900/60 border border-slate-800/70">
            <div className="font-bold text-[11px] pb-1 border-b border-slate-800 flex items-center justify-between" style={{ color: awayTeam?.colors.text || '#fff' }}>
              <span>{awayTeam?.city} {awayTeam?.name} Leaders</span>
              <span className="font-pixel text-[9px] text-slate-400">{awayTeam?.abbreviation}</span>
            </div>
            {box.awayPasser && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300 truncate">QB #{box.awayPasser.number} {box.awayPasser.name}</span>
                <span className="font-mono text-amber-300 font-bold shrink-0 ml-1">
                  {box.awayPasser.comp}/{box.awayPasser.att}, {box.awayPasser.yards}Y, {box.awayPasser.tds}TD{box.awayPasser.ints > 0 ? `, ${box.awayPasser.ints}INT` : ''}
                </span>
              </div>
            )}
            {box.awayRusher && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300 truncate">RB #{box.awayRusher.number} {box.awayRusher.name}</span>
                <span className="font-mono text-emerald-400 font-bold shrink-0 ml-1">
                  {box.awayRusher.carries} car, {box.awayRusher.yards} yds, {box.awayRusher.tds} TD
                </span>
              </div>
            )}
            {box.awayReceiver && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300 truncate">WR #{box.awayReceiver.number} {box.awayReceiver.name}</span>
                <span className="font-mono text-sky-400 font-bold shrink-0 ml-1">
                  {box.awayReceiver.receptions} rec, {box.awayReceiver.yards} yds, {box.awayReceiver.tds} TD
                </span>
              </div>
            )}
            {box.awayDefender && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300 truncate">DEF #{box.awayDefender.number} {box.awayDefender.name}</span>
                <span className="font-mono text-purple-300 font-bold shrink-0 ml-1">
                  {box.awayDefender.tackles} tkl{box.awayDefender.sacks > 0 ? `, ${box.awayDefender.sacks} sck` : ''}{box.awayDefender.ints > 0 ? `, ${box.awayDefender.ints} int` : ''}
                </span>
              </div>
            )}
          </div>

          {/* Home Team Leaders */}
          <div className="space-y-2 p-2.5 rounded-lg bg-slate-900/60 border border-slate-800/70">
            <div className="font-bold text-[11px] pb-1 border-b border-slate-800 flex items-center justify-between" style={{ color: homeTeam?.colors.text || '#fff' }}>
              <span>{homeTeam?.city} {homeTeam?.name} Leaders</span>
              <span className="font-pixel text-[9px] text-slate-400">{homeTeam?.abbreviation}</span>
            </div>
            {box.homePasser && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300 truncate">QB #{box.homePasser.number} {box.homePasser.name}</span>
                <span className="font-mono text-amber-300 font-bold shrink-0 ml-1">
                  {box.homePasser.comp}/{box.homePasser.att}, {box.homePasser.yards}Y, {box.homePasser.tds}TD{box.homePasser.ints > 0 ? `, ${box.homePasser.ints}INT` : ''}
                </span>
              </div>
            )}
            {box.homeRusher && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300 truncate">RB #{box.homeRusher.number} {box.homeRusher.name}</span>
                <span className="font-mono text-emerald-400 font-bold shrink-0 ml-1">
                  {box.homeRusher.carries} car, {box.homeRusher.yards} yds, {box.homeRusher.tds} TD
                </span>
              </div>
            )}
            {box.homeReceiver && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300 truncate">WR #{box.homeReceiver.number} {box.homeReceiver.name}</span>
                <span className="font-mono text-sky-400 font-bold shrink-0 ml-1">
                  {box.homeReceiver.receptions} rec, {box.homeReceiver.yards} yds, {box.homeReceiver.tds} TD
                </span>
              </div>
            )}
            {box.homeDefender && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300 truncate">DEF #{box.homeDefender.number} {box.homeDefender.name}</span>
                <span className="font-mono text-purple-300 font-bold shrink-0 ml-1">
                  {box.homeDefender.tackles} tkl{box.homeDefender.sacks > 0 ? `, ${box.homeDefender.sacks} sck` : ''}{box.homeDefender.ints > 0 ? `, ${box.homeDefender.ints} int` : ''}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-4xl bg-slate-900 border-2 border-slate-700 rounded-2xl shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh]">
        {/* Header Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-slate-950 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <FastForward className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <div className="text-[10px] font-mono text-amber-400 uppercase tracking-widest">
                WEEK {week} SIMULATION RESULTS
              </div>
              <h2 className="text-lg sm:text-xl font-black font-athletic text-white">
                Scores &amp; Box Score Statistics
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              audio.playClick();
              onDismiss();
            }}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
            aria-label="Close recap modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Selection */}
        <div className="flex items-center gap-2 px-5 py-2.5 bg-slate-950/70 border-b border-slate-800/80">
          <button
            onClick={() => { audio.playClick(); setActiveTab('USER_MATCH'); }}
            className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-pixel font-bold transition cursor-pointer ${
              activeTab === 'USER_MATCH'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            YOUR GAME {userMatch ? `(${userScore}-${oppScore})` : ''}
          </button>
          <button
            onClick={() => { audio.playClick(); setActiveTab('LEAGUE_SCORES'); }}
            className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-pixel font-bold transition cursor-pointer ${
              activeTab === 'LEAGUE_SCORES'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            ALL LEAGUE SCORES ({otherMatches.length + (userMatch ? 1 : 0)})
          </button>
        </div>

        {/* Modal Body Content */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4">
          {activeTab === 'USER_MATCH' && userMatch && (
            <div className="space-y-4">
              {/* Marquee Score Card */}
              <div className={`p-4 sm:p-5 rounded-2xl border-2 shadow-2xl relative overflow-hidden ${
                userWon
                  ? 'bg-gradient-to-r from-emerald-950/70 via-slate-900 to-emerald-950/70 border-emerald-500/80'
                  : userTied
                    ? 'bg-gradient-to-r from-amber-950/70 via-slate-900 to-amber-950/70 border-amber-500/80'
                    : 'bg-gradient-to-r from-rose-950/70 via-slate-900 to-rose-950/70 border-rose-500/80'
              }`}>
                {/* Outcome Ribbon */}
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800">
                  <span className={`px-2.5 py-0.5 rounded text-[10px] font-pixel font-black tracking-wider uppercase ${
                    userWon ? 'bg-emerald-400 text-slate-950' : userTied ? 'bg-amber-400 text-slate-950' : 'bg-rose-500 text-white'
                  }`}>
                    {userWon ? 'VICTORY' : userTied ? 'TIE GAME' : 'DEFEAT'}
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-400">
                    Week {week} Final Score
                  </span>
                </div>

                {/* Scorebug Grid */}
                <div className="grid grid-cols-3 items-center gap-4 text-center">
                  {/* Away Team */}
                  {(() => {
                    const awayTeam = teamMap.get(userMatch.awayTeamId);
                    const isUser = userMatch.awayTeamId === userTeamId;
                    return (
                      <div className="flex flex-col items-center">
                        <div
                          className="w-12 h-12 rounded-xl flex items-center justify-center font-athletic font-black text-xl shadow-lg border-2"
                          style={{
                            backgroundColor: awayTeam?.colors.primary || '#1e293b',
                            color: awayTeam?.colors.text || '#fff',
                            borderColor: awayTeam?.colors.accent || '#475569'
                          }}
                        >
                          {awayTeam?.abbreviation || 'AWAY'}
                        </div>
                        <span className="font-bold text-sm text-white mt-1.5 truncate max-w-[120px]">
                          {awayTeam?.city}
                        </span>
                        {isUser && (
                          <span className="text-[9px] font-pixel text-amber-300">(YOU)</span>
                        )}
                      </div>
                    );
                  })()}

                  {/* Final Score */}
                  <div className="flex items-center justify-center gap-3">
                    <span className="text-3xl sm:text-5xl font-black font-athletic tabular-nums text-white">
                      {userMatch.awayScore ?? 0}
                    </span>
                    <span className="text-slate-500 font-pixel text-xs">–</span>
                    <span className="text-3xl sm:text-5xl font-black font-athletic tabular-nums text-white">
                      {userMatch.homeScore ?? 0}
                    </span>
                  </div>

                  {/* Home Team */}
                  {(() => {
                    const homeTeam = teamMap.get(userMatch.homeTeamId);
                    const isUser = userMatch.homeTeamId === userTeamId;
                    return (
                      <div className="flex flex-col items-center">
                        <div
                          className="w-12 h-12 rounded-xl flex items-center justify-center font-athletic font-black text-xl shadow-lg border-2"
                          style={{
                            backgroundColor: homeTeam?.colors.primary || '#1e293b',
                            color: homeTeam?.colors.text || '#fff',
                            borderColor: homeTeam?.colors.accent || '#475569'
                          }}
                        >
                          {homeTeam?.abbreviation || 'HOME'}
                        </div>
                        <span className="font-bold text-sm text-white mt-1.5 truncate max-w-[120px]">
                          {homeTeam?.city}
                        </span>
                        {isUser && (
                          <span className="text-[9px] font-pixel text-amber-300">(YOU)</span>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Game Box Score Details */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-black font-pixel text-amber-400">
                    MATCH BOX SCORE &amp; INDIVIDUAL STATS
                  </h3>
                  <span className="text-[10px] text-slate-400 font-mono">
                    Official Game Statistics
                  </span>
                </div>
                {renderBoxScoreDetails(
                  userMatch.boxScore,
                  teamMap.get(userMatch.homeTeamId),
                  teamMap.get(userMatch.awayTeamId)
                )}
              </div>
            </div>
          )}

          {activeTab === 'LEAGUE_SCORES' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-1">
                <span className="text-xs font-black font-pixel text-amber-400">
                  WEEK {week} LEAGUE-WIDE RESULTS ({matches.filter(m => m.week === week).length} GAMES)
                </span>
                <span className="text-[11px] text-slate-400">
                  Tap any match to expand box score
                </span>
              </div>

              <div className="space-y-2.5">
                {matches.filter(m => m.week === week).map(match => {
                  const home = teamMap.get(match.homeTeamId);
                  const away = teamMap.get(match.awayTeamId);
                  const isUser = match.homeTeamId === userTeamId || match.awayTeamId === userTeamId;
                  const isExpanded = expandedMatchId === match.id;
                  const awayWon = (match.awayScore ?? 0) > (match.homeScore ?? 0);
                  const homeWon = (match.homeScore ?? 0) > (match.awayScore ?? 0);

                  return (
                    <div
                      key={match.id}
                      className={`rounded-xl border transition overflow-hidden ${
                        isUser
                          ? 'bg-slate-900 border-amber-500/70 shadow-lg'
                          : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          setExpandedMatchId(isExpanded ? null : match.id);
                        }}
                        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Away Team */}
                          <div className="flex items-center gap-2">
                            <span
                              className="px-2 py-0.5 rounded font-athletic font-black text-xs"
                              style={{ backgroundColor: away?.colors.primary, color: away?.colors.text }}
                            >
                              {away?.abbreviation}
                            </span>
                            <span className={`text-sm font-athletic ${awayWon ? 'font-black text-white' : 'text-slate-400'}`}>
                              {away?.name}
                            </span>
                          </div>

                          <span className="font-pixel text-[10px] text-slate-500">@</span>

                          {/* Home Team */}
                          <div className="flex items-center gap-2">
                            <span
                              className="px-2 py-0.5 rounded font-athletic font-black text-xs"
                              style={{ backgroundColor: home?.colors.primary, color: home?.colors.text }}
                            >
                              {home?.abbreviation}
                            </span>
                            <span className={`text-sm font-athletic ${homeWon ? 'font-black text-white' : 'text-slate-400'}`}>
                              {home?.name}
                            </span>
                          </div>

                          {isUser && (
                            <span className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 font-pixel text-[9px]">
                              YOUR MATCH
                            </span>
                          )}
                        </div>

                        {/* Final Score and Expand Icon */}
                        <div className="flex items-center gap-3 shrink-0 tabular-nums">
                          <span className="text-base font-black font-athletic text-white">
                            {match.awayScore ?? 0} – {match.homeScore ?? 0}
                          </span>
                          <span className="text-slate-400">
                            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </span>
                        </div>
                      </button>

                      {/* Expandable Box Score Preview */}
                      {isExpanded && (
                        <div className="px-4 pb-3 border-t border-slate-800/80 pt-3">
                          {renderBoxScoreDetails(match.boxScore, home, away)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-slate-950 border-t border-slate-800 flex items-center justify-between gap-3">
          {onOpenStandings && (
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                onDismiss();
                onOpenStandings();
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-300 flex items-center gap-1.5 transition cursor-pointer"
            >
              <span>View Updated Standings</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              audio.playSelect();
              onDismiss();
            }}
            className="min-h-[44px] px-6 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs font-athletic flex items-center gap-2 transition cursor-pointer ml-auto"
          >
            <span>CONTINUE TO HUB</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
