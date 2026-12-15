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
import { RecordsView, RecordsTab } from './components/RecordsView';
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
import { OffseasonReportModal } from './components/OffseasonReportModal';
import { SimulationRecapModal } from './components/SimulationRecapModal';
import { ContractModal } from './components/ContractModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { mpClient } from './utils/multiplayerClient';
import { MpRoomView, MpSeat } from './multiplayer/types';

import { CrazyLogo } from './components/CrazyLogo';
import { INITIAL_HALL_OF_FAME, buildHofEntry } from './data/hallOfFame';
import { describeMatchupRivalry, getRivalryKey, initializeRivalries, recordRivalryMatchResult } from './data/rivalries';
import { CareerSaveData, Team, GameScheduleMatch, GameSettings, GameDifficulty, WeatherType, BallStyle, PreGameConfig, Player, GameplanType, SavedMatchSnapshot } from './types';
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
  spendCrazers,
  isUnlimitedCrazers,
  formatCrazers,
  formatPlayerName,
  SavedQuickMatch,
  saveQuickMatchProgress,
  loadQuickMatchProgress,
  clearQuickMatchProgress,
  saveCareerLiveMatchSnapshot,
  clearCareerLiveMatchSnapshot,
  APP_VERSION
} from './utils/storage';
import { requestScreenWakeLock } from './utils/wakeLock';
import { registerServiceWorkerAndNotifications } from './utils/notifications';
import { simulateGame, simulateRemainingFromSnapshot, simulateWeek, updateStandingsWithMatch, recoverTeamInjuries, SimNewsEvent, StarterUpdateEvent } from './franchise/simulation';
import {
  ensurePlayoffWeekMatches,
  advancePlayoffOrSeasonState,
  advanceToNextSeason,
  getDivisionStandings
} from './franchise/schedule';
import {
  coerceSettingsWithDifficultyLock,
  isMatchDifficultyLocked,
  normalizeDifficulty
} from './game/difficulty';
import { audio } from './utils/audio';
import { INITIAL_TEAMS } from './data/teams';
import { Zap, BookOpen, Save, Smartphone } from 'lucide-react';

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

  const [settings, setSettings] = useState<GameSettings>(() =>
    getSettings(careerData?.slotId ?? getActiveSlotId())
  );

  const { isOnline } = useOnlineStatus(12000, currentView !== 'LIVE_GAME');
  const [showMultiplayer, setShowMultiplayer] = useState(false);
  const [initialJoinRoomCode, setInitialJoinRoomCode] = useState<string | null>(null);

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
    isSuperBowl?: boolean;
    initialSnapshot?: SavedMatchSnapshot;
    multiplayer?: {
      enabled: boolean;
      localSeat: MpSeat;
      isHost: boolean;
      roomCode: string;
      opponentCallsign: string;
      offenseLocked: boolean;
      defenseLocked: boolean;
      playSeq: number;
      opponentConnected: boolean;
    };
  } | null>(null);

  const [savedQuickMatch, setSavedQuickMatch] = useState<SavedQuickMatch | null>(() => loadQuickMatchProgress());
  const [lastSimulatedQuickResult, setLastSimulatedQuickResult] = useState<{
    awayAbbr: string;
    homeAbbr: string;
    awayScore: number;
    homeScore: number;
    userWon: boolean;
    wasTie?: boolean;
  } | null>(null);
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );

  // Pre-game ball & roster scouting setup before every match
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
    isSuperBowl?: boolean;
    allowWeatherChange: boolean;
    matchLabel: string;
  } | null>(null);

  // Launch splash ("Made by Jace")
  const [showSplash, setShowSplash] = useState(true);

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
  const [recordsInitialTab, setRecordsInitialTab] = useState<RecordsTab>('SEASON');
  const [settingsInitialTab, setSettingsInitialTab] = useState<'GENERAL' | 'CONTROLS'>('GENERAL');
  const [simRecapWeek, setSimRecapWeek] = useState<number | null>(null);
  const [showContractModal, setShowContractModal] = useState(false);
  const newlyInjuredIdsRef = React.useRef<Set<string>>(new Set());

  const currentViewRef = React.useRef<ActiveView>(currentView);
  currentViewRef.current = currentView;
  const musicVolumeRef = React.useRef<number>(settings.musicVolume);
  musicVolumeRef.current = settings.musicVolume;
  const showSplashRef = React.useRef<boolean>(showSplash);
  showSplashRef.current = showSplash;

  // Auto-dismiss launch splash screen smoothly after 2.2s
  useEffect(() => {
    if (!showSplash) return;
    const t = window.setTimeout(() => setShowSplash(false), 2200);
    return () => window.clearTimeout(t);
  }, [showSplash]);

  // Hide native mobile status bar / clock & lock screen awake + landscape orientation
  useEffect(() => {
    const sb = (window as any)?.Capacitor?.Plugins?.StatusBar;
    if (sb) {
      sb.setOverlaysWebView?.({ overlay: true }).catch?.(() => {});
      sb.hide?.().catch?.(() => {});
    }
    registerServiceWorkerAndNotifications();
    void requestScreenWakeLock();

    try {
      const params = new URLSearchParams(window.location.search);
      const roomParam = params.get('room');
      if (roomParam && /^[A-Z0-9]{4,8}$/i.test(roomParam.trim())) {
        setInitialJoinRoomCode(roomParam.trim().toUpperCase());
        setShowSaveSlots(false);
        setShowSplash(false);
        if (navigator.onLine) {
          setShowMultiplayer(true);
        } else {
          showToast('Go online to join this Multiplayer room.');
        }
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {
      // Ignore query parse failures
    }

    const tryLockLandscape = () => {
      try {
        (screen.orientation as any)?.lock?.('landscape')?.catch?.(() => {});
      } catch {
        // unsupported on this browser
      }
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    const handleGesture = () => {
      audio.unlock();
      if (
        !showSplashRef.current &&
        currentViewRef.current !== 'LIVE_GAME' &&
        currentViewRef.current !== 'PRACTICE' &&
        musicVolumeRef.current > 0 &&
        !audio.isMusicActive()
      ) {
        audio.startMenuMusic();
      }
      void requestScreenWakeLock();
    };

    tryLockLandscape();
    window.addEventListener('resize', tryLockLandscape);
    window.addEventListener('orientationchange', tryLockLandscape);
    window.addEventListener('pointerdown', handleGesture, { passive: true });
    window.addEventListener('keydown', handleGesture, { passive: true });
    return () => {
      window.removeEventListener('resize', tryLockLandscape);
      window.removeEventListener('orientationchange', tryLockLandscape);
      window.removeEventListener('pointerdown', handleGesture);
      window.removeEventListener('keydown', handleGesture);
    };
  }, []);

  // Keep per-slot active id, isolated slot settings & Crazers wallet strictly synced whenever the active slot changes
  useEffect(() => {
    const slotId = careerData?.slotId ?? null;
    if (slotId) {
      setActiveSlotId(slotId);
    }
    setCrazers(getCrazers(slotId));
    setSettings(getSettings(slotId));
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
    setCareerData(prev => (prev ? { ...prev, crazers: next } : prev));
    const unlimited = isUnlimitedCrazers(slotId);
    showToast(unlimited ? `+${amount} Crazers (${reason})! Balance: UNLIMITED` : `+${amount} Crazers (${reason})! Balance: ${next}`);
  };

  const handleSpendCrazers = (cost: number): boolean => {
    const slotId = careerData?.slotId ?? null;
    const res = spendCrazers(cost, slotId);
    if (!res.success) return false;
    setCrazers(res.balance);
    setCareerData(prev => (prev ? { ...prev, crazers: res.balance } : prev));
    return true;
  };

  const handleApplyShopTransaction = (
    cost: number,
    updater: (latestCareer: CareerSaveData) => CareerSaveData
  ): boolean => {
    if (!careerData) return false;
    const res = spendCrazers(cost, careerData.slotId);
    if (!res.success) return false;
    setCrazers(res.balance);
    setCareerData(prev => {
      const base = prev || careerData;
      const modified = updater(base);
      const synced: CareerSaveData = { ...modified, crazers: res.balance };
      saveCareer(synced);
      return synced;
    });
    setSaveRefreshKey(k => k + 1);
    return true;
  };

  const triggerFirstLaunchGuideIfNeeded = () => {
    try {
      if (!localStorage.getItem('crazyfootball_guide_seen')) {
        setShowGuide(true);
      }
    } catch {
      // Ignore storage access errors
    }
  };

  // Sync audio mixer channels & continuous menu playlist across views (respecting persistent music OFF state)
  useEffect(() => {
    musicVolumeRef.current = settings.musicVolume;
    audio.setMixerVolumes({
      sfx: settings.soundVolume,
      music: settings.musicVolume,
      crowd: settings.crowdVolume,
    });
    if (currentView === 'LIVE_GAME' || currentView === 'PRACTICE' || settings.musicVolume <= 0) {
      audio.stopMenuMusic();
    } else if (!showSplash) {
      audio.startMenuMusic();
    }
  }, [
    currentView,
    showSplash,
    settings.soundVolume,
    settings.musicVolume,
    settings.crowdVolume,
  ]);

  // Clear any leftover focus/selection before active play to suppress iOS "Cancel what you just typed"
  useEffect(() => {
    if (currentView === 'LIVE_GAME' || currentView === 'PRACTICE') {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      window.getSelection?.()?.removeAllRanges();
    }
  }, [currentView]);

  // Handler: Start New Career (Enters Season-Start Draft at week 0)
  const handleCreateNewCareer = (
    slotId: number,
    teamId: string,
    coachName: string,
    difficulty: GameDifficulty,
    quarterLength: number = 3
  ) => {
    const newCareer = createNewCareer(slotId, teamId, coachName, difficulty, quarterLength);
    setActiveSlotId(newCareer.slotId);
    setCrazers(getCrazers(newCareer.slotId));
    setSettings(getSettings(newCareer.slotId));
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
        phase: 'REGULAR_SEASON',
        activeDraftState: undefined
      };
      saveCareer(nextCareer);
      return nextCareer;
    });
    setSaveRefreshKey(k => k + 1);
    setCurrentView('FRANCHISE_HUB');
    showToast(`Season ${completedSeason} Week 1 is ready for kickoff!`);
  };

  // Handler: Induct Eligible Legend into Hall of Fame (Strictly 1 Inductee Per Season Year)
  const handleInductPlayer = (player: Player, team: Team) => {
    if (!careerData) return;
    const currentHof = careerData.hallOfFame || [...INITIAL_HALL_OF_FAME];
    if (currentHof.some(h => h.inductedSeason === careerData.season)) {
      showToast(`Season ${careerData.season} Hall of Fame class is already full (1 inductee per year).`);
      return;
    }
    const key = `${player.firstName} ${player.lastName}__${team.id}`.toLowerCase();
    if (currentHof.some(h => `${h.playerName.toLowerCase()}__${h.teamId}` === key)) {
      return;
    }
    const earliestSeason = Math.max(1, careerData.season - player.experience);
    const teamChamps = (careerData.history || []).filter(
      h => h.championTeamId === team.id && h.season >= earliestSeason && h.season <= careerData.season
    ).length;
    const fullName = `${player.firstName} ${player.lastName}`.toLowerCase();
    const shortName = formatPlayerName(player).toLowerCase();
    const playerMvps = (careerData.awards || []).filter(a => {
      if (a.award !== 'MVP') return false;
      const wName = (a.winnerName || '').toLowerCase();
      const sameTeam = !a.winnerTeam || a.winnerTeam.toUpperCase() === team.abbreviation.toUpperCase();
      return sameTeam && (wName === fullName || wName === shortName);
    }).length;
    const newEntry = buildHofEntry(player, team, careerData.season, teamChamps, playerMvps);
    const updatedCareer: CareerSaveData = {
      ...careerData,
      hallOfFame: [newEntry, ...currentHof]
    };
    setCareerData(updatedCareer);
    saveCareer(updatedCareer);
    showToast(`${formatPlayerName(player)} inducted into the CrazyFootball Hall of Fame!`);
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
    weather: WeatherType,
    isSuperBowl = false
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
      isSuperBowl,
      allowWeatherChange: true,
      matchLabel: isSuperBowl ? 'SUPER BOWL · CHAMPIONSHIP SETUP' : 'EXHIBITION PRE-GAME SETUP'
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

  // Handler: Confirm Pre-Game Gear & Ball Selection -> Kick Off Live Game
  const handleConfirmPreGameSetup = (config: PreGameConfig) => {
    if (!pendingMatchSetup) return;

    const styledHomeTeam: Team = { ...pendingMatchSetup.homeTeam };
    const styledAwayTeam: Team = { ...pendingMatchSetup.awayTeam };
    const lockedDifficulty = normalizeDifficulty(config.difficulty || pendingMatchSetup.difficulty);

    const nextActiveMatch = {
      homeTeam: styledHomeTeam,
      awayTeam: styledAwayTeam,
      userTeamId: pendingMatchSetup.userTeamId,
      isUserHome: pendingMatchSetup.isUserHome,
      weather: config.weather,
      ballStyle: config.ballStyle,
      gameplan: config.gameplan || 'BALANCED',
      quarterLength: pendingMatchSetup.quarterLength,
      difficulty: lockedDifficulty,
      scheduleMatchRef: pendingMatchSetup.scheduleMatchRef,
      isQuickMatch: pendingMatchSetup.isQuickMatch,
      isSuperBowl: Boolean(pendingMatchSetup.isSuperBowl || pendingMatchSetup.scheduleMatchRef?.week === 22)
    };

    if (pendingMatchSetup.isQuickMatch) {
      clearQuickMatchProgress();
      setSavedQuickMatch(null);
      setLastSimulatedQuickResult(null);
    }

    setActiveMatch(nextActiveMatch);
    setPendingMatchSetup(null);

    // If career match, set inProgressMatch lock & promote draft week if needed
    if (!pendingMatchSetup.isQuickMatch && pendingMatchSetup.scheduleMatchRef && careerData) {
      const matchRef = pendingMatchSetup.scheduleMatchRef;
      const effectiveWeek = Math.max(careerData.week, matchRef.week, 1);
      const effectivePhase = effectiveWeek >= 22 ? 'CHAMPIONSHIP' : effectiveWeek >= 19 ? 'PLAYOFFS' : 'REGULAR_SEASON';
      const syncedSettings: GameSettings = {
        ...settings,
        difficulty: lockedDifficulty
      };
      setSettings(syncedSettings);
      saveSettings(syncedSettings, careerData.slotId);
      const updatedCareer: CareerSaveData = {
        ...careerData,
        week: effectiveWeek,
        phase: careerData.phase === 'DRAFT' ? effectivePhase : careerData.phase,
        settings: syncedSettings,
        inProgressMatch: {
          matchId: matchRef.id || `${matchRef.week}-${matchRef.homeTeamId}-${matchRef.awayTeamId}`,
          week: matchRef.week,
          homeTeamId: matchRef.homeTeamId,
          awayTeamId: matchRef.awayTeamId,
          isPlayoff: matchRef.isPlayoff,
          weather: config.weather,
          ballStyle: config.ballStyle,
          gameplan: config.gameplan || 'BALANCED',
          difficulty: lockedDifficulty
        }
      };
      setCareerData(updatedCareer);
      saveCareer(updatedCareer);
    }

    newlyInjuredIdsRef.current.clear();
    setCurrentView('LIVE_GAME');
  };

  const applySeasonMilestoneCrazerRewards = (
    career: CareerSaveData
  ): { career: CareerSaveData; bonusCrazers: number; rewardNotes: string[] } => {
    const userClub = career.teams.find(t => t.id === career.userTeamId);
    if (!userClub) return { career, bonusCrazers: 0, rewardNotes: [] };

    let updated = career;
    let bonusCrazers = 0;
    const rewardNotes: string[] = [];

    const regSeasonDone =
      updated.week >= 19 ||
      updated.phase === 'PLAYOFFS' ||
      updated.phase === 'CHAMPIONSHIP' ||
      updated.phase === 'OFFSEASON';

    if (regSeasonDone && updated.rewardedDivChampionSeason !== updated.season) {
      const divStandings = getDivisionStandings(
        updated.standings,
        updated.teams,
        userClub.conference,
        userClub.division,
        updated.schedule
      );
      if (divStandings[0]?.team.id === userClub.id) {
        bonusCrazers += 100;
        updated = { ...updated, rewardedDivChampionSeason: updated.season };
        rewardNotes.push(`${userClub.conference} ${userClub.division} 1st Place (+100 Crazers)`);
      }
    }

    const seasonHistory = (updated.history || []).find(h => h.season === updated.season);
    if (seasonHistory?.championTeamId === userClub.id && updated.rewardedCrazyBowlSeason !== updated.season) {
      bonusCrazers += 100;
      updated = { ...updated, rewardedCrazyBowlSeason: updated.season };
      rewardNotes.push('Crazy Bowl Champions (+100 Crazers)');
    }

    if (bonusCrazers > 0) {
      const nextBal = addCrazers(bonusCrazers, updated.slotId);
      setCrazers(nextBal);
      updated = { ...updated, crazers: nextBal };
    }

    return { career: updated, bonusCrazers, rewardNotes };
  };

  // Handler: Simulate Scheduled Match in Career
  const handleSimulateScheduledMatch = (_match: GameScheduleMatch) => {
    if (!careerData) return;
    audio.playSelect();

    const targetWeek = Math.max(1, _match?.week || careerData.week);
    let working: CareerSaveData = careerData.week >= 19
      ? ensurePlayoffWeekMatches(careerData)
      : {
          ...careerData,
          week: Math.max(careerData.week, targetWeek),
          phase: careerData.phase === 'DRAFT' ? 'REGULAR_SEASON' : careerData.phase,
          schedule: careerData.schedule.map(m => ({ ...m })),
          teams: careerData.teams.map(t => ({ ...t })),
          standings: Object.fromEntries(
            Object.entries(careerData.standings).map(([k, v]) => [k, { ...v }])
          )
        };
    working.rivalries = working.rivalries || initializeRivalries(working.teams);
    const odds = {
      cpuDefenseOdds: settings.cpuDefenseOdds,
      cpuOffenseOdds: settings.cpuOffenseOdds,
      leagueParityOdds: settings.leagueParityOdds,
      userTeamId: working.userTeamId
    };

    const simNews: SimNewsEvent[] = [];
    const starterUpdates: StarterUpdateEvent[] = [];
    for (let w = 1; w <= targetWeek; w++) {
      simulateWeek(w, working.schedule, working.teams, working.standings, undefined, odds, working.rivalries, simNews, starterUpdates);
    }
    working = advancePlayoffOrSeasonState({
      ...working,
      recentNews: [...simNews, ...(working.recentNews || [])].slice(0, 15),
      weeklyStarterUpdates: [...starterUpdates, ...(working.weeklyStarterUpdates || [])].slice(0, 20)
    });

    const milestoneRes = applySeasonMilestoneCrazerRewards(working);
    working = milestoneRes.career;
    if (milestoneRes.bonusCrazers > 0) {
      showToast(`Milestone Bonus: ${milestoneRes.rewardNotes.join(' & ')}!`);
    }

    setCareerData(working);
    saveCareer(working);
    setSaveRefreshKey(k => k + 1);
    setSimRecapWeek(targetWeek);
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
    const starterUpdates: StarterUpdateEvent[] = [];
    let targetRecapWeek = working.week;

    if (working.week <= 18) {
      while (working.week <= 18) {
        simulateWeek(working.week, working.schedule, working.teams, working.standings, undefined, odds, working.rivalries, simNews, starterUpdates);
        working = advancePlayoffOrSeasonState(working);
      }
      targetRecapWeek = 18;
      showToast('Regular season simulated — Welcome to the Playoffs!');
    } else if (working.week >= 19 && working.week <= 22) {
      working = ensurePlayoffWeekMatches(working);
      const roundWeek = working.week;
      targetRecapWeek = roundWeek;
      simulateWeek(roundWeek, working.schedule, working.teams, working.standings, undefined, odds, working.rivalries, simNews, starterUpdates);
      working = advancePlayoffOrSeasonState(working);
      const labels: Record<number, string> = {
        19: 'Wild Card Round simulated!',
        20: 'Divisional Round simulated!',
        21: 'Conference Championships simulated!',
        22: 'Grand Crazy Bowl completed!'
      };
      showToast(labels[roundWeek] || 'Playoff round simulated!');
    }

    working.recentNews = [...simNews, ...(working.recentNews || [])].slice(0, 15);
    working.weeklyStarterUpdates = [...starterUpdates, ...(working.weeklyStarterUpdates || [])].slice(0, 20);
    const milestoneRes = applySeasonMilestoneCrazerRewards(working);
    working = milestoneRes.career;
    if (milestoneRes.bonusCrazers > 0) {
      showToast(`Milestone Bonus: ${milestoneRes.rewardNotes.join(' & ')}!`);
    }
    setCareerData(working);
    saveCareer(working);
    setSaveRefreshKey(k => k + 1);
    setSimRecapWeek(targetRecapWeek);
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
    finalAwayTeam?: Team,
    challengeBonusCrazers = 0
  ) => {
    if (!activeMatch) return;

    const isTie = homeScore === awayScore;
    const userWon = activeMatch.isUserHome
      ? homeScore > awayScore
      : awayScore > homeScore;
    const userPoints = activeMatch.isUserHome ? homeScore : awayScore;
    const rivalryMeta = describeMatchupRivalry(activeMatch.homeTeam, activeMatch.awayTeam);
    const rivalryBonus = rivalryMeta.isRivalry && userWon ? 20 : 0;
    const winOrTieBonus = userWon ? 15 : isTie ? 8 : 0;
    const matchCrazers = 10 + winOrTieBonus + rivalryBonus + Math.min(10, Math.floor(userPoints / 4)) + challengeBonusCrazers;
    const baseLabel = rivalryBonus > 0 ? 'Rivalry Win' : userWon ? 'Victory' : isTie ? 'Tie Game' : 'Match';
    const rewardLabel =
      challengeBonusCrazers > 0
        ? `${baseLabel} + ${challengeBonusCrazers} Match Bonus`
        : rivalryBonus > 0
          ? 'Rivalry Victory Bonus'
          : userWon
            ? 'Victory Reward'
            : isTie
              ? 'Tie Game Reward'
              : 'Match Reward';

    if (activeMatch.multiplayer?.enabled) {
      mpClient.leaveRoom();
      handleEarnCrazers(matchCrazers, rewardLabel);
      setCurrentView('MAIN_MENU');
      setActiveMatch(null);
      return;
    }

    if (activeMatch.isQuickMatch) {
      clearQuickMatchProgress();
      setSavedQuickMatch(null);
      handleEarnCrazers(matchCrazers, rewardLabel);
      setCurrentView('MAIN_MENU');
      setActiveMatch(null);
      return;
    }

    if (!careerData || !activeMatch.scheduleMatchRef) return;

    const totalEarnedCrazers = matchCrazers;
    const nextCrazersBalance = addCrazers(totalEarnedCrazers, careerData.slotId);
    setCrazers(nextCrazersBalance);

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

    const scheduleCopy = careerData.schedule.map(m => ({ ...m }));
    const standingsCopy = Object.fromEntries(
      Object.entries(careerData.standings).map(([k, v]) => [k, { ...v }])
    );

    const matchRef = scheduleCopy.find(
      m =>
        m.id === activeMatch.scheduleMatchRef!.id ||
        (m.week === activeMatch.scheduleMatchRef!.week &&
          m.homeTeamId === activeMatch.scheduleMatchRef!.homeTeamId &&
          m.awayTeamId === activeMatch.scheduleMatchRef!.awayTeamId)
    ) || { ...activeMatch.scheduleMatchRef };

    matchRef.homeScore = homeScore;
    matchRef.awayScore = awayScore;
    matchRef.isPlayed = true;

    const targetWeek = Math.max(1, matchRef.week || careerData.week);

    if (!matchRef.isPlayoff) {
      updateStandingsWithMatch(matchRef, homeScore, awayScore, standingsCopy, syncedTeams);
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

    const simNews: SimNewsEvent[] = [];
    const uTeamRef = syncedTeams.find(t => t.id === careerData.userTeamId);
    if (uTeamRef) {
      recoverTeamInjuries(uTeamRef, targetWeek, simNews, newlyInjuredIdsRef.current);
    }
    newlyInjuredIdsRef.current.clear();

    // Simulate all AI matches for this week (and catch up any skipped prior weeks) so all 32 teams accumulate stats
    for (let w = 1; w <= targetWeek; w++) {
      simulateWeek(
        w,
        scheduleCopy,
        syncedTeams,
        standingsCopy,
        w === targetWeek ? careerData.userTeamId : undefined,
        {
          cpuDefenseOdds: settings.cpuDefenseOdds,
          cpuOffenseOdds: settings.cpuOffenseOdds,
          leagueParityOdds: settings.leagueParityOdds,
          userTeamId: careerData.userTeamId
        },
        updatedRivalries,
        simNews
      );
    }

    setLastMatchWon(userWon);

    const resolvedPhase =
      targetWeek >= 22 ? 'CHAMPIONSHIP' : targetWeek >= 19 ? 'PLAYOFFS' : 'REGULAR_SEASON';
    const updatedCareer = advancePlayoffOrSeasonState({
      ...careerData,
      week: Math.max(careerData.week, targetWeek),
      phase: careerData.phase === 'DRAFT' ? resolvedPhase : careerData.phase,
      crazers: nextCrazersBalance,
      teams: syncedTeams,
      schedule: scheduleCopy,
      standings: standingsCopy,
      inProgressMatch: undefined,
      rivalries: updatedRivalries,
      recentNews: [...simNews, ...(careerData.recentNews || [])].slice(0, 12)
    });

    const milestoneRes = applySeasonMilestoneCrazerRewards(updatedCareer);
    const finalCareer = milestoneRes.career;
    const unlimitedBal = isUnlimitedCrazers(finalCareer.slotId);
    const combinedEarned = totalEarnedCrazers + milestoneRes.bonusCrazers;
    const finalBalance = typeof finalCareer.crazers === 'number' ? finalCareer.crazers : nextCrazersBalance;
    const fullLabel = milestoneRes.bonusCrazers > 0
      ? `${rewardLabel} + ${milestoneRes.rewardNotes.join(' & ')}`
      : rewardLabel;
    showToast(
      unlimitedBal
        ? `+${combinedEarned} Crazers (${fullLabel})! Balance: UNLIMITED`
        : `+${combinedEarned} Crazers (${fullLabel})! Balance: ${finalBalance}`
    );

    clearCareerLiveMatchSnapshot(finalCareer.slotId);
    setCareerData(finalCareer);
    saveCareer(finalCareer);
    setSaveRefreshKey(k => k + 1);

    // Open Press Conference
    setShowPressConf(true);
  };

  // Handler: Persist Live Mid-Game Snapshot (between plays, pause, or exit)
  const handleSaveMatchSnapshot = (snapshot: SavedMatchSnapshot) => {
    if (!activeMatch || activeMatch.multiplayer?.enabled) return;
    if (activeMatch.isQuickMatch) {
      const qm: SavedQuickMatch = {
        homeTeam: activeMatch.homeTeam,
        awayTeam: activeMatch.awayTeam,
        userTeamId: activeMatch.userTeamId,
        isUserHome: activeMatch.isUserHome,
        weather: snapshot.weather || activeMatch.weather,
        ballStyle: snapshot.ballStyle || activeMatch.ballStyle || 'CLASSIC',
        gameplan: snapshot.gameplan || activeMatch.gameplan || 'BALANCED',
        quarterLength: activeMatch.quarterLength,
        difficulty: activeMatch.difficulty,
        liveState: snapshot,
        updatedAt: new Date().toISOString()
      };
      saveQuickMatchProgress(qm);
      setSavedQuickMatch(qm);
      return;
    }

    setCareerData(prev => {
      if (!prev || !prev.inProgressMatch) return prev;
      saveCareerLiveMatchSnapshot(prev.slotId, snapshot);
      return {
        ...prev,
        inProgressMatch: {
          ...prev.inProgressMatch,
          weather: snapshot.weather || prev.inProgressMatch.weather || activeMatch.weather,
          ballStyle: snapshot.ballStyle || prev.inProgressMatch.ballStyle || activeMatch.ballStyle,
          gameplan: snapshot.gameplan || prev.inProgressMatch.gameplan || activeMatch.gameplan,
          liveState: snapshot
        }
      };
    });
  };

  // Handler: Simulate an already-started Career match directly from outside the game
  const handleSimulateInProgressCareerMatch = () => {
    if (!careerData || !careerData.inProgressMatch) return;
    audio.playSelect();

    const im = careerData.inProgressMatch;
    const targetWeek = Math.max(1, im.week || careerData.week);
    let working: CareerSaveData = careerData.week >= 19
      ? ensurePlayoffWeekMatches(careerData)
      : {
          ...careerData,
          week: Math.max(careerData.week, targetWeek),
          phase: careerData.phase === 'DRAFT' ? 'REGULAR_SEASON' : careerData.phase,
          schedule: careerData.schedule.map(m => ({ ...m })),
          teams: careerData.teams.map(t => ({ ...t })),
          standings: Object.fromEntries(
            Object.entries(careerData.standings).map(([k, v]) => [k, { ...v }])
          )
        };
    working.rivalries = working.rivalries || initializeRivalries(working.teams);

    const teamMap = new Map(working.teams.map(t => [t.id, t]));
    const homeTeam = teamMap.get(im.homeTeamId);
    const awayTeam = teamMap.get(im.awayTeamId);
    const odds = {
      cpuDefenseOdds: settings.cpuDefenseOdds,
      cpuOffenseOdds: settings.cpuOffenseOdds,
      leagueParityOdds: settings.leagueParityOdds,
      userTeamId: working.userTeamId
    };

    const matchRef = working.schedule.find(
      m => m.id === im.matchId || (m.week === im.week && m.homeTeamId === im.homeTeamId && m.awayTeamId === im.awayTeamId)
    );

    let finalHome = 21;
    let finalAway = 17;
    if (homeTeam && awayTeam) {
      const simRes = im.liveState
        ? simulateRemainingFromSnapshot(homeTeam, awayTeam, im.liveState, working.settings.quarterLength, Boolean(im.isPlayoff), odds)
        : simulateGame(homeTeam, awayTeam, Boolean(im.isPlayoff), odds);
      finalHome = simRes.homeScore;
      finalAway = simRes.awayScore;
    }

    if (matchRef) {
      matchRef.homeScore = finalHome;
      matchRef.awayScore = finalAway;
      matchRef.isPlayed = true;
      if (!matchRef.isPlayoff) {
        updateStandingsWithMatch(matchRef, finalHome, finalAway, working.standings, working.teams);
      }
    }

    if (homeTeam && awayTeam) {
      working.rivalries = recordRivalryMatchResult(working.rivalries, homeTeam, awayTeam, finalHome, finalAway);
    }

    const simNews: SimNewsEvent[] = [];
    const starterUpdates: StarterUpdateEvent[] = [];
    const uTeamRef = working.teams.find(t => t.id === working.userTeamId);
    if (uTeamRef) {
      recoverTeamInjuries(uTeamRef, targetWeek, simNews, newlyInjuredIdsRef.current);
    }
    newlyInjuredIdsRef.current.clear();

    for (let w = 1; w <= targetWeek; w++) {
      simulateWeek(w, working.schedule, working.teams, working.standings, w === targetWeek ? working.userTeamId : undefined, odds, working.rivalries, simNews, starterUpdates);
    }

    const isUserHome = im.homeTeamId === working.userTeamId;
    const isTie = finalHome === finalAway;
    const userWon = isUserHome ? finalHome > finalAway : finalAway > finalHome;
    const userPts = isUserHome ? finalHome : finalAway;
    const crazersWon = 6 + (userWon ? 10 : isTie ? 5 : 0) + Math.min(5, Math.floor(userPts / 7));
    const nextBalance = addCrazers(crazersWon, working.slotId);
    setCrazers(nextBalance);

    working = advancePlayoffOrSeasonState({
      ...working,
      crazers: nextBalance,
      inProgressMatch: undefined,
      recentNews: [...simNews, ...(working.recentNews || [])].slice(0, 15),
      weeklyStarterUpdates: [...starterUpdates, ...(working.weeklyStarterUpdates || [])].slice(0, 20)
    });

    const milestoneRes = applySeasonMilestoneCrazerRewards(working);
    working = milestoneRes.career;
    const bonusSuffix = milestoneRes.bonusCrazers > 0 ? ` · ${milestoneRes.rewardNotes.join(' & ')}` : '';

    clearCareerLiveMatchSnapshot(working.slotId);
    setCareerData(working);
    saveCareer(working);
    setSaveRefreshKey(k => k + 1);
    setSimRecapWeek(targetWeek);
    showToast(`Simulated Final: ${awayTeam?.abbreviation || 'AWY'} ${finalAway} - ${homeTeam?.abbreviation || 'HME'} ${finalHome} (+${crazersWon} Crazers${bonusSuffix})`);
  };

  // Handlers: Resume / Simulate / Discard Saved Quick Match from Main Menu
  const handleResumeQuickMatch = () => {
    const qm = savedQuickMatch || loadQuickMatchProgress();
    if (!qm) return;
    newlyInjuredIdsRef.current.clear();
    setActiveMatch({
      homeTeam: qm.homeTeam,
      awayTeam: qm.awayTeam,
      userTeamId: qm.userTeamId,
      isUserHome: qm.isUserHome,
      weather: qm.weather || qm.liveState.weather || 'CLEAR',
      ballStyle: qm.ballStyle || qm.liveState.ballStyle || 'CLASSIC',
      gameplan: qm.gameplan || qm.liveState.gameplan || 'BALANCED',
      quarterLength: qm.quarterLength || settings.quarterLength,
      difficulty: qm.difficulty || settings.difficulty,
      isQuickMatch: true,
      initialSnapshot: qm.liveState
    });
    setCurrentView('LIVE_GAME');
  };

  const handleSimulateQuickMatch = () => {
    const qm = savedQuickMatch || loadQuickMatchProgress();
    if (!qm) return;
    audio.playSelect();
    const sim = simulateRemainingFromSnapshot(
      qm.homeTeam,
      qm.awayTeam,
      qm.liveState,
      qm.quarterLength || settings.quarterLength,
      false,
      {
        cpuDefenseOdds: settings.cpuDefenseOdds,
        cpuOffenseOdds: settings.cpuOffenseOdds,
        leagueParityOdds: settings.leagueParityOdds,
        userTeamId: qm.userTeamId
      }
    );
    const isTie = sim.homeScore === sim.awayScore;
    const userWon = qm.isUserHome ? sim.homeScore > sim.awayScore : sim.awayScore > sim.homeScore;
    const userPts = qm.isUserHome ? sim.homeScore : sim.awayScore;
    const crazersEarned = 6 + (userWon ? 10 : isTie ? 5 : 0) + Math.min(5, Math.floor(userPts / 7));
    clearQuickMatchProgress();
    setSavedQuickMatch(null);
    setLastSimulatedQuickResult({
      awayAbbr: qm.awayTeam.abbreviation,
      homeAbbr: qm.homeTeam.abbreviation,
      awayScore: sim.awayScore,
      homeScore: sim.homeScore,
      userWon,
      wasTie: isTie
    });
    handleEarnCrazers(crazersEarned, userWon ? 'Quick Sim Win' : isTie ? 'Quick Sim Tie' : 'Quick Sim');
  };

  const handleDiscardQuickMatch = () => {
    clearQuickMatchProgress();
    setSavedQuickMatch(null);
    showToast('Saved Quick Match discarded.');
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
  const isDifficultyLocked = isMatchDifficultyLocked({
    hasActiveMatch: Boolean(activeMatch),
    isMatchEnded: showPressConf,
    hasInProgressCareerMatch: Boolean(careerData?.inProgressMatch)
  });
  const lockedMatchDifficulty = activeMatch?.difficulty || careerData?.inProgressMatch?.difficulty || settings.difficulty;

  return (
    <div className={`min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-amber-500 selection:text-slate-950 ${settings.crtFilter ? 'crt-overlay' : ''}`}>
      {/* Clean Top Broadcast Header */}
      {currentView !== 'LIVE_GAME' && (
        <header className="flex items-center justify-between gap-3 px-3 sm:px-6 py-2.5 border-b border-slate-800/90 bg-[#070b14]/95 backdrop-blur-sm sticky top-0 z-40">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => { audio.playClick(); setCurrentView('MAIN_MENU'); }}
              className="text-base sm:text-lg font-black tracking-tight text-white font-athletic whitespace-nowrap shrink-0 flex items-center gap-2 hover:text-amber-400 transition cursor-pointer"
            >
              <CrazyLogo size={26} />
              <span>CRAZYFOOTBALL</span>
              <span className="text-[10px] font-mono font-bold text-slate-400 tracking-wider">v{APP_VERSION}</span>
            </button>
            {careerData && currentView !== 'MAIN_MENU' && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-900 border border-slate-700/80 text-[11px] font-mono text-amber-300">
                SLOT #{careerData.slotId} · {userTeam?.abbreviation}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={() => { audio.playClick(); setShowGuide(true); }}
              className="min-h-[40px] flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold font-athletic transition whitespace-nowrap cursor-pointer"
              title="Open Interactive Walkthrough Guide"
            >
              <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
              <span>Guide</span>
            </button>

            <button
              onClick={() => { audio.playClick(); setShowSaveSlots(true); }}
              className="min-h-[40px] flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold font-athletic transition whitespace-nowrap cursor-pointer"
              title="Switch Save Slot"
            >
              <Save className="w-3.5 h-3.5 text-sky-400" />
              <span>{careerData ? `Slot #${careerData.slotId}` : 'Slots'}</span>
            </button>

            {careerData && currentView !== 'MAIN_MENU' && (
              <button
                onClick={() => { audio.playClick(); setShowCrazersShop(true); }}
                className="min-h-[40px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-mono font-black transition whitespace-nowrap cursor-pointer"
                title={`Open Slot #${careerData.slotId} Crazers Shop`}
              >
                <Zap className="w-3.5 h-3.5 fill-current" />
                <span>Shop · {formatCrazers(crazers, careerData.slotId)}</span>
              </button>
            )}

            <button
              onClick={() => { audio.playClick(); setSettingsInitialTab('GENERAL'); setShowSettings(true); }}
              className={`min-h-[40px] px-3 py-1.5 text-xs font-black rounded-lg transition whitespace-nowrap shrink-0 font-athletic cursor-pointer ${
                careerData && currentView !== 'MAIN_MENU'
                  ? 'bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200'
                  : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
              }`}
            >
              Settings
            </button>
          </div>
        </header>
      )}

      {isPortrait && (
        <div className="fixed inset-0 z-[100] bg-slate-950/98 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center select-none">
          <div className="w-16 h-16 rounded-2xl bg-amber-400/15 border-2 border-amber-400 flex items-center justify-center mb-4 animate-bounce">
            <Smartphone className="w-8 h-8 text-amber-400 rotate-90" />
          </div>
          <div className="text-[11px] font-pixel text-amber-400 tracking-widest uppercase mb-2">
            LANDSCAPE MODE ONLY
          </div>
          <h2 className="text-xl sm:text-2xl font-black font-athletic text-white uppercase tracking-wide max-w-sm">
            ROTATE YOUR DEVICE SIDEWAYS TO PLAY CRAZYFOOTBALL
          </h2>
          <p className="text-xs text-slate-400 mt-2 max-w-xs">
            CRAZYFOOTBALL runs exclusively in horizontal landscape orientation for full-field camera and controls.
          </p>
          <button
            type="button"
            onClick={async () => {
              try {
                await document.documentElement.requestFullscreen?.();
                await (screen.orientation as any)?.lock?.('landscape');
              } catch {
                // ignore unsupported
              }
              setIsPortrait(window.innerHeight > window.innerWidth);
            }}
            className="mt-5 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black font-athletic text-xs tracking-wider shadow-lg"
          >
            LOCK LANDSCAPE FULLSCREEN
          </button>
        </div>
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
              { view: 'RECORDS' as ActiveView, label: 'Hall of Fame' }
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
            savedQuickMatch={savedQuickMatch}
            lastSimulatedQuickResult={lastSimulatedQuickResult}
            refreshKey={saveRefreshKey}
            onContinueCareer={handleContinueCareer}
            onSimulateCareerMatch={handleSimulateInProgressCareerMatch}
            onNewCareer={() => {
              const slots = listSaveSlots();
              const firstEmpty = slots.find(s => s.empty);
              setNewCareerSlotId(firstEmpty ? firstEmpty.slotId : (careerData?.slotId || 1));
              setShowNewCareer(true);
            }}
            onOpenSaveSlots={() => setShowSaveSlots(true)}
            onQuickMatch={() => setShowQuickMatch(true)}
            isOnline={isOnline}
            onOpenMultiplayer={() => {
              if (!isOnline) {
                showToast('Go online to play Multiplayer.');
                return;
              }
              setShowMultiplayer(true);
            }}
            onResumeQuickMatch={handleResumeQuickMatch}
            onSimulateQuickMatch={handleSimulateQuickMatch}
            onDiscardQuickMatch={handleDiscardQuickMatch}
            onDismissSimulatedQuickResult={() => setLastSimulatedQuickResult(null)}
            onOpenGuide={() => setShowGuide(true)}
            onSettings={() => { setSettingsInitialTab('GENERAL'); setShowSettings(true); }}
            onUpdateSettings={(updated) =>
              setSettings(
                coerceSettingsWithDifficultyLock(settings, updated, isDifficultyLocked, lockedMatchDifficulty)
              )
            }
            onCodeRedeemed={() => {
              const activeSlot = careerData?.slotId ?? getActiveSlotId();
              setCrazers(getCrazers(activeSlot));
              if (activeSlot) {
                const refreshed = loadCareer(activeSlot);
                if (refreshed) setCareerData(refreshed);
              }
              setSaveRefreshKey(k => k + 1);
              showToast('Code redeemed! Balance upgraded.');
            }}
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
              const im = careerData.inProgressMatch;
              const match = careerData.schedule.find(m => m.id === matchInfo.matchId || (m.week === matchInfo.week && m.homeTeamId === matchInfo.homeTeamId && m.awayTeamId === matchInfo.awayTeamId));
              const teamMap = new Map(careerData.teams.map(t => [t.id, t]));
              const homeTeam = teamMap.get(matchInfo.homeTeamId)!;
              const awayTeam = teamMap.get(matchInfo.awayTeamId)!;
              newlyInjuredIdsRef.current.clear();
              setActiveMatch({
                homeTeam,
                awayTeam,
                userTeamId: careerData.userTeamId,
                isUserHome: matchInfo.homeTeamId === careerData.userTeamId,
                weather: im?.weather || im?.liveState?.weather || 'CLEAR',
                ballStyle: im?.ballStyle || im?.liveState?.ballStyle || 'CLASSIC',
                gameplan: im?.gameplan || im?.liveState?.gameplan || 'BALANCED',
                quarterLength: careerData.settings.quarterLength,
                difficulty: im?.difficulty || careerData.settings.difficulty,
                scheduleMatchRef: match,
                isQuickMatch: false,
                initialSnapshot: im?.liveState
              });
              setCurrentView('LIVE_GAME');
            }}
            onSimulateInProgressMatch={handleSimulateInProgressCareerMatch}
            onForfeitMatch={() => {
              if (!careerData.inProgressMatch) return;
              const im = careerData.inProgressMatch;
              const forfeitWeek = Math.max(1, im.week || careerData.week);
              const scheduleCopy = careerData.schedule.map(m => ({ ...m }));
              const teamsCopy = careerData.teams.map(t => ({ ...t }));
              const standingsCopy = Object.fromEntries(
                Object.entries(careerData.standings).map(([k, v]) => [k, { ...v }])
              );
              const rivalriesCopy = { ...(careerData.rivalries || initializeRivalries(teamsCopy)) };
              const simNews: SimNewsEvent[] = [];

              const match = scheduleCopy.find(m => m.week === im.week && m.homeTeamId === im.homeTeamId && m.awayTeamId === im.awayTeamId);
              if (match) {
                const isUserHome = match.homeTeamId === careerData.userTeamId;
                match.homeScore = isUserHome ? 0 : 28;
                match.awayScore = isUserHome ? 28 : 0;
                match.isPlayed = true;
                if (!match.isPlayoff) {
                  updateStandingsWithMatch(match, match.homeScore, match.awayScore, standingsCopy, teamsCopy);
                }
              }
              simulateWeek(
                forfeitWeek,
                scheduleCopy,
                teamsCopy,
                standingsCopy,
                careerData.userTeamId,
                {
                  cpuDefenseOdds: settings.cpuDefenseOdds,
                  cpuOffenseOdds: settings.cpuOffenseOdds,
                  leagueParityOdds: settings.leagueParityOdds,
                  userTeamId: careerData.userTeamId
                },
                rivalriesCopy,
                simNews
              );
              const updatedCareer = advancePlayoffOrSeasonState({
                ...careerData,
                week: Math.max(careerData.week, forfeitWeek),
                phase: careerData.phase === 'DRAFT' ? 'REGULAR_SEASON' : careerData.phase,
                schedule: scheduleCopy,
                teams: teamsCopy,
                standings: standingsCopy,
                rivalries: rivalriesCopy,
                inProgressMatch: undefined,
                recentNews: [...simNews, ...(careerData.recentNews || [])].slice(0, 12)
              });
              clearCareerLiveMatchSnapshot(careerData.slotId);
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
            onOpenContracts={() => setShowContractModal(true)}
            onOpenWeeklyScores={(wk) => setSimRecapWeek(wk || careerData.week)}
            onInspectTeam={(team) => setInspectedTeam(team)}
            onExitToMenu={() => setCurrentView('MAIN_MENU')}
          />
        )}

        {simRecapWeek !== null && careerData && (
          <SimulationRecapModal
            week={simRecapWeek}
            matches={careerData.schedule}
            teams={careerData.teams}
            userTeamId={careerData.userTeamId}
            onDismiss={() => setSimRecapWeek(null)}
            onOpenStandings={() => {
              setSimRecapWeek(null);
              setCurrentView('STANDINGS');
            }}
            onInspectTeam={(team) => setInspectedTeam(team)}
          />
        )}

        {showContractModal && careerData && userTeam && (
          <ContractModal
            team={userTeam}
            teamStanding={careerData.standings[userTeam.id]}
            onUpdateTeam={(updatedTeam) => {
              const updatedTeams = careerData.teams.map(t => t.id === updatedTeam.id ? updatedTeam : t);
              const updatedCareer = { ...careerData, teams: updatedTeams };
              setCareerData(updatedCareer);
              saveCareer(updatedCareer);
              setSaveRefreshKey(k => k + 1);
            }}
            onClose={() => setShowContractModal(false)}
          />
        )}

        {currentView === 'LIVE_GAME' && activeMatch && (() => {
          const riv = describeMatchupRivalry(activeMatch.homeTeam, activeMatch.awayTeam);
          const isCrazyBowlChampionship = Boolean(activeMatch.scheduleMatchRef && activeMatch.scheduleMatchRef.week === 22);
          const matchOdds = {
            cpuDefenseOdds: settings.cpuDefenseOdds,
            cpuOffenseOdds: settings.cpuOffenseOdds
          };
          return (
            <GameCanvas
              slotId={activeMatch.isQuickMatch ? null : (careerData?.slotId ?? null)}
              homeTeam={activeMatch.homeTeam}
              awayTeam={activeMatch.awayTeam}
              userTeamId={activeMatch.userTeamId}
              isUserHome={activeMatch.isUserHome}
              difficulty={activeMatch.difficulty}
              quarterLengthMin={activeMatch.quarterLength}
              weather={activeMatch.weather}
              ballStyle={activeMatch.ballStyle}
              gameplan={activeMatch.gameplan}
              isRivalryGame={riv.isRivalry || isCrazyBowlChampionship || Boolean(activeMatch.isSuperBowl)}
              rivalryTrophy={riv.trophyName || ((isCrazyBowlChampionship || activeMatch.isSuperBowl) ? 'GRAND CRAZY BOWL' : undefined)}
              isPlayoff={Boolean(activeMatch.scheduleMatchRef?.isPlayoff || activeMatch.isSuperBowl)}
              isSuperBowl={Boolean(activeMatch.isSuperBowl || isCrazyBowlChampionship)}
              odds={matchOdds}
              showOnScreenControls={settings.onScreenControls}
              showPassGuide={settings.showPassGuide}
              alternateFieldSides={settings.alternateFieldSides !== false}
              gameSpeed={settings.gameSpeed}
              controlLayout={settings.controlLayout}
              initialSnapshot={activeMatch.initialSnapshot}
              multiplayer={activeMatch.multiplayer}
              isFirstCareerGameGuide={Boolean(!activeMatch.isQuickMatch && !activeMatch.multiplayer?.enabled && careerData?.needsFirstGameGuide)}
              onCompleteFirstGameGuide={() => {
                setCareerData(prev => {
                  if (!prev) return prev;
                  const updated: CareerSaveData = { ...prev, needsFirstGameGuide: false };
                  saveCareer(updated);
                  return updated;
                });
              }}
              onSaveSnapshot={handleSaveMatchSnapshot}
              onOpenGeneralSettings={() => {
                setSettingsInitialTab('GENERAL');
                setShowSettings(true);
              }}
              onOpenControlsCustomizer={() => {
                setSettingsInitialTab('CONTROLS');
                setShowSettings(true);
              }}
              onUpdateOnScreenControls={(enabled) => {
                const targetSlot = activeMatch.isQuickMatch ? null : (careerData?.slotId ?? null);
                const next = { ...settings, onScreenControls: enabled };
                saveSettings(next, targetSlot);
                setSettings(next);
                if (targetSlot) {
                  setCareerData(prev => (prev ? { ...prev, settings: next } : prev));
                }
              }}
              onToggleSoundMuted={(muted) => {
                const targetSlot = activeMatch.isQuickMatch ? null : (careerData?.slotId ?? null);
                const next = muted
                  ? { ...settings, soundVolume: 0, musicVolume: 0, crowdVolume: 0 }
                  : { ...settings, soundVolume: 65, musicVolume: 30, crowdVolume: 40 };
                saveSettings(next, targetSlot);
                setSettings(next);
                if (targetSlot) {
                  setCareerData(prev => (prev ? { ...prev, settings: next } : prev));
                }
              }}
              onPlayerInjured={(teamId, playerId, injuryType, weeks) => {
                newlyInjuredIdsRef.current.add(playerId);
                if (!careerData || activeMatch.isQuickMatch) return;
                setCareerData(prev => {
                  if (!prev) return prev;
                  const targetTeam = prev.teams.find(t => t.id === teamId);
                  const injuredPlayer = targetTeam?.roster.find(p => p.id === playerId);
                  if (!targetTeam || !injuredPlayer) return prev;
                  const updatedTeam: Team = {
                    ...targetTeam,
                    roster: targetTeam.roster.map(p =>
                      p.id === playerId
                        ? { ...p, injuryStatus: { type: injuryType, weeksRemaining: weeks } }
                        : p
                    )
                  };
                  const headline: SimNewsEvent = {
                    id: `live-inj-${prev.week}-${playerId}-${Date.now()}`,
                    week: prev.week,
                    category: 'INJURY',
                    text: `${targetTeam.abbreviation} ${injuredPlayer.position} #${injuredPlayer.number} ${formatPlayerName(injuredPlayer)} injured (${injuryType}, ${weeks}W).`
                  };
                  const nextCareer: CareerSaveData = {
                    ...prev,
                    teams: prev.teams.map(t => (t.id === teamId ? updatedTeam : t)),
                    recentNews: [headline, ...(prev.recentNews || [])].slice(0, 12)
                  };
                  saveCareer(nextCareer);
                  return nextCareer;
                });
              }}
              onMatchComplete={handleMatchComplete}
              onExit={() => {
                if (activeMatch.multiplayer?.enabled) {
                  mpClient.leaveRoom();
                }
                // Pause button inside the game always returns to the Home Menu (never Franchise Hub)
                setCurrentView('MAIN_MENU');
                setActiveMatch(null);
                setSettings(getSettings(careerData?.slotId ?? null));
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
              setSaveRefreshKey(k => k + 1);
            }}
            onOpenContracts={() => setShowContractModal(true)}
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
            initialDraftState={careerData.activeDraftState}
            lastSeasonDraftOrder={careerData.lastSeasonDraftOrder}
            lastSeasonStandings={careerData.lastSeasonStandings}
            onSaveDraftState={(draftState) => {
              setCareerData(prev => {
                if (!prev || prev.phase !== 'DRAFT') return prev;
                const updatedCareer: CareerSaveData = { ...prev, activeDraftState: draftState };
                saveCareer(updatedCareer);
                return updatedCareer;
              });
            }}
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
            season={careerData.season}
            week={careerData.week}
            persistedPool={careerData.freeAgentPool}
            onUpdatePool={(pool) => {
              setCareerData(prev => {
                if (!prev) return prev;
                const updated = { ...prev, freeAgentPool: pool };
                saveCareer(updated);
                return updated;
              });
            }}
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

      {/* Launch Splash Screen — Made by Jace */}
      {showSplash && (
        <div
          onClick={() => {
            audio.unlock();
            audio.playSelect();
            setShowSplash(false);
          }}
          className="fixed inset-0 z-[120] bg-[#040814] flex flex-col items-center justify-center p-6 select-none cursor-pointer overflow-hidden"
        >
          <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_top,rgba(251,191,36,0.16),transparent_60%),radial-gradient(ellipse_at_bottom,rgba(14,165,233,0.12),transparent_55%)]" />
          <div className="relative z-10 flex flex-col items-center text-center max-w-md w-full animate-in fade-in duration-500">
            <div className="mb-5 drop-shadow-[0_14px_34px_rgba(251,191,36,0.32)]">
              <CrazyLogo size={116} />
            </div>
            <div className="text-[11px] font-pixel tracking-[0.28em] text-amber-400 uppercase mb-1.5">
              PRO GRIDIRON CHAMPIONSHIP
            </div>
            <h1 className="text-3xl sm:text-5xl font-black font-athletic tracking-tight text-white uppercase">
              CRAZYFOOTBALL
            </h1>
            <div className="mt-4 px-5 py-2 rounded-xl bg-slate-900/90 border border-amber-400/50 shadow-lg">
              <span className="text-xs sm:text-sm font-pixel tracking-wider text-amber-300">
                Made by Jace
              </span>
            </div>
            <div className="mt-6 text-[11px] font-mono text-slate-400 tracking-wider uppercase">
              Tap anywhere to kick off · v{APP_VERSION}
            </div>
          </div>
        </div>
      )}

      {/* Global Modals */}
      {!showSplash && showSaveSlots && (
        <SaveSlotModal
          activeSlotId={careerData?.slotId ?? null}
          onSelectSlot={(data) => {
            const synced = data.week >= 19 ? ensurePlayoffWeekMatches(data) : data;
            setActiveSlotId(synced.slotId);
            setCrazers(getCrazers(synced.slotId));
            setSettings(getSettings(synced.slotId));
            setCareerData(synced);
            setSaveRefreshKey(k => k + 1);
            setShowSaveSlots(false);
            setCurrentView(synced.phase === 'DRAFT' ? 'DRAFT' : 'FRANCHISE_HUB');
            triggerFirstLaunchGuideIfNeeded();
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
                const nextId = nextLoaded ? nextLoaded.slotId : null;
                setActiveSlotId(nextId);
                setCareerData(nextLoaded);
                setCrazers(getCrazers(nextId));
                setSettings(getSettings(nextId));
              } else {
                setActiveSlotId(null);
                setCareerData(null);
                setCrazers(getCrazers(null));
                setSettings(getSettings(null));
              }
              if (currentView !== 'MAIN_MENU' && currentView !== 'PRACTICE') {
                setCurrentView('MAIN_MENU');
              }
            }
          }}
          onSlotUpdated={(slotId) => {
            setSaveRefreshKey(k => k + 1);
            if (careerData?.slotId === slotId) {
              const reloaded = loadCareer(slotId);
              if (reloaded) setCareerData(reloaded);
              setCrazers(getCrazers(slotId));
              setSettings(getSettings(slotId));
            }
          }}
          onClose={() => {
            setShowSaveSlots(false);
            triggerFirstLaunchGuideIfNeeded();
          }}
        />
      )}

      {showNewCareer && (
        <NewCareerModal
          initialSlotId={newCareerSlotId}
          defaultQuarterLength={settings.quarterLength}
          onConfirm={handleCreateNewCareer}
          onCancel={() => setShowNewCareer(false)}
        />
      )}

      {showQuickMatch && (
        <QuickMatchModal
          defaultDifficulty={settings.difficulty}
          defaultQuarterLength={settings.quarterLength}
          onStartMatch={handleStartQuickMatch}
          onInspectTeam={(team) => setInspectedTeam(team)}
          onCancel={() => setShowQuickMatch(false)}
        />
      )}

      {showMultiplayer && (
        <MultiplayerModal
          isOnline={isOnline}
          initialJoinCode={initialJoinRoomCode}
          defaultTeamId={careerData?.userTeamId || 'buf'}
          onInspectTeam={(team) => setInspectedTeam(team)}
          onLaunchMatch={(room: MpRoomView, localSeat: MpSeat) => {
            const cloneTeam = (teamId: string): Team => {
              const base = INITIAL_TEAMS.find(t => t.id === teamId) || INITIAL_TEAMS[0];
              return {
                ...base,
                colors: { ...base.colors },
                facilities: { ...base.facilities },
                coaches: base.coaches.map(c => ({ ...c })),
                roster: base.roster.map(p => ({
                  ...p,
                  attributes: { ...p.attributes },
                  seasonStats: { ...p.seasonStats },
                  careerStats: { ...p.careerStats }
                }))
              };
            };
            const homeTeam = cloneTeam(room.players.HOME?.teamId || 'buf');
            const awayTeam = cloneTeam(room.players.AWAY?.teamId || 'kc');
            const localTeamId = localSeat === 'HOME' ? homeTeam.id : awayTeam.id;
            const oppCallsign =
              (localSeat === 'HOME' ? room.players.AWAY?.callsign : room.players.HOME?.callsign) || 'OPPONENT';
            newlyInjuredIdsRef.current.clear();
            setActiveMatch({
              homeTeam,
              awayTeam,
              userTeamId: localTeamId,
              isUserHome: localSeat === 'HOME',
              weather: room.config.weather,
              ballStyle: room.config.ballStyle,
              gameplan: 'BALANCED',
              quarterLength: room.config.quarterLengthMin,
              difficulty: 'Pro',
              isQuickMatch: true,
              multiplayer: {
                enabled: true,
                localSeat,
                isHost: localSeat === 'HOME',
                roomCode: room.code,
                opponentCallsign: oppCallsign,
                offenseLocked: room.ledger.offenseLocked,
                defenseLocked: room.ledger.defenseLocked,
                playSeq: room.ledger.playSeq,
                opponentConnected: true
              }
            });
            setShowMultiplayer(false);
            setInitialJoinRoomCode(null);
            setCurrentView('LIVE_GAME');
          }}
          onClose={() => {
            setShowMultiplayer(false);
            setInitialJoinRoomCode(null);
          }}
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
          initialDifficulty={pendingMatchSetup.difficulty}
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
          slotId={activeMatch?.isQuickMatch ? null : (careerData?.slotId ?? null)}
          careerTeam={userTeam}
          allTeams={careerData?.teams?.length ? careerData.teams : INITIAL_TEAMS}
          currentSettings={settings}
          isDifficultyLocked={isDifficultyLocked}
          lockedDifficulty={lockedMatchDifficulty}
          initialTab={settingsInitialTab}
          onUpdateSettings={(updated) => {
            const safeUpdated = coerceSettingsWithDifficultyLock(
              settings,
              updated,
              isDifficultyLocked,
              lockedMatchDifficulty
            );
            setSettings(safeUpdated);
            if (!activeMatch?.isQuickMatch && careerData) {
              setCareerData(prev => (prev ? { ...prev, settings: safeUpdated } : prev));
            }
            setActiveMatch(prev =>
              prev
                ? {
                    ...prev,
                    quarterLength: safeUpdated.quarterLength
                  }
                : prev
            );
            setPendingMatchSetup(prev =>
              prev
                ? {
                    ...prev,
                    quarterLength: safeUpdated.quarterLength,
                    difficulty: isDifficultyLocked ? prev.difficulty : safeUpdated.difficulty
                  }
                : prev
            );
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showCrazersShop && careerData && currentView !== 'MAIN_MENU' && (
        <CrazersShopModal
          crazers={crazers}
          careerData={careerData}
          onApplyShopTransaction={handleApplyShopTransaction}
          onSpendCrazers={handleSpendCrazers}
          onUpdateCareer={(updated) => {
            const synced = { ...updated, crazers: getCrazers(updated.slotId) };
            setCareerData(synced);
            saveCareer(synced);
          }}
          onOpenRoster={() => setCurrentView('ROSTER')}
          onOpenFreeAgency={() => setCurrentView('FREE_AGENCY')}
          onClose={() => setShowCrazersShop(false)}
        />
      )}

      {!showSplash && showGuide && (
        <GameGuideModal
          onClose={() => {
            try {
              localStorage.setItem('crazyfootball_guide_seen', '1');
            } catch {
              // Ignore storage access errors
            }
            setShowGuide(false);
          }}
        />
      )}

      {careerData?.offseasonReport && userTeam && (currentView === 'DRAFT' || currentView === 'FRANCHISE_HUB') && (
        <OffseasonReportModal
          report={careerData.offseasonReport}
          teamAbbr={userTeam.abbreviation}
          onDismiss={() => {
            setCareerData(prev => {
              if (!prev) return prev;
              const updated: CareerSaveData = { ...prev, offseasonReport: undefined };
              saveCareer(updated);
              return updated;
            });
          }}
        />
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
