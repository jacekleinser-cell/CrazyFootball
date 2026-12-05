import React, { useState } from 'react';
import { CareerSaveData, Team, GameScheduleMatch, Player } from '../types';
import { audio } from '../utils/audio';
import { formatPlayerName, formatCrazers } from '../utils/storage';
import { calculateTeamRating } from '../franchise/simulation';
import { calculatePlayoffSeeds } from '../franchise/schedule';
import { describeMatchupRivalry, getRivalryKey } from '../data/rivalries';
import {
  Trophy, Users, Calendar, Building, Briefcase,
  RefreshCw, Play, FastForward, DollarSign,
  Sparkles, ChevronRight, Zap, Flame, Award, Dumbbell,
  Activity, Newspaper, BarChart3, FileText, AlertTriangle, ArrowRightLeft,
  CheckCircle2, X
} from 'lucide-react';

interface FranchiseHubProps {
  careerData: CareerSaveData;
  crazers: number;
  onUpdateCareer: (updated: CareerSaveData) => void;
  onPlayNextMatch: (match: GameScheduleMatch) => void;
  onSimulateNextMatch: (match: GameScheduleMatch) => void;
  onResumeMatch?: (matchInfo: { matchId: string; week: number; homeTeamId: string; awayTeamId: string; isPlayoff?: boolean }) => void;
  onSimulateInProgressMatch?: () => void;
  onForfeitMatch?: () => void;
  onSimulatePlayoffRound?: () => void;
  onStartNextSeason?: () => void;
  onCompleteDraft?: () => void;
  onOpenRoster: () => void;
  onOpenStandings: () => void;
  onOpenRivalries?: () => void;
  onOpenPlayoffs: () => void;
  onOpenDraft: () => void;
  onOpenFreeAgency: () => void;
  onOpenTrading: () => void;
  onOpenCoaching: () => void;
  onOpenFacilities: () => void;
  onOpenRecords: (tab?: 'AWARDS' | 'SEASON' | 'HOF') => void;
  onOpenCustomization: () => void;
  onOpenCrazersShop: () => void;
  onOpenPractice?: () => void;
  onOpenContracts?: () => void;
  onOpenWeeklyScores?: (week?: number) => void;
  onInspectTeam?: (team: Team) => void;
  onExitToMenu: () => void;
}

