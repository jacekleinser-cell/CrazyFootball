import React, { useState, useEffect } from 'react';
import { MainMenu } from './components/MainMenu';
import { FranchiseHub } from './components/FranchiseHub';
import { GameCanvas } from './components/GameCanvas';
import { RosterView } from './components/RosterView';
import { StandingsView } from './components/StandingsView';
import { PlayoffBracketView } from './components/PlayoffBracketView';
import { DraftView } from './components/DraftView';
import { FreeAgencyView } from './components/FreeAgencyView';
import { TradeView } from './components/TradeView';
import { CoachingView } from './components/CoachingView';
import { FacilitiesView } from './components/FacilitiesView';
import { RecordsView } from './components/RecordsView';
import { RivalriesView } from './components/RivalriesView';
import { CustomizationView } from './components/CustomizationView';
import { PracticeMode } from './components/PracticeMode';
import { SettingsModal } from './components/SettingsModal';
import { SaveSlotModal } from './components/SaveSlotModal';
import { NewCareerModal } from './components/NewCareerModal';
import { QuickMatchModal } from './components/QuickMatchModal';
import { PressConferenceModal } from './components/PressConferenceModal';
import { CrazersShopModal } from './components/CrazersShopModal';
import { PreGameSetupModal } from './components/PreGameSetupModal';
import { TeamRosterModal } from './components/TeamRosterModal';
import { GameGuideModal } from './components/GameGuideModal';

import { CrazyLogo } from './components/CrazyLogo';
import { resolveUniformColors } from './data/teams';
import { INITIAL_HALL_OF_FAME, buildHofEntry } from './data/hallOfFame';
import { describeMatchupRivalry, getRivalryKey, initializeRivalries, recordRivalryMatchResult } from './data/rivalries';
import { CareerSaveData, Team, GameScheduleMatch, GameSettings, GameDifficulty, WeatherType, BallStyle, PreGameConfig, Player, GameplanType } from './types';
import {
  getSettings,
  saveSettings,
  loadCareer,
  saveCareer,
  createNewCareer,
  listSaveSlots,
  getActiveSlotId,
  setActiveSlotId,
  getCrazers,
  addCrazers,
  spendCrazers
} from './utils/storage';
import { simulateWeek, updateStandingsWithMatch, recoverTeamInjuries, SimNewsEvent } from './franchise/simulation';
import {
  ensurePlayoffWeekMatches,
  advancePlayoffOrSeasonState,
  advanceToNextSeason
} from './franchise/schedule';
import { audio } from './utils/audio';
import { Zap, BookOpen, FolderOpen } from 'lucide-react';

type ActiveView =
  | 'MAIN_MENU'
  | 'FRANCHISE_HUB'
  | 'LIVE_GAME'
  | 'ROSTER'
  | 'STANDINGS'
  | 'RIVALRIES'
  | 'PLAYOFFS'
  | 'DRAFT'
  | 'FREE_AGENCY'
  | 'TRADING'
  | 'COACHING'
  | 'FACILITIES'
  | 'RECORDS'
  | 'CUSTOMIZATION'
  | 'PRACTICE';

