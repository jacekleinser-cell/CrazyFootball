import React, { useMemo, useState } from 'react';
import {
  ChampionshipHistory,
  HallOfFameEntry,
  LeagueAward,
  LeagueAwardCategory,
  Player,
  Team,
  TeamStanding
} from '../types';
import { computeAwardRaces } from '../franchise/simulation';
import { INITIAL_HALL_OF_FAME, isPlayerHofEligible } from '../data/hallOfFame';
import { PlayerPortrait } from './PlayerPortrait';
import { audio } from '../utils/audio';
import { formatPlayerName } from '../utils/storage';
import { ArrowLeft, Award, Trophy, Shield, Star, Search, Crown, X, ChevronRight } from 'lucide-react';

export type RecordsTab = 'AWARDS' | 'SEASON' | 'CAREER' | 'HOF' | 'DYNASTY';

interface RecordsViewProps {
  teams: Team[];
  standings?: Record<string, TeamStanding>;
  season?: number;
  hallOfFame?: HallOfFameEntry[];
  history?: ChampionshipHistory[];
  awards?: LeagueAward[];
  userTeamId?: string;
  initialTab?: RecordsTab;
  onInductPlayer?: (player: Player, team: Team) => void;
  onBack: () => void;
}

const HOF_POS_FILTERS = [
  { id: 'ALL', label: 'ALL LEGENDS' },
  { id: 'QB', label: 'QB' },
  { id: 'RB', label: 'RB' },
  { id: 'REC', label: 'WR / TE' },
  { id: 'OL', label: 'OL' },
  { id: 'FRONT7', label: 'DL / LB' },
  { id: 'DB', label: 'CB / S' },
  { id: 'ST', label: 'K / P' }
] as const;

