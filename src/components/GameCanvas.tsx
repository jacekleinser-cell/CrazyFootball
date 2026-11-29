import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FootballGameEngine, MatchState, PLAYBOOK } from '../game/engine';
import { Team, OffensivePlay, GameDifficulty, WeatherType, BallStyle, GameplanType } from '../types';
import { audio } from '../utils/audio';
import { getSettings, saveSettings } from '../utils/storage';
import confetti from 'canvas-confetti';
import { AnimatePresence, motion } from 'motion/react';
import {
  Pause,
  Play,
  Volume2,
  VolumeX,
  Trophy,
  Timer,
  Pencil,
  Eraser,
  Check,
  Flame,
  Activity,
  CloudRain,
  CloudFog,
  Wind,
  Snowflake,
  Moon,
  Sun,
  Cloud,
  ArrowLeftRight,
  Target,
  Flag,
  Scale,
  AlertTriangle,
  Award,
  Film,
  FastForward,
  SkipForward
} from 'lucide-react';

interface GameCanvasProps {
  homeTeam: Team;
  awayTeam: Team;
  userTeamId: string;
  isUserHome: boolean;
  difficulty?: GameDifficulty;
  quarterLengthMin?: number;
  weather?: WeatherType;
  ballStyle?: BallStyle;
  gameplan?: GameplanType;
  isRivalryGame?: boolean;
  rivalryTrophy?: string;
  odds?: {
    cpuDefenseOdds?: number;
    cpuOffenseOdds?: number;
  };
  showOnScreenControls?: boolean;
  showPassGuide?: boolean;
  onUpdateOnScreenControls?: (enabled: boolean) => void;
  onToggleSoundMuted?: (muted: boolean) => void;
  onPlayerInjured?: (teamId: string, playerId: string, injuryType: string, weeks: number) => void;
  onMatchComplete: (
    homeScore: number,
    awayScore: number,
    finalHomeTeam?: Team,
    finalAwayTeam?: Team,
    challengeBonusCrazers?: number
  ) => void;
  onExit: () => void;
}

const PlayRouteDiagram: React.FC<{ play: OffensivePlay }> = ({ play }) => {
  return (
    <svg viewBox="0 0 120 56" className="w-full h-14 rounded bg-emerald-950/90 border border-emerald-800/70 mb-2">
      <line x1="34" y1="0" x2="34" y2="56" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="3 2" />
      {[20, 24, 28, 32, 36].map((yPos, i) => (
        <rect key={i} x="29" y={yPos - 1.5} width="3" height="3" fill="#94a3b8" />
      ))}
      <circle cx="18" cy="28" r="2.5" fill="#facc15" />

      {play.type === 'RUN' ? (
        <>
          <circle cx="10" cy="28" r="2.5" fill="#4ade80" />
          <path
            d={
              play.isRunInside
                ? 'M12 28 L30 28 L68 28'
                : play.isRunLeft
                  ? 'M12 28 Q24 12 45 10 L78 12'
                  : 'M12 28 Q24 44 45 46 L78 44'
            }
            fill="none"
            stroke="#4ade80"
            strokeWidth="2"
          />
          <polygon
            points={
              play.isRunInside
                ? '71,28 65,24 65,32'
                : play.isRunLeft
                  ? '81,12 75,8 75,16'
                  : '81,44 75,40 75,48'
            }
            fill="#4ade80"
          />
        </>
      ) : (
        <>
          {play.isQbBootleg && (
            <path d="M18 28 Q22 40 34 42" fill="none" stroke="#38bdf8" strokeWidth="1.4" strokeDasharray="2 2" />
          )}
          {play.routes.map((r, idx) => {
            const yStart = idx === 0 ? 10 : idx === 1 ? 46 : 19;
            let path = `M32 ${yStart} L112 ${yStart}`;
            if (r.route === 'SLANT') path = `M32 ${yStart} L48 ${yStart} L106 ${yStart < 28 ? 22 : 34}`;
            if (r.route === 'OUT') path = `M32 ${yStart} L62 ${yStart} L68 ${yStart < 28 ? 5 : 51} L106 ${yStart < 28 ? 5 : 51}`;
            if (r.route === 'IN') path = `M32 ${yStart} L62 ${yStart} L72 ${yStart < 28 ? 24 : 32} L110 ${yStart < 28 ? 16 : 40}`;
            if (r.route === 'POST') path = `M32 ${yStart} L60 ${yStart} L112 26`;
            if (r.route === 'CORNER') path = `M32 ${yStart} L60 ${yStart} L112 ${yStart < 28 ? 5 : 51}`;
            if (r.route === 'CURL') path = `M32 ${yStart} L72 ${yStart} L64 ${yStart + (yStart < 28 ? 5 : -5)} L106 ${yStart < 28 ? 8 : 48}`;
            if (r.route === 'HITCH') path = `M32 ${yStart} L58 ${yStart} L52 ${yStart + (yStart < 28 ? 4 : -4)} L104 ${yStart + (yStart < 28 ? 8 : -8)}`;
            if (r.route === 'COMEBACK') path = `M32 ${yStart} L82 ${yStart} L72 ${yStart < 28 ? 4 : 52} L108 ${yStart < 28 ? 4 : 52}`;
            if (r.route === 'WHEEL') path = `M32 ${yStart} L44 ${yStart < 28 ? 6 : 50} L112 ${yStart < 28 ? 6 : 50}`;
            if (r.route === 'SEAM') path = `M32 ${yStart} L52 ${yStart + (yStart < 28 ? 6 : -6)} L112 ${yStart + (yStart < 28 ? 6 : -6)}`;
            if (r.route === 'DRAG') path = `M32 ${yStart} L46 ${yStart} L72 ${yStart < 28 ? 40 : 16} L110 ${yStart < 28 ? 44 : 12}`;
            if (r.route === 'DIG') path = `M32 ${yStart} L72 ${yStart} L78 ${yStart < 28 ? 36 : 20} L112 ${yStart < 28 ? 36 : 20}`;
            if (r.route === 'FADE') path = `M32 ${yStart} L52 ${yStart < 28 ? 5 : 51} L112 ${yStart < 28 ? 5 : 51}`;
            if (r.route === 'FLAT') path = `M32 ${yStart} L44 ${yStart < 28 ? 5 : 51} L106 ${yStart < 28 ? 5 : 51}`;
            if (r.route === 'SCREEN') path = `M32 ${yStart} L27 ${yStart < 28 ? 6 : 50} L106 ${yStart < 28 ? 6 : 50}`;
            return (
              <g key={idx}>
                <circle cx="32" cy={yStart} r="2" fill="#facc15" />
                <path d={path} fill="none" stroke="#facc15" strokeWidth="1.6" />
              </g>
            );
          })}
        </>
      )}
    </svg>
  );
};