export default function App() {
  const [currentView, setCurrentView] = useState<ActiveView>('MAIN_MENU');
  const [settings, setSettings] = useState<GameSettings>(getSettings);

  // Career state (respects last active slot id strictly)
  const [careerData, setCareerData] = useState<CareerSaveData | null>(() => {
    const preferredId = getActiveSlotId();
    if (preferredId) {
      const preferred = loadCareer(preferredId);
      if (preferred) return preferred;
    }
    const slots = listSaveSlots();
    const active = slots.find(s => !s.empty);
    if (active) {
      setActiveSlotId(active.slotId);
      return loadCareer(active.slotId);
    }
    return null;
  });

  // Active match data
  const [activeMatch, setActiveMatch] = useState<{
    homeTeam: Team;
    awayTeam: Team;
    userTeamId: string;
    isUserHome: boolean;
    weather: WeatherType;
    ballStyle?: BallStyle;
    gameplan?: GameplanType;
    quarterLength: number;
    difficulty: GameDifficulty;
    scheduleMatchRef?: GameScheduleMatch;
    isQuickMatch?: boolean;
  } | null>(null);

  // Pre-game uniform, ball & roster scouting setup before every match
  const [pendingMatchSetup, setPendingMatchSetup] = useState<{
    homeTeam: Team;
    awayTeam: Team;
    userTeamId: string;
    isUserHome: boolean;
    weather: WeatherType;
    quarterLength: number;
    difficulty: GameDifficulty;
    scheduleMatchRef?: GameScheduleMatch;
    isQuickMatch?: boolean;
    allowWeatherChange: boolean;
    matchLabel: string;
  } | null>(null);

  // Modals (Save Slots opens on launch for quick slot switching & new career entry)
  const [inspectedTeam, setInspectedTeam] = useState<Team | null>(null);
  const [showSaveSlots, setShowSaveSlots] = useState(true);
  const [showNewCareer, setShowNewCareer] = useState(false);
  const [newCareerSlotId, setNewCareerSlotId] = useState(1);
  const [showQuickMatch, setShowQuickMatch] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showCrazersShop, setShowCrazersShop] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showPressConf, setShowPressConf] = useState(false);
  const [lastMatchWon, setLastMatchWon] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [crazers, setCrazers] = useState<number>(() => getCrazers(getActiveSlotId()));
  const [saveRefreshKey, setSaveRefreshKey] = useState(0);
  const [recordsInitialTab, setRecordsInitialTab] = useState<'SEASON' | 'HOF'>('SEASON');

  // Keep per-slot active id & Crazers wallet strictly synced whenever the active slot changes
  useEffect(() => {
    const slotId = careerData?.slotId ?? null;
    if (slotId) {
      setActiveSlotId(slotId);
    }
    setCrazers(getCrazers(slotId));
  }, [careerData?.slotId]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast(prev => (prev === msg ? null : prev));
    }, 3200);
  };

  const handleEarnCrazers = (amount: number, reason: string) => {
    if (amount <= 0) return;
    const slotId = careerData?.slotId ?? null;
    const next = addCrazers(amount, slotId);
    setCrazers(next);
    setCareerData(prev => {
      if (!prev) return prev;
      const updated = { ...prev, crazers: next };
      saveCareer(updated);
      return updated;
    });
    showToast(`+${amount} Crazers (${reason})! Balance: ${next}`);
  };

  const handleSpendCrazers = (cost: number): boolean => {
    const slotId = careerData?.slotId ?? null;
    const res = spendCrazers(cost, slotId);
    if (!res.success) return false;
    setCrazers(res.balance);
    setCareerData(prev => {
      if (!prev) return prev;
      const updated = { ...prev, crazers: res.balance };
      saveCareer(updated);
      return updated;
    });
    return true;
  };

  // Sync audio volumes whenever settings update
  useEffect(() => {
    audio.setVolumes(settings.soundVolume, settings.musicVolume, settings.crowdVolume);
  }, [settings.soundVolume, settings.musicVolume, settings.crowdVolume]);

  // Handler: Start New Career (Enters Season-Start Draft at week 0)
  const handleCreateNewCareer = (
    slotId: number,
    teamId: string,
    coachName: string,
    difficulty: GameDifficulty
  ) => {
    const newCareer = createNewCareer(slotId, teamId, coachName, difficulty);
    setActiveSlotId(newCareer.slotId);
    setCrazers(getCrazers(newCareer.slotId));
    setCareerData(newCareer);
    setSaveRefreshKey(k => k + 1);
    setShowNewCareer(false);
    setShowSaveSlots(false);
    setCurrentView('DRAFT');
    showToast(`Slot #${slotId} Ready · Coach ${coachName || 'Legend'}! Season-Start Draft is open.`);
  };

  // Handler: Complete Season-Start Draft -> Start Week 1 Regular Season
  const handleCompleteDraft = () => {
    let completedSeason = careerData?.season ?? 1;
    setCareerData(prev => {
      if (!prev) return prev;
      completedSeason = prev.season;
      const nextCareer: CareerSaveData = {
        ...prev,
        week: 1,
        phase: 'REGULAR_SEASON'
      };
      saveCareer(nextCareer);
      return nextCareer;
    });
    setSaveRefreshKey(k => k + 1);
    setCurrentView('FRANCHISE_HUB');
    showToast(`Season ${completedSeason} Week 1 is ready for kickoff!`);
  };

  // Handler: Induct Eligible Legend into Hall of Fame
  const handleInductPlayer = (player: Player, team: Team) => {
    if (!careerData) return;
    const currentHof = careerData.hallOfFame || [...INITIAL_HALL_OF_FAME];
    const key = `${player.firstName} ${player.lastName}__${team.id}`.toLowerCase();
    if (currentHof.some(h => `${h.playerName.toLowerCase()}__${h.teamId}` === key)) {
      return;
    }
    const teamChamps = (careerData.history || []).filter(h => h.championTeamId === team.id).length;
    const newEntry = buildHofEntry(player, team, careerData.season, teamChamps, 0);
    const updatedCareer: CareerSaveData = {
      ...careerData,
      hallOfFame: [newEntry, ...currentHof]
    };
    setCareerData(updatedCareer);
    saveCareer(updatedCareer);
    showToast(`${player.firstName} ${player.lastName} inducted into the CrazyFootball Hall of Fame!`);
  };

  // Handler: Continue Career
  const handleContinueCareer = () => {
    if (careerData) {
      setCurrentView(careerData.phase === 'DRAFT' ? 'DRAFT' : 'FRANCHISE_HUB');
    } else {
      setShowSaveSlots(true);
    }
  };

  // Handler: Quick Match -> Pre-Game Setup
  const handleStartQuickMatch = (
    homeTeam: Team,
    awayTeam: Team,
    difficulty: GameDifficulty,
    quarterLength: number,
    weather: WeatherType
  ) => {
    setShowQuickMatch(false);
    setPendingMatchSetup({
      homeTeam,
      awayTeam,
      userTeamId: homeTeam.id,
      isUserHome: true,
      weather,
      quarterLength,
      difficulty,
      isQuickMatch: true,
      allowWeatherChange: true,
      matchLabel: 'EXHIBITION PRE-GAME SETUP'
    });
  };

  // Handler: Play Scheduled Match in Career -> Pre-Game Setup
  const handlePlayScheduledMatch = (match: GameScheduleMatch) => {
    if (!careerData) return;
    const teamMap = new Map(careerData.teams.map(t => [t.id, t]));
    const homeTeam = teamMap.get(match.homeTeamId)!;
    const awayTeam = teamMap.get(match.awayTeamId)!;
    const isUserHome = match.homeTeamId === careerData.userTeamId;

    const freq = careerData.settings.weatherFrequency || 'Normal';
    const isDome = homeTeam.stadiumType === 'MODERN_DOME';
    const isSnowStadium = homeTeam.stadiumType === 'SNOW_COLISEUM';
    let randomWeather: WeatherType = 'CLEAR';

    if (isDome) {
      randomWeather = Math.random() < 0.25 ? 'NIGHT' : 'CLEAR';
    } else {
      const clearWeight = freq === 'Low' ? 0.72 : freq === 'High' ? 0.22 : 0.45;
      if (Math.random() < clearWeight) {
        randomWeather = Math.random() < 0.25 ? 'NIGHT' : 'CLEAR';
      } else {
        const dynamicPool: WeatherType[] = isSnowStadium
          ? ['SNOW', 'SNOW', 'FOG', 'WINDY', 'CLOUDY']
          : ['RAIN', 'FOG', 'CLOUDY', 'WINDY', 'NIGHT', ...(match.week >= 12 ? (['SNOW'] as WeatherType[]) : [])];
        randomWeather = dynamicPool[Math.floor(Math.random() * dynamicPool.length)];
      }
    }

    const label = match.week === 22
      ? 'GRAND CRAZY BOWL · PRE-GAME SETUP'
      : match.isPlayoff
        ? `WEEK ${match.week} PLAYOFF · PRE-GAME SETUP`
        : `WEEK ${match.week} · PRE-GAME SETUP`;

    setPendingMatchSetup({
      homeTeam,
      awayTeam,
      userTeamId: careerData.userTeamId,
      isUserHome,
      weather: randomWeather,
      quarterLength: careerData.settings.quarterLength,
      difficulty: careerData.settings.difficulty,
      scheduleMatchRef: match,
      isQuickMatch: false,
      allowWeatherChange: true,
      matchLabel: label
    });
  };

  // Handler: Confirm Pre-Game Gear, Uniforms & Ball Selection -> Kick Off Live Game
  const handleConfirmPreGameSetup = (config: PreGameConfig) => {
    if (!pendingMatchSetup) return;

    const styledHomeTeam: Team = {
      ...pendingMatchSetup.homeTeam,
      colors: resolveUniformColors(pendingMatchSetup.homeTeam, config.homeUniform)
    };
    const styledAwayTeam: Team = {
      ...pendingMatchSetup.awayTeam,
      colors: resolveUniformColors(pendingMatchSetup.awayTeam, config.awayUniform)
    };

    const nextActiveMatch = {
      homeTeam: styledHomeTeam,
      awayTeam: styledAwayTeam,
      userTeamId: pendingMatchSetup.userTeamId,
      isUserHome: pendingMatchSetup.isUserHome,
      weather: config.weather,
      ballStyle: config.ballStyle,
      gameplan: config.gameplan || 'BALANCED',
      quarterLength: pendingMatchSetup.quarterLength,
      difficulty: pendingMatchSetup.difficulty,
      scheduleMatchRef: pendingMatchSetup.scheduleMatchRef,
      isQuickMatch: pendingMatchSetup.isQuickMatch
    };

    setActiveMatch(nextActiveMatch);
    setPendingMatchSetup(null);

    // If career match, set inProgressMatch lock
    if (!pendingMatchSetup.isQuickMatch && pendingMatchSetup.scheduleMatchRef && careerData) {
      const matchRef = pendingMatchSetup.scheduleMatchRef;
      const updatedCareer = {
        ...careerData,
        inProgressMatch: {
          matchId: matchRef.id || `${matchRef.week}-${matchRef.homeTeamId}-${matchRef.awayTeamId}`,
          week: matchRef.week,
          homeTeamId: matchRef.homeTeamId,
          awayTeamId: matchRef.awayTeamId,
          isPlayoff: matchRef.isPlayoff
        }
      };
      setCareerData(updatedCareer);
      saveCareer(updatedCareer);
    }

    setCurrentView('LIVE_GAME');
  };

  // Handler: Simulate Scheduled Match in Career
  const handleSimulateScheduledMatch = (_match: GameScheduleMatch) => {
    if (!careerData) return;
    audio.playSelect();

    let working = careerData.week >= 19 ? ensurePlayoffWeekMatches(careerData) : { ...careerData };
    working.rivalries = working.rivalries || initializeRivalries(working.teams);
    const odds = {
      cpuDefenseOdds: settings.cpuDefenseOdds,
      cpuOffenseOdds: settings.cpuOffenseOdds,
      leagueParityOdds: settings.leagueParityOdds,
      userTeamId: working.userTeamId
    };

    const simNews: SimNewsEvent[] = [];
    simulateWeek(working.week, working.schedule, working.teams, working.standings, undefined, odds, working.rivalries, simNews);
    working = advancePlayoffOrSeasonState({
      ...working,
      recentNews: [...simNews, ...(working.recentNews || [])].slice(0, 12)
    });

    setCareerData(working);
    saveCareer(working);
    setSaveRefreshKey(k => k + 1);
  };

  // Handler: Simulate Current Playoff Round (or fast-forward regular season to Playoffs)
  const handleSimulatePlayoffRound = () => {
    if (!careerData) return;
    audio.playSelect();

    const odds = {
      cpuDefenseOdds: settings.cpuDefenseOdds,
      cpuOffenseOdds: settings.cpuOffenseOdds,
      leagueParityOdds: settings.leagueParityOdds,
      userTeamId: careerData.userTeamId
    };

    let working: CareerSaveData = {
      ...careerData,
      schedule: careerData.schedule.map(m => ({ ...m })),
      teams: careerData.teams.map(t => ({ ...t })),
      standings: { ...careerData.standings },
      rivalries: { ...(careerData.rivalries || initializeRivalries(careerData.teams)) }
    };

    const simNews: SimNewsEvent[] = [];
    if (working.week <= 18) {
      while (working.week <= 18) {
        simulateWeek(working.week, working.schedule, working.teams, working.standings, undefined, odds, working.rivalries, simNews);
        working = advancePlayoffOrSeasonState(working);
      }
      showToast('Regular season simulated — Welcome to the Playoffs!');
    } else if (working.week >= 19 && working.week <= 22) {
      working = ensurePlayoffWeekMatches(working);
      const roundWeek = working.week;
      simulateWeek(roundWeek, working.schedule, working.teams, working.standings, undefined, odds, working.rivalries, simNews);
      working = advancePlayoffOrSeasonState(working);
      const labels: Record<number, string> = {
        19: 'Wild Card Round simulated!',
        20: 'Divisional Round simulated!',
        21: 'Conference Championships simulated!',
        22: 'Grand Crazy Bowl completed!'
      };
      showToast(labels[roundWeek] || 'Playoff round simulated!');
    }

    working.recentNews = [...simNews, ...(working.recentNews || [])].slice(0, 12);
    setCareerData(working);
    saveCareer(working);
    setSaveRefreshKey(k => k + 1);
  };

  // Handler: Advance to Next Season (Enters Season-Start Draft!)
  const handleStartNextSeason = () => {
    if (!careerData) return;
    audio.playSelect();
    const nextCareer = advanceToNextSeason(careerData);
    setCareerData(nextCareer);
    saveCareer(nextCareer);
    setSaveRefreshKey(k => k + 1);
    setCurrentView('DRAFT');
    showToast(`Season ${nextCareer.season} Rookie Draft is now open!`);
  };

  // Handler: Live Match Completed
  const handleMatchComplete = (
    homeScore: number,
    awayScore: number,
    finalHomeTeam?: Team,
    finalAwayTeam?: Team
  ) => {
    if (!activeMatch) return;

    const userWon = activeMatch.isUserHome
      ? homeScore > awayScore
      : awayScore > homeScore;
    const userPoints = activeMatch.isUserHome ? homeScore : awayScore;
    const rivalryMeta = describeMatchupRivalry(activeMatch.homeTeam, activeMatch.awayTeam);
    const rivalryBonus = rivalryMeta.isRivalry && userWon ? 100 : 0;
    const matchCrazers = 60 + (userWon ? 80 : 0) + rivalryBonus + Math.min(80, userPoints * 2);
    handleEarnCrazers(
      matchCrazers,
      rivalryBonus > 0 ? 'Rivalry Victory Bonus' : userWon ? 'Victory Reward' : 'Match Reward'
    );

    if (activeMatch.isQuickMatch) {
      setCurrentView('MAIN_MENU');
      setActiveMatch(null);
      return;
    }

    if (!careerData || !activeMatch.scheduleMatchRef) return;

    // Sync live match player statistics & injury updates back into canonical careerData.teams
    const liveTeamSnapshots = new Map<string, Team>();
    if (finalHomeTeam) liveTeamSnapshots.set(finalHomeTeam.id, finalHomeTeam);
    if (finalAwayTeam) liveTeamSnapshots.set(finalAwayTeam.id, finalAwayTeam);

    const syncedTeams = careerData.teams.map(t => {
      const snap = liveTeamSnapshots.get(t.id);
      if (!snap) return t;
      const snapById = new Map(snap.roster.map(p => [p.id, p]));
      return {
        ...t,
        roster: t.roster.map(p => {
          const liveP = snapById.get(p.id);
          if (!liveP) return p;
          return {
            ...p,
            seasonStats: { ...liveP.seasonStats },
            careerStats: { ...liveP.careerStats },
            injuryStatus: liveP.injuryStatus
          };
        })
      };
    });

    const matchRef = careerData.schedule.find(
      m =>
        m.id === activeMatch.scheduleMatchRef!.id ||
        (m.week === activeMatch.scheduleMatchRef!.week &&
          m.homeTeamId === activeMatch.scheduleMatchRef!.homeTeamId &&
          m.awayTeamId === activeMatch.scheduleMatchRef!.awayTeamId)
    ) || activeMatch.scheduleMatchRef;

    matchRef.homeScore = homeScore;
    matchRef.awayScore = awayScore;
    matchRef.isPlayed = true;

    if (!matchRef.isPlayoff) {
      updateStandingsWithMatch(matchRef, homeScore, awayScore, careerData.standings, syncedTeams);
    }

    const updatedRivalries = recordRivalryMatchResult(
      careerData.rivalries,
      activeMatch.homeTeam,
      activeMatch.awayTeam,
      homeScore,
      awayScore
    );

    if (rivalryBonus > 0) {
      const uTeam = syncedTeams.find(t => t.id === careerData.userTeamId);
      if (uTeam) {
        uTeam.fanApproval = Math.min(100, uTeam.fanApproval + 4);
      }
    }

    if (matchRef.week === 22 && userWon) {
      handleEarnCrazers(300, 'Crazy Bowl Champion');
    }

    const simNews: SimNewsEvent[] = [];
    const uTeamRef = syncedTeams.find(t => t.id === careerData.userTeamId);
    if (uTeamRef) {
      recoverTeamInjuries(uTeamRef, careerData.week, simNews);
    }

    // Simulate other AI matches this week (with updated teams & stats!)
    simulateWeek(
      careerData.week,
      careerData.schedule,
      syncedTeams,
      careerData.standings,
      careerData.userTeamId,
      {
        cpuDefenseOdds: settings.cpuDefenseOdds,
        cpuOffenseOdds: settings.cpuOffenseOdds,
        leagueParityOdds: settings.leagueParityOdds,
        userTeamId: careerData.userTeamId
      },
      updatedRivalries,
      simNews
    );

    setLastMatchWon(userWon);

    const latestCrazers = getCrazers(careerData.slotId);
    const updatedCareer = advancePlayoffOrSeasonState({
      ...careerData,
      crazers: latestCrazers,
      teams: syncedTeams,
      inProgressMatch: undefined,
      rivalries: updatedRivalries,
      recentNews: [...simNews, ...(careerData.recentNews || [])].slice(0, 12)
    });

    setCareerData(updatedCareer);
    saveCareer(updatedCareer);
    setSaveRefreshKey(k => k + 1);

    // Open Press Conference
    setShowPressConf(true);
  };

  // Handler: Press conference choice
  const handlePressConferenceChoice = (moraleDelta: number, fanDelta: number) => {
    if (!careerData) return;
    const userTeam = careerData.teams.find(t => t.id === careerData.userTeamId);
    if (userTeam) {
      userTeam.fanApproval = Math.min(100, Math.max(10, userTeam.fanApproval + fanDelta));
      userTeam.roster.forEach(p => {
        p.morale = Math.min(100, Math.max(20, p.morale + moraleDelta));
      });
      setCareerData({ ...careerData });
      saveCareer(careerData);
    }
  };

  // User's active team in career
  const userTeam = careerData?.teams.find(t => t.id === careerData.userTeamId);

  return (
    <div className={`min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-amber-500 selection:text-slate-950 ${settings.crtFilter ? 'crt-overlay' : ''}`}>
      {/* Clean Top Broadcast Header */}
      {currentView !== 'LIVE_GAME' && (
        <header className="flex items-center justify-between gap-3 px-3 sm:px-6 py-2.5 sm:py-3 border-b border-slate-800 bg-slate-950/95 backdrop-blur-md sticky top-0 z-40">
          <div className="flex items-center gap-3">
            <button
              onClick={() => { audio.playClick(); setCurrentView('MAIN_MENU'); }}
              className="text-base sm:text-lg font-black tracking-tight text-white font-athletic whitespace-nowrap shrink-0 flex items-center gap-2 hover:text-amber-400 transition"
            >
              <CrazyLogo size={26} />
              <span>CRAZYFOOTBALL</span>
            </button>
            {careerData && currentView !== 'MAIN_MENU' && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[11px] font-mono text-amber-300">
                SLOT #{careerData.slotId} · {userTeam?.abbreviation}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => { audio.playClick(); setShowGuide(true); }}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-bold font-athletic transition whitespace-nowrap"
              title="Open Complete Game Guide"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Guide</span>
            </button>

            <button
              onClick={() => { audio.playClick(); setShowSaveSlots(true); }}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold font-athletic transition whitespace-nowrap"
              title="Switch Save Slot"
            >
              <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">{careerData ? `Slot #${careerData.slotId}` : 'Slots'}</span>
            </button>

            <button
              onClick={() => { audio.playClick(); setShowCrazersShop(true); }}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-mono font-bold transition whitespace-nowrap"
              title="Open Crazers Shop"
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>{crazers}</span>
            </button>

            <button
              onClick={() => { audio.playClick(); setShowSettings(true); }}
              className="px-3 py-1.5 text-xs font-bold text-slate-950 bg-amber-400 rounded-lg hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 font-athletic shadow"
            >
              Settings
            </button>
          </div>
        </header>
      )}

      {/* Persistent Franchise Quick-Nav Bar (Draft ONLY visible at Season Start) */}
      {careerData && currentView !== 'LIVE_GAME' && currentView !== 'MAIN_MENU' && currentView !== 'PRACTICE' && (
        <div className="w-full border-b border-slate-800/80 bg-slate-900/70">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto">
            {[
              { view: 'FRANCHISE_HUB' as ActiveView, label: 'Hub' },
              ...(careerData.phase === 'DRAFT' ? [{ view: 'DRAFT' as ActiveView, label: 'Season Draft' }] : []),
              { view: 'ROSTER' as ActiveView, label: 'Lineup & Roster' },
              { view: 'STANDINGS' as ActiveView, label: 'Standings' },
              { view: 'PLAYOFFS' as ActiveView, label: 'Playoffs' },
              { view: 'TRADING' as ActiveView, label: 'Trades' },
              { view: 'FREE_AGENCY' as ActiveView, label: 'Free Agency' },
              { view: 'COACHING' as ActiveView, label: 'Coaches' },
              { view: 'FACILITIES' as ActiveView, label: 'Facilities' },
              { view: 'RECORDS' as ActiveView, label: 'Hall of Fame' },
              { view: 'CUSTOMIZATION' as ActiveView, label: 'Uniforms' }
            ].map(item => (
              <button
                key={item.view}
                onClick={() => {
                  audio.playClick();
                  if (item.view === 'RECORDS') setRecordsInitialTab('HOF');
                  setCurrentView(item.view);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold font-athletic transition whitespace-nowrap shrink-0 ${
                  currentView === item.view
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <main
        className={
          currentView === 'LIVE_GAME'
            ? 'flex-1 w-full flex flex-col'
            : currentView === 'MAIN_MENU'
              ? 'flex-1 w-full max-w-[1440px] mx-auto px-2 sm:px-5 py-3 sm:py-4 flex flex-col items-center justify-center'
              : 'flex-1 w-full max-w-[1440px] mx-auto px-2 sm:px-5 py-3 sm:py-4 flex flex-col items-center justify-start'
        }
      >
        {currentView === 'MAIN_MENU' && (
          <MainMenu
            crazers={crazers}
            settings={settings}
            activeCareer={careerData}
            refreshKey={saveRefreshKey}
            onContinueCareer={handleContinueCareer}
            onNewCareer={() => {
              const slots = listSaveSlots();
              const firstEmpty = slots.find(s => s.empty);
              setNewCareerSlotId(firstEmpty ? firstEmpty.slotId : (careerData?.slotId || 1));
              setShowNewCareer(true);
            }}
            onOpenSaveSlots={() => setShowSaveSlots(true)}
            onQuickMatch={() => setShowQuickMatch(true)}
            onOpenGuide={() => setShowGuide(true)}
            onOpenCrazersShop={() => setShowCrazersShop(true)}
            onSettings={() => setShowSettings(true)}
            onUpdateSettings={(updated) => setSettings(updated)}
          />
        )}

        {currentView === 'FRANCHISE_HUB' && careerData && (
          <FranchiseHub
            careerData={careerData}
            crazers={crazers}
            onUpdateCareer={(updated) => {
              setCareerData(updated);
              saveCareer(updated);
            }}
            onPlayNextMatch={handlePlayScheduledMatch}
            onSimulateNextMatch={handleSimulateScheduledMatch}
            onResumeMatch={(matchInfo) => {
              const match = careerData.schedule.find(m => m.id === matchInfo.matchId || (m.week === matchInfo.week && m.homeTeamId === matchInfo.homeTeamId && m.awayTeamId === matchInfo.awayTeamId));
              if (match) {
                handlePlayScheduledMatch(match);
              } else {
                showToast('Resuming active match...');
                const teamMap = new Map(careerData.teams.map(t => [t.id, t]));
                const homeTeam = teamMap.get(matchInfo.homeTeamId)!;
                const awayTeam = teamMap.get(matchInfo.awayTeamId)!;
                setActiveMatch({
                  homeTeam,
                  awayTeam,
                  userTeamId: careerData.userTeamId,
                  isUserHome: matchInfo.homeTeamId === careerData.userTeamId,
                  weather: 'CLEAR',
                  ballStyle: 'CLASSIC',
                  quarterLength: careerData.settings.quarterLength,
                  difficulty: careerData.settings.difficulty,
                  isQuickMatch: false
                });
                setCurrentView('LIVE_GAME');
              }
            }}
            onForfeitMatch={() => {
              if (!careerData.inProgressMatch) return;
              const im = careerData.inProgressMatch;
              const match = careerData.schedule.find(m => m.week === im.week && m.homeTeamId === im.homeTeamId && m.awayTeamId === im.awayTeamId);
              if (match) {
                const isUserHome = match.homeTeamId === careerData.userTeamId;
                match.homeScore = isUserHome ? 0 : 28;
                match.awayScore = isUserHome ? 28 : 0;
                match.isPlayed = true;
                if (!match.isPlayoff) {
                  updateStandingsWithMatch(match, match.homeScore, match.awayScore, careerData.standings, careerData.teams);
                }
              }
              const updatedCareer = advancePlayoffOrSeasonState({
                ...careerData,
                inProgressMatch: undefined
              });
              setCareerData(updatedCareer);
              saveCareer(updatedCareer);
              setSaveRefreshKey(k => k + 1);
              showToast('Match forfeited — recorded as a loss.');
            }}
            onSimulatePlayoffRound={handleSimulatePlayoffRound}
            onStartNextSeason={handleStartNextSeason}
            onCompleteDraft={handleCompleteDraft}
            onOpenRoster={() => setCurrentView('ROSTER')}
            onOpenStandings={() => setCurrentView('STANDINGS')}
            onOpenPlayoffs={() => setCurrentView('PLAYOFFS')}
            onOpenDraft={() => setCurrentView('DRAFT')}
            onOpenFreeAgency={() => setCurrentView('FREE_AGENCY')}
            onOpenTrading={() => setCurrentView('TRADING')}
            onOpenCoaching={() => setCurrentView('COACHING')}
            onOpenFacilities={() => setCurrentView('FACILITIES')}
            onOpenRecords={(tab = 'SEASON') => {
              setRecordsInitialTab(tab);
              setCurrentView('RECORDS');
            }}
            onOpenCustomization={() => setCurrentView('CUSTOMIZATION')}
            onOpenCrazersShop={() => setShowCrazersShop(true)}
            onOpenPractice={() => {
              setCurrentView('PRACTICE');
            }}
            onInspectTeam={(team) => setInspectedTeam(team)}
            onExitToMenu={() => setCurrentView('MAIN_MENU')}
          />
        )}

        {currentView === 'LIVE_GAME' && activeMatch && (() => {
          const riv = describeMatchupRivalry(activeMatch.homeTeam, activeMatch.awayTeam);
          return (
            <GameCanvas
              homeTeam={activeMatch.homeTeam}
              awayTeam={activeMatch.awayTeam}
              userTeamId={activeMatch.userTeamId}
              isUserHome={activeMatch.isUserHome}
              difficulty={activeMatch.difficulty}
              quarterLengthMin={activeMatch.quarterLength}
              weather={activeMatch.weather}
              ballStyle={activeMatch.ballStyle}
              gameplan={activeMatch.gameplan}
              isRivalryGame={riv.isRivalry}
              rivalryTrophy={riv.trophyName}
              odds={{
                cpuDefenseOdds: settings.cpuDefenseOdds,
                cpuOffenseOdds: settings.cpuOffenseOdds
              }}
              showOnScreenControls={settings.onScreenControls}
              showPassGuide={settings.showPassGuide}
              onUpdateOnScreenControls={(enabled) => {
                const next = { ...settings, onScreenControls: enabled };
                saveSettings(next);
                setSettings(next);
              }}
              onToggleSoundMuted={(muted) => {
                const next = muted
                  ? { ...settings, soundVolume: 0, musicVolume: 0, crowdVolume: 0 }
                  : { ...settings, soundVolume: 65, musicVolume: 30, crowdVolume: 40 };
                saveSettings(next);
                setSettings(next);
              }}
              onPlayerInjured={(teamId, playerId, injuryType, weeks) => {
                if (!careerData || activeMatch.isQuickMatch) return;
                setCareerData(prev => {
                  if (!prev) return prev;
                  const targetTeam = prev.teams.find(t => t.id === teamId);
                  const injuredPlayer = targetTeam?.roster.find(p => p.id === playerId);
                  if (!targetTeam || !injuredPlayer) return prev;
                  injuredPlayer.injuryStatus = { type: injuryType, weeksRemaining: weeks };
                  const headline: SimNewsEvent = {
                    id: `live-inj-${prev.week}-${playerId}-${Date.now()}`,
                    week: prev.week,
                    category: 'INJURY',
                    text: `${targetTeam.abbreviation} ${injuredPlayer.position} #${injuredPlayer.number} ${injuredPlayer.firstName} ${injuredPlayer.lastName} injured (${injuryType}, ${weeks}W).`
                  };
                  const nextCareer: CareerSaveData = {
                    ...prev,
                    teams: prev.teams.map(t => (t.id === teamId ? { ...targetTeam } : t)),
                    recentNews: [headline, ...(prev.recentNews || [])].slice(0, 12)
                  };
                  saveCareer(nextCareer);
                  return nextCareer;
                });
              }}
              onMatchComplete={handleMatchComplete}
              onExit={() => {
                // Pause button inside the game always returns to the Home Menu (never Franchise Hub)
                setCurrentView('MAIN_MENU');
                setActiveMatch(null);
              }}
            />
          );
        })()}

        {currentView === 'ROSTER' && userTeam && (
          <RosterView
            team={userTeam}
            crazers={crazers}
            onSpendCrazers={handleSpendCrazers}
            onUpdateTeam={(updated) => {
              const updatedTeams = careerData!.teams.map(t => t.id === updated.id ? updated : t);
              const updatedCareer = { ...careerData!, teams: updatedTeams };
              setCareerData(updatedCareer);
              saveCareer(updatedCareer);
            }}
            onBack={() => setCurrentView('FRANCHISE_HUB')}
          />
        )}

        {currentView === 'STANDINGS' && careerData && (
          <StandingsView
            teams={careerData.teams}
            standings={careerData.standings}
            schedule={careerData.schedule}
            currentWeek={careerData.week}
            userTeamId={careerData.userTeamId}
            onInspectTeam={(team) => setInspectedTeam(team)}
            onBack={() => setCurrentView('FRANCHISE_HUB')}
          />
        )}

        {currentView === 'PLAYOFFS' && careerData && (
          <PlayoffBracketView
            teams={careerData.teams}
            standings={careerData.standings}
            schedule={careerData.schedule}
            userTeamId={careerData.userTeamId}
            season={careerData.season}
            week={careerData.week}
            phase={careerData.phase}
            history={careerData.history}
            onPlayMatch={handlePlayScheduledMatch}
            onSimulateRound={handleSimulatePlayoffRound}
            onStartNextSeason={handleStartNextSeason}
            onInspectTeam={(team) => setInspectedTeam(team)}
            onBack={() => setCurrentView('FRANCHISE_HUB')}
          />
        )}

        {currentView === 'RIVALRIES' && careerData && (
          <RivalriesView
            teams={careerData.teams}
            userTeamId={careerData.userTeamId}
            rivalries={careerData.rivalries || initializeRivalries(careerData.teams)}
            schedule={careerData.schedule}
            currentWeek={careerData.week}
            onInspectTeam={(team) => setInspectedTeam(team)}
            onBack={() => setCurrentView('FRANCHISE_HUB')}
          />
        )}

        {currentView === 'DRAFT' && userTeam && careerData && (
          <DraftView
            team={userTeam}
            allTeams={careerData.teams}
            standings={careerData.standings}
            season={careerData.season}
            isDraftPhase={careerData.phase === 'DRAFT'}
            crazers={crazers}
            onSpendCrazers={handleSpendCrazers}
            onAddCrazers={handleEarnCrazers}
            onUpdateTeams={(updatedTeams) => {
              setCareerData(prev => {
                if (!prev) return prev;
                const updatedCareer = { ...prev, teams: updatedTeams };
                saveCareer(updatedCareer);
                return updatedCareer;
              });
              setSaveRefreshKey(k => k + 1);
            }}
            onInspectTeam={(team) => setInspectedTeam(team)}
            onCompleteDraft={handleCompleteDraft}
            onBack={() => setCurrentView('FRANCHISE_HUB')}
          />
        )}

        {currentView === 'FREE_AGENCY' && userTeam && careerData && (
          <FreeAgencyView
            team={userTeam}
            crazers={crazers}
            onSpendCrazers={handleSpendCrazers}
            onSignPlayer={(player) => {
              const updatedRoster = [...userTeam.roster, player];
              const updatedTeams = careerData.teams.map(t => t.id === userTeam.id ? { ...userTeam, roster: updatedRoster } : t);
              const updatedCareer = { ...careerData, teams: updatedTeams };
              setCareerData(updatedCareer);
              saveCareer(updatedCareer);
            }}
            onBack={() => setCurrentView('FRANCHISE_HUB')}
          />
        )}

        {currentView === 'TRADING' && userTeam && careerData && (
          <TradeView
            userTeam={userTeam}
            allTeams={careerData.teams}
            standings={careerData.standings}
            currentWeek={careerData.week}
            difficulty={careerData.settings.difficulty}
            onInspectTeam={(team) => setInspectedTeam(team)}
            onTradeCompleted={(uTeam, tTeam) => {
              const updatedTeams = careerData.teams.map(t => {
                if (t.id === uTeam.id) return uTeam;
                if (t.id === tTeam.id) return tTeam;
                return t;
              });
              const updatedCareer = { ...careerData, teams: updatedTeams };
              setCareerData(updatedCareer);
              saveCareer(updatedCareer);
            }}
            onBack={() => setCurrentView('FRANCHISE_HUB')}
          />
        )}

        {currentView === 'COACHING' && userTeam && careerData && (
          <CoachingView
            team={userTeam}
            crazers={crazers}
            onSpendCrazers={handleSpendCrazers}
            onUpdateCoaches={(updatedCoaches) => {
              const hc = updatedCoaches.find(c => c.role === 'HEAD_COACH');
              const updatedTeams = careerData.teams.map(t =>
                t.id === userTeam.id ? { ...userTeam, coaches: updatedCoaches } : t
              );
              const updatedCareer: CareerSaveData = {
                ...careerData,
                coachName: hc ? hc.name : careerData.coachName,
                teams: updatedTeams
              };
              setCareerData(updatedCareer);
              saveCareer(updatedCareer);
              setSaveRefreshKey(k => k + 1);
            }}
            onBack={() => setCurrentView('FRANCHISE_HUB')}
          />
        )}

        {currentView === 'FACILITIES' && userTeam && careerData && (
          <FacilitiesView
            team={userTeam}
            crazers={crazers}
            onSpendCrazers={handleSpendCrazers}
            onUpdateTeam={(updated) => {
              const updatedTeams = careerData.teams.map(t => t.id === updated.id ? updated : t);
              const updatedCareer = { ...careerData, teams: updatedTeams };
              setCareerData(updatedCareer);
              saveCareer(updatedCareer);
            }}
            onBack={() => setCurrentView('FRANCHISE_HUB')}
          />
        )}

        {currentView === 'RECORDS' && careerData && (
          <RecordsView
            teams={careerData.teams}
            standings={careerData.standings}
            season={careerData.season}
            hallOfFame={careerData.hallOfFame}
            history={careerData.history}
            awards={careerData.awards}
            userTeamId={careerData.userTeamId}
            initialTab={recordsInitialTab}
            onInductPlayer={handleInductPlayer}
            onBack={() => setCurrentView('FRANCHISE_HUB')}
          />
        )}

        {currentView === 'CUSTOMIZATION' && userTeam && careerData && (
          <CustomizationView
            team={userTeam}
            onSaveTeam={(updated) => {
              const updatedTeams = careerData.teams.map(t => t.id === updated.id ? updated : t);
              const updatedCareer = { ...careerData, teams: updatedTeams };
              setCareerData(updatedCareer);
              saveCareer(updatedCareer);
            }}
            onBack={() => setCurrentView('FRANCHISE_HUB')}
          />
        )}

        {currentView === 'PRACTICE' && (
          <PracticeMode
            slotId={careerData?.slotId}
            team={userTeam}
            currentWeek={careerData?.week ?? 1}
            practiceState={careerData?.practiceState}
            onUpdatePracticeState={(nextPracticeState) => {
              if (!careerData) return;
              setCareerData(prev => {
                if (!prev) return prev;
                const updated = { ...prev, practiceState: nextPracticeState };
                saveCareer(updated);
                return updated;
              });
            }}
            onUpdateTeam={(updatedTeam) => {
              if (!careerData) return;
              setCareerData(prev => {
                if (!prev) return prev;
                const updatedTeams = prev.teams.map(t => (t.id === updatedTeam.id ? updatedTeam : t));
                const updated = { ...prev, teams: updatedTeams };
                saveCareer(updated);
                return updated;
              });
            }}
            crazers={crazers}
            onEarnCrazers={handleEarnCrazers}
            onOpenSaveSlots={() => setShowSaveSlots(true)}
            onBack={() => setCurrentView(careerData ? 'FRANCHISE_HUB' : 'MAIN_MENU')}
          />
        )}
      </main>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-900 border-2 border-amber-500/70 text-amber-300 text-xs font-bold font-athletic shadow-2xl">
          {toast}
        </div>
      )}

      {/* Global Modals */}
      {showSaveSlots && (
        <SaveSlotModal
          activeSlotId={careerData?.slotId ?? null}
          onSelectSlot={(data) => {
            const synced = data.week >= 19 ? ensurePlayoffWeekMatches(data) : data;
            setActiveSlotId(synced.slotId);
            setCrazers(getCrazers(synced.slotId));
            setCareerData(synced);
            setSaveRefreshKey(k => k + 1);
            setShowSaveSlots(false);
            setCurrentView(synced.phase === 'DRAFT' ? 'DRAFT' : 'FRANCHISE_HUB');
          }}
          onNewCareerInSlot={(slotId) => {
            setNewCareerSlotId(slotId);
            setShowSaveSlots(false);
            setShowNewCareer(true);
          }}
          onSlotDeleted={(slotId) => {
            setSaveRefreshKey(k => k + 1);
            if (careerData?.slotId === slotId) {
              const remaining = listSaveSlots().find(s => !s.empty && s.slotId !== slotId);
              if (remaining) {
                const nextLoaded = loadCareer(remaining.slotId);
                setActiveSlotId(nextLoaded ? nextLoaded.slotId : null);
                setCareerData(nextLoaded);
                setCrazers(getCrazers(nextLoaded ? nextLoaded.slotId : null));
              } else {
                setActiveSlotId(null);
                setCareerData(null);
                setCrazers(getCrazers(null));
              }
              if (currentView !== 'MAIN_MENU' && currentView !== 'PRACTICE') {
                setCurrentView('MAIN_MENU');
              }
            }
          }}
          onClose={() => setShowSaveSlots(false)}
        />
      )}

      {showNewCareer && (
        <NewCareerModal
          initialSlotId={newCareerSlotId}
          onConfirm={handleCreateNewCareer}
          onCancel={() => setShowNewCareer(false)}
        />
      )}

      {showQuickMatch && (
        <QuickMatchModal
          onStartMatch={handleStartQuickMatch}
          onInspectTeam={(team) => setInspectedTeam(team)}
          onCancel={() => setShowQuickMatch(false)}
        />
      )}

      {pendingMatchSetup && (
        <PreGameSetupModal
          homeTeam={pendingMatchSetup.homeTeam}
          awayTeam={pendingMatchSetup.awayTeam}
          userTeamId={pendingMatchSetup.userTeamId}
          homeStanding={careerData?.standings[pendingMatchSetup.homeTeam.id]}
          awayStanding={careerData?.standings[pendingMatchSetup.awayTeam.id]}
          rivalrySeries={careerData?.rivalries?.[getRivalryKey(pendingMatchSetup.homeTeam.id, pendingMatchSetup.awayTeam.id)]}
          initialWeather={pendingMatchSetup.weather}
          allowWeatherChange={pendingMatchSetup.allowWeatherChange}
          matchLabel={pendingMatchSetup.matchLabel}
          onInspectTeamRoster={(team) => setInspectedTeam(team)}
          onConfirmKickoff={handleConfirmPreGameSetup}
          onCancel={() => setPendingMatchSetup(null)}
        />
      )}

      {inspectedTeam && (
        <TeamRosterModal
          team={inspectedTeam}
          standing={careerData?.standings[inspectedTeam.id]}
          isUserTeam={inspectedTeam.id === careerData?.userTeamId}
          onClose={() => setInspectedTeam(null)}
        />
      )}

      {showSettings && (
        <SettingsModal
          currentSettings={settings}
          onUpdateSettings={(updated) => setSettings(updated)}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showCrazersShop && (
        <CrazersShopModal
          crazers={crazers}
          careerData={careerData}
          onSpendCrazers={handleSpendCrazers}
          onUpdateCareer={(updated) => {
            const synced = { ...updated, crazers: getCrazers(updated.slotId) };
            setCareerData(synced);
            saveCareer(synced);
          }}
          onOpenRoster={careerData ? () => setCurrentView('ROSTER') : undefined}
          onOpenFreeAgency={careerData ? () => setCurrentView('FREE_AGENCY') : undefined}
          onClose={() => setShowCrazersShop(false)}
        />
      )}

      {showGuide && (
        <GameGuideModal onClose={() => setShowGuide(false)} />
      )}

      {showPressConf && (
        <PressConferenceModal
          isWin={lastMatchWon}
          onChoiceSelected={handlePressConferenceChoice}
          onFinish={() => {
            setShowPressConf(false);
            setCurrentView('FRANCHISE_HUB');
            setActiveMatch(null);
          }}
        />
      )}
    </div>
  );
}