export const RecordsView: React.FC<RecordsViewProps> = ({
  teams,
  standings,
  season = 1,
  hallOfFame = INITIAL_HALL_OF_FAME,
  history = [],
  awards = [],
  userTeamId,
  initialTab = 'SEASON',
  onInductPlayer,
  onBack
}) => {
  const [activeTab, setActiveTab] = useState<RecordsTab>(initialTab);
  const [category, setCategory] = useState<'PASSING' | 'RUSHING' | 'RECEIVING' | 'DEFENSE' | 'KICKING'>('PASSING');
  const [selectedAwardCat, setSelectedAwardCat] = useState<LeagueAwardCategory>('MVP');
  const [hofFilter, setHofFilter] = useState<string>('ALL');
  const [hofSearch, setHofSearch] = useState('');
  const [selectedHofEntry, setSelectedHofEntry] = useState<HallOfFameEntry | null>(null);

  const teamMap = useMemo(() => new Map(teams.map(t => [t.id, t])), [teams]);
  const userTeam = userTeamId ? teamMap.get(userTeamId) : undefined;

  // Merge existing franchise Hall of Fame with the expanded 38+ legend database so older saves also show every Canton legend
  const combinedHallOfFame = useMemo(() => {
    const byId = new Map<string, HallOfFameEntry>();
    for (const entry of hallOfFame) {
      byId.set(entry.id, entry);
    }
    for (const legend of INITIAL_HALL_OF_FAME) {
      if (!byId.has(legend.id)) {
        byId.set(legend.id, legend);
      }
    }
    return Array.from(byId.values());
  }, [hallOfFame]);

  const filteredHof = useMemo(() => {
    const q = hofSearch.trim().toLowerCase();
    return combinedHallOfFame.filter(entry => {
      if (q && !entry.playerName.toLowerCase().includes(q) && !entry.teamName.toLowerCase().includes(q) && !entry.teamAbbr.toLowerCase().includes(q)) {
        return false;
      }
      if (hofFilter === 'ALL') return true;
      if (hofFilter === 'QB') return entry.position === 'QB';
      if (hofFilter === 'RB') return entry.position === 'RB';
      if (hofFilter === 'REC') return entry.position === 'WR' || entry.position === 'TE';
      if (hofFilter === 'OL') return ['OL', 'LT', 'LG', 'C', 'RG', 'RT'].includes(entry.position);
      if (hofFilter === 'FRONT7') return ['DE', 'DT', 'LB'].includes(entry.position);
      if (hofFilter === 'DB') return entry.position === 'CB' || entry.position === 'S';
      if (hofFilter === 'ST') return entry.position === 'K' || entry.position === 'P';
      return true;
    });
  }, [combinedHallOfFame, hofFilter, hofSearch]);

  const allPlayers: { player: Player; team: Team }[] = [];
  for (const team of teams) {
    for (const player of team.roster) {
      allPlayers.push({ player, team });
    }
  }

  const statMode = activeTab === 'CAREER' ? 'CAREER' : 'SEASON';

  const getRankedList = () => {
    switch (category) {
      case 'PASSING':
        return allPlayers
          .filter(p => p.player.position === 'QB')
          .sort((a, b) => {
            const statsA = statMode === 'SEASON' ? a.player.seasonStats : a.player.careerStats;
            const statsB = statMode === 'SEASON' ? b.player.seasonStats : b.player.careerStats;
            return statsB.passYards - statsA.passYards;
          });

      case 'RUSHING':
        return allPlayers
          .filter(p => p.player.position === 'RB')
          .sort((a, b) => {
            const statsA = statMode === 'SEASON' ? a.player.seasonStats : a.player.careerStats;
            const statsB = statMode === 'SEASON' ? b.player.seasonStats : b.player.careerStats;
            return statsB.rushYards - statsA.rushYards;
          });

      case 'RECEIVING':
        return allPlayers
          .filter(p => p.player.position === 'WR' || p.player.position === 'TE')
          .sort((a, b) => {
            const statsA = statMode === 'SEASON' ? a.player.seasonStats : a.player.careerStats;
            const statsB = statMode === 'SEASON' ? b.player.seasonStats : b.player.careerStats;
            return statsB.recYards - statsA.recYards;
          });

      case 'DEFENSE':
        return allPlayers
          .filter(p => ['DE', 'LE', 'RE', 'DT', 'DT1', 'DT2', 'LB', 'CB', 'S'].includes(p.player.position))
          .sort((a, b) => {
            const statsA = statMode === 'SEASON' ? a.player.seasonStats : a.player.careerStats;
            const statsB = statMode === 'SEASON' ? b.player.seasonStats : b.player.careerStats;
            return (
              statsB.sacks * 3 + statsB.interceptions * 4 + statsB.tacklesForLoss * 1.5 + statsB.tackles -
              (statsA.sacks * 3 + statsA.interceptions * 4 + statsA.tacklesForLoss * 1.5 + statsA.tackles)
            );
          });

      case 'KICKING':
        return allPlayers
          .filter(p => p.player.position === 'K' || p.player.position === 'P')
          .sort((a, b) => {
            const statsA = statMode === 'SEASON' ? a.player.seasonStats : a.player.careerStats;
            const statsB = statMode === 'SEASON' ? b.player.seasonStats : b.player.careerStats;
            return (
              statsB.fgMade * 3 + statsB.puntYards * 0.02 -
              (statsA.fgMade * 3 + statsA.puntYards * 0.02)
            );
          });
    }
  };

  const awardRaces = useMemo(
    () => computeAwardRaces(teams, standings || {}, season),
    [teams, standings, season]
  );
  const activeRace = awardRaces.find(r => r.category === selectedAwardCat) || awardRaces[0];
  const mvpLeader = awardRaces[0]?.candidates[0];

  const ranked = getRankedList().slice(0, 20);
  const inductedKeys = new Set(combinedHallOfFame.map(h => `${h.playerName.toLowerCase()}__${h.teamId}`));
  const seasonHasHofInductee = combinedHallOfFame.some(
    h => h.inductedSeason === season && !h.id.startsWith('hof-legend-')
  );
  const eligibleUserLegends = userTeam
    ? userTeam.roster.filter(
        p =>
          isPlayerHofEligible(p) &&
          !inductedKeys.has(`${p.firstName} ${p.lastName}__${userTeam.id}`.toLowerCase())
      )
    : [];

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
              <Award className="w-5 h-5 text-amber-400" />
              <h1 className="text-xl sm:text-2xl font-black font-athletic text-white">
                MVP RACES, HALL OF FAME &amp; RECORDS
              </h1>
            </div>
            <div className="text-xs text-slate-400">
              {combinedHallOfFame.length} Canton legends, 8 live award races &amp; statistical leaders across 32 teams
            </div>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800">
          {(
            [
              { id: 'AWARDS', label: 'MVP & AWARDS' },
              { id: 'SEASON', label: 'SEASON LEADERS' },
              { id: 'CAREER', label: 'CAREER LEADERS' },
              { id: 'HOF', label: `HALL OF FAME (${combinedHallOfFame.length})` },
              { id: 'DYNASTY', label: 'CHAMPIONS' }
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              onClick={() => {
                audio.playClick();
                setActiveTab(tab.id);
              }}
              className={`min-h-[38px] px-3 sm:px-4 py-1.5 rounded-lg text-xs font-bold font-athletic transition whitespace-nowrap shrink-0 ${
                activeTab === tab.id ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* LIVE MVP & 8-CATEGORY AWARDS RACE TAB */}
      {activeTab === 'AWARDS' && (
        <div className="space-y-5">
          {/* Category Selector Strip */}
          <div className="flex flex-wrap items-center gap-2">
            {awardRaces.map(race => {
              const shortLabel =
                race.category === 'COACH_OF_YEAR'
                  ? 'COACH'
                  : race.category === 'SPECIAL_TEAMS_POTY'
                    ? 'SPECIAL TEAMS'
                    : race.category;
              const isSelected = activeRace?.category === race.category;
              return (
                <button
                  key={race.category}
                  onClick={() => {
                    audio.playClick();
                    setSelectedAwardCat(race.category);
                  }}
                  className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-black font-athletic tracking-wide transition whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-lg'
                      : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-600 hover:text-white'
                  }`}
                >
                  {shortLabel}
                </button>
              );
            })}
          </div>

          {/* Active Category Top-5 Race Card */}
          {activeRace && (
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/75 border-2 border-amber-500/40 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
                <div>
                  <div className="flex items-center gap-2">
                    <Crown className="w-4 h-4 text-amber-400" />
                    <h2 className="text-base sm:text-lg font-black font-athletic text-amber-300">
                      SEASON {season} {activeRace.title} RACE
                    </h2>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">{activeRace.subtitle}</p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-amber-300 font-bold">
                  TOP 5 CONTENDERS
                </span>
              </div>

              <div className="space-y-2.5">
                {activeRace.candidates.map((cand, idx) => {
                  const topScore = Math.max(1, activeRace.candidates[0]?.score || 1);
                  const pct = Math.max(12, Math.min(100, Math.round((cand.score / topScore) * 100)));
                  return (
                    <div
                      key={`${activeRace.category}-${cand.id}`}
                      className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                        idx === 0
                          ? 'bg-gradient-to-r from-amber-500/15 via-slate-950 to-slate-950 border-amber-400/60'
                          : 'bg-slate-950/85 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`min-w-[36px] h-9 px-2 rounded-lg flex items-center justify-center font-mono font-black text-sm shrink-0 ${
                            idx === 0
                              ? 'bg-amber-400 text-slate-950'
                              : idx === 1
                                ? 'bg-slate-300 text-slate-950'
                                : idx === 2
                                  ? 'bg-amber-700 text-white'
                                  : 'bg-slate-900 text-slate-400 border border-slate-800'
                          }`}
                        >
                          #{cand.rank}
                        </span>

                        {cand.portrait && !cand.isCoach ? (
                          <PlayerPortrait
                            portrait={cand.portrait}
                            jerseyNumber={cand.jerseyNumber}
                            teamColors={cand.teamColors}
                            size={48}
                            playerName={cand.name}
                          />
                        ) : (
                          <div
                            className="w-12 h-12 rounded-xl border border-slate-700 flex items-center justify-center font-pixel text-[10px] font-bold shrink-0"
                            style={{ backgroundColor: cand.teamColors.primary, color: cand.teamColors.text }}
                          >
                            HC
                          </div>
                        )}

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-black text-sm sm:text-base text-white truncate">
                              {cand.name}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono font-bold text-slate-300">
                              {cand.position}
                            </span>
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-athletic font-bold"
                              style={{ backgroundColor: cand.teamColors.primary, color: cand.teamColors.text }}
                            >
                              {cand.teamAbbr} ({cand.teamRecord})
                            </span>
                          </div>
                          <div className="text-xs font-mono text-slate-300 mt-0.5 truncate tabular-nums">
                            {cand.statsSummary}
                          </div>
                        </div>
                      </div>

                      <div className="sm:w-44 shrink-0 flex flex-col gap-1">
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                          <span className="text-slate-400">RACE SCORE</span>
                          <span className="font-bold text-amber-300">{cand.score.toFixed(1)}</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                          <div
                            className={`h-full rounded-full ${idx === 0 ? 'bg-amber-400' : 'bg-sky-500'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Snapshot of All 8 Category Leaders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {awardRaces.map(race => {
              const leader = race.candidates[0];
              if (!leader) return null;
              return (
                <button
                  key={`snap-${race.category}`}
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setSelectedAwardCat(race.category);
                  }}
                  className={`p-3.5 rounded-xl border text-left transition ${
                    activeRace?.category === race.category
                      ? 'bg-amber-500/10 border-amber-400'
                      : 'bg-slate-900/75 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="text-[9px] font-pixel text-amber-400 truncate">
                    {race.category.replace(/_/g, ' ')}
                  </div>
                  <div className="font-black text-sm text-white truncate mt-1">
                    {leader.name} <span className="text-amber-300">({leader.teamAbbr})</span>
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono truncate mt-0.5 tabular-nums">
                    {leader.statsSummary}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* HALL OF FAME TAB */}
      {activeTab === 'HOF' && (
        <div className="space-y-5">
          {userTeam && eligibleUserLegends.length > 0 && onInductPlayer && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Star className="w-4 h-4 text-amber-400" />
                  <span className="text-[10px] font-pixel text-amber-300 uppercase">
                    ELIGIBLE {userTeam.abbreviation} FRANCHISE LEGENDS (1 INDUCTEE / YEAR)
                  </span>
                </div>
                <span className="text-[11px] text-slate-300">
                  {seasonHasHofInductee
                    ? `Class of ${season} is filled (1/1 added this year)`
                    : '88+ OVR, 8+ Yrs, or Milestone Stats · 1 spot open'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {eligibleUserLegends.slice(0, 6).map(p => (
                  <div
                    key={p.id}
                    className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerPortrait
                        portrait={p.portrait}
                        jerseyNumber={p.number}
                        teamColors={userTeam.colors}
                        size={40}
                        playerName={formatPlayerName(p)}
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-white truncate">
                          {formatPlayerName(p)}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {p.position} · {p.overall} OVR · {p.experience} Yrs
                        </div>
                      </div>
                    </div>
                    <button
                      disabled={seasonHasHofInductee}
                      onClick={() => {
                        audio.playSelect();
                        onInductPlayer(p, userTeam);
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-[11px] font-athletic shrink-0 transition"
                    >
                      {seasonHasHofInductee ? 'CLASS FULL' : 'INDUCT'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* HOF Position Filter Bar & Search */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800">
              {HOF_POS_FILTERS.map(f => (
                <button
                  key={f.id}
                  onClick={() => {
                    audio.playClick();
                    setHofFilter(f.id);
                  }}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold font-athletic transition whitespace-nowrap shrink-0 ${
                    hofFilter === f.id ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={hofSearch}
                onChange={e => setHofSearch(e.target.value)}
                placeholder="Search legend or team..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          {/* Clickable Bronze/Gold Plaques Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredHof.map(entry => (
              <button
                key={entry.id}
                type="button"
                onClick={() => {
                  audio.playClick();
                  setSelectedHofEntry(entry);
                }}
                className="p-4 rounded-2xl bg-gradient-to-br from-amber-950/35 via-slate-900 to-slate-950 border-2 border-amber-500/45 hover:border-amber-300 hover:-translate-y-0.5 shadow-xl flex flex-col justify-between gap-3 text-left cursor-pointer transition group"
              >
                <div className="flex items-start justify-between gap-3 w-full">
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerPortrait
                      portrait={entry.portrait}
                      jerseyNumber={entry.jerseyNumber}
                      teamColors={entry.teamColors}
                      size={56}
                      playerName={entry.playerName}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-pixel text-[8px] font-bold">
                          {entry.position} #{entry.jerseyNumber}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded font-athletic font-bold text-[10px]"
                          style={{ backgroundColor: entry.teamColors.primary, color: entry.teamColors.text }}
                        >
                          {entry.teamAbbr}
                        </span>
                      </div>
                      <h3 className="font-black text-lg text-amber-200 group-hover:text-amber-100 font-athletic truncate mt-0.5">
                        {formatPlayerName({ name: entry.playerName })}
                      </h3>
                      <div className="text-[11px] text-slate-400 truncate">
                        {entry.teamName} · Class of {entry.inductedSeason}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[9px] font-pixel text-slate-400">PEAK</div>
                    <div className="font-mono font-black text-lg text-amber-400 tabular-nums">
                      {entry.overallPeak}
                    </div>
                  </div>
                </div>

                <div className="w-full text-xs text-slate-200 font-medium bg-slate-950/75 border border-slate-800 rounded-xl px-3 py-2">
                  {entry.careerHighlight}
                </div>

                <div className="w-full flex items-center justify-between text-[11px] font-mono text-slate-400 pt-1 tabular-nums">
                  <span>{entry.yearsPlayed} Seasons</span>
                  <span className="text-amber-300 font-bold">
                    {entry.championships} {entry.championships === 1 ? 'Bowl' : 'Bowls'}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-sky-300 group-hover:text-amber-300 font-athletic font-bold">
                    <span>Career Stats</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* DYNASTY / CHAMPIONS TAB */}
      {activeTab === 'DYNASTY' && (
        <div className="space-y-5">
          <div className="p-4 rounded-2xl bg-slate-900/75 border border-amber-500/35 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-pixel text-amber-400">
                <Star className="w-4 h-4" />
                <span>SEASON {season} LIVE AWARD FRONTRUNNERS (ALL 8 CATEGORIES)</span>
              </div>
              <button
                onClick={() => {
                  audio.playClick();
                  setActiveTab('AWARDS');
                }}
                className="text-[11px] font-bold text-amber-300 hover:text-amber-200"
              >
                Open Full Top-5 Race →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {awardRaces.map(race => {
                const leader = race.candidates[0];
                if (!leader) return null;
                return (
                  <div
                    key={`race-${race.category}`}
                    className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-1.5"
                  >
                    <div className="text-[9px] font-pixel text-amber-400">
                      {race.category.replace(/_/g, ' ')}
                    </div>
                    <div className="font-bold text-xs text-white truncate">
                      {leader.name} <span className="text-amber-300">({leader.teamAbbr})</span>
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono tabular-nums truncate">
                      {leader.statsSummary}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
              <div className="flex items-center gap-2 text-xs font-pixel text-amber-400">
                <Trophy className="w-4 h-4" />
                <span>CRAZY BOWL CHAMPIONS</span>
              </div>
              {history.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
                  No Crazy Bowl champions recorded yet in this dynasty. Finish Season 1 Playoffs to crown your first champion!
                </div>
              ) : (
                <div className="space-y-2.5">
                  {[...history].reverse().map(ch => {
                    const champ = teamMap.get(ch.championTeamId);
                    const runner = teamMap.get(ch.runnerUpTeamId);
                    return (
                      <div
                        key={ch.season}
                        className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="px-2 py-1 rounded bg-amber-400 text-slate-950 font-pixel text-[9px] font-bold">
                            S{ch.season}
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-white truncate">
                              {champ ? `${champ.city} ${champ.name}` : ch.championTeamId}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              def. {runner ? `${runner.city} ${runner.name}` : ch.runnerUpTeamId} · MVP: {formatPlayerName({ name: ch.mvpName })}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono font-black text-sm text-amber-300 tabular-nums shrink-0">
                          {ch.championScore}-{ch.runnerUpScore}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
              <div className="flex items-center gap-2 text-xs font-pixel text-sky-400">
                <Shield className="w-4 h-4" />
                <span>SEASON AWARDS LOG</span>
              </div>
              {awards.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
                  Season awards &amp; MVPs are archived at the end of every season.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                  {[...awards].reverse().map((aw, idx) => (
                    <div
                      key={`${aw.season}-${aw.award}-${idx}`}
                      className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-[10px] font-pixel text-amber-400">
                          SEASON {aw.season} · {aw.award.replace(/_/g, ' ')}
                        </div>
                        <div className="font-bold text-sm text-white truncate">
                          {formatPlayerName({ name: aw.winnerName })} ({aw.winnerTeam})
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">{aw.statsSummary}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SEASON / CAREER LEADERS TABS */}
      {(activeTab === 'SEASON' || activeTab === 'CAREER') && (
        <>
          {activeTab === 'SEASON' && mvpLeader && (
            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-amber-500/35 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Star className="w-4 h-4 text-amber-400 shrink-0" />
                <div className="text-xs truncate">
                  <span className="font-pixel text-[10px] text-amber-400 mr-2">MVP LEADER</span>
                  <span className="font-bold text-white">{mvpLeader.name}</span>
                  <span className="text-amber-300 ml-1">({mvpLeader.teamAbbr})</span>
                  <span className="text-slate-400 font-mono ml-2 hidden sm:inline">
                    {mvpLeader.statsSummary}
                  </span>
                </div>
              </div>
              <button
                onClick={() => {
                  audio.playClick();
                  setActiveTab('AWARDS');
                }}
                className="min-h-[36px] px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-amber-300 transition shrink-0"
              >
                Full MVP &amp; Awards Race →
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 p-1 rounded-xl bg-slate-900 border border-slate-800 w-fit">
            {(['PASSING', 'RUSHING', 'RECEIVING', 'DEFENSE', 'KICKING'] as const).map(cat => (
              <button
                key={cat}
                onClick={() => {
                  audio.playClick();
                  setCategory(cat);
                }}
                className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-bold font-athletic tracking-wide transition ${
                  category === cat ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="bg-slate-900 text-slate-400 font-pixel uppercase text-[10px] tracking-wider border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">RANK</th>
                  <th className="py-3 px-4">PLAYER</th>
                  <th className="py-3 px-4">TEAM</th>
                  {category === 'PASSING' && (
                    <>
                      <th className="py-3 px-4 text-center">YARDS</th>
                      <th className="py-3 px-4 text-center">TDS</th>
                      <th className="py-3 px-4 text-center">CMP / ATT</th>
                      <th className="py-3 px-4 text-center">INTS</th>
                    </>
                  )}
                  {category === 'RUSHING' && (
                    <>
                      <th className="py-3 px-4 text-center">YARDS</th>
                      <th className="py-3 px-4 text-center">TDS</th>
                      <th className="py-3 px-4 text-center">CARRIES</th>
                      <th className="py-3 px-4 text-center">AVG</th>
                    </>
                  )}
                  {category === 'RECEIVING' && (
                    <>
                      <th className="py-3 px-4 text-center">YARDS</th>
                      <th className="py-3 px-4 text-center">TDS</th>
                      <th className="py-3 px-4 text-center">RECEPTIONS</th>
                      <th className="py-3 px-4 text-center">AVG</th>
                    </>
                  )}
                  {category === 'DEFENSE' && (
                    <>
                      <th className="py-3 px-4 text-center">TACKLES</th>
                      <th className="py-3 px-4 text-center">TFL</th>
                      <th className="py-3 px-4 text-center">SACKS</th>
                      <th className="py-3 px-4 text-center">INTS</th>
                      <th className="py-3 px-4 text-center">FF</th>
                    </>
                  )}
                  {category === 'KICKING' && (
                    <>
                      <th className="py-3 px-4 text-center">FG MADE / ATT</th>
                      <th className="py-3 px-4 text-center">FG %</th>
                      <th className="py-3 px-4 text-center">PUNTS</th>
                      <th className="py-3 px-4 text-center">PUNT AVG</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {ranked.map((item, idx) => {
                  const stats = statMode === 'SEASON' ? item.player.seasonStats : item.player.careerStats;
                  return (
                    <tr key={item.player.id} className="hover:bg-slate-800/50 transition">
                      <td className="py-3 px-4 font-mono font-bold">
                        <span
                          className={`px-2 py-0.5 rounded text-xs ${
                            idx === 0 ? 'bg-amber-400 text-slate-950' : 'text-slate-400'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-white text-sm">
                          {formatPlayerName(item.player)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {item.player.position} · Age {item.player.age}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold font-athletic text-slate-300">
                          {item.team.city} {item.team.name}
                        </span>
                      </td>

                      {category === 'PASSING' && (
                        <>
                          <td className="py-3 px-4 text-center font-bold font-mono text-amber-400 text-sm">
                            {stats.passYards}
                          </td>
                          <td className="py-3 px-4 text-center font-bold font-mono text-emerald-400">
                            {stats.passTds}
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-slate-300">
                            {stats.passCompletions} / {stats.passAttempts}
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-rose-400">
                            {stats.interceptionsThrown}
                          </td>
                        </>
                      )}

                      {category === 'RUSHING' && (
                        <>
                          <td className="py-3 px-4 text-center font-bold font-mono text-amber-400 text-sm">
                            {stats.rushYards}
                          </td>
                          <td className="py-3 px-4 text-center font-bold font-mono text-emerald-400">
                            {stats.rushTds}
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-slate-300">
                            {stats.rushCarries}
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-slate-400">
                            {stats.rushCarries > 0 ? (stats.rushYards / stats.rushCarries).toFixed(1) : '0.0'}
                          </td>
                        </>
                      )}

                      {category === 'RECEIVING' && (
                        <>
                          <td className="py-3 px-4 text-center font-bold font-mono text-amber-400 text-sm">
                            {stats.recYards}
                          </td>
                          <td className="py-3 px-4 text-center font-bold font-mono text-emerald-400">
                            {stats.recTds}
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-slate-300">
                            {stats.receptions}
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-slate-400">
                            {stats.receptions > 0 ? (stats.recYards / stats.receptions).toFixed(1) : '0.0'}
                          </td>
                        </>
                      )}

                      {category === 'DEFENSE' && (
                        <>
                          <td className="py-3 px-4 text-center font-bold font-mono text-amber-400 text-sm">
                            {stats.tackles}
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-slate-300">
                            {stats.tacklesForLoss}
                          </td>
                          <td className="py-3 px-4 text-center font-bold font-mono text-emerald-400">
                            {stats.sacks}
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-sky-400">
                            {stats.interceptions}
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-slate-400">
                            {stats.forcedFumbles}
                          </td>
                        </>
                      )}

                      {category === 'KICKING' && (
                        <>
                          <td className="py-3 px-4 text-center font-bold font-mono text-amber-400 text-sm">
                            {stats.fgMade} / {stats.fgAttempts}
                          </td>
                          <td className="py-3 px-4 text-center font-bold font-mono text-emerald-400">
                            {stats.fgAttempts > 0 ? `${Math.round((stats.fgMade / stats.fgAttempts) * 100)}%` : '0%'}
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-slate-300">
                            {stats.punts}
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-slate-400">
                            {stats.punts > 0 ? (stats.puntYards / stats.punts).toFixed(1) : '0.0'}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Full Hall of Fame Legend Career Profile Modal */}
      {selectedHofEntry && (() => {
        const cs = selectedHofEntry.careerStats;
        const passPct = cs.passAttempts > 0 ? ((cs.passCompletions / cs.passAttempts) * 100).toFixed(1) : '0.0';
        const rushAvg = cs.rushCarries > 0 ? (cs.rushYards / cs.rushCarries).toFixed(1) : '0.0';
        const recAvg = cs.receptions > 0 ? (cs.recYards / cs.receptions).toFixed(1) : '0.0';
        const fgPct = cs.fgAttempts > 0 ? ((cs.fgMade / cs.fgAttempts) * 100).toFixed(1) : '0.0';
        const puntAvg = cs.punts > 0 ? (cs.puntYards / cs.punts).toFixed(1) : '0.0';
        const totalTds = cs.passTds + cs.rushTds + cs.recTds;
        const totalScrimmage = cs.rushYards + cs.recYards;
        const attrs = selectedHofEntry.attributes;

        return (
          <div
            className="fixed inset-0 z-[75] bg-slate-950/92 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
            onClick={() => setSelectedHofEntry(null)}
          >
            <div
              className="retro-panel bg-slate-900 border-2 border-amber-400/75 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-5 shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-800">
                <div className="flex items-center gap-3.5 min-w-0">
                  <PlayerPortrait
                    portrait={selectedHofEntry.portrait}
                    jerseyNumber={selectedHofEntry.jerseyNumber}
                    teamColors={selectedHofEntry.teamColors}
                    size={76}
                    playerName={selectedHofEntry.playerName}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-pixel text-[9px] font-black">
                        HOF CLASS OF {selectedHofEntry.inductedSeason}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded font-athletic font-bold text-xs"
                        style={{
                          backgroundColor: selectedHofEntry.teamColors.primary,
                          color: selectedHofEntry.teamColors.text
                        }}
                      >
                        {selectedHofEntry.teamAbbr} · {selectedHofEntry.position} #{selectedHofEntry.jerseyNumber}
                      </span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black font-athletic text-white mt-1 truncate">
                      {selectedHofEntry.playerName}
                    </h2>
                    <div className="text-xs text-slate-300 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{selectedHofEntry.teamName}</span>
                      {selectedHofEntry.archetype && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span className="text-amber-300 font-semibold">{selectedHofEntry.archetype}</span>
                        </>
                      )}
                      {selectedHofEntry.height && selectedHofEntry.weight && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span className="font-mono text-slate-400">
                            {selectedHofEntry.height} · {selectedHofEntry.weight} lbs
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setSelectedHofEntry(null);
                  }}
                  className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white shrink-0"
                  aria-label="Close Legend Modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Accolades & Milestones Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
                  <div className="text-[9px] font-pixel text-slate-400">PEAK RATING</div>
                  <div className="font-mono font-black text-2xl text-amber-400 mt-1">
                    {selectedHofEntry.overallPeak}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
                  <div className="text-[9px] font-pixel text-slate-400">CAREER SPAN</div>
                  <div className="font-mono font-black text-xl text-white mt-1">
                    {selectedHofEntry.yearsPlayed} YRS
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">{cs.games} Games</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
                  <div className="text-[9px] font-pixel text-slate-400">CHAMPIONSHIPS</div>
                  <div className="font-mono font-black text-2xl text-amber-300 mt-1">
                    {selectedHofEntry.championships}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
                  <div className="text-[9px] font-pixel text-slate-400">LEAGUE MVPS</div>
                  <div className="font-mono font-black text-2xl text-emerald-400 mt-1">
                    {selectedHofEntry.mvps}
                  </div>
                </div>
              </div>

              {/* Career Summary Banner */}
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/35 text-xs sm:text-sm text-amber-100 font-medium">
                {selectedHofEntry.careerHighlight}
              </div>

              {/* Full Total Career Statistics */}
              <div className="space-y-3 tabular-nums">
                <div className="flex items-center justify-between">
                  <div className="text-[10px] font-pixel text-amber-400 uppercase">
                    TOTAL CAREER STATISTICS
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    Total TDs Responsible: <strong className="text-white">{totalTds}</strong> · Scrimmage Yds: <strong className="text-white">{totalScrimmage.toLocaleString()}</strong>
                  </div>
                </div>

                {/* Passing Stats */}
                {(cs.passAttempts > 0 || cs.passYards > 0 || selectedHofEntry.position === 'QB') && (
                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                    <div className="text-[10px] font-pixel text-sky-400">PASSING TOTALS</div>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-center font-mono">
                      <div>
                        <div className="text-[10px] text-slate-500">YARDS</div>
                        <div className="font-black text-sm text-amber-300">{cs.passYards.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">PASS TDS</div>
                        <div className="font-black text-sm text-emerald-400">{cs.passTds.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">CMP / ATT</div>
                        <div className="font-bold text-sm text-white">
                          {cs.passCompletions.toLocaleString()}/{cs.passAttempts.toLocaleString()}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">CMP %</div>
                        <div className="font-bold text-sm text-sky-300">{passPct}%</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">INTS</div>
                        <div className="font-bold text-sm text-rose-400">{cs.interceptionsThrown.toLocaleString()}</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Rushing Stats */}
                {(cs.rushCarries > 0 || cs.rushYards > 0 || selectedHofEntry.position === 'RB' || selectedHofEntry.position === 'QB') && (
                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                    <div className="text-[10px] font-pixel text-emerald-400">RUSHING TOTALS</div>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-center font-mono">
                      <div>
                        <div className="text-[10px] text-slate-500">RUSH YDS</div>
                        <div className="font-black text-sm text-amber-300">{cs.rushYards.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">RUSH TDS</div>
                        <div className="font-black text-sm text-emerald-400">{cs.rushTds.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">CARRIES</div>
                        <div className="font-bold text-sm text-white">{cs.rushCarries.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">YDS / CARRY</div>
                        <div className="font-bold text-sm text-sky-300">{rushAvg}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">FUMBLES</div>
                        <div className="font-bold text-sm text-rose-400">{cs.fumbles}</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Receiving Stats */}
                {(cs.receptions > 0 || cs.recYards > 0 || selectedHofEntry.position === 'WR' || selectedHofEntry.position === 'TE' || selectedHofEntry.position === 'RB') && (
                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                    <div className="text-[10px] font-pixel text-amber-300">RECEIVING TOTALS</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono">
                      <div>
                        <div className="text-[10px] text-slate-500">RECEPTIONS</div>
                        <div className="font-bold text-sm text-white">{cs.receptions.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">REC YDS</div>
                        <div className="font-black text-sm text-amber-300">{cs.recYards.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">REC TDS</div>
                        <div className="font-black text-sm text-emerald-400">{cs.recTds.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">YDS / REC</div>
                        <div className="font-bold text-sm text-sky-300">{recAvg}</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Defense Stats */}
                {(cs.tackles > 0 || cs.sacks > 0 || cs.interceptions > 0 || cs.forcedFumbles > 0 || ['DE', 'DT', 'LB', 'CB', 'S'].includes(selectedHofEntry.position)) && (
                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                    <div className="text-[10px] font-pixel text-rose-400">DEFENSIVE TOTALS</div>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-center font-mono">
                      <div>
                        <div className="text-[10px] text-slate-500">TACKLES</div>
                        <div className="font-black text-sm text-amber-300">{cs.tackles.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">TFL</div>
                        <div className="font-bold text-sm text-white">{cs.tacklesForLoss.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">SACKS</div>
                        <div className="font-black text-sm text-emerald-400">{cs.sacks.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">INTS</div>
                        <div className="font-black text-sm text-sky-300">{cs.interceptions.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">FORCED FUM</div>
                        <div className="font-bold text-sm text-orange-300">{cs.forcedFumbles.toLocaleString()}</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Kicking / Punting Stats */}
                {(cs.fgAttempts > 0 || cs.punts > 0 || selectedHofEntry.position === 'K' || selectedHofEntry.position === 'P') && (
                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                    <div className="text-[10px] font-pixel text-purple-300">SPECIAL TEAMS TOTALS</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono">
                      <div>
                        <div className="text-[10px] text-slate-500">FG MADE / ATT</div>
                        <div className="font-black text-sm text-amber-300">{cs.fgMade}/{cs.fgAttempts}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">FG %</div>
                        <div className="font-bold text-sm text-emerald-400">{fgPct}%</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">PUNTS</div>
                        <div className="font-bold text-sm text-white">{cs.punts.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">PUNT AVG</div>
                        <div className="font-bold text-sm text-sky-300">{puntAvg} YDS</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Offensive Line / Ironman Note */}
                {['LT', 'LG', 'C', 'RG', 'RT', 'OL'].includes(selectedHofEntry.position) && (
                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 flex items-center justify-between">
                    <span>Career Games Started &amp; Trench Anchor</span>
                    <strong className="font-mono text-amber-300">{cs.games} Games Played</strong>
                  </div>
                )}

                {/* Peak Career Attributes if Inducted from Dynasty */}
                {attrs && (
                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                    <div className="text-[10px] font-pixel text-amber-400">PEAK ATTRIBUTES</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                      {[
                        { label: 'SPD', val: attrs.speed },
                        { label: 'STR', val: attrs.strength },
                        { label: 'ARM PWR', val: attrs.throwPower },
                        { label: 'THROW ACC', val: attrs.throwAccuracy },
                        { label: 'CATCH', val: attrs.catching },
                        { label: 'TACKLE', val: attrs.tackling },
                        { label: 'IQ', val: attrs.awareness },
                        { label: 'STAMINA', val: attrs.stamina }
                      ].map(a => (
                        <div key={a.label} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-slate-900 border border-slate-800">
                          <span className="text-slate-400">{a.label}</span>
                          <span className="font-bold text-amber-300">{a.val}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  setSelectedHofEntry(null);
                }}
                className="min-h-[44px] w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black font-athletic text-sm tracking-wide transition"
              >
                CLOSE LEGEND PROFILE
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