export const GameCanvas: React.FC<GameCanvasProps> = ({
  homeTeam,
  awayTeam,
  userTeamId,
  isUserHome,
  difficulty = 'Pro',
  quarterLengthMin = 2,
  weather = 'CLEAR',
  ballStyle = 'CLASSIC',
  gameplan = 'BALANCED',
  isRivalryGame = false,
  rivalryTrophy,
  odds,
  showOnScreenControls = true,
  showPassGuide = true,
  onUpdateOnScreenControls,
  onToggleSoundMuted,
  onPlayerInjured,
  onMatchComplete,
  onExit
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<FootballGameEngine | null>(null);

  const [matchState, setMatchState] = useState<MatchState>(() => ({
    homeTeam,
    awayTeam,
    userTeamId,
    isUserHome,
    quarter: 1,
    timeRemaining: quarterLengthMin * 60,
    playClock: 25,
    homeScore: 0,
    awayScore: 0,
    homeTimeouts: 3,
    awayTimeouts: 3,
    homePlayTimeouts: 1,
    awayPlayTimeouts: 1,
    possession: 'HOME',
    down: 1,
    distance: 10,
    lineOfScrimmage: 25,
    firstDownLine: 35,
    weather,
    stadiumType: homeTeam.stadiumType || 'CLASSIC_OUTDOOR',
    difficulty,
    quarterLengthMin,
    odds,
    ballStyle,
    gameplan,
    showPassGuide,
    userChallengesLeft: 2,
    cpuChallengesLeft: 2,
    playFlipped: false,
    isRivalry: isRivalryGame,
    rivalryTitle: rivalryTrophy,
    isDrawingCustomRoutes: false,
    teamStats: {
      userYards: 0,
      cpuYards: 0,
      userFirstDowns: 0,
      cpuFirstDowns: 0,
      userTurnovers: 0,
      cpuTurnovers: 0
    },
    phase: 'PRE_PLAY',
    selectedPlay: PLAYBOOK[0],
    lastPlayResultText: isRivalryGame && rivalryTrophy ? `RIVALRY · ${rivalryTrophy.toUpperCase()}` : '1ST & 10 AT OWN 25',
    driveYards: 0,
    currentDrivePlays: 0,
    extraPointMode: null
  }));

  const [isPaused, setIsPaused] = useState(false);
  const [showPlaybook, setShowPlaybook] = useState(false);
  const [playbookFilter, setPlaybookFilter] = useState<'ALL' | 'PASS' | 'RUN' | 'PA' | 'QUICK'>('ALL');
  const [isMuted, setIsMuted] = useState(() => {
    const s = getSettings();
    return s.soundVolume === 0 && s.musicVolume === 0 && s.crowdVolume === 0;
  });
  const [isPortraitViewport, setIsPortraitViewport] = useState(false);
  const [tdCelebration, setTdCelebration] = useState<{
    id: number;
    scorer: NonNullable<MatchState['touchdownScorer']>;
    step: 'BURST' | 'DANCE' | 'FADEOUT';
  } | null>(null);

  const filteredPlays = useMemo(() => {
    if (playbookFilter === 'ALL') return PLAYBOOK;
    if (playbookFilter === 'RUN') return PLAYBOOK.filter(p => p.type === 'RUN');
    if (playbookFilter === 'PASS') return PLAYBOOK.filter(p => p.type === 'PASS');
    if (playbookFilter === 'PA') {
      return PLAYBOOK.filter(p => p.name.toLowerCase().includes('action') || p.name.toLowerCase().includes('boot') || p.isQbBootleg);
    }
    return PLAYBOOK.filter(
      p => p.type === 'PASS' && (p.name.toLowerCase().includes('quick') || p.name.toLowerCase().includes('screen') || p.name.toLowerCase().includes('slant') || p.name.toLowerCase().includes('flat'))
    );
  }, [playbookFilter]);

  void showOnScreenControls;
  void onUpdateOnScreenControls;

  useEffect(() => {
    if (!canvasRef.current) return;

    const canvas = canvasRef.current;
    const viewport = viewportRef.current;
    const initW = viewport?.clientWidth || window.innerWidth || 960;
    const initH = viewport?.clientHeight || window.innerHeight - 48 || 480;

    canvas.width = Math.max(680, Math.min(1440, Math.round(480 * (initW / Math.max(1, initH)))));
    canvas.height = 480;
    setIsPortraitViewport(initW / Math.max(1, initH) < 1.35);

    const engine = new FootballGameEngine(canvas, matchState);
    engineRef.current = engine;
    engine.resizeViewport(initW, initH);
    setMatchState({ ...engine.state });

    engine.onStateUpdate = (nextState) => {
      setMatchState(nextState);
    };
    engine.onPlayOver = () => {
      setMatchState({ ...engine.state });
    };
    engine.onPlayerInjured = (teamId, playerId, injuryType, weeks) => {
      onPlayerInjured?.(teamId, playerId, injuryType, weeks);
    };

    const hudTick = window.setInterval(() => {
      if (engineRef.current && !engineRef.current.isPaused && engineRef.current.state.phase === 'PLAY_ACTIVE') {
        setMatchState({
          ...engineRef.current.state,
          liveControls: engineRef.current.getLiveControlFlags()
        });
      }
    }, 140);

    let observer: ResizeObserver | null = null;
    if (viewport && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          if (width > 0 && height > 0) {
            setIsPortraitViewport(width / height < 1.35);
            engine.resizeViewport(width, height);
          }
        }
      });
      observer.observe(viewport);
    }

    engine.start();

    return () => {
      clearInterval(hudTick);
      observer?.disconnect();
      engine.stop();
    };
  }, []);

  const togglePause = () => {
    setIsPaused(prev => {
      const next = !prev;
      engineRef.current?.setPaused(next);
      audio.playClick();
      return next;
    });
  };

  const toggleAudioMute = () => {
    const cur = getSettings();
    if (isMuted) {
      const next = {
        ...cur,
        soundVolume: 65,
        musicVolume: 30,
        crowdVolume: 40
      };
      saveSettings(next);
      onToggleSoundMuted?.(false);
      audio.setVolumes(next.soundVolume, next.musicVolume, next.crowdVolume);
      audio.startCrowdAmbience();
      setIsMuted(false);
      audio.playClick();
    } else {
      const next = {
        ...cur,
        soundVolume: 0,
        musicVolume: 0,
        crowdVolume: 0
      };
      saveSettings(next);
      onToggleSoundMuted?.(true);
      audio.setVolumes(0, 0, 0);
      setIsMuted(true);
    }
  };

  const handleSelectPlay = (play: OffensivePlay) => {
    if (!engineRef.current) return;
    audio.playSelect();
    engineRef.current.state.selectedPlay = play;
    engineRef.current.setupEntities();
    setMatchState({ ...engineRef.current.state });
    setShowPlaybook(false);
  };

  const handleSnap = () => {
    if (!engineRef.current) return;
    if (engineRef.current.state.phase === 'PRE_PLAY') {
      engineRef.current.startPlay();
    } else if (engineRef.current.state.phase === 'KICK_METER') {
      engineRef.current.handleKickMeterPress();
    }
  };

  const handleAudible = () => {
    if (!engineRef.current || engineRef.current.state.phase !== 'PRE_PLAY') return;
    audio.playClick();
    const currentIndex = PLAYBOOK.findIndex(p => p.id === engineRef.current!.state.selectedPlay.id);
    const nextPlay = PLAYBOOK[(currentIndex + 1) % PLAYBOOK.length];
    engineRef.current.state.selectedPlay = nextPlay;
    engineRef.current.setupEntities();
    setMatchState({ ...engineRef.current.state });
  };

  const handleSpecialPlay = (type: 'FG' | 'PUNT') => {
    if (!engineRef.current || engineRef.current.state.phase !== 'PRE_PLAY') return;
    audio.playSelect();
    if (type === 'FG') {
      engineRef.current.state.selectedPlay = {
        id: 'special-fg',
        name: 'Field Goal Attempt',
        type: 'PASS',
        formation: 'SINGLEBACK',
        description: 'Kick field goal through uprights for 3 points.',
        routes: []
      };
      engineRef.current.startPlay();
    } else {
      engineRef.current.state.selectedPlay = {
        id: 'special-punt',
        name: 'Punt Away',
        type: 'PASS',
        formation: 'SINGLEBACK',
        description: 'Pin the opponent deep in their own territory.',
        routes: []
      };
      engineRef.current.startPlay();
    }
  };

  useEffect(() => {
    if (matchState.phase === 'GAME_OVER') {
      confetti({
        particleCount: 110,
        spread: 75,
        origin: { y: 0.6 }
      });
    }
  }, [matchState.phase]);

  // Multi-stage celebratory animation sequence right over the player who scored a touchdown
  useEffect(() => {
    if (matchState.phase !== 'TOUCHDOWN' || !matchState.touchdownScorer) {
      setTdCelebration(null);
      return;
    }

    const scorer = matchState.touchdownScorer;
    const celebrationId = Date.now();

    setTdCelebration({
      id: celebrationId,
      scorer,
      step: 'BURST'
    });

    confetti({
      particleCount: 55,
      spread: 70,
      startVelocity: 26,
      origin: {
        x: Math.max(0.15, Math.min(0.85, scorer.xPct / 100)),
        y: Math.max(0.2, Math.min(0.8, scorer.yPct / 100))
      },
      colors: [scorer.teamColors.primary, scorer.teamColors.accent, '#facc15', '#ffffff']
    });

    const danceTimer = window.setTimeout(() => {
      setTdCelebration(prev => (prev && prev.id === celebrationId ? { ...prev, step: 'DANCE' } : prev));
    }, 360);

    const fadeTimer = window.setTimeout(() => {
      setTdCelebration(prev => (prev && prev.id === celebrationId ? { ...prev, step: 'FADEOUT' } : prev));
    }, 1680);

    const clearTimer = window.setTimeout(() => {
      setTdCelebration(prev => (prev && prev.id === celebrationId ? null : prev));
    }, 2120);

    return () => {
      clearTimeout(danceTimer);
      clearTimeout(fadeTimer);
      clearTimeout(clearTimer);
    };
  }, [matchState.phase, matchState.touchdownScorer]);

  const userTimeoutsLeft = matchState.isUserHome ? matchState.homeTimeouts : matchState.awayTimeouts;
  const userPlayTimeoutsLeft = matchState.isUserHome
    ? (matchState.homePlayTimeouts ?? 1)
    : (matchState.awayPlayTimeouts ?? 1);

  const isUserOffense =
    (matchState.possession === 'HOME' && matchState.isUserHome) ||
    (matchState.possession === 'AWAY' && !matchState.isUserHome);

  const mins = Math.floor(matchState.timeRemaining / 60);
  const secs = matchState.timeRemaining % 60;
  const clockStr = `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  const los = matchState.lineOfScrimmage;
  const yardStr = los === 50 ? '50' : los < 50 ? `OWN ${los}` : `OPP ${100 - los}`;
  const downSuffix = matchState.down === 1 ? 'ST' : matchState.down === 2 ? 'ND' : matchState.down === 3 ? 'RD' : 'TH';

  const env = matchState.environment;
  const windArrow = env
    ? env.windAlongX >= 0.25
      ? env.windDirection > 0 ? '↘' : '↗'
      : env.windAlongX <= -0.25
        ? env.windDirection > 0 ? '↙' : '↖'
        : env.windDirection > 0 ? '↓' : '↑'
    : '→';
  const fieldLabel = env
    ? env.fieldCondition === 'MUDDY'
      ? 'MUDDY'
      : env.fieldCondition === 'WET_SLIPPERY'
        ? 'WET'
        : env.fieldCondition === 'FROZEN'
          ? 'ICY'
          : env.fieldCondition === 'MISTY'
            ? 'MISTY'
            : env.fieldCondition === 'DAMP'
              ? 'DAMP'
              : 'DRY'
    : 'DRY';
  const pendingPenalty = matchState.pendingPenalty;
  const challengeablePlay = matchState.challengeablePlay;
  const challengeReview = matchState.activeChallengeReview;
  const momentum = matchState.momentum;
  const challenges = matchState.challenges || [];
  const completedChallengeCrazers = challenges
    .filter(c => c.completed)
    .reduce((sum, c) => sum + c.rewardCrazers, 0);
  const throwFeedback = matchState.throwFeedback;
  const matchLeaders = matchState.matchLeaders || [];
  const liveControls = matchState.liveControls ?? {
    isUserOffense,
    isQbBehindLos: isUserOffense,
    isQbScrambling: false,
    isBallAirborne: false,
    isBlocked: false,
    canSlide: false,
    passTrajectory: 'AUTO',
    canPumpFake: true,
    canScramble: true
  };
  const penaltyOffendedIsUser = pendingPenalty
    ? (pendingPenalty.offendingSide === 'DEFENSE' && isUserOffense) ||
      (pendingPenalty.offendingSide === 'OFFENSE' && !isUserOffense)
    : false;

  const WeatherBadgeIcon =
    matchState.weather === 'RAIN'
      ? CloudRain
      : matchState.weather === 'FOG'
        ? CloudFog
        : matchState.weather === 'SNOW'
          ? Snowflake
          : matchState.weather === 'WINDY'
            ? Wind
            : matchState.weather === 'NIGHT'
              ? Moon
              : matchState.weather === 'CLOUDY'
                ? Cloud
                : Sun;

  return (
    <div className="fixed inset-0 z-50 w-screen h-screen bg-[#050811] flex flex-col overflow-hidden select-none">
      {/* Compact 16-Bit Broadcast Scorebug + ONLY Pause Button inside the game */}
      <div className="retro-scorebug w-full shrink-0 flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-5 py-2 font-pixel text-[9px] sm:text-[11px] tabular-nums z-20">
        {/* Teams, Scores & Timeout Pips */}
        <div className="flex items-center gap-2.5 sm:gap-5 shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <span
              className="px-2 py-0.5 rounded font-athletic font-black text-[10px] sm:text-xs"
              style={{ backgroundColor: matchState.awayTeam.colors.primary, color: matchState.awayTeam.colors.text }}
            >
              {matchState.awayTeam.abbreviation}
            </span>
            <span className={matchState.possession === 'AWAY' ? 'text-amber-400' : 'text-white'}>
              {matchState.awayScore}
            </span>
            {matchState.possession === 'AWAY' && <span className="text-amber-400 text-[8px]">◀</span>}
            <div className="hidden md:flex items-center gap-0.5 ml-1" title={`Away Timeouts: ${matchState.awayTimeouts}`}>
              {[0, 1, 2].map(i => (
                <span key={i} className={`w-1.5 h-2.5 rounded-xs ${i < matchState.awayTimeouts ? 'bg-amber-400' : 'bg-slate-700'}`} />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <span
              className="px-2 py-0.5 rounded font-athletic font-black text-[10px] sm:text-xs"
              style={{ backgroundColor: matchState.homeTeam.colors.primary, color: matchState.homeTeam.colors.text }}
            >
              {matchState.homeTeam.abbreviation}
            </span>
            <span className={matchState.possession === 'HOME' ? 'text-amber-400' : 'text-white'}>
              {matchState.homeScore}
            </span>
            {matchState.possession === 'HOME' && <span className="text-amber-400 text-[8px]">◀</span>}
            <div className="hidden md:flex items-center gap-0.5 ml-1" title={`Home Timeouts: ${matchState.homeTimeouts}`}>
              {[0, 1, 2].map(i => (
                <span key={i} className={`w-1.5 h-2.5 rounded-xs ${i < matchState.homeTimeouts ? 'bg-amber-400' : 'bg-slate-700'}`} />
              ))}
            </div>
          </div>
        </div>

        {/* Quarter, Clock & Down/Distance */}
        <div className="flex items-center gap-3 sm:gap-6 min-w-0 justify-center">
          <div className="text-white shrink-0">
            <span className="text-amber-400 mr-1.5">{matchState.quarter === 5 ? 'OT' : `Q${matchState.quarter}`}</span>
            <span>{clockStr}</span>
          </div>
          <div className="hidden sm:block text-amber-300 truncate">
            {matchState.down}{downSuffix} &amp; {matchState.distance} · {yardStr}
          </div>
          {isRivalryGame && (
            <div className="hidden md:flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/45 text-rose-300 text-[9px] font-pixel shrink-0">
              <Flame className="w-3 h-3 text-rose-400" />
              <span>RIVALRY</span>
            </div>
          )}
          <div className="hidden lg:block text-slate-400 font-athletic text-xs font-bold truncate">
            {matchState.homeTeam.stadiumName} · {matchState.difficulty}
          </div>
          {env && (
            <div
              className={`hidden md:flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-athletic font-bold shrink-0 ${
                matchState.weather === 'RAIN'
                  ? 'bg-sky-950/70 border-sky-500/45 text-sky-200'
                  : matchState.weather === 'FOG' || env.fogDensity >= 0.4
                    ? 'bg-slate-800/80 border-slate-500/50 text-slate-200'
                    : matchState.weather === 'SNOW'
                      ? 'bg-cyan-950/70 border-cyan-400/45 text-cyan-100'
                      : 'bg-slate-900/80 border-slate-700 text-slate-300'
              }`}
              title={`Visibility ${env.visibilityPct}% · Grip ${Math.round(env.turfGrip * 100)}%`}
            >
              <WeatherBadgeIcon className="w-3 h-3 text-sky-300 shrink-0" />
              <span>
                {matchState.weather} · {env.windSpeedMph}MPH {windArrow} · {fieldLabel}
                {env.fogDensity >= 0.25 ? ` · VIS ${env.visibilityPct}%` : ''}
              </span>
            </div>
          )}
        </div>

        {/* Right: ONLY Pause Button */}
        <button
          onClick={togglePause}
          className="retro-btn-dark min-h-[44px] flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border-2 border-slate-700 text-slate-100 font-athletic font-bold text-xs transition whitespace-nowrap shrink-0"
          title="Pause Match"
        >
          {isPaused ? <Play className="w-3.5 h-3.5 text-amber-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
          <span>{isPaused ? 'Resume' : 'Pause'}</span>
        </button>
      </div>

      {/* Full-Screen Field Viewport */}
      <div
        ref={viewportRef}
        className="relative flex-1 w-full min-h-0 bg-[#0b1220] overflow-hidden flex items-center justify-center"
      >
        <div
          className={
            isPortraitViewport
              ? 'relative w-full aspect-[17/12]'
              : 'relative w-full h-full'
          }
        >
          <canvas
            ref={canvasRef}
            className="w-full h-full block touch-none cursor-crosshair"
          />

          {/* Dynamic Atmospheric Fog / Rain Visibility Overlay Synced to Field Conditions */}
          {env && (env.fogDensity > 0.08 || matchState.weather === 'RAIN') && (
            <div className="absolute inset-0 pointer-events-none z-10 overflow-hidden">
              {env.fogDensity > 0.08 && (
                <div
                  className="absolute inset-0 transition-opacity duration-300"
                  style={{
                    background: `radial-gradient(circle at ${env.ballFocusPctX ?? 40}% ${env.ballFocusPctY ?? 50}%, rgba(203, 213, 225, ${(env.fogDensity * 0.14).toFixed(3)}) 16%, rgba(148, 163, 184, ${(env.fogDensity * 0.48).toFixed(3)}) 68%, rgba(100, 116, 139, ${(env.fogDensity * 0.68).toFixed(3)}) 100%)`
                  }}
                />
              )}
              {env.fogDensity >= 0.25 && (
                <motion.div
                  animate={{ x: env.windDirection > 0 ? ['-6%', '6%', '-6%'] : ['6%', '-6%', '6%'] }}
                  transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
                  style={{ opacity: Math.min(0.45, env.fogDensity * 0.52) }}
                  className="absolute -inset-x-12 inset-y-0 bg-gradient-to-r from-slate-300/20 via-slate-200/35 to-slate-300/20 blur-xl"
                />
              )}
              {matchState.weather === 'RAIN' && (
                <div
                  className="absolute inset-0 transition-opacity duration-200"
                  style={{
                    background: `linear-gradient(180deg, rgba(14, 116, 144, ${(0.08 + env.rainIntensity * 0.08).toFixed(3)}) 0%, rgba(15, 23, 42, ${(0.04 + env.rainIntensity * 0.09).toFixed(3)}) 100%)`
                  }}
                />
              )}
              {env.lightningFlash > 0.05 && (
                <div
                  className="absolute inset-0 bg-sky-100"
                  style={{ opacity: Math.min(0.28, env.lightningFlash * 0.28) }}
                />
              )}
            </div>
          )}

          {/* Clean Broadcast Scorer Plate Floating Above Live Sprite Celebration */}
          <AnimatePresence>
            {tdCelebration && !matchState.replayState?.active && (
              <motion.div
                key={tdCelebration.id}
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{
                  opacity: tdCelebration.step === 'FADEOUT' ? 0 : 1,
                  scale: 1
                }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.24 }}
                style={{
                  left: `${tdCelebration.scorer.xPct}%`,
                  top: `${Math.max(18, tdCelebration.scorer.yPct - 10)}%`
                }}
                className="absolute -translate-x-1/2 -translate-y-full pointer-events-none z-20 flex flex-col items-center"
              >
                <motion.div
                  initial={{ scale: 0.4, opacity: 0.9 }}
                  animate={{ scale: 2.0, opacity: 0 }}
                  transition={{ duration: 0.8, ease: 'easeOut' }}
                  style={{ borderColor: tdCelebration.scorer.teamColors.accent }}
                  className="absolute top-6 w-14 h-14 rounded-full border-4"
                />

                <motion.div
                  initial={{ y: 8, opacity: 0 }}
                  animate={{
                    y: tdCelebration.step === 'FADEOUT' ? -14 : 0,
                    opacity: tdCelebration.step === 'FADEOUT' ? 0 : 1
                  }}
                  transition={{ duration: 0.25 }}
                  style={{
                    backgroundColor: tdCelebration.scorer.teamColors.primary,
                    color: tdCelebration.scorer.teamColors.text,
                    borderColor: tdCelebration.scorer.teamColors.accent
                  }}
                  className="px-3 py-1.5 rounded-lg border-2 shadow-2xl font-athletic font-black text-[11px] sm:text-xs whitespace-nowrap tracking-wider uppercase flex items-center gap-2"
                >
                  <span>
                    #{tdCelebration.scorer.jerseyNumber} {tdCelebration.scorer.playerName}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-950/75 text-amber-300 font-pixel text-[8px]">
                    {tdCelebration.scorer.isTwoPt ? '2-PT' : `${tdCelebration.scorer.yards}YD TD`}
                  </span>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Top-Left Referee Wire: Penalty Flag, Close Call / Measurement & Low Play Clock Alert */}
        {matchState.phase !== 'HALFTIME' && matchState.phase !== 'GAME_OVER' && !isPaused && (
          <div className="absolute top-2 left-2 z-20 flex flex-col items-start gap-1.5 max-w-[82vw] sm:max-w-md pointer-events-none">
            {matchState.activePenaltyText && (
              <div className="px-3 py-1.5 rounded-lg bg-amber-950/92 border border-amber-400/80 text-amber-200 text-[11px] sm:text-xs font-athletic font-bold flex items-center gap-2 shadow-xl">
                <Flag className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">{matchState.activePenaltyText}</span>
              </div>
            )}

            {!matchState.activePenaltyText && matchState.activeCloseCallText && (
              <div className="px-3 py-1.5 rounded-lg bg-slate-950/90 border border-sky-500/65 text-sky-200 text-[11px] sm:text-xs font-athletic font-bold flex items-center gap-2 shadow-xl">
                <Scale className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="truncate">{matchState.activeCloseCallText}</span>
              </div>
            )}

            {matchState.phase === 'PRE_PLAY' && isUserOffense && matchState.playClock <= 8 && (
              <div className="px-2.5 py-1 rounded-lg bg-rose-950/92 border border-rose-500/75 text-rose-200 text-[10px] font-pixel tracking-wide tabular-nums flex items-center gap-1.5 shadow">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>PLAY CLOCK: {matchState.playClock}S</span>
              </div>
            )}
          </div>
        )}

        {/* Top-Right Compact Telemetry: Momentum, Throw Accuracy Grade & Injury Wire */}
        <div className="absolute top-2 right-2 z-20 flex flex-col items-end gap-1.5 pointer-events-none">
          {momentum && (Math.abs(momentum.value) >= 12 || momentum.streak >= 2) && (
            <div className="px-2.5 py-1 rounded-lg bg-slate-950/88 border border-slate-700/90 text-[10px] font-athletic font-bold tabular-nums flex items-center gap-2 shadow">
              <span className={momentum.value >= 0 ? 'text-amber-300' : 'text-rose-300'}>
                {momentum.label}
              </span>
              <span className="text-slate-400">
                {momentum.value >= 0 ? `+${Math.round(momentum.value)}` : Math.round(momentum.value)}
              </span>
            </div>
          )}

          {throwFeedback && (
            <div className="px-2.5 py-1 rounded-lg bg-slate-950/88 border border-slate-700/90 text-[10px] font-athletic font-bold tabular-nums flex items-center gap-1.5 shadow">
              <Target
                className={`w-3 h-3 ${
                  throwFeedback.quality === 'PINPOINT'
                    ? 'text-emerald-400'
                    : throwFeedback.quality === 'GOOD'
                      ? 'text-amber-300'
                      : 'text-rose-400'
                }`}
              />
              <span className="text-slate-100">{throwFeedback.label}</span>
              <span className="text-slate-400">· {throwFeedback.accuracyPct}% ACC</span>
            </div>
          )}

          {matchState.recentInjuryText && (
            <div className="max-w-xs sm:max-w-sm px-3 py-1.5 rounded-lg bg-rose-950/90 border border-rose-500/70 text-rose-200 text-[10px] sm:text-xs font-bold font-athletic flex items-center gap-2 shadow-lg">
              <Activity className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span className="truncate">{matchState.recentInjuryText}</span>
            </div>
          )}
        </div>

        {/* Mobile Down/Distance badge on narrow screens */}
        <div className="sm:hidden absolute bottom-16 left-2 flex items-center gap-1.5 pointer-events-none z-10">
          <div className="px-2.5 py-1 rounded bg-slate-950/85 border border-slate-700 text-amber-300 font-pixel text-[8px] tabular-nums">
            {matchState.down}{downSuffix} &amp; {matchState.distance} · {yardStr}
          </div>
          {env && (
            <div className="px-2 py-1 rounded bg-slate-950/85 border border-slate-700 text-sky-200 font-athletic font-bold text-[10px] flex items-center gap-1 tabular-nums">
              <WeatherBadgeIcon className="w-3 h-3 text-sky-300" />
              <span>{env.windSpeedMph}MPH {windArrow}</span>
            </div>
          )}
        </div>

        {/* Live PLAY_ACTIVE Tactical Action Controls (Offense Quick Pass / Juke / Hurdle / Slide & Defense Pick-Leap / Hit-Stick / Shed / Switch) */}
        {showOnScreenControls && matchState.phase === 'PLAY_ACTIVE' && !matchState.replayState?.active && !isPaused && (
          <>
            {liveControls.isUserOffense ? (
              <>
                {liveControls.isQbBehindLos && !liveControls.isBallAirborne ? (
                  <div className="absolute bottom-2.5 left-2.5 z-20 flex items-center gap-1.5 pointer-events-auto flex-wrap">
                    {([0, 1, 2] as const).map(idx => (
                      <button
                        key={idx}
                        type="button"
                        onPointerDown={e => {
                          e.stopPropagation();
                          engineRef.current?.throwToReceiver(idx);
                        }}
                        className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-slate-950/88 hover:bg-amber-400 hover:text-slate-950 border-2 border-amber-400/75 text-amber-300 font-athletic font-black text-[11px] sm:text-xs shadow-lg transition active:scale-95"
                        title={`Quick Pass to ${idx === 0 ? 'WR1' : idx === 1 ? 'WR2' : 'TE'} (Key ${idx + 1})`}
                      >
                        [{idx + 1}] {idx === 0 ? 'WR1' : idx === 1 ? 'WR2' : 'TE'}
                      </button>
                    ))}
                    {liveControls.canPumpFake && (
                      <button
                        type="button"
                        onPointerDown={e => {
                          e.stopPropagation();
                          engineRef.current?.triggerPumpFake();
                        }}
                        className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-indigo-950/90 hover:bg-indigo-600 hover:text-white border-2 border-indigo-400 text-indigo-200 font-athletic font-black text-[11px] sm:text-xs shadow-lg transition active:scale-95"
                        title="QB Pump Fake (Key P) - Baits underneath defenders"
                      >
                        PUMP FAKE
                      </button>
                    )}
                    {liveControls.canScramble && (
                      <button
                        type="button"
                        onPointerDown={e => {
                          e.stopPropagation();
                          engineRef.current?.triggerScramble();
                        }}
                        className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-amber-950/90 hover:bg-amber-500 hover:text-slate-950 border-2 border-amber-400 text-amber-300 font-athletic font-black text-[11px] sm:text-xs shadow-lg transition active:scale-95"
                        title="QB Pocket Scramble Speed Burst (Key S)"
                      >
                        SCRAMBLE ⚡
                      </button>
                    )}
                    <button
                      type="button"
                      onPointerDown={e => {
                        e.stopPropagation();
                        engineRef.current?.cyclePassTrajectory();
                      }}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-700 border-2 border-cyan-400 text-cyan-300 font-athletic font-black text-[11px] sm:text-xs shadow-lg transition active:scale-95"
                      title="Cycle Pass Trajectory: Bullet / Touch / Lob / Auto (Key T)"
                    >
                      ✈️ {liveControls.passTrajectory || 'AUTO'}
                    </button>
                  </div>
                ) : (
                  <div className="absolute bottom-2.5 left-2.5 z-20 flex items-center gap-1.5 pointer-events-auto">
                    <button
                      type="button"
                      onPointerDown={e => {
                        e.stopPropagation();
                        engineRef.current?.triggerJuke(-1);
                      }}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-slate-950/88 hover:bg-sky-500 hover:text-slate-950 border-2 border-sky-400/75 text-sky-200 font-athletic font-black text-[11px] sm:text-xs shadow-lg transition active:scale-95"
                      title="Juke Up / Left (Key Q)"
                    >
                      JUKE ▲
                    </button>
                    <button
                      type="button"
                      onPointerDown={e => {
                        e.stopPropagation();
                        engineRef.current?.triggerJuke(1);
                      }}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-slate-950/88 hover:bg-sky-500 hover:text-slate-950 border-2 border-sky-400/75 text-sky-200 font-athletic font-black text-[11px] sm:text-xs shadow-lg transition active:scale-95"
                      title="Juke Down / Right (Key E)"
                    >
                      JUKE ▼
                    </button>
                  </div>
                )}

                <div className="absolute bottom-2.5 right-2.5 z-20 flex items-center gap-1.5 pointer-events-auto">
                  <button
                    type="button"
                    onPointerDown={e => {
                      e.stopPropagation();
                      engineRef.current?.triggerJump();
                    }}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-950/88 hover:bg-amber-400 hover:text-slate-950 border-2 border-amber-400/80 text-amber-300 font-athletic font-black text-[11px] sm:text-xs shadow-lg transition active:scale-95"
                    title="Hurdle Defender / Jump Catch (Space)"
                  >
                    HURDLE
                  </button>
                  <button
                    type="button"
                    onPointerDown={e => {
                      e.stopPropagation();
                      engineRef.current?.triggerDive();
                    }}
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg border-2 font-athletic font-black text-[11px] sm:text-xs shadow-lg transition active:scale-95 ${
                      liveControls.canSlide
                        ? 'bg-sky-500 hover:bg-sky-400 border-sky-200 text-slate-950'
                        : 'bg-emerald-600/90 hover:bg-emerald-500 border-emerald-300 text-white'
                    }`}
                    title={liveControls.canSlide ? 'Feet-First QB Slide (F / Enter)' : 'Dive Forward (F / Enter)'}
                  >
                    {liveControls.canSlide ? 'SLIDE' : 'DIVE'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="absolute bottom-2.5 left-2.5 z-20 flex items-center gap-1.5 pointer-events-auto">
                  <button
                    type="button"
                    onPointerDown={e => {
                      e.stopPropagation();
                      engineRef.current?.switchDefender();
                    }}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-950/88 hover:bg-sky-500 hover:text-slate-950 border-2 border-sky-400/75 text-sky-200 font-athletic font-black text-[11px] sm:text-xs shadow-lg transition active:scale-95"
                    title="Switch to Nearest Defender (Tab)"
                  >
                    SWITCH
                  </button>
                  <button
                    type="button"
                    onPointerDown={e => {
                      e.stopPropagation();
                      engineRef.current?.triggerActiveBlockShed();
                    }}
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg border-2 font-athletic font-black text-[11px] sm:text-xs shadow-lg transition active:scale-95 ${
                      liveControls.isBlocked
                        ? 'bg-amber-400 hover:bg-amber-300 border-amber-200 text-slate-950 animate-pulse'
                        : 'bg-slate-950/88 hover:bg-amber-400 hover:text-slate-950 border-amber-400/75 text-amber-300'
                    }`}
                    title="Shed Blocker / Rip Move (Q or E)"
                  >
                    SHED
                  </button>
                </div>

                <div className="absolute bottom-2.5 right-2.5 z-20 flex items-center gap-1.5 pointer-events-auto">
                  <button
                    type="button"
                    onPointerDown={e => {
                      e.stopPropagation();
                      engineRef.current?.triggerDive();
                    }}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 border-2 border-rose-300 text-white font-athletic font-black text-[11px] sm:text-xs shadow-lg transition active:scale-95"
                    title="Hit-Stick Diving Tackle (F / Enter)"
                  >
                    HIT-STICK
                  </button>
                  <button
                    type="button"
                    onPointerDown={e => {
                      e.stopPropagation();
                      engineRef.current?.triggerJump();
                    }}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-lg border-2 font-athletic font-black text-[11px] sm:text-xs shadow-lg transition active:scale-95 ${
                      liveControls.isBallAirborne
                        ? 'bg-sky-400 hover:bg-sky-300 border-white text-slate-950 animate-pulse'
                        : 'bg-slate-950/88 hover:bg-sky-500 hover:text-slate-950 border-sky-400 text-sky-200'
                    }`}
                    title="Ball-Hawk Leap / Interception Lunge (Space)"
                  >
                    PICK / LEAP
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {/* Play A Timeout: Custom Route Drawing Controls */}
        {matchState.phase === 'PRE_PLAY' && matchState.isDrawingCustomRoutes && (
          <div className="retro-panel absolute bottom-3 sm:bottom-5 left-3 sm:left-5 right-3 sm:right-5 flex flex-wrap items-center justify-between gap-3 bg-slate-950/95 border-2 border-emerald-400/80 rounded-xl px-4 py-3 z-20">
            <div className="min-w-0">
              <div className="text-[10px] font-pixel text-emerald-400 flex items-center gap-1.5">
                <Pencil className="w-3.5 h-3.5" />
                <span>PLAY A TIMEOUT — CUSTOM ROUTE STUDIO</span>
              </div>
              <div className="text-xs text-slate-200 mt-0.5">
                Drag from receiver circles <strong className="text-amber-300">[1] [2] [3]</strong> on the turf to draw their custom route.
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={() => engineRef.current?.clearCustomRoutes()}
                className="retro-btn-dark min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 border border-slate-700"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
              <button
                onClick={() => engineRef.current?.commitCustomRoutes(false)}
                className="retro-btn-dark min-h-[44px] px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Apply Route</span>
              </button>
              <button
                onClick={() => engineRef.current?.commitCustomRoutes(true)}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs tracking-wider font-athletic retro-btn-primary"
              >
                APPLY &amp; SNAP
              </button>
            </div>
          </div>
        )}

        {/* Broadcast Instant Replay Control Strip (Unobstructed Field View) */}
        {matchState.replayState?.active && matchState.replayState.mode === 'INSTANT_REPLAY' && (
          <div className="absolute bottom-3 sm:bottom-4 right-3 sm:right-5 left-3 sm:left-auto z-30 flex items-center justify-between sm:justify-end gap-2.5 px-3.5 py-2 rounded-xl bg-slate-950/92 border-2 border-amber-400/80 shadow-2xl">
            <div className="flex items-center gap-2 min-w-0">
              <Film className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-[9px] font-pixel text-amber-400 truncate">
                  {matchState.replayState.headline}
                </div>
                <div className="w-28 sm:w-36 h-1.5 bg-slate-800 rounded-full overflow-hidden mt-1">
                  <div
                    className="h-full bg-amber-400 transition-all duration-100"
                    style={{ width: `${matchState.replayState.progressPct}%` }}
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => engineRef.current?.toggleReplaySpeed()}
                className="min-h-[44px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-amber-300 font-pixel text-[9px] flex items-center gap-1 tabular-nums retro-btn-dark"
                title="Toggle Replay Speed"
              >
                <FastForward className="w-3.5 h-3.5" />
                <span>{matchState.replayState.speed < 0.85 ? '0.5X' : '1.0X'}</span>
              </button>
              <button
                onClick={() => {
                  audio.playClick();
                  engineRef.current?.stopInstantReplay(true);
                }}
                className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black font-athletic text-xs flex items-center gap-1.5 retro-btn-primary"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>SKIP</span>
              </button>
            </div>
          </div>
        )}

        {/* Play Call Overlay (During PRE_PLAY) */}
        {matchState.phase === 'PRE_PLAY' && !matchState.isDrawingCustomRoutes && !matchState.replayState?.active && (
          <div className="absolute bottom-3 sm:bottom-4 left-3 sm:left-5 right-3 sm:right-5 flex flex-wrap items-end justify-between gap-2 pointer-events-auto z-10">
            {isUserOffense ? (
              <>
                <div className="retro-card-gold hidden sm:block px-4 py-2.5 rounded-lg text-left">
                  <div className="text-[9px] text-amber-400 font-pixel">
                    {matchState.selectedPlay.type} · {matchState.selectedPlay.formation}{matchState.playFlipped ? ' · FLIPPED' : ''}
                  </div>
                  <div className="text-sm font-bold text-white font-athletic mt-0.5">
                    {matchState.selectedPlay.name}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto justify-end">
                  <button
                    onClick={() => { audio.playClick(); setShowPlaybook(!showPlaybook); }}
                    className="min-h-[44px] px-3.5 sm:px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] sm:text-xs font-bold text-slate-100 border border-slate-600 retro-btn-dark whitespace-nowrap shrink-0"
                  >
                    Playbook
                  </button>
                  <button
                    onClick={() => { audio.playClick(); engineRef.current?.flipSelectedPlay(); }}
                    className={`min-h-[44px] flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs font-bold border retro-btn-dark whitespace-nowrap shrink-0 ${
                      matchState.playFlipped
                        ? 'bg-sky-900/70 border-sky-400 text-sky-200'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100'
                    }`}
                    title="Mirror Play Direction & Routes"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>Flip</span>
                  </button>
                  <button
                    onClick={handleAudible}
                    className="min-h-[44px] px-3.5 sm:px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] sm:text-xs font-bold text-amber-300 border border-amber-500/40 retro-btn-dark whitespace-nowrap shrink-0"
                  >
                    Audible
                  </button>
                  {matchState.canShowReplay && (
                    <button
                      onClick={() => engineRef.current?.triggerManualReplay()}
                      className="min-h-[44px] flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-sky-500/45 text-[11px] sm:text-xs font-bold retro-btn-dark whitespace-nowrap shrink-0"
                      title="Watch Instant Replay of Previous Play"
                    >
                      <Film className="w-3.5 h-3.5 shrink-0" />
                      <span>Replay</span>
                    </button>
                  )}
                  {matchState.down === 4 && !matchState.extraPointMode && (
                    <>
                      <button
                        onClick={() => handleSpecialPlay('FG')}
                        className="min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] sm:text-xs font-bold text-white retro-btn-dark whitespace-nowrap shrink-0"
                      >
                        FG
                      </button>
                      <button
                        onClick={() => handleSpecialPlay('PUNT')}
                        className="min-h-[44px] px-3.5 py-2 rounded-lg bg-sky-700 hover:bg-sky-600 text-[11px] sm:text-xs font-bold text-white retro-btn-dark whitespace-nowrap shrink-0"
                      >
                        Punt
                      </button>
                    </>
                  )}
                  {challengeablePlay && (matchState.userChallengesLeft ?? 2) > 0 && userTimeoutsLeft > 0 && (
                    <button
                      onClick={() => engineRef.current?.throwChallengeFlag()}
                      className="min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white border border-rose-400/75 text-[11px] sm:text-xs font-bold retro-btn-dark whitespace-nowrap shrink-0"
                      title={challengeablePlay.rulingOnField}
                    >
                      <Flag className="w-3.5 h-3.5 text-white shrink-0" />
                      <span>Challenge ({matchState.userChallengesLeft ?? 2})</span>
                    </button>
                  )}
                  <button
                    onClick={handleSnap}
                    className="min-h-[44px] px-5 sm:px-7 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm tracking-wider font-athletic retro-btn-primary whitespace-nowrap shrink-0"
                  >
                    SNAP BALL
                  </button>
                </div>
              </>
            ) : (
              <div className="retro-card w-full flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-lg border-sky-500/60">
                <div className="min-w-0 flex-1">
                  <div className="text-[9px] text-sky-400 font-pixel">ON DEFENSE</div>
                  <div className="text-[11px] sm:text-xs text-slate-200 mt-0.5 truncate">
                    Drag Field to Steer · Tap Defender to Switch · Swipe to Shed/Dive · Tap to Leap
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {matchState.canShowReplay && (
                    <button
                      onClick={() => engineRef.current?.triggerManualReplay()}
                      className="min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-sky-500/45 text-[11px] sm:text-xs font-bold retro-btn-dark whitespace-nowrap shrink-0"
                      title="Watch Instant Replay of Previous Play"
                    >
                      <Film className="w-3.5 h-3.5 shrink-0" />
                      <span>Replay</span>
                    </button>
                  )}
                  {challengeablePlay && (matchState.userChallengesLeft ?? 2) > 0 && userTimeoutsLeft > 0 && (
                    <button
                      onClick={() => engineRef.current?.throwChallengeFlag()}
                      className="min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white border border-rose-400/75 text-[11px] sm:text-xs font-bold retro-btn-dark whitespace-nowrap shrink-0"
                      title={challengeablePlay.rulingOnField}
                    >
                      <Flag className="w-3.5 h-3.5 text-white shrink-0" />
                      <span>Challenge ({matchState.userChallengesLeft ?? 2})</span>
                    </button>
                  )}
                  <button
                    onClick={handleSnap}
                    className="min-h-[44px] px-5 sm:px-6 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs sm:text-sm tracking-wider font-athletic retro-btn-dark shrink-0"
                  >
                    READY (SNAP)
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Playbook Modal Drawer (68+ Plays with Category Tabs) */}
        {showPlaybook && (
          <div className="absolute inset-0 bg-slate-950/96 flex flex-col p-4 sm:p-6 z-20 overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-slate-800 max-w-5xl w-full mx-auto">
              <div>
                <h3 className="text-sm sm:text-base font-black text-amber-400 font-pixel tracking-wide">
                  OFFENSIVE PLAYBOOK ({filteredPlays.length} PLAYS)
                </h3>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {(['ALL', 'PASS', 'RUN', 'PA', 'QUICK'] as const).map(tab => (
                    <button
                      key={tab}
                      onClick={() => { audio.playClick(); setPlaybookFilter(tab); }}
                      className={`min-h-[40px] px-3.5 py-1 rounded-md text-[10px] font-pixel transition ${
                        playbookFilter === tab
                          ? 'bg-amber-400 text-slate-950 font-bold'
                          : 'bg-slate-900 text-slate-300 border border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>
              <button
                onClick={() => setShowPlaybook(false)}
                className="retro-btn-dark min-h-[44px] px-4 py-2 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-semibold"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-4 max-w-5xl w-full mx-auto pb-4">
              {filteredPlays.map(play => (
                <button
                  key={play.id}
                  onClick={() => handleSelectPlay(play)}
                  className={`p-3 rounded-lg text-left transition ${
                    matchState.selectedPlay.id === play.id
                      ? 'retro-card-gold'
                      : 'retro-card hover:border-slate-500'
                  }`}
                >
                  <PlayRouteDiagram play={play} />
                  <div className="text-[9px] sm:text-[10px] text-amber-400 font-pixel">
                    {play.type} · {play.formation}
                  </div>
                  <div className="font-bold text-white text-xs sm:text-sm mt-0.5 font-athletic">{play.name}</div>
                  <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 line-clamp-2">{play.description}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Extra Point Choice Overlay */}
        {matchState.phase === 'EXTRA_POINT_CHOICE' && (
          <div className="absolute inset-0 bg-slate-950/88 flex flex-col items-center justify-center p-4 sm:p-6 z-30 text-center">
            <div className="retro-panel bg-slate-900 border-2 border-emerald-500/60 rounded-2xl p-6 max-w-md w-full">
              <div className="text-[10px] sm:text-xs font-pixel text-emerald-400 mb-2">TOUCHDOWN CONVERSION</div>
              <h2 className="text-xl sm:text-3xl font-black font-athletic text-white mb-5">CHOOSE EXTRA POINT PLAY</h2>
              <div className="flex flex-wrap gap-3 sm:gap-4 justify-center">
                <button
                  onClick={() => engineRef.current?.chooseExtraPoint('PAT')}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black font-athletic text-sm sm:text-base retro-btn-primary"
                >
                  KICK PAT (1 PT)
                </button>
                <button
                  onClick={() => engineRef.current?.chooseExtraPoint('TWO_PT')}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black font-athletic text-sm sm:text-base retro-btn-dark"
                >
                  GO FOR 2 (2 PTS)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Referee Penalty Decision Overlay */}
        {matchState.phase === 'PENALTY_CHOICE' && pendingPenalty && (
          <div className="absolute inset-0 bg-slate-950/85 flex flex-col items-center justify-center p-4 sm:p-6 z-30 text-center">
            <div className="retro-panel bg-slate-900 border-2 border-amber-400/80 rounded-2xl p-5 sm:p-6 max-w-md w-full">
              <div className="inline-flex items-center gap-1.5 text-[10px] sm:text-xs font-pixel text-amber-400 mb-2">
                <Flag className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  FLAG ON {pendingPenalty.offendingTeamAbbr} ({penaltyOffendedIsUser ? 'OPPONENT' : 'YOUR TEAM'})
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black font-athletic text-white uppercase tracking-wide">
                {pendingPenalty.name}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1.5 mb-5">
                {pendingPenalty.description}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  onClick={() => engineRef.current?.resolvePenaltyDecision(true)}
                  className="min-h-[48px] px-4 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black font-athletic text-xs sm:text-sm retro-btn-primary flex flex-col items-center justify-center"
                >
                  <span>ACCEPT PENALTY</span>
                  {pendingPenalty.acceptSummary && (
                    <span className="text-[10px] font-bold text-slate-800 mt-0.5 tabular-nums">
                      {pendingPenalty.acceptSummary}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => engineRef.current?.resolvePenaltyDecision(false)}
                  className="min-h-[48px] px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 font-black font-athletic text-xs sm:text-sm retro-btn-dark flex flex-col items-center justify-center"
                >
                  <span>DECLINE PENALTY</span>
                  {pendingPenalty.declineSummary && (
                    <span className="text-[10px] font-bold text-slate-300 mt-0.5 tabular-nums">
                      {pendingPenalty.declineSummary}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Booth Review / Coach's Challenge Banner (Docked at bottom so Slow-Mo Replay stays visible on field) */}
        {matchState.phase === 'CHALLENGE_REVIEW' && challengeReview && (
          <div className="absolute bottom-3 sm:bottom-5 inset-x-3 sm:inset-x-6 flex justify-center pointer-events-none z-30 text-center">
            <div
              className={`retro-panel bg-slate-950/94 border-2 rounded-2xl px-4 py-3.5 sm:px-6 sm:py-4 max-w-lg w-full shadow-2xl ${
                challengeReview.stage === 'REVIEWING'
                  ? 'border-rose-500/85'
                  : challengeReview.overturned
                    ? 'border-emerald-400/85'
                    : 'border-rose-400/85'
              }`}
            >
              <div className="inline-flex items-center gap-1.5 text-[10px] sm:text-xs font-pixel text-rose-400 mb-1.5">
                <Scale className="w-4 h-4 shrink-0" />
                <span>BOOTH REVIEW · SLOW-MO REPLAY</span>
              </div>
              <div className="text-xs sm:text-sm text-slate-200 font-semibold mb-2.5">
                {challengeReview.disputedText}
              </div>
              {challengeReview.stage === 'REVIEWING' ? (
                <div className="py-2 px-3 rounded-xl bg-slate-900/90 border border-slate-700 text-amber-300 font-pixel text-[9px] sm:text-[10px] tracking-wider">
                  EXAMINING SLOW-MOTION REPLAY ANGLES...
                </div>
              ) : (
                <div
                  className={`py-2.5 px-4 rounded-xl border ${
                    challengeReview.overturned
                      ? 'bg-emerald-950/85 border-emerald-500/60 text-emerald-300'
                      : 'bg-rose-950/85 border-rose-500/60 text-rose-300'
                  }`}
                >
                  <div className="font-pixel text-[11px] sm:text-xs mb-1">
                    {challengeReview.overturned ? 'RULING OVERTURNED!' : 'CALL ON THE FIELD STANDS'}
                  </div>
                  <div className="text-xs font-athletic font-bold text-slate-100">
                    {challengeReview.summary}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Halftime Modal */}
        {matchState.phase === 'HALFTIME' && (
          <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-4 sm:p-6 z-30 text-center">
            <div className="retro-panel bg-slate-900 border-2 border-amber-400/60 rounded-2xl p-6 max-w-md w-full">
              <div className="text-xs font-pixel text-amber-400 mb-2">HALFTIME INTERMISSION</div>
              <h2 className="text-2xl sm:text-3xl font-black font-athletic text-white mb-4 tabular-nums">
                {matchState.awayTeam.abbreviation} {matchState.awayScore} — {matchState.homeTeam.abbreviation} {matchState.homeScore}
              </h2>
              {matchState.teamStats && (
                <div className="retro-card rounded-xl p-3 mb-5 grid grid-cols-3 gap-2 text-xs tabular-nums">
                  <div className="text-left font-bold text-slate-400">
                    <div className="text-[10px] text-slate-500 mb-1">TEAM</div>
                    <div className="text-white">{matchState.isUserHome ? matchState.homeTeam.abbreviation : matchState.awayTeam.abbreviation} (YOU)</div>
                    <div className="text-slate-300 mt-1">{matchState.isUserHome ? matchState.awayTeam.abbreviation : matchState.homeTeam.abbreviation} (CPU)</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500 mb-1">YARDS · 1ST DN</div>
                    <div className="font-mono font-bold text-amber-300">
                      {matchState.teamStats.userYards} · {matchState.teamStats.userFirstDowns}
                    </div>
                    <div className="font-mono font-bold text-slate-300 mt-1">
                      {matchState.teamStats.cpuYards} · {matchState.teamStats.cpuFirstDowns}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-slate-500 mb-1">TURNOVERS</div>
                    <div className="font-mono font-bold text-rose-300">{matchState.teamStats.userTurnovers}</div>
                    <div className="font-mono font-bold text-emerald-300 mt-1">{matchState.teamStats.cpuTurnovers}</div>
                  </div>
                </div>
              )}
              {challenges.length > 0 && (
                <div className="retro-card rounded-xl p-3 mb-5 text-left space-y-1.5">
                  <div className="text-[9px] font-pixel text-amber-400">MATCH BONUS GOALS</div>
                  {challenges.map(ch => (
                    <div key={ch.id} className="flex items-center justify-between text-xs tabular-nums">
                      <span className={ch.completed ? 'text-emerald-300 font-bold' : 'text-slate-200'}>
                        {ch.completed ? '✓ ' : ''}{ch.title}
                      </span>
                      <span className="font-mono text-amber-300 font-bold">
                        {Math.min(ch.progress, ch.target)}/{ch.target} · +{ch.rewardCrazers}⚡
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <button
                onClick={() => engineRef.current?.resumeFromHalftime()}
                className="min-h-[48px] px-8 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black font-athletic text-sm retro-btn-primary"
              >
                START 2ND HALF
              </button>
            </div>
          </div>
        )}

        {/* Pause Modal — Includes Standard Timeouts, Play A Timeout (Custom Route), Challenges & Home Menu Exit */}
        {isPaused && (
          <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-sm flex flex-col items-center justify-center z-30 p-4 overflow-y-auto">
            <div className="retro-panel bg-slate-900 border-2 border-slate-700 rounded-2xl p-5 flex flex-col items-center gap-3 max-w-sm w-full">
              <h2 className="text-xl sm:text-2xl font-bold font-pixel text-amber-400">GAME PAUSED</h2>
              <div className="text-xs text-slate-300 font-mono flex items-center gap-4 tabular-nums">
                <span>Timeouts: <strong className="text-amber-300">{userTimeoutsLeft}/3</strong></span>
                <span>Play Timeouts: <strong className="text-emerald-300">{userPlayTimeoutsLeft}/1</strong></span>
              </div>
              {challenges.length > 0 && (
                <div className="retro-card rounded-xl px-3.5 py-2.5 text-left w-full space-y-1.5">
                  <div className="text-amber-400 font-pixel text-[9px]">MATCH BONUS GOALS</div>
                  {challenges.map(ch => (
                    <div key={ch.id} className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className={ch.completed ? 'text-emerald-300 font-bold' : 'text-slate-200'}>
                        {ch.completed ? '✓ ' : ''}{ch.title}
                      </span>
                      <span className="font-mono text-amber-300">
                        {Math.min(ch.progress, ch.target)}/{ch.target} · +{ch.rewardCrazers}⚡
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div className="retro-card text-[11px] text-slate-300 rounded-xl px-4 py-2.5 text-left w-full leading-relaxed space-y-1">
                <div className="text-amber-400 font-pixel text-[9px] mb-1">FIELD &amp; BUTTON CONTROLS</div>
                <div><strong className="text-white">Pass:</strong> Pull back &amp; release, tap WR, or press <span className="text-amber-300 font-bold">[1] [2] [3]</span></div>
                <div><strong className="text-white">Run / Defend:</strong> Drag field or use <span className="text-amber-300 font-bold">WASD / Arrows</span> + Shift</div>
                <div><strong className="text-white">Hurdle / Pick Leap:</strong> Tap <span className="text-amber-300 font-bold">HURDLE / PICK</span> or <span className="text-amber-300 font-bold">Space</span></div>
                <div><strong className="text-white">QB Slide / Dive / Hit:</strong> <span className="text-sky-300 font-bold">SLIDE / DIVE / HIT-STICK</span> or <span className="text-amber-300 font-bold">F</span></div>
                <div><strong className="text-white">Juke / Block Shed:</strong> Swipe Up/Down or <span className="text-amber-300 font-bold">Q / E</span> · <strong className="text-white">Switch Def:</strong> <span className="text-amber-300 font-bold">Tab</span></div>
              </div>
              <div className="flex flex-col gap-2.5 w-full">
                <button
                  onClick={togglePause}
                  className="min-h-[44px] py-2.5 rounded-lg bg-amber-400 text-slate-950 font-black text-sm tracking-wide font-athletic hover:bg-amber-300 retro-btn-primary"
                >
                  Resume Match
                </button>

                {matchState.phase !== 'HALFTIME' && matchState.phase !== 'GAME_OVER' && (
                  <>
                    <button
                      disabled={userTimeoutsLeft <= 0}
                      onClick={() => {
                        const ok = engineRef.current?.callStandardTimeout();
                        if (ok) setIsPaused(false);
                      }}
                      className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-lg bg-slate-900 border border-amber-500/50 text-amber-300 font-bold text-xs hover:bg-slate-800 disabled:opacity-40"
                    >
                      <Timer className="w-4 h-4" />
                      <span>Call Timeout ({userTimeoutsLeft} Left)</span>
                    </button>

                    {isUserOffense && (
                      <button
                        disabled={userPlayTimeoutsLeft <= 0}
                        onClick={() => {
                          const ok = engineRef.current?.enterPlayTimeoutDrawMode();
                          if (ok) setIsPaused(false);
                        }}
                        className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-lg bg-emerald-600/25 border border-emerald-400/60 text-emerald-300 font-bold text-xs hover:bg-emerald-600/40 disabled:opacity-40"
                      >
                        <Pencil className="w-4 h-4" />
                        <span>Play A Timeout — Draw Route ({userPlayTimeoutsLeft} Left)</span>
                      </button>
                    )}
                  </>
                )}

                <button
                  onClick={toggleAudioMute}
                  className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 font-semibold text-xs hover:bg-slate-800"
                >
                  {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
                  <span>{isMuted ? 'Sound: Muted' : 'Sound: ON'}</span>
                </button>

                <button
                  onClick={() => {
                    audio.playClick();
                    onExit();
                  }}
                  className="min-h-[44px] py-2.5 rounded-lg bg-slate-800 text-slate-200 font-semibold text-xs hover:bg-slate-700 retro-btn-dark mt-1"
                >
                  Return to Home Menu
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Game Over Screen */}
        {matchState.phase === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-4 sm:p-6 z-40 text-center overflow-y-auto">
            <div className="retro-panel bg-slate-900 border-2 border-amber-400/70 rounded-2xl p-5 sm:p-6 max-w-md w-full flex flex-col items-center">
              <Trophy className="w-8 h-8 sm:w-10 sm:h-10 text-amber-400 mb-2" />
              <div className="text-[10px] sm:text-xs font-pixel text-amber-400 tracking-widest mb-1">FINAL SCORE</div>
              <h1 className="text-2xl sm:text-3xl font-black font-athletic text-white mb-3 tabular-nums">
                {matchState.awayTeam.city} {matchState.awayScore} — {matchState.homeTeam.city} {matchState.homeScore}
              </h1>

              <div className="retro-card p-3 rounded-xl mb-3 w-full">
                <div className="text-xs text-slate-400 mb-0.5">Winner</div>
                <div className="text-lg sm:text-xl font-bold text-amber-400 font-athletic">
                  {matchState.homeScore >= matchState.awayScore
                    ? `${matchState.homeTeam.city} ${matchState.homeTeam.name}`
                    : `${matchState.awayTeam.city} ${matchState.awayTeam.name}`}
                </div>
              </div>

              {matchLeaders.length > 0 && (
                <div className="retro-card p-3 rounded-xl mb-3 w-full text-left space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[9px] font-pixel text-amber-400">
                    <Award className="w-3.5 h-3.5" />
                    <span>MATCH MVP &amp; TOP PERFORMERS</span>
                  </div>
                  {matchLeaders.map((leader, idx) => (
                    <div key={leader.playerId} className="flex items-center justify-between text-xs tabular-nums">
                      <span className={idx === 0 ? 'text-amber-300 font-black' : 'text-slate-200 font-semibold'}>
                        {idx === 0 ? 'MVP · ' : ''}#{leader.jerseyNumber} {leader.name} ({leader.position})
                      </span>
                      <span className="font-mono text-[11px] text-slate-300">{leader.statLine}</span>
                    </div>
                  ))}
                </div>
              )}

              {challenges.length > 0 && (
                <div className="retro-card p-3 rounded-xl mb-3 w-full text-left space-y-1">
                  <div className="flex items-center justify-between text-[9px] font-pixel text-emerald-400">
                    <span>MATCH BONUS GOALS</span>
                    <span>+{completedChallengeCrazers}⚡ BONUS</span>
                  </div>
                  {challenges.map(ch => (
                    <div key={ch.id} className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className={ch.completed ? 'text-emerald-300 font-bold' : 'text-slate-400'}>
                        {ch.completed ? '✓ ' : '· '}{ch.title}
                      </span>
                      <span className="font-mono text-amber-300">
                        {Math.min(ch.progress, ch.target)}/{ch.target}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {matchState.teamStats && (
                <div className="retro-card p-3 rounded-xl mb-4 w-full grid grid-cols-3 gap-2 text-xs tabular-nums">
                  <div className="text-left font-bold">
                    <div className="text-[10px] text-slate-500 mb-1">TEAM</div>
                    <div className="text-white">{matchState.isUserHome ? matchState.homeTeam.abbreviation : matchState.awayTeam.abbreviation} (YOU)</div>
                    <div className="text-slate-300 mt-1">{matchState.isUserHome ? matchState.awayTeam.abbreviation : matchState.homeTeam.abbreviation} (CPU)</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500 mb-1">YARDS · 1ST DN</div>
                    <div className="font-mono font-bold text-amber-300">
                      {matchState.teamStats.userYards} · {matchState.teamStats.userFirstDowns}
                    </div>
                    <div className="font-mono font-bold text-slate-300 mt-1">
                      {matchState.teamStats.cpuYards} · {matchState.teamStats.cpuFirstDowns}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-slate-500 mb-1">TURNOVERS</div>
                    <div className="font-mono font-bold text-rose-300">{matchState.teamStats.userTurnovers}</div>
                    <div className="font-mono font-bold text-emerald-300 mt-1">{matchState.teamStats.cpuTurnovers}</div>
                  </div>
                </div>
              )}

              <button
                onClick={() => {
                  onMatchComplete(
                    matchState.homeScore,
                    matchState.awayScore,
                    engineRef.current?.state.homeTeam,
                    engineRef.current?.state.awayTeam,
                    completedChallengeCrazers
                  );
                }}
                className="min-h-[48px] px-8 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm tracking-wider font-athletic retro-btn-primary"
              >
                ADVANCE TO POST-GAME
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