export const FranchiseHub: React.FC<FranchiseHubProps> = ({
  careerData,
  crazers,
  onUpdateCareer,
  onPlayNextMatch,
  onSimulateNextMatch,
  onResumeMatch,
  onSimulateInProgressMatch,
  onForfeitMatch,
  onSimulatePlayoffRound,
  onStartNextSeason,
  onCompleteDraft,
  onOpenRoster,
  onOpenStandings,
  onOpenRivalries,
  onOpenPlayoffs,
  onOpenDraft,
  onOpenFreeAgency,
  onOpenTrading,
  onOpenCoaching,
  onOpenFacilities,
  onOpenRecords,
  onOpenCustomization,
  onOpenCrazersShop,
  onOpenPractice,
  onOpenContracts,
  onOpenWeeklyScores,
  onInspectTeam,
  onExitToMenu
}) => {
  void onOpenCustomization;
  void onOpenRivalries;

  const userTeam = careerData.teams.find(t => t.id === careerData.userTeamId)!;
  const userStanding = careerData.standings[userTeam.id] || {
    wins: 0, losses: 0, ties: 0, pointsFor: 0, pointsAgainst: 0, streak: 0
  };

  const ratings = calculateTeamRating(userTeam);

  const currentWeekHasGames =
    careerData.phase === 'REGULAR_SEASON' && careerData.week >= 1 && careerData.week <= 18
      ? careerData.schedule.some(m => m.week === careerData.week && !m.isPlayed)
      : false;

  const currentWeekUserMatch = careerData.schedule.find(
    m => !m.isPlayed && m.week === Math.max(1, careerData.week) && (m.homeTeamId === userTeam.id || m.awayTeamId === userTeam.id)
  );

  const isUserByeWeek = Boolean(
    careerData.phase === 'REGULAR_SEASON' &&
    careerData.week >= 1 &&
    careerData.week <= 18 &&
    currentWeekHasGames &&
    !currentWeekUserMatch
  );

  const nextMatch = currentWeekUserMatch || (
    isUserByeWeek
      ? undefined
      : careerData.schedule.find(m => !m.isPlayed && (m.homeTeamId === userTeam.id || m.awayTeamId === userTeam.id))
  );

  const nextAfterByeMatch = isUserByeWeek
    ? careerData.schedule.find(
        m => !m.isPlayed && m.week > careerData.week && (m.homeTeamId === userTeam.id || m.awayTeamId === userTeam.id)
      )
    : undefined;
  const nextAfterByeOppId = nextAfterByeMatch
    ? (nextAfterByeMatch.homeTeamId === userTeam.id ? nextAfterByeMatch.awayTeamId : nextAfterByeMatch.homeTeamId)
    : null;
  const nextAfterByeOpp = nextAfterByeOppId ? careerData.teams.find(t => t.id === nextAfterByeOppId) : null;

  const opponentId = nextMatch
    ? (nextMatch.homeTeamId === userTeam.id ? nextMatch.awayTeamId : nextMatch.homeTeamId)
    : null;
  const opponentTeam = opponentId ? careerData.teams.find(t => t.id === opponentId) : null;
  const opponentStanding = opponentId ? careerData.standings[opponentId] : null;
  const opponentRatings = opponentTeam ? calculateTeamRating(opponentTeam) : null;

  const matchupRivalry = opponentTeam ? describeMatchupRivalry(userTeam, opponentTeam) : null;
  const rivalryRecord = opponentTeam && careerData.rivalries
    ? careerData.rivalries[getRivalryKey(userTeam.id, opponentTeam.id)]
    : undefined;

  const getWeekHeading = () => {
    if (careerData.phase === 'DRAFT') return `SEASON ${careerData.season} PRE-SEASON DRAFT`;
    if (careerData.phase === 'OFFSEASON') return `SEASON ${careerData.season} COMPLETED`;
    if (careerData.week === 19) return 'WILD CARD PLAYOFFS';
    if (careerData.week === 20) return 'DIVISIONAL PLAYOFFS';
    if (careerData.week === 21) return 'CONFERENCE CHAMPIONSHIP';
    if (careerData.week === 22) return 'GRAND CRAZY BOWL';
    return `WEEK ${careerData.week} MATCHUP`;
  };

  const latestChamp = careerData.history?.find(h => h.season === careerData.season);
  const champTeam = latestChamp ? careerData.teams.find(t => t.id === latestChamp.championTeamId) : null;

  const afcSeeds = calculatePlayoffSeeds(careerData.standings, careerData.teams, 'AFC');
  const nfcSeeds = calculatePlayoffSeeds(careerData.standings, careerData.teams, 'NFC');
  const userSeedEntry = [...afcSeeds, ...nfcSeeds].find(s => s.team.id === userTeam.id);
  const showPlayoffClinchModal = Boolean(
    careerData.week === 19 &&
    (careerData.phase === 'PLAYOFFS' || careerData.phase === 'CHAMPIONSHIP') &&
    userSeedEntry &&
    (careerData.shownPlayoffClinchSeason ?? 0) < careerData.season
  );

  const acknowledgePlayoffClinch = () => {
    onUpdateCareer({
      ...careerData,
      shownPlayoffClinchSeason: careerData.season
    });
  };

  const injuredUserPlayers = userTeam.roster.filter(p => Boolean(p.injuryStatus));
  const recentNews = careerData.recentNews || [];
  const starterUpdates = careerData.weeklyStarterUpdates || [];
  const expiringCount = userTeam.roster.filter(p => p.contractYears <= 1).length;
  const [wireTab, setWireTab] = useState<'ALL' | 'STARTERS' | 'INJURIES'>('ALL');

  const userQBs = userTeam.roster.filter(p => p.position === 'QB');
  const activeUserQB = userQBs.find(p => !p.isBenched) || userQBs[0];
  const backupUserQBs = userQBs.filter(p => p.id !== activeUserQB?.id);

  const handlePromoteQB = (qbToStart: Player) => {
    audio.playSelect();
    const updatedRoster = userTeam.roster.map(p => {
      if (p.position === 'QB') {
        return { ...p, isBenched: p.id !== qbToStart.id };
      }
      return p;
    });
    const updatedTeams = careerData.teams.map(t => t.id === userTeam.id ? { ...userTeam, roster: updatedRoster } : t);
    const updatedNews = [
      {
        id: `user-start-qb-${Date.now()}`,
        week: Math.max(1, careerData.week),
        category: 'STARTER' as const,
        text: `${userTeam.abbreviation} DEPTH CHART: ${formatPlayerName(qbToStart)} (#${qbToStart.number}, ${qbToStart.overall} OVR) named Starting Quarterback!`
      },
      ...(careerData.recentNews || [])
    ].slice(0, 15);
    onUpdateCareer({
      ...careerData,
      teams: updatedTeams,
      recentNews: updatedNews
    });
  };

  const allLeaguePlayers = careerData.teams.flatMap(t =>
    t.roster.map(player => ({ player, team: t }))
  );
  const topPasser = [...allLeaguePlayers].sort((a, b) => b.player.seasonStats.passYards - a.player.seasonStats.passYards)[0];
  const topRusher = [...allLeaguePlayers].sort((a, b) => b.player.seasonStats.rushYards - a.player.seasonStats.rushYards)[0];
  const topReceiver = [...allLeaguePlayers].sort((a, b) => b.player.seasonStats.recYards - a.player.seasonStats.recYards)[0];
  const topSacks = [...allLeaguePlayers].sort((a, b) => b.player.seasonStats.sacks - a.player.seasonStats.sacks)[0];

  return (
    <div className="retro-panel w-full max-w-[1400px] mx-auto flex flex-col gap-6 p-4 sm:p-6 bg-slate-950 text-slate-100 rounded-2xl border-2 border-slate-800">
      {/* Playoffs Clinched Celebration Modal */}
      {showPlayoffClinchModal && userSeedEntry && (
        <div className="fixed inset-0 z-50 bg-slate-950/88 backdrop-blur-md flex items-center justify-center p-4">
          <div className="retro-panel bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 border-2 border-amber-400 rounded-2xl max-w-md w-full p-6 text-center shadow-2xl relative">
            <button
              type="button"
              onClick={() => { audio.playClick(); acknowledgePlayoffClinch(); }}
              aria-label="Close playoff clinch celebration"
              className="absolute top-3 right-3 p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-16 h-16 rounded-2xl bg-amber-400/20 border-2 border-amber-400 flex items-center justify-center mx-auto mb-3 shadow-lg">
              <Trophy className="w-9 h-9 text-amber-400" />
            </div>

            <div className="text-[10px] font-pixel text-amber-400 tracking-widest uppercase">
              SEASON {careerData.season} POSTSEASON
            </div>
            <h2 className="text-2xl sm:text-3xl font-black font-athletic text-white mt-1 uppercase tracking-wide">
              PLAYOFFS CLINCHED!
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1.5">
              {userTeam.city} {userTeam.name} punched their ticket as the{' '}
              <strong className="text-amber-300">#{userSeedEntry.seed} {userTeam.conference} Seed</strong> ({userStanding.wins}-{userStanding.losses}{userStanding.ties > 0 ? `-${userStanding.ties}` : ''}).
            </p>

            <div className="mt-4 p-3.5 rounded-xl bg-slate-950/85 border border-slate-800 text-xs text-left space-y-1.5">
              <div className="flex items-center gap-1.5 text-emerald-300 font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  {userSeedEntry.seed === 1
                    ? '1st-Round Bye Earned! You advance directly to Divisional Weekend.'
                    : `Wild Card Matchup Ready${opponentTeam ? ` vs ${opponentTeam.city} ${opponentTeam.name}` : ''}!`}
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                Play every round all the way to the Grand Crazy Bowl championship.
              </div>
            </div>

            <div className="flex flex-col gap-2.5 mt-5">
              {nextMatch && !nextMatch.isPlayed ? (
                <button
                  type="button"
                  onClick={() => {
                    audio.playSelect();
                    acknowledgePlayoffClinch();
                    onPlayNextMatch(nextMatch);
                  }}
                  className="min-h-[46px] w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm font-athletic flex items-center justify-center gap-2 shadow-lg"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>PLAY WILD CARD GAME</span>
                </button>
              ) : onSimulatePlayoffRound ? (
                <button
                  type="button"
                  onClick={() => {
                    audio.playSelect();
                    acknowledgePlayoffClinch();
                    onSimulatePlayoffRound();
                  }}
                  className="min-h-[46px] w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm font-athletic flex items-center justify-center gap-2 shadow-lg"
                >
                  <FastForward className="w-4 h-4" />
                  <span>ADVANCE PAST 1ST-ROUND BYE</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  acknowledgePlayoffClinch();
                  onOpenPlayoffs();
                }}
                className="min-h-[42px] w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-xs font-athletic border border-slate-700"
              >
                VIEW PLAYOFF BRACKET
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-Progress Active Match Lock Banner */}
      {careerData.inProgressMatch && (() => {
        const im = careerData.inProgressMatch;
        const live = im.liveState;
        const imAway = careerData.teams.find(t => t.id === im.awayTeamId);
        const imHome = careerData.teams.find(t => t.id === im.homeTeamId);
        const fmtClk = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
        return (
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-amber-500/20 border-2 border-amber-400 flex flex-wrap items-center justify-between gap-4 shadow-2xl">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-amber-400 flex items-center justify-center text-slate-950 font-black shadow shrink-0">
                <Zap className="w-6 h-6 fill-current" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-pixel text-[10px] text-amber-400 uppercase tracking-wider">
                    ACTIVE GAME SAVED
                  </span>
                  <span className="px-2 py-0.5 rounded bg-rose-500 text-white font-mono text-[10px] font-bold">
                    {live ? `Q${live.quarter} · ${fmtClk(live.timeRemaining)} · ${imAway?.abbreviation || 'AWY'} ${live.awayScore} - ${imHome?.abbreviation || 'HME'} ${live.homeScore}` : 'MATCH IN PROGRESS'}
                  </span>
                </div>
                <div className="font-black font-athletic text-lg text-white mt-0.5">
                  WEEK {im.week}: {imAway?.abbreviation || 'AWY'} @ {imHome?.abbreviation || 'HME'}
                </div>
                <div className="text-xs text-slate-300">
                  Your live progress is saved. Resume right where you left off, simulate the rest of the game, or forfeit.
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => {
                  audio.playSelect();
                  onResumeMatch?.(im);
                }}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs font-athletic flex items-center gap-2 shadow-lg transition"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>RESUME MATCH</span>
              </button>
              {onSimulateInProgressMatch && (
                <button
                  onClick={() => {
                    audio.playSelect();
                    onSimulateInProgressMatch();
                  }}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs font-athletic flex items-center gap-2 shadow-lg transition"
                >
                  <FastForward className="w-4 h-4" />
                  <span>SIMULATE GAME</span>
                </button>
              )}
              <button
                onClick={() => {
                  audio.playWhistle();
                  onForfeitMatch?.();
                }}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-rose-950/80 border border-slate-700 hover:border-rose-500 text-slate-300 hover:text-rose-300 font-bold text-xs font-athletic transition"
              >
                FORFEIT
              </button>
            </div>
          </div>
        );
      })()}

      {/* Franchise Top Bar */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 border border-slate-800/90 px-4 sm:px-5 py-3.5 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => {
            if (onInspectTeam) {
              audio.playClick();
              onInspectTeam(userTeam);
            }
          }}
          className="flex items-center gap-3.5 text-left group rounded-xl p-1 -m-1 hover:bg-white/[0.03] transition min-w-0"
          title="Click to view full roster"
        >
          <div
            className="w-12 h-12 sm:w-13 sm:h-13 rounded-xl flex items-center justify-center font-athletic text-xl sm:text-2xl font-black shadow-lg shrink-0 tracking-tight"
            style={{
              backgroundColor: userTeam.colors.primary,
              color: userTeam.colors.text,
              border: `1.5px solid ${userTeam.colors.accent}`
            }}
          >
            {userTeam.abbreviation}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-2xl font-black font-athletic tracking-tight text-white group-hover:text-amber-300 transition truncate">
                {userTeam.city} {userTeam.name}
              </h1>
              <span className="text-[11px] font-athletic font-bold uppercase tracking-[0.14em] text-amber-400/90">
                {userTeam.conference} {userTeam.division}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400 mt-0.5 font-medium tabular-nums">
              <span>Coach <strong className="text-slate-100 font-semibold">{careerData.coachName}</strong></span>
              <span className="text-slate-600">·</span>
              <span>Record <strong className="text-amber-400 font-semibold">{userStanding.wins}-{userStanding.losses}-{userStanding.ties}</strong></span>
              <span className="text-slate-600">·</span>
              <span>Fans <strong className="text-emerald-400 font-semibold">{userTeam.fanApproval}%</strong></span>
              <span className="text-slate-600">·</span>
              <span>Chem <strong className="text-sky-400 font-semibold">{userTeam.chemistry || 80}%</strong></span>
            </div>
          </div>
        </button>

        {/* Quick Franchise Telemetry & Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => { audio.playClick(); onOpenCrazersShop(); }}
            className="min-h-[42px] flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/12 hover:bg-amber-500/20 border border-amber-400/40 text-xs transition cursor-pointer"
            title="Open Crazers Shop"
          >
            <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="font-athletic font-bold tracking-wide text-amber-300 tabular-nums">
              {formatCrazers(crazers, careerData?.slotId)} <span className="text-amber-200/80 font-semibold">CRAZERS</span>
            </span>
          </button>

          <div className="min-h-[42px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-950/70 border border-slate-800 text-xs tabular-nums">
            <DollarSign className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-slate-400">Budget</span>
            <strong className="text-white font-semibold">${userTeam.budget}M</strong>
          </div>

          <button
            onClick={onExitToMenu}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/80 text-xs font-semibold text-slate-200 hover:text-white transition cursor-pointer"
          >
            Main Menu
          </button>
        </div>
      </div>

      {/* Hero Section: Next Match & Ratings */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Next Match Card */}
        <div className="retro-card lg:col-span-2 flex flex-col justify-between p-5 sm:p-6 rounded-2xl relative overflow-hidden">
          <div className="retro-turf-strip -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 px-5 sm:px-6 py-3 mb-3 border-b-2 border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-300 font-pixel drop-shadow">
                {getWeekHeading()}
              </span>
              {careerData.week >= 19 && userSeedEntry && (
                <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-pixel text-[9px] font-black">
                  #{userSeedEntry.seed} {userTeam.conference} SEED
                </span>
              )}
            </div>
            <span className="text-xs text-slate-200 font-mono font-bold tabular-nums">
              Season {careerData.season}
            </span>
          </div>

          {careerData.phase === 'DRAFT' ? (
            <div className="my-4 space-y-4">
              <div className="p-4 rounded-xl bg-indigo-500/10 border border-indigo-400/40 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-pixel text-indigo-300">
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    <span>SEASON-START ROOKIE DRAFT OPEN</span>
                  </div>
                  <p className="text-xs text-slate-300">
                    Draft rookies before Week 1 kicks off, or skip straight to Week 1{opponentTeam ? ` vs ${opponentTeam.abbreviation}` : ''}.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => { audio.playSelect(); onOpenDraft(); }}
                  className="min-h-[44px] flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm tracking-wide font-athletic shadow-lg transition"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>ENTER DRAFT WAR ROOM</span>
                </button>
                {onCompleteDraft && (
                  <button
                    onClick={() => { audio.playSelect(); onCompleteDraft(); }}
                    className="min-h-[44px] px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs tracking-wider font-athletic transition flex items-center gap-1.5"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>START WEEK 1</span>
                  </button>
                )}
              </div>
            </div>
          ) : isUserByeWeek ? (
            <div className="my-4 p-4 rounded-xl bg-sky-500/10 border border-sky-400/40 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-pixel text-sky-300 uppercase tracking-wider">
                    WEEK {careerData.week} · TEAM BYE WEEK
                  </div>
                  <p className="text-xs text-slate-300">
                    {userTeam.city} {userTeam.name} have a scheduled Bye in Week {careerData.week}. Rest injured players, manage contracts/trades, or simulate around the league to advance to Week {careerData.week + 1}.
                  </p>
                  {nextAfterByeOpp && nextAfterByeMatch && (
                    <div className="text-[11px] font-mono text-amber-300 pt-1">
                      Up Next (Week {nextAfterByeMatch.week}): {nextAfterByeMatch.homeTeamId === userTeam.id ? 'vs' : '@'} {nextAfterByeOpp.city} {nextAfterByeOpp.name}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() =>
                    onSimulateNextMatch({
                      id: `bye-w${careerData.week}-${userTeam.id}`,
                      week: careerData.week,
                      homeTeamId: userTeam.id,
                      awayTeamId: userTeam.id,
                      isPlayed: false
                    })
                  }
                  className="min-h-[44px] flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm tracking-wide font-athletic shadow-lg transition cursor-pointer"
                >
                  <FastForward className="w-4 h-4" />
                  <span>SIMULATE WEEK {careerData.week} (ADVANCE TO WEEK {careerData.week + 1})</span>
                </button>
                {onOpenWeeklyScores && (
                  <button
                    onClick={() => {
                      audio.playClick();
                      onOpenWeeklyScores(Math.max(1, careerData.week > 1 ? careerData.week - 1 : 1));
                    }}
                    className="min-h-[44px] px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-sky-500/50 text-sky-300 hover:text-white font-bold text-xs tracking-wider transition flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <BarChart3 className="w-4 h-4 text-sky-400" />
                    <span>SCORES &amp; STATS</span>
                  </button>
                )}
              </div>
            </div>
          ) : nextMatch && opponentTeam ? (
            <div className="my-4">
              {matchupRivalry?.isRivalry && (
                <div className="mb-3 px-3.5 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs bg-rose-500/15 border-rose-500/40 text-rose-300">
                  <div className="flex items-center gap-2 font-bold">
                    <Flame className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>HISTORIC RIVALRY · {matchupRivalry.trophyName}</span>
                    {rivalryRecord && (
                      <span className="text-[11px] font-mono text-rose-200/80">
                        ({rivalryRecord.winsA}-{rivalryRecord.winsB} Series)
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono font-black text-amber-300">
                    +100⚡ CRAZERS WIN BONUS
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-4">
                {/* User Team */}
                <button
                  type="button"
                  onClick={() => {
                    if (onInspectTeam) {
                      audio.playClick();
                      onInspectTeam(userTeam);
                    }
                  }}
                  className="flex items-center gap-3 text-left p-2 -m-2 rounded-xl hover:bg-slate-800/60 transition group"
                  title="Inspect team roster"
                >
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center font-bold text-lg font-athletic shrink-0"
                    style={{ backgroundColor: userTeam.colors.primary, color: userTeam.colors.text }}
                  >
                    {userTeam.abbreviation}
                  </div>
                  <div>
                    <div className="font-bold text-base text-white group-hover:text-amber-300 transition">
                      {userTeam.city} {userTeam.name}
                    </div>
                    <div className="text-xs text-slate-400 font-mono tabular-nums">
                      {userStanding.wins}-{userStanding.losses}{userStanding.ties > 0 ? `-${userStanding.ties}` : ''} (OVR: {ratings.overall}) · <span className="text-sky-400">Roster</span>
                    </div>
                  </div>
                </button>

                <div className="text-lg font-black font-athletic text-amber-400 px-3">VS</div>

                {/* Opponent Team */}
                <button
                  type="button"
                  onClick={() => {
                    if (onInspectTeam) {
                      audio.playClick();
                      onInspectTeam(opponentTeam);
                    }
                  }}
                  className="flex items-center gap-3 text-right p-2 -m-2 rounded-xl hover:bg-slate-800/60 transition group"
                  title="Inspect opponent roster"
                >
                  <div>
                    <div className="font-bold text-base text-white group-hover:text-amber-300 transition">
                      {opponentTeam.city} {opponentTeam.name}
                    </div>
                    <div className="text-xs text-slate-400 font-mono tabular-nums">
                      <span className="text-sky-400">Roster</span> · {opponentStanding?.wins || 0}-{opponentStanding?.losses || 0}{(opponentStanding?.ties || 0) > 0 ? `-${opponentStanding?.ties}` : ''} (OVR: {opponentRatings?.overall || 75})
                    </div>
                  </div>
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center font-bold text-lg font-athletic shrink-0"
                    style={{ backgroundColor: opponentTeam.colors.primary, color: opponentTeam.colors.text }}
                  >
                    {opponentTeam.abbreviation}
                  </div>
                </button>
              </div>

              {/* Matchup Rating Comparison Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6 pt-4 border-t border-slate-800/80 text-xs text-slate-300 tabular-nums">
                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-950/60 border border-slate-800">
                  <span>Your Offense vs Their Defense:</span>
                  <span className="font-bold font-mono text-amber-400">
                    {ratings.offense} vs {opponentRatings?.defense || 75}
                  </span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-950/60 border border-slate-800">
                  <span>Your Defense vs Their Offense:</span>
                  <span className="font-bold font-mono text-emerald-400">
                    {ratings.defense} vs {opponentRatings?.offense || 75}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-3 mt-6">
                {careerData.inProgressMatch ? (
                  <button
                    onClick={() => onResumeMatch?.(careerData.inProgressMatch!)}
                    className="min-h-[44px] flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm tracking-wide font-athletic shadow-lg transition"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>RESUME IN-PROGRESS MATCH (ACTIVE)</span>
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => onPlayNextMatch(nextMatch)}
                      className="min-h-[44px] flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-98 text-slate-950 font-black text-sm tracking-wide font-athletic shadow-lg transition"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>{nextMatch.isPlayoff ? 'PLAY PLAYOFF GAME' : 'PLAY MATCH'}</span>
                    </button>

                    <button
                      onClick={() => onSimulateNextMatch(nextMatch)}
                      className="min-h-[44px] px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs tracking-wider transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <FastForward className="w-4 h-4 text-amber-400" />
                      <span>SIMULATE</span>
                    </button>

                    {onOpenWeeklyScores && (
                      <button
                        onClick={() => {
                          audio.playClick();
                          onOpenWeeklyScores(Math.max(1, careerData.week > 1 ? careerData.week - 1 : 1));
                        }}
                        className="min-h-[44px] px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-sky-500/50 text-sky-300 hover:text-white font-bold text-xs tracking-wider transition flex items-center gap-1.5 cursor-pointer shrink-0"
                        title="View Simulated Scores, Box Scores & Player Stats"
                      >
                        <BarChart3 className="w-4 h-4 text-sky-400" />
                        <span>SCORES &amp; STATS</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          ) : careerData.phase === 'OFFSEASON' ? (
            <div className="my-6 text-center space-y-3">
              <Trophy className="w-10 h-10 text-amber-400 mx-auto" />
              <h3 className="text-lg font-black text-white font-athletic">
                {champTeam
                  ? `${champTeam.city} ${champTeam.name} WON THE CRAZY BOWL!`
                  : `SEASON ${careerData.season} COMPLETED`}
              </h3>
              {latestChamp && (
                <p className="text-xs text-slate-300 font-mono tabular-nums">
                  Final Score: {latestChamp.championScore}–{latestChamp.runnerUpScore} · MVP: {latestChamp.mvpName}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {onStartNextSeason && (
                  <button
                    onClick={() => { audio.playSelect(); onStartNextSeason(); }}
                    className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs font-athletic shadow-lg transition"
                  >
                    START SEASON {careerData.season + 1}
                  </button>
                )}
                <button
                  onClick={onOpenPlayoffs}
                  className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs font-athletic transition"
                >
                  VIEW PLAYOFF BRACKET
                </button>
              </div>
            </div>
          ) : (
            <div className="my-6 text-center space-y-3">
              <Trophy className="w-10 h-10 text-amber-400 mx-auto" />
              <h3 className="text-lg font-bold text-white font-athletic">
                {careerData.week >= 19
                  ? `${getWeekHeading()} IN PROGRESS`
                  : 'REGULAR SEASON COMPLETED'}
              </h3>
              <p className="text-xs text-slate-400">
                {careerData.week === 19
                  ? 'Your team has a bye or missed this round — simulate the round or check the bracket!'
                  : 'Advance the playoff bracket toward the Crazy Bowl!'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                {onSimulatePlayoffRound && (
                  <button
                    onClick={() => { audio.playSelect(); onSimulatePlayoffRound(); }}
                    className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs font-athletic flex items-center gap-1.5 transition"
                  >
                    <FastForward className="w-4 h-4" />
                    <span>SIMULATE ROUND</span>
                  </button>
                )}
                <button
                  onClick={onOpenPlayoffs}
                  className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs font-athletic transition"
                >
                  VIEW PLAYOFF BRACKET
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Team Ratings Card with 16-bit Pixel LED Meters */}
        <div className="retro-card flex flex-col justify-between p-5 sm:p-6 rounded-2xl">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-amber-400 font-pixel mb-4">
              FRANCHISE OVERVIEW
            </div>

            <div className="space-y-4">
              {[
                { label: 'Overall Rating', value: ratings.overall, textClass: 'text-amber-400', barClass: 'bg-amber-400' },
                { label: 'Offense', value: ratings.offense, textClass: 'text-emerald-400', barClass: 'bg-emerald-400' },
                { label: 'Defense', value: ratings.defense, textClass: 'text-sky-400', barClass: 'bg-sky-400' }
              ].map(metric => {
                const litBlocks = Math.max(1, Math.round(metric.value / 10));
                return (
                  <div key={metric.label}>
                    <div className="flex items-center justify-between text-xs text-slate-300 mb-1.5">
                      <span>{metric.label}</span>
                      <span className={`font-bold font-mono tabular-nums ${metric.textClass}`}>{metric.value}</span>
                    </div>
                    <div className="grid grid-cols-10 gap-1">
                      {Array.from({ length: 10 }).map((_, idx) => (
                        <div
                          key={idx}
                          className={`h-2.5 border border-slate-950 ${
                            idx < litBlocks ? metric.barClass : 'bg-slate-800'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t-2 border-slate-800 text-xs text-slate-400 space-y-1.5 tabular-nums">
            <div className="flex justify-between">
              <span>Crazy Bowl Rings:</span>
              <strong className="text-amber-300">
                {(careerData.history || []).filter(h => h.championTeamId === userTeam.id).length} Titles
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Roster Count:</span>
              <strong className="text-slate-200">{userTeam.roster.length} Players</strong>
            </div>
            <div className="flex justify-between items-center">
              <span>Salary Cap Space:</span>
              <div className="flex items-center gap-2">
                <strong className="text-emerald-400">
                  ${(userTeam.salaryCap - userTeam.roster.reduce((acc, p) => acc + p.contractSalary, 0)).toFixed(1)}M
                </strong>
                {onOpenContracts && (
                  <button
                    type="button"
                    onClick={() => { audio.playClick(); onOpenContracts(); }}
                    className="text-[11px] font-bold text-amber-400 hover:text-amber-300 underline cursor-pointer"
                  >
                    Manage
                  </button>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => { audio.playClick(); onOpenRecords('AWARDS'); }}
              className="w-full pt-1.5 text-left text-[11px] font-bold text-sky-400 hover:text-sky-300 transition"
            >
              View Live MVP &amp; Awards Race →
            </button>
          </div>
        </div>
      </div>

      {/* Operations Navigation Grid */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400/90 font-pixel mb-3">
          FRANCHISE MANAGEMENT
        </h3>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <button
            onClick={() => { audio.playSelect(); onOpenRoster(); }}
            className="retro-card min-h-[60px] flex items-center justify-between p-4 rounded-xl hover:border-amber-400/70 transition text-left group"
          >
            <div className="flex items-center gap-3">
              <Users className="w-5 h-5 text-amber-400 shrink-0" />
              <div>
                <div className="font-bold text-sm text-white">Roster &amp; Upgrades</div>
                <div className="text-[11px] text-slate-400">Upgrades &amp; Drawing Limit</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300 transition shrink-0" />
          </button>

          {onOpenContracts && (
            <button
              onClick={() => { audio.playSelect(); onOpenContracts(); }}
              className={`retro-card min-h-[60px] flex items-center justify-between p-4 rounded-xl transition text-left group cursor-pointer ${
                expiringCount > 0
                  ? 'border-amber-400/80 bg-amber-500/10 hover:border-amber-400'
                  : 'hover:border-amber-400/70'
              }`}
            >
              <div className="flex items-center gap-3">
                <FileText className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <div className="font-bold text-sm text-white flex items-center gap-1.5">
                    <span>Contracts &amp; Cap</span>
                    {expiringCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-black bg-amber-400/25 text-amber-300 border border-amber-400/50">
                        {expiringCount} EXPIRING
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400">Extensions, cap &amp; releases</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300 transition shrink-0" />
            </button>
          )}

          <button
            onClick={() => { audio.playSelect(); onOpenStandings(); }}
            className="retro-card min-h-[60px] flex items-center justify-between p-4 rounded-xl hover:border-amber-400/70 transition text-left group"
          >
            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <div className="font-bold text-sm text-white">Divisions &amp; Standings</div>
                <div className="text-[11px] text-slate-400">8 divisions &amp; schedule</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300 transition shrink-0" />
          </button>

          <button
            onClick={() => { audio.playSelect(); onOpenPlayoffs(); }}
            className="retro-card min-h-[60px] flex items-center justify-between p-4 rounded-xl hover:border-amber-400/70 transition text-left group"
          >
            <div className="flex items-center gap-3">
              <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
              <div>
                <div className="font-bold text-sm text-white">Playoffs</div>
                <div className="text-[11px] text-slate-400">Championship bracket</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300 transition shrink-0" />
          </button>

          <button
            onClick={() => { audio.playSelect(); onOpenPractice?.(); }}
            className="retro-card min-h-[60px] flex items-center justify-between p-4 rounded-xl hover:border-amber-400/70 transition text-left group"
          >
            <div className="flex items-center gap-3">
              <Dumbbell className="w-5 h-5 text-amber-400 shrink-0" />
              <div>
                <div className="font-bold text-sm text-white">Practice Academy</div>
                <div className="text-[11px] text-slate-400">Drills &amp; stat boosts</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300 transition shrink-0" />
          </button>

          <button
            onClick={() => { audio.playSelect(); onOpenRecords('HOF'); }}
            className="retro-card min-h-[60px] flex items-center justify-between p-4 rounded-xl hover:border-amber-400/70 transition text-left group"
          >
            <div className="flex items-center gap-3">
              <Award className="w-5 h-5 text-amber-300 shrink-0" />
              <div>
                <div className="font-bold text-sm text-white">Hall of Fame</div>
                <div className="text-[11px] text-slate-400">Legends &amp; records</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300 transition shrink-0" />
          </button>

          {careerData.phase === 'DRAFT' && (
            <button
              onClick={() => { audio.playSelect(); onOpenDraft(); }}
              className="retro-card-gold min-h-[60px] flex items-center justify-between p-4 rounded-xl hover:brightness-110 transition text-left group"
            >
              <div className="flex items-center gap-3">
                <Sparkles className="w-5 h-5 text-amber-300 shrink-0" />
                <div>
                  <div className="font-bold text-sm text-white">Season Draft</div>
                  <div className="text-[11px] text-amber-200">Pre-season rookie picks</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-amber-300 transition shrink-0" />
            </button>
          )}

          <button
            onClick={() => { audio.playSelect(); onOpenFreeAgency(); }}
            className="retro-card min-h-[60px] flex items-center justify-between p-4 rounded-xl hover:border-amber-400/70 transition text-left group"
          >
            <div className="flex items-center gap-3">
              <DollarSign className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <div className="font-bold text-sm text-white">Free Agency</div>
                <div className="text-[11px] text-slate-400">Buy &amp; sign players</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300 transition shrink-0" />
          </button>

          <button
            onClick={() => { audio.playSelect(); onOpenTrading(); }}
            className="retro-card min-h-[60px] flex items-center justify-between p-4 rounded-xl hover:border-amber-400/70 transition text-left group"
          >
            <div className="flex items-center gap-3">
              <RefreshCw className="w-5 h-5 text-sky-400 shrink-0" />
              <div>
                <div className="font-bold text-sm text-white">Trade Block</div>
                <div className={`text-[11px] ${careerData.week > 9 ? 'text-rose-400' : careerData.week === 9 ? 'text-amber-300 font-bold' : 'text-slate-400'}`}>
                  {careerData.week > 9 ? 'Closed (Wk 10+)' : careerData.week === 9 ? 'FINAL WEEK (Wk 9!)' : 'Players & 7-Rnd Picks (Wks 1–9)'}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300 transition shrink-0" />
          </button>

          <button
            onClick={() => { audio.playSelect(); onOpenCoaching(); }}
            className="retro-card min-h-[60px] flex items-center justify-between p-4 rounded-xl hover:border-amber-400/70 transition text-left group"
          >
            <div className="flex items-center gap-3">
              <Briefcase className="w-5 h-5 text-orange-400 shrink-0" />
              <div>
                <div className="font-bold text-sm text-white">Coaching Staff</div>
                <div className="text-[11px] text-slate-400">HC, OC, DC perks</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300 transition shrink-0" />
          </button>

          <button
            onClick={() => { audio.playSelect(); onOpenFacilities(); }}
            className="retro-card min-h-[60px] flex items-center justify-between p-4 rounded-xl hover:border-amber-400/70 transition text-left group"
          >
            <div className="flex items-center gap-3">
              <Building className="w-5 h-5 text-purple-400 shrink-0" />
              <div>
                <div className="font-bold text-sm text-white">Facilities</div>
                <div className="text-[11px] text-slate-400">Stadium upgrades</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300 transition shrink-0" />
          </button>
        </div>
      </div>

      {/* Expanded Stadium & League Operations Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Team Medical / Injury Report */}
        <div className="retro-card p-4 sm:p-5 rounded-2xl flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-pixel text-rose-300">
              <Activity className="w-4 h-4 text-rose-400" />
              <span>INJURY REPORT</span>
            </div>
            <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
              injuredUserPlayers.length > 0
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
            }`}>
              {injuredUserPlayers.length === 0 ? 'FULL HEALTH' : `${injuredUserPlayers.length} SIDELINED`}
            </span>
          </div>

          {injuredUserPlayers.length === 0 ? (
            <div className="text-xs text-slate-400 py-2">
              All {userTeam.roster.length} roster players are cleared for action. Medical Center Lvl {userTeam.facilities?.medical || 2} active.
            </div>
          ) : (
            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
              {injuredUserPlayers.map(p => (
                <div key={p.id} className="flex items-center justify-between gap-2 text-xs bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-2">
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">
                      {p.position} #{p.number} {formatPlayerName(p)}
                    </div>
                    <div className="text-[11px] text-rose-300 truncate">{p.injuryStatus?.type}</div>
                  </div>
                  <span className="font-mono font-bold text-amber-300 shrink-0">
                    {p.injuryStatus?.weeksRemaining}W
                  </span>
                </div>
              ))}
            </div>
          )}

          <button
            onClick={() => { audio.playSelect(); onOpenRoster(); }}
            className="min-h-[40px] w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-amber-300 transition"
          >
            {injuredUserPlayers.length > 0 ? 'Treat Injuries in Medical Rehab →' : 'Manage Active Depth Chart →'}
          </button>
        </div>

        {/* 32-Team League Leaders */}
        <div className="retro-card p-4 sm:p-5 rounded-2xl flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-pixel text-amber-400">
              <BarChart3 className="w-4 h-4 text-amber-400" />
              <span>LEAGUE LEADERS</span>
            </div>
            <button
              onClick={() => { audio.playClick(); onOpenRecords('SEASON'); }}
              className="text-[11px] font-bold text-sky-400 hover:text-sky-300"
            >
              All Leaders →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs tabular-nums">
            {[
              { label: 'PASS YDS', entry: topPasser, val: topPasser ? `${topPasser.player.seasonStats.passYards} YDS` : '0 YDS' },
              { label: 'RUSH YDS', entry: topRusher, val: topRusher ? `${topRusher.player.seasonStats.rushYards} YDS` : '0 YDS' },
              { label: 'REC YDS', entry: topReceiver, val: topReceiver ? `${topReceiver.player.seasonStats.recYards} YDS` : '0 YDS' },
              { label: 'SACKS', entry: topSacks, val: topSacks ? `${topSacks.player.seasonStats.sacks} SCK` : '0 SCK' }
            ].map(stat => (
              <button
                key={stat.label}
                type="button"
                onClick={() => {
                  if (stat.entry && onInspectTeam) {
                    audio.playClick();
                    onInspectTeam(stat.entry.team);
                  }
                }}
                className="flex flex-col text-left p-2.5 rounded-lg bg-slate-950/75 border border-slate-800 hover:border-amber-400/50 transition"
              >
                <div className="flex items-center justify-between text-[10px] font-pixel text-slate-400">
                  <span>{stat.label}</span>
                  {stat.entry && <span className="text-amber-300">{stat.entry.team.abbreviation}</span>}
                </div>
                <div className="font-bold text-white truncate mt-1">
                  {stat.entry ? formatPlayerName(stat.entry.player) : '—'}
                </div>
                <div className="font-mono text-[11px] font-bold text-emerald-400 mt-0.5">{stat.val}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Weekly League Wire & Dynamic Starter Ticker */}
        <div className="retro-card p-4 sm:p-5 rounded-2xl flex flex-col gap-3 overflow-hidden min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-pixel text-sky-400 whitespace-nowrap shrink-0">
              <Newspaper className="w-4 h-4 text-sky-400 shrink-0" />
              <span>LEAGUE WIRE</span>
            </div>
            <div className="flex flex-wrap items-center gap-1 min-w-0">
              {(['ALL', 'STARTERS', 'INJURIES'] as const).map(tab => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => { audio.playClick(); setWireTab(tab); }}
                  className={`px-2 py-1 rounded text-[9px] font-pixel transition cursor-pointer whitespace-nowrap shrink-0 ${
                    wireTab === tab
                      ? 'bg-sky-400 text-slate-950 font-bold'
                      : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  {tab === 'STARTERS' && starterUpdates.length > 0 ? `STARTERS (${starterUpdates.length})` : tab}
                </button>
              ))}
            </div>
          </div>

          {/* User QB Quick Lineup Rotation Bar */}
          {userQBs.length >= 2 && activeUserQB && (
            <div className="p-2.5 rounded-xl bg-slate-950/85 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                <span className="text-[9px] font-pixel text-amber-400 uppercase whitespace-nowrap shrink-0">
                  QB1:
                </span>
                <span className="block font-bold text-white truncate text-[11px] min-w-0">
                  #{activeUserQB.number} {formatPlayerName(activeUserQB)} ({activeUserQB.overall} OVR)
                </span>
              </div>
              {backupUserQBs.length > 0 && (
                <button
                  type="button"
                  onClick={() => handlePromoteQB(backupUserQBs[0])}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[10px] whitespace-nowrap shrink-0 transition cursor-pointer flex items-center gap-1"
                  title="Promote backup QB to starter"
                >
                  <ArrowRightLeft className="w-3 h-3 shrink-0" />
                  <span>Start #{backupUserQBs[0].number} {formatPlayerName(backupUserQBs[0])}</span>
                </button>
              )}
            </div>
          )}

          {/* News & Updates List */}
          {(() => {
            const filteredNews = recentNews.filter(item => {
              if (wireTab === 'STARTERS') return item.category === 'STARTER';
              if (wireTab === 'INJURIES') return item.category === 'INJURY' || item.category === 'RECOVERY';
              return true;
            });

            if (filteredNews.length === 0 && starterUpdates.length === 0) {
              return (
                <div className="text-xs text-slate-400 py-2">
                  Play or simulate Week 1 to unlock live league depth chart updates, Rams QB rotations, injuries, and game highlights.
                </div>
              );
            }

            return (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {/* Specific Weekly Starter Updates */}
                {wireTab === 'STARTERS' && starterUpdates.length > 0 && (
                  <div className="space-y-1.5 pb-1">
                    {starterUpdates.slice(0, 8).map(upd => (
                      <div key={upd.id} className="text-xs bg-slate-950/80 border border-sky-950 rounded-lg p-2 flex items-start gap-2">
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-400 text-slate-950 shrink-0">
                          {upd.teamAbbr} {upd.position}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-white text-[11px] leading-tight">
                            {upd.playerInName} (#{upd.playerInNumber}, {upd.playerInOverall} OVR)
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {upd.reason}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Filtered Recent News Items */}
                {filteredNews.slice(0, 8).map(item => (
                  <div key={item.id} className="text-xs bg-slate-950/75 border border-slate-800 rounded-lg px-2.5 py-2 leading-snug">
                    <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-mono font-bold mr-1.5 ${
                      item.category === 'INJURY'
                        ? 'bg-rose-500/20 text-rose-300'
                        : item.category === 'RECOVERY'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : item.category === 'STARTER'
                            ? 'bg-sky-500/20 text-sky-300'
                            : 'bg-amber-500/20 text-amber-300'
                    }`}>
                      WK{item.week} · {item.category}
                    </span>
                    <span className="text-slate-200">{item.text}</span>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
