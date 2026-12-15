import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DEFENSIVE_SCHEMES, FootballGameEngine, MatchState, PLAYBOOK } from '../game/engine';
import { Team, OffensivePlay, DefensiveScheme, GameDifficulty, WeatherType, BallStyle, GameplanType, ControlLayoutConfig, ControlClusterOffset, OffenseButtonId, DefenseButtonId, SavedMatchSnapshot, PlayRouteType, CustomDefenseSchemeConfig } from '../types';
import { audio } from '../utils/audio';
import {
  DEFAULT_CONTROL_LAYOUT,
  DEFAULT_OFFENSE_BUTTONS,
  DEFAULT_DEFENSE_BUTTONS,
  ERGONOMIC_OFFENSE_BUTTONS,
  ERGONOMIC_DEFENSE_BUTTONS,
  OVERLAY_OFFENSE_BUTTONS,
  OVERLAY_DEFENSE_BUTTONS,
  getSettings,
  saveSettings,
  getPlaybookPrefs,
  recordRecentOffensePlay,
  toggleFavoriteOffensePlay,
  recordRecentDefenseScheme,
  toggleFavoriteDefenseScheme,
  deconflictButtonMap,
  getCustomOffensePlays,
  saveCustomOffensePlay,
  deleteCustomOffensePlay,
  type CustomOffensePlayPreset
} from '../utils/storage';
import confetti from 'canvas-confetti';
import { AnimatePresence, motion } from 'motion/react';
import { FirstCareerGuideOverlay } from './FirstCareerGuideOverlay';
import { TeamLogo } from './TeamLogo';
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
  SkipForward,
  Sliders,
  Shield,
  Star,
  Clock,
  Coins,
  Undo2,
  Cpu,
  Crosshair,
  Mic,
  MicOff,
  WifiOff,
  MessageSquare,
  LogOut,
  RotateCcw,
  Bookmark,
  Trash2,
  BookOpen,
  RefreshCw,
  Zap,
  Users,
  ArrowRight
} from 'lucide-react';
import { mpClient } from '../utils/multiplayerClient';
import { MP_QUICK_CHAT_LABELS, MpChatMessage, MpQuickChatCode, MpServerMessage } from '../multiplayer/types';
import { voiceChat, VoiceChatState } from '../utils/voiceChat';

interface VirtualThumbstickProps {
  size?: number;
  floating?: boolean;
  onMove: (dx: number, dy: number) => void;
  onSprint: (active: boolean) => void;
  onActiveChange?: (active: boolean) => void;
}

const VirtualThumbstick: React.FC<VirtualThumbstickProps> = ({
  size = 78,
  floating = true,
  onMove,
  onSprint,
  onActiveChange
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const anchorRef = useRef<{ x: number; y: number } | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const maxR = Math.max(20, size * 0.34);

  useEffect(() => {
    return () => {
      onMove(0, 0);
      onSprint(false);
      onActiveChange?.(false);
    };
  }, []);

  const applyPointer = (clientX: number, clientY: number, isStart = false) => {
    const el = padRef.current;
    if (!el) return;
    if (isStart || !anchorRef.current) {
      if (floating) {
        anchorRef.current = { x: clientX, y: clientY };
      } else {
        const rect = el.getBoundingClientRect();
        anchorRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      }
    }
    const cx = anchorRef.current.x;
    const cy = anchorRef.current.y;
    const rawX = clientX - cx;
    const rawY = clientY - cy;
    const dist = Math.hypot(rawX, rawY);

    const clampedDist = Math.min(dist, maxR);
    const angle = Math.atan2(rawY, rawX);
    const kx = dist > 2 ? Math.cos(angle) * clampedDist : 0;
    const ky = dist > 2 ? Math.sin(angle) * clampedDist : 0;
    setKnob({ x: kx, y: ky });
    const norm = clampedDist / maxR;
    onMove(kx / maxR, ky / maxR);
    onSprint(norm > 0.7);
  };

  const resetStick = () => {
    anchorRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
    onSprint(false);
    onActiveChange?.(false);
  };

  return (
    <div
      ref={padRef}
      style={{
        width: size,
        height: size
      }}
      onPointerDown={(e) => {
        e.stopPropagation();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore unsupported capture
        }
        onActiveChange?.(true);
        applyPointer(e.clientX, e.clientY, true);
      }}
      onPointerMove={(e) => {
        if (e.buttons === 0 && e.pointerType === 'mouse') return;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.stopPropagation();
          applyPointer(e.clientX, e.clientY, false);
        }
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        resetStick();
      }}
      onPointerCancel={(e) => {
        e.stopPropagation();
        resetStick();
      }}
      onLostPointerCapture={() => {
        resetStick();
      }}
      className="relative rounded-full bg-slate-900/90 border-2 border-slate-500/80 shadow-lg flex items-center justify-center touch-none select-none shrink-0"
      title="Drag thumbstick to run or pursue"
    >
      <div className="w-2/3 h-2/3 rounded-full border border-slate-700/80 pointer-events-none" />
      <div
        style={{
          transform: `translate(${knob.x}px, ${knob.y}px)`
        }}
        className="absolute w-7 h-7 rounded-full bg-amber-400 border-2 border-white shadow-lg pointer-events-none"
      />
    </div>
  );
};

interface GameCanvasProps {
  slotId?: number | null;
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
  isPlayoff?: boolean;
  isSuperBowl?: boolean;
  odds?: {
    cpuDefenseOdds?: number;
    cpuOffenseOdds?: number;
  };
  showOnScreenControls?: boolean;
  showPassGuide?: boolean;
  alternateFieldSides?: boolean;
  gameSpeed?: number;
  controlLayout?: ControlLayoutConfig;
  initialSnapshot?: SavedMatchSnapshot;
  multiplayer?: MatchState['multiplayer'];
  isFirstCareerGameGuide?: boolean;
  onCompleteFirstGameGuide?: () => void;
  onSaveSnapshot?: (snapshot: SavedMatchSnapshot) => void;
  onOpenGeneralSettings?: () => void;
  onOpenControlsCustomizer?: () => void;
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
            const yStart = idx === 0 ? 8 : idx === 1 ? 48 : idx === 2 ? 20 : 36;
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
            if (r.route === 'TEXAS') path = `M32 ${yStart} L46 ${yStart} L52 ${yStart < 28 ? 5 : 51} L84 ${yStart < 28 ? 22 : 34} L112 28`;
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

const DefPlayDiagram: React.FC<{ scheme: DefensiveScheme }> = ({ scheme }) => {
  const isBlitz = ['NICKEL_BLITZ', 'DOUBLE_A_GAP', 'CORNER_CAT_BLITZ', 'FIRE_ZONE_BLITZ', 'ZERO_BLITZ'].includes(scheme);
  const isGoalLine = scheme === 'GOAL_LINE';
  const isSingleHigh = ['COVER_1_PRESS', 'COVER_1_ROBBER', 'COVER_3_SKY', 'COVER_3_MATCH', 'NICKEL_COVER_3', 'FIRE_ZONE_BLITZ'].includes(scheme);
  const isTwoHigh = ['COVER_2_ZONE', 'COVER_2_MAN', 'TAMPA_2', 'QUARTERS_4', 'COVER_6_HALF', 'DIME_PASS_SHELL', 'PREVENT_DEEP'].includes(scheme);
  const isMan = ['COVER_1_PRESS', 'COVER_1_ROBBER', 'COVER_2_MAN', 'NICKEL_BLITZ', 'ZERO_BLITZ'].includes(scheme);
  const isDeepZone = ['COVER_3_SKY', 'COVER_3_MATCH', 'QUARTERS_4', 'COVER_6_HALF', 'NICKEL_COVER_3', 'DIME_PASS_SHELL', 'PREVENT_DEEP', 'FIRE_ZONE_BLITZ'].includes(scheme);
  const cornerX = isGoalLine || isMan ? 37 : scheme === 'PREVENT_DEEP' ? 62 : scheme === 'DIME_PASS_SHELL' ? 56 : 48;

  return (
    <svg viewBox="0 0 120 68" className="w-full h-16 bg-emerald-950/95 rounded border border-emerald-700/60 mb-1.5">
      <line x1="28" y1="6" x2="28" y2="62" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="3 2" />
      <line x1="60" y1="6" x2="60" y2="62" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
      <line x1="92" y1="6" x2="92" y2="62" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
      {/* Offensive LOS Reference Dots */}
      {[20, 27, 34, 41, 48].map((y, i) => (
        <circle key={i} cx="21" cy={y} r="2.1" fill="#94a3b8" opacity="0.55" />
      ))}

      {/* Defensive Front 4 (DL) */}
      {[20, 29, 39, 48].map((y, i) => (
        <g key={i}>
          <rect x="31" y={y - 2.3} width="4.6" height="4.6" rx="1" fill="#38bdf8" />
          <line x1="31" y1={y} x2="23" y2={y} stroke="#fb7185" strokeWidth="1.4" />
        </g>
      ))}

      {/* Outside Boundary Corners (CB1 & CB2) */}
      <circle cx={cornerX} cy="10" r="2.6" fill={scheme === 'CORNER_CAT_BLITZ' ? '#f43f5e' : '#7dd3fc'} />
      <circle cx={cornerX} cy="58" r="2.6" fill="#7dd3fc" />
      {scheme === 'CORNER_CAT_BLITZ' && (
        <line x1={cornerX} y1="10" x2="22" y2="18" stroke="#f43f5e" strokeWidth="2" />
      )}
      {(scheme === 'COVER_2_ZONE' || scheme === 'TAMPA_2' || scheme === 'COVER_6_HALF') && (
        <>
          <ellipse cx="48" cy="12" rx="11" ry="8" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" strokeWidth="1" strokeDasharray="2 2" />
          <ellipse cx="48" cy="56" rx="11" ry="8" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" strokeWidth="1" strokeDasharray="2 2" />
        </>
      )}
      {isDeepZone && (
        <>
          <ellipse cx={scheme === 'PREVENT_DEEP' ? 98 : 90} cy="13" rx="15" ry="9" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" strokeWidth="1" strokeDasharray="2 2" />
          <ellipse cx={scheme === 'PREVENT_DEEP' ? 98 : 90} cy="55" rx="15" ry="9" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" strokeWidth="1" strokeDasharray="2 2" />
        </>
      )}

      {/* Second Level (3 LBs or 2 LBs + Nickel CB or 4 LBs on Goal Line) */}
      {isGoalLine ? (
        <>
          <circle cx="39" cy="18" r="2.7" fill="#fb923c" />
          <circle cx="41" cy="28" r="2.7" fill="#facc15" />
          <circle cx="41" cy="40" r="2.7" fill="#facc15" />
          <circle cx="39" cy="50" r="2.7" fill="#fb923c" />
        </>
      ) : scheme === 'DIME_PASS_SHELL' ? (
        <>
          <circle cx="46" cy="20" r="2.6" fill="#a78bfa" />
          <circle cx="50" cy="34" r="2.8" fill="#facc15" />
          <circle cx="46" cy="48" r="2.6" fill="#a78bfa" />
          <line x1="50" y1="34" x2="82" y2="34" stroke="#facc15" strokeWidth="1.5" strokeDasharray="2 2" />
        </>
      ) : scheme.startsWith('NICKEL') || scheme === 'CORNER_CAT_BLITZ' ? (
        <>
          <circle cx="44" cy="20" r="2.7" fill="#38bdf8" />
          <circle cx="50" cy="30" r="2.8" fill="#facc15" />
          <circle cx="50" cy="42" r="2.8" fill="#facc15" />
          {scheme === 'NICKEL_BLITZ' && (
            <line x1="44" y1="20" x2="22" y2="28" stroke="#f43f5e" strokeWidth="2" />
          )}
        </>
      ) : (
        <>
          <circle cx={isBlitz ? 44 : 50} cy="23" r="2.8" fill="#facc15" />
          <circle cx={isBlitz ? 44 : 50} cy="34" r="2.8" fill="#facc15" />
          <circle cx={isBlitz ? 44 : 50} cy="45" r="2.8" fill="#facc15" />
          {scheme === 'DOUBLE_A_GAP' ? (
            <>
              <line x1="44" y1="30" x2="22" y2="30" stroke="#f43f5e" strokeWidth="2" />
              <line x1="44" y1="38" x2="22" y2="38" stroke="#f43f5e" strokeWidth="2" />
            </>
          ) : scheme === 'FIRE_ZONE_BLITZ' ? (
            <line x1="44" y1="23" x2="22" y2="27" stroke="#f43f5e" strokeWidth="2" />
          ) : scheme === 'TAMPA_2' ? (
            <line x1="50" y1="34" x2="82" y2="34" stroke="#facc15" strokeWidth="1.6" strokeDasharray="2 2" />
          ) : (
            <ellipse cx="54" cy="34" rx="9" ry="10" fill="rgba(250,204,21,0.14)" stroke="#facc15" strokeWidth="1" />
          )}
        </>
      )}

      {/* Deep Safety Shells (2 Safeties = FS + SS, or 1 S on Goal Line) */}
      {isSingleHigh ? (
        <>
          <ellipse cx={scheme === 'COVER_1_ROBBER' ? 66 : 88} cy="34" rx="14" ry="15" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" strokeWidth="1" strokeDasharray="2 2" />
          <circle cx={scheme === 'COVER_1_ROBBER' ? 66 : 88} cy="34" r="2.8" fill="#38bdf8" />
          <circle cx={scheme === 'COVER_1_ROBBER' ? 56 : 64} cy="22" r="2.8" fill="#0284c7" />
        </>
      ) : isTwoHigh ? (
        <>
          <ellipse cx={scheme === 'PREVENT_DEEP' ? 98 : 88} cy="21" rx="14" ry="10" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" strokeWidth="1" strokeDasharray="2 2" />
          <ellipse cx={scheme === 'PREVENT_DEEP' ? 98 : 88} cy="47" rx="14" ry="10" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" strokeWidth="1" strokeDasharray="2 2" />
          <circle cx={scheme === 'PREVENT_DEEP' ? 98 : 88} cy="21" r="2.8" fill="#38bdf8" />
          <circle cx={scheme === 'PREVENT_DEEP' ? 98 : 88} cy="47" r="2.8" fill="#38bdf8" />
        </>
      ) : scheme === 'ZERO_BLITZ' ? (
        <>
          <circle cx="58" cy="22" r="2.8" fill="#fb7185" />
          <circle cx="58" cy="46" r="2.8" fill="#fb7185" />
          <line x1="58" y1="22" x2="22" y2="28" stroke="#f43f5e" strokeWidth="2" />
          <line x1="58" y1="46" x2="22" y2="40" stroke="#f43f5e" strokeWidth="2" />
        </>
      ) : isGoalLine ? (
        <circle cx="68" cy="34" r="2.8" fill="#38bdf8" />
      ) : (
        <>
          <circle cx="86" cy="22" r="2.8" fill="#38bdf8" />
          <circle cx="86" cy="46" r="2.8" fill="#38bdf8" />
        </>
      )}
    </svg>
  );
};

const GameCanvasComponent: React.FC<GameCanvasProps> = ({
  slotId = null,
  homeTeam,
  awayTeam,
  userTeamId,
  isUserHome,
  difficulty = 'Pro',
  quarterLengthMin = 3,
  weather = 'CLEAR',
  ballStyle = 'CLASSIC',
  gameplan = 'BALANCED',
  isRivalryGame = false,
  rivalryTrophy,
  isPlayoff = false,
  isSuperBowl = false,
  odds,
  showOnScreenControls = false,
  showPassGuide = true,
  alternateFieldSides = true,
  gameSpeed = 1.0,
  controlLayout,
  initialSnapshot,
  multiplayer,
  isFirstCareerGameGuide = false,
  onCompleteFirstGameGuide,
  onSaveSnapshot,
  onOpenGeneralSettings,
  onOpenControlsCustomizer,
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
    homePlayTimeouts: 2,
    awayPlayTimeouts: 2,
    homeOffPlayDesignsLeft: 2,
    awayOffPlayDesignsLeft: 2,
    homeDefPlayDesignsLeft: 2,
    awayDefPlayDesignsLeft: 2,
    isClockStopped: true,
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
    gameSpeed,
    showPassGuide,
    alternateFieldSides,
    userChallengesLeft: 2,
    cpuChallengesLeft: 2,
    playFlipped: false,
    isRivalry: isRivalryGame,
    rivalryTitle: rivalryTrophy,
    isPlayoff,
    isSuperBowl,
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
    lastPlayResultText: multiplayer?.enabled
      ? `ONLINE ROOM ${multiplayer.roomCode} — LOCK IN PLAYS!`
      : isRivalryGame && rivalryTrophy
        ? `RIVALRY · ${rivalryTrophy.toUpperCase()}`
        : '1ST & 10 AT OWN 25',
    driveYards: 0,
    currentDrivePlays: 0,
    extraPointMode: null,
    multiplayer
  }));

  const [isPaused, setIsPaused] = useState(false);
  const [showPlaybook, setShowPlaybook] = useState(false);
  const [showDefPlaybook, setShowDefPlaybook] = useState(false);
  const [showSubModal, setShowSubModal] = useState(false);
  const [openedSubFromPrePlay, setOpenedSubFromPrePlay] = useState(false);
  const [subOutPlayerId, setSubOutPlayerId] = useState<string | null>(null);
  const [dismissedSkipId, setDismissedSkipId] = useState<number | null>(null);
  const [playbookFilter, setPlaybookFilter] = useState<'ALL' | 'FAV' | 'RECENT' | 'SAVED' | 'PASS' | 'RUN' | 'PA' | 'QUICK'>('ALL');
  const [defFilter, setDefFilter] = useState<'ALL' | 'FAV' | 'RECENT' | 'MAN' | 'ZONE' | 'BLITZ' | 'GOAL_LINE'>('ALL');
  const [playbookPrefs, setPlaybookPrefs] = useState(() => getPlaybookPrefs(slotId));
  const [customOffensePlays, setCustomOffensePlays] = useState<CustomOffensePlayPreset[]>(() => getCustomOffensePlays(slotId));
  const [savedPlayFeedback, setSavedPlayFeedback] = useState(false);
  const [designerReceiverIdx, setDesignerReceiverIdx] = useState<number>(0);
  const [defDrawKind, setDefDrawKind] = useState<'BLITZ' | 'ZONE'>('BLITZ');
  const isThumbstickActiveRef = useRef(false);
  const [floatingFieldStick, setFloatingFieldStick] = useState<{
    pointerId: number;
    originX: number;
    originY: number;
    knobX: number;
    knobY: number;
    visible: boolean;
  } | null>(null);
  const [isMuted, setIsMuted] = useState(() => {
    const s = getSettings(slotId);
    return s.soundVolume === 0 && s.musicVolume === 0 && s.crowdVolume === 0;
  });
  const [isPortraitViewport, setIsPortraitViewport] = useState(false);
  const [showLiveFieldGuide, setShowLiveFieldGuide] = useState(Boolean(isFirstCareerGameGuide && !initialSnapshot));
  const [tdCelebration, setTdCelebration] = useState<{
    id: number;
    scorer: NonNullable<MatchState['touchdownScorer']>;
    step: 'BURST' | 'DANCE' | 'FADEOUT';
  } | null>(null);
  const isMp = Boolean(multiplayer?.enabled);
  const [mpChatFeed, setMpChatFeed] = useState<{ id: number; sender: string; text: string } | null>(null);
  const [mpGraceSeconds, setMpGraceSeconds] = useState<number>(20);
  const [mpRematchStatus, setMpRematchStatus] = useState<{ homeVote: boolean; awayVote: boolean }>({ homeVote: false, awayVote: false });
  const [mpForfeitConfirm, setMpForfeitConfirm] = useState(false);
  const [mpEndedReason, setMpEndedReason] = useState<string | null>(null);
  const [voiceState, setVoiceState] = useState<VoiceChatState>(() => voiceChat.getState());
  const [showMpChatDrawer, setShowMpChatDrawer] = useState(false);
  const [mpRoomMsgs, setMpRoomMsgs] = useState<MpChatMessage[]>(() => mpClient.getState().roomMessages);
  const [mpRoomDraft, setMpRoomDraft] = useState('');
  const [mpUnreadChat, setMpUnreadChat] = useState(0);
  const [mpPingMs, setMpPingMs] = useState<number | null>(() => mpClient.getState().pingMs);
  const [showMpEmotes, setShowMpEmotes] = useState(false);

  const filteredPlays = useMemo(() => {
    if (playbookFilter === 'FAV') {
      return PLAYBOOK.filter(p => playbookPrefs.favoriteOffenseIds.includes(p.id));
    }
    if (playbookFilter === 'SAVED') {
      return customOffensePlays.map(p => p.play);
    }
    if (playbookFilter === 'RECENT') {
      return playbookPrefs.recentOffenseIds
        .map(id => PLAYBOOK.find(p => p.id === id))
        .filter((p): p is OffensivePlay => Boolean(p));
    }
    if (playbookFilter === 'ALL') return PLAYBOOK;
    if (playbookFilter === 'RUN') return PLAYBOOK.filter(p => p.type === 'RUN');
    if (playbookFilter === 'PASS') return PLAYBOOK.filter(p => p.type === 'PASS');
    if (playbookFilter === 'PA') {
      return PLAYBOOK.filter(p => p.name.toLowerCase().includes('action') || p.name.toLowerCase().includes('boot') || p.isQbBootleg);
    }
    return PLAYBOOK.filter(
      p => p.type === 'PASS' && (p.name.toLowerCase().includes('quick') || p.name.toLowerCase().includes('screen') || p.name.toLowerCase().includes('slant') || p.name.toLowerCase().includes('flat'))
    );
  }, [playbookFilter, playbookPrefs, customOffensePlays]);

  const filteredDefSchemes = useMemo(() => {
    if (defFilter === 'FAV') {
      return DEFENSIVE_SCHEMES.filter(s => playbookPrefs.favoriteDefenseIds.includes(s.id));
    }
    if (defFilter === 'RECENT') {
      return playbookPrefs.recentDefenseIds
        .map(id => DEFENSIVE_SCHEMES.find(s => s.id === id))
        .filter((s): s is typeof DEFENSIVE_SCHEMES[number] => Boolean(s));
    }
    if (defFilter === 'ALL') return DEFENSIVE_SCHEMES;
    if (defFilter === 'MAN') {
      return DEFENSIVE_SCHEMES.filter(s => ['COVER_1_PRESS', 'COVER_1_ROBBER', 'COVER_2_MAN', 'ZERO_BLITZ'].includes(s.id));
    }
    if (defFilter === 'ZONE') {
      return DEFENSIVE_SCHEMES.filter(s =>
        ['COVER_2_ZONE', 'COVER_3_SKY', 'COVER_3_MATCH', 'TAMPA_2', 'QUARTERS_4', 'COVER_6_HALF', 'NICKEL_COVER_3', 'DIME_PASS_SHELL', 'PREVENT_DEEP'].includes(s.id)
      );
    }
    if (defFilter === 'BLITZ') {
      return DEFENSIVE_SCHEMES.filter(s =>
        ['NICKEL_BLITZ', 'DOUBLE_A_GAP', 'CORNER_CAT_BLITZ', 'FIRE_ZONE_BLITZ', 'ZERO_BLITZ'].includes(s.id)
      );
    }
    return DEFENSIVE_SCHEMES.filter(s => s.id === 'GOAL_LINE');
  }, [defFilter, playbookPrefs]);

  const resolvedLayout = useMemo<ControlLayoutConfig>(() => {
    const stored = getSettings(slotId).controlLayout;
    const base = controlLayout || stored || DEFAULT_CONTROL_LAYOUT;
    const rawMode = base.mode || DEFAULT_CONTROL_LAYOUT.mode;
    const mode = rawMode === 'DOCK_OUTSIDE' ? 'OVERLAY_CORNERS' : rawMode;
    const rawOffenseButtons: Partial<Record<OffenseButtonId, ControlClusterOffset>> =
      mode === 'ERGONOMIC_SPLIT'
        ? { ...ERGONOMIC_OFFENSE_BUTTONS, ...(base.offenseButtons && stored?.mode === 'ERGONOMIC_SPLIT' ? base.offenseButtons : {}) }
        : mode === 'OVERLAY_CORNERS'
          ? { ...OVERLAY_OFFENSE_BUTTONS }
          : { ...DEFAULT_OFFENSE_BUTTONS, ...(base.offenseButtons || {}) };
    const offenseButtons: Record<OffenseButtonId, ControlClusterOffset> = deconflictButtonMap(
      rawOffenseButtons,
      mode === 'ERGONOMIC_SPLIT' ? ERGONOMIC_OFFENSE_BUTTONS : mode === 'OVERLAY_CORNERS' ? OVERLAY_OFFENSE_BUTTONS : DEFAULT_OFFENSE_BUTTONS
    );
    const rawDefenseButtons: Partial<Record<DefenseButtonId, ControlClusterOffset>> =
      mode === 'ERGONOMIC_SPLIT'
        ? { ...ERGONOMIC_DEFENSE_BUTTONS, ...(base.defenseButtons && stored?.mode === 'ERGONOMIC_SPLIT' ? base.defenseButtons : {}) }
        : mode === 'OVERLAY_CORNERS'
          ? { ...OVERLAY_DEFENSE_BUTTONS }
          : { ...DEFAULT_DEFENSE_BUTTONS, ...(base.defenseButtons || {}) };
    const defenseButtons: Record<DefenseButtonId, ControlClusterOffset> = deconflictButtonMap(
      rawDefenseButtons,
      mode === 'ERGONOMIC_SPLIT' ? ERGONOMIC_DEFENSE_BUTTONS : mode === 'OVERLAY_CORNERS' ? OVERLAY_DEFENSE_BUTTONS : DEFAULT_DEFENSE_BUTTONS
    );
    return {
      ...DEFAULT_CONTROL_LAYOUT,
      ...base,
      mode,
      leftCluster: { ...DEFAULT_CONTROL_LAYOUT.leftCluster, ...(base.leftCluster || {}) },
      rightCluster: { ...DEFAULT_CONTROL_LAYOUT.rightCluster, ...(base.rightCluster || {}) },
      offenseButtons,
      defenseButtons
    };
  }, [controlLayout, slotId]);

  useEffect(() => {
    engineRef.current?.setGameSpeed(gameSpeed);
  }, [gameSpeed]);

  useEffect(() => {
    engineRef.current?.setAlternateFieldSides(alternateFieldSides);
  }, [alternateFieldSides]);

  useEffect(() => {
    engineRef.current?.setQuarterLength(quarterLengthMin);
  }, [quarterLengthMin]);

  useEffect(() => {
    engineRef.current?.setDifficulty(difficulty);
  }, [difficulty]);

  useEffect(() => {
    engineRef.current?.setShowPassGuide(showPassGuide);
  }, [showPassGuide]);

  useEffect(() => {
    engineRef.current?.setOdds(odds);
  }, [odds?.cpuDefenseOdds, odds?.cpuOffenseOdds]);

  useEffect(() => {
    const s = getSettings(slotId);
    setIsMuted(s.soundVolume === 0 && s.musicVolume === 0 && s.crowdVolume === 0);
  }, [slotId]);

  useEffect(() => {
    if (matchState.phase !== 'PLAY_ACTIVE' || isPaused) {
      setFloatingFieldStick(null);
      isThumbstickActiveRef.current = false;
    }
  }, [matchState.phase, isPaused]);

  useEffect(() => {
    if (!floatingFieldStick) return;
    const clearIfMatched = (ev: PointerEvent) => {
      setFloatingFieldStick(prev => (prev && prev.pointerId === ev.pointerId ? null : prev));
    };
    window.addEventListener('pointerup', clearIfMatched);
    window.addEventListener('pointercancel', clearIfMatched);
    return () => {
      window.removeEventListener('pointerup', clearIfMatched);
      window.removeEventListener('pointercancel', clearIfMatched);
    };
  }, [floatingFieldStick]);

  const onSaveSnapshotRef = useRef(onSaveSnapshot);
  onSaveSnapshotRef.current = onSaveSnapshot;
  const onPlayerInjuredRef = useRef(onPlayerInjured);
  onPlayerInjuredRef.current = onPlayerInjured;

  const saveLiveSnapshot = () => {
    const engine = engineRef.current;
    if (!engine || engine.isMpActive() || engine.state.phase === 'GAME_OVER') return;
    const snap = engine.exportSnapshot();
    queueMicrotask(() => {
      onSaveSnapshotRef.current?.(snap);
    });
  };

  useEffect(() => {
    if (!canvasRef.current) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.getSelection?.()?.removeAllRanges();

    const canvas = canvasRef.current;
    const viewport = viewportRef.current;
    const initW = viewport?.clientWidth || window.innerWidth || 960;
    const initH = viewport?.clientHeight || window.innerHeight - 132 || 368;

    canvas.width = Math.max(600, Math.min(880, Math.round(368 * (initW / Math.max(1, initH)))));
    canvas.height = 368;
    setIsPortraitViewport(initW / Math.max(1, initH) < 1.35);

    const engine = new FootballGameEngine(canvas, matchState, initialSnapshot);
    engineRef.current = engine;
    engine.setGameSpeed(gameSpeed);
    engine.setAlternateFieldSides(alternateFieldSides);
    engine.resizeViewport(initW, initH);
    setMatchState({ ...engine.state });

    engine.onStateUpdate = (nextState) => {
      setMatchState(nextState);
    };
    engine.onPlayOver = () => {
      setMatchState({ ...engine.state });
      if (!engine.isMpActive() && engine.state.phase !== 'GAME_OVER') {
        const snap = engine.exportSnapshot();
        queueMicrotask(() => {
          onSaveSnapshotRef.current?.(snap);
        });
      }
    };
    engine.onPlayerInjured = (teamId, playerId, injuryType, weeks) => {
      queueMicrotask(() => {
        onPlayerInjuredRef.current?.(teamId, playerId, injuryType, weeks);
      });
    };

    let unsubMp = () => {};
    let unsubMpState = () => {};
    let chatTimerId: number | null = null;
    if (multiplayer?.enabled) {
      unsubMpState = mpClient.subscribeState((st) => {
        setMpPingMs(st.pingMs);
      });
      engine.onMpLockPlay = (playId, scheme) => {
        if (playId) mpClient.lockOffensePlay(playId);
        else if (scheme) mpClient.lockDefenseScheme(scheme);
      };
      engine.onMpInput = (input) => {
        mpClient.sendInput(input);
      };
      engine.onMpAction = (payload) => {
        mpClient.sendAction(payload);
      };
      engine.onMpSnapshot = (snapshot) => {
        mpClient.sendSnapshot(snapshot);
      };
      engine.onMpPlayResult = (result) => {
        mpClient.reportPlayResult(result);
      };

      voiceChat.bindRoom(multiplayer.localSeat);
      const unsubVoice = voiceChat.subscribe(setVoiceState);

      const unsubMsgs = mpClient.onMessage((msg: MpServerMessage) => {
        if (msg.type === 'mp:room_state') {
          engine.setMpPlayLocked(msg.room.ledger.offenseLocked, msg.room.ledger.defenseLocked);
          setMpRematchStatus({
            homeVote: Boolean(msg.room.players.HOME?.rematchVote),
            awayVote: Boolean(msg.room.players.AWAY?.rematchVote)
          });
          const opp = multiplayer.localSeat === 'HOME' ? msg.room.players.AWAY : msg.room.players.HOME;
          engine.setMpOpponentConnected(Boolean(opp?.connected));
        } else if (msg.type === 'mp:play_snap') {
          setShowPlaybook(false);
          setShowDefPlaybook(false);
          engine.executeMultiplayerSnap(msg.offensePlayId, msg.defenseScheme, msg.possession);
        } else if (msg.type === 'mp:remote_input') {
          engine.applyRemoteMpInput(msg.input);
        } else if (msg.type === 'mp:remote_action') {
          engine.applyRemoteMpAction(msg.fromSeat, msg.payload);
        } else if (msg.type === 'mp:snapshot') {
          engine.applyMpSnapshot(msg.snapshot);
        } else if (msg.type === 'mp:ledger_sync') {
          engine.applyMpLedger(msg.room.ledger, msg.summary);
          setMpRematchStatus({
            homeVote: Boolean(msg.room.players.HOME?.rematchVote),
            awayVote: Boolean(msg.room.players.AWAY?.rematchVote)
          });
          if (msg.room.status === 'GAME_OVER' && msg.room.ledger.endReason) {
            setMpEndedReason(msg.room.ledger.endReason);
            setIsPaused(false);
          }
        } else if (msg.type === 'mp:match_started') {
          setMpRematchStatus({ homeVote: false, awayVote: false });
          setMpEndedReason(null);
          setIsPaused(false);
          engine.resetForMultiplayerRematch(msg.room.ledger);
        } else if (msg.type === 'mp:quick_chat') {
          if (chatTimerId) window.clearTimeout(chatTimerId);
          setMpChatFeed({
            id: Date.now(),
            sender: msg.callsign,
            text: MP_QUICK_CHAT_LABELS[msg.code]
          });
          chatTimerId = window.setTimeout(() => {
            setMpChatFeed(null);
          }, 3400);
        } else if (msg.type === 'mp:room_chat') {
          setMpRoomMsgs(mpClient.getState().roomMessages);
          setMpUnreadChat(prev => prev + 1);
          if (chatTimerId) window.clearTimeout(chatTimerId);
          setMpChatFeed({
            id: Date.now(),
            sender: msg.message.callsign,
            text: msg.message.text
          });
          chatTimerId = window.setTimeout(() => {
            setMpChatFeed(null);
          }, 3800);
        } else if (msg.type === 'mp:opponent_status') {
          engine.setMpOpponentConnected(msg.connected);
          setMpGraceSeconds(msg.graceSeconds ?? 20);
        }
      });
      unsubMp = () => {
        unsubVoice();
        unsubMsgs();
      };
    }

    let prevHudSig = '';
    const hudTick = window.setInterval(() => {
      const eng = engineRef.current;
      if (eng && !eng.isPaused && eng.state.phase === 'PLAY_ACTIVE') {
        const flags = eng.getLiveControlFlags();
        const carrierId = eng.entities.find(e => e.hasBall)?.playerRef?.id || '';
        const sig = `${Math.floor(eng.state.timeRemaining)}_${flags.isUserOffense}_${flags.isQbBehindLos}_${flags.isQbScrambling}_${flags.isBallAirborne}_${flags.isBlocked}_${flags.canSlide}_${flags.passTrajectory}_${flags.canPumpFake}_${flags.canScramble}_${flags.isQbRollingOut}_${carrierId}`;
        if (sig !== prevHudSig) {
          prevHudSig = sig;
          setMatchState({
            ...eng.state,
            liveControls: flags
          });
        }
      }
    }, 250);

    const handleBeforeUnload = () => {
      if (!engine.isMpActive() && engine.state.phase !== 'GAME_OVER') {
        onSaveSnapshotRef.current?.(engine.exportSnapshot());
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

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
      unsubMp();
      unsubMpState();
      if (chatTimerId) window.clearTimeout(chatTimerId);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (!engine.isMpActive() && engine.state.phase !== 'GAME_OVER') {
        const snap = engine.exportSnapshot();
        queueMicrotask(() => {
          onSaveSnapshotRef.current?.(snap);
        });
      }
      clearInterval(hudTick);
      observer?.disconnect();
      audio.resetLivePauseState();
      engine.stop();
    };
  }, []);

  const togglePause = () => {
    const next = !isPaused;
    setIsPaused(next);
    setMpForfeitConfirm(false);
    if (next) {
      audio.playClick();
      audio.pauseLiveAudio();
    } else {
      audio.resumeLiveAudio();
      audio.playClick();
    }
    if (!isMp) {
      engineRef.current?.setPaused(next);
      if (next) {
        saveLiveSnapshot();
      } else {
        setShowSubModal(false);
        setOpenedSubFromPrePlay(false);
      }
    }
  };

  const openSubModal = (fromPrePlay: boolean) => {
    audio.playClick();
    audio.pauseLiveAudio();
    engineRef.current?.setPaused(true);
    setIsPaused(true);
    setOpenedSubFromPrePlay(fromPrePlay);
    setSubOutPlayerId(null);
    setShowSubModal(true);
  };

  const closeSubModal = (resumedFromSwap = false) => {
    setShowSubModal(false);
    setSubOutPlayerId(null);
    if (resumedFromSwap || openedSubFromPrePlay) {
      setOpenedSubFromPrePlay(false);
      setIsPaused(false);
      audio.resumeLiveAudio();
      engineRef.current?.setPaused(false);
    }
  };

  const toggleAudioMute = () => {
    const cur = getSettings(slotId);
    if (isMuted) {
      const next = {
        ...cur,
        soundVolume: 65,
        musicVolume: 30,
        crowdVolume: 40,
      };
      saveSettings(next, slotId);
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
        crowdVolume: 0,
      };
      saveSettings(next, slotId);
      onToggleSoundMuted?.(true);
      audio.setVolumes(0, 0, 0);
      setIsMuted(true);
    }
  };

  const handleSelectPlay = (play: OffensivePlay) => {
    if (!engineRef.current) return;
    if (matchState.multiplayer?.enabled && matchState.multiplayer.offenseLocked) return;
    audio.playSelect();
    engineRef.current.state.selectedPlay = play;
    engineRef.current.setupEntities(false);
    setPlaybookPrefs(recordRecentOffensePlay(play.id, slotId));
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
    if (matchState.multiplayer?.enabled && matchState.multiplayer.offenseLocked) return;
    audio.playClick();
    const currentIndex = PLAYBOOK.findIndex(p => p.id === engineRef.current!.state.selectedPlay.id);
    const nextPlay = PLAYBOOK[(currentIndex + 1) % PLAYBOOK.length];
    engineRef.current.state.selectedPlay = nextPlay;
    engineRef.current.setupEntities(false);
    setMatchState({ ...engineRef.current.state });
  };

  const handleAutoCoach = () => {
    if (!engineRef.current || engineRef.current.state.phase !== 'PRE_PLAY') return;
    if (matchState.multiplayer?.enabled && matchState.multiplayer.offenseLocked) return;
    const picked = engineRef.current.callAutoCoachPlay();
    if (picked) {
      setMatchState({ ...engineRef.current.state });
    }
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
      if (engineRef.current.state.selectedPlay.id === 'special-punt') {
        engineRef.current.startPlay();
        return;
      }
      engineRef.current.state.selectedPlay = {
        id: 'special-punt',
        name: 'Punt Formation',
        type: 'PASS',
        formation: 'SINGLEBACK',
        description: '11-man punt unit. Snap to punt the ball deep.',
        routes: []
      };
      engineRef.current.setupEntities(false);
      setMatchState({ ...engineRef.current.state });
    }
  };

  useEffect(() => {
    if (matchState.phase === 'ENDING_CELEBRATION') {
      confetti({
        particleCount: 95,
        spread: 85,
        origin: { x: 0.25, y: 0.6 }
      });
      confetti({
        particleCount: 95,
        spread: 85,
        origin: { x: 0.75, y: 0.6 }
      });
      const wave2 = window.setTimeout(() => {
        confetti({
          particleCount: 110,
          spread: 100,
          origin: { x: 0.5, y: 0.45 }
        });
      }, 1500);
      return () => clearTimeout(wave2);
    }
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
      particleCount: 65,
      spread: 78,
      startVelocity: 30,
      origin: {
        x: Math.max(0.15, Math.min(0.85, scorer.xPct / 100)),
        y: Math.max(0.2, Math.min(0.8, scorer.yPct / 100))
      },
      colors: [scorer.teamColors.primary, scorer.teamColors.accent, '#facc15', '#ffffff']
    });

    const sideBurstsTimer = window.setTimeout(() => {
      confetti({
        particleCount: scorer.isLeadChange ? 55 : 38,
        angle: 60,
        spread: 62,
        startVelocity: 34,
        origin: { x: 0.12, y: 0.72 },
        colors: [scorer.teamColors.primary, scorer.teamColors.accent, '#facc15']
      });
      confetti({
        particleCount: scorer.isLeadChange ? 55 : 38,
        angle: 120,
        spread: 62,
        startVelocity: 34,
        origin: { x: 0.88, y: 0.72 },
        colors: [scorer.teamColors.primary, scorer.teamColors.accent, '#facc15']
      });
    }, 320);

    const danceTimer = window.setTimeout(() => {
      setTdCelebration(prev => (prev && prev.id === celebrationId ? { ...prev, step: 'DANCE' } : prev));
    }, 360);

    const fadeTimer = window.setTimeout(() => {
      setTdCelebration(prev => (prev && prev.id === celebrationId ? { ...prev, step: 'FADEOUT' } : prev));
    }, 1850);

    const clearTimer = window.setTimeout(() => {
      setTdCelebration(prev => (prev && prev.id === celebrationId ? null : prev));
    }, 2300);

    return () => {
      clearTimeout(sideBurstsTimer);
      clearTimeout(danceTimer);
      clearTimeout(fadeTimer);
      clearTimeout(clearTimer);
    };
  }, [matchState.phase, matchState.touchdownScorer]);

  const userTimeoutsLeft = matchState.isUserHome ? matchState.homeTimeouts : matchState.awayTimeouts;

  const isUserOffense =
    (matchState.possession === 'HOME' && matchState.isUserHome) ||
    (matchState.possession === 'AWAY' && !matchState.isUserHome);

  const activeSkipBanner =
    matchState.skipDriveSummary && matchState.skipDriveSummary.id !== dismissedSkipId
      ? matchState.skipDriveSummary
      : null;

  useEffect(() => {
    const summaryId = matchState.skipDriveSummary?.id;
    if (!summaryId) return;
    const t = window.setTimeout(() => {
      setDismissedSkipId(summaryId);
    }, 5200);
    return () => clearTimeout(t);
  }, [matchState.skipDriveSummary?.id]);

  const canSkipOffense =
    matchState.phase !== 'HALFTIME' &&
    matchState.phase !== 'GAME_OVER' &&
    matchState.phase !== 'ENDING_CELEBRATION' &&
    isUserOffense;
  // Skip Defense lights up whenever the user is on defense
  const canSkipDefense =
    matchState.phase !== 'HALFTIME' &&
    matchState.phase !== 'GAME_OVER' &&
    matchState.phase !== 'ENDING_CELEBRATION' &&
    !isUserOffense;

  const mins = Math.floor(matchState.timeRemaining / 60);
  const secs = matchState.timeRemaining % 60;
  const clockStr = `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  const los = matchState.lineOfScrimmage;
  const yardStr = los === 50 ? '50' : los < 50 ? `OWN ${los}` : `OPP ${100 - los}`;
  const displayDown = Math.min(4, Math.max(1, matchState.down));
  const downSuffix = displayDown === 1 ? 'ST' : displayDown === 2 ? 'ND' : displayDown === 3 ? 'RD' : 'TH';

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
    canScramble: true,
    isQbRollingOut: false
  };
  const penaltyOffendedIsUser = pendingPenalty
    ? (pendingPenalty.offendingSide === 'DEFENSE' && isUserOffense) ||
      (pendingPenalty.offendingSide === 'OFFENSE' && !isUserOffense)
    : false;
  void onUpdateOnScreenControls;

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

  const defSchemeLabel =
    matchState.defensiveSchemeLabel ||
    DEFENSIVE_SCHEMES.find(s => s.id === matchState.defensiveScheme)?.label ||
    'Dynamic Shell';
  const defSchemeShort =
    DEFENSIVE_SCHEMES.find(s => s.id === matchState.defensiveScheme)?.short || 'DEF';
  const isPuntLinedUp = matchState.selectedPlay.id === 'special-punt';

  const mpOffLocked = Boolean(isMp && matchState.multiplayer?.offenseLocked);
  const mpDefLocked = Boolean(isMp && matchState.multiplayer?.defenseLocked);

  const renderPrePlayBarContent = () => (
    isUserOffense ? (
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        {isMp && mpDefLocked && (
          <span className="h-9 px-2.5 rounded-lg bg-emerald-950/90 border border-emerald-500/60 text-emerald-300 text-[10px] font-athletic font-bold tracking-wide flex items-center gap-1 whitespace-nowrap shrink-0">
            <Check className="w-3 h-3" />
            <span>OPP LOCKED</span>
          </span>
        )}
        <button
          disabled={mpOffLocked}
          onClick={() => { audio.playClick(); setShowPlaybook(!showPlaybook); }}
          className="h-9 px-3 rounded-lg bg-[#0d1526] hover:bg-slate-800 disabled:opacity-50 text-xs font-athletic font-bold text-amber-300 border border-amber-400/40 whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition"
          title="Open Playbook"
        >
          <BookOpen className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="max-w-[130px] truncate">{matchState.selectedPlay.name}</span>
        </button>

        {!isMp && (
          <button
            onClick={() => { audio.playClick(); engineRef.current?.enterPlayTimeoutDrawMode(); }}
            className="h-9 px-2.5 rounded-lg bg-[#0d1526] hover:bg-emerald-950 text-emerald-300 border border-emerald-500/45 text-xs font-athletic font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition"
            title="Open Pro Offense Play Designer"
          >
            <Pencil className="w-3.5 h-3.5 shrink-0" />
            <span>Design</span>
          </button>
        )}

        <button
          disabled={mpOffLocked}
          onClick={() => { audio.playClick(); engineRef.current?.flipSelectedPlay(); }}
          className={`h-9 px-2.5 rounded-lg text-xs font-athletic font-bold border transition whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
            matchState.playFlipped
              ? 'bg-sky-950 border-sky-400 text-sky-200'
              : 'bg-[#0d1526] border-slate-700 text-slate-200 hover:bg-slate-800 hover:text-white'
          }`}
          title="Flip Play"
        >
          <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
          <span>Flip</span>
        </button>
        <button
          disabled={mpOffLocked}
          onClick={handleAudible}
          className="h-9 px-2.5 rounded-lg bg-[#0d1526] hover:bg-slate-800 border border-slate-700 text-slate-200 hover:text-white text-xs font-athletic font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
          title="Audible to Next Play"
        >
          <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>Audible</span>
        </button>
        <button
          disabled={mpOffLocked}
          onClick={handleAutoCoach}
          className="h-9 px-2.5 rounded-lg bg-[#0d1526] hover:bg-amber-950/70 border border-amber-500/40 text-amber-200 text-xs font-athletic font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
          title="Auto Coach: Pick best play & route adjustments for your starters"
        >
          <Cpu className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>Coach</span>
        </button>
        {!isMp && (
          <button
            onClick={() => openSubModal(true)}
            className="h-9 px-2.5 rounded-lg bg-[#0d1526] hover:bg-slate-800 text-emerald-300 border border-emerald-500/40 text-xs font-athletic font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition"
            title="Substitute Player"
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>Sub</span>
          </button>
        )}
        {matchState.down === 4 && !matchState.extraPointMode && !mpOffLocked && (
          <>
            <button
              onClick={() => handleSpecialPlay('FG')}
              className="h-9 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/60 text-white text-xs font-athletic font-black tracking-wide whitespace-nowrap shrink-0 cursor-pointer transition"
            >
              FG
            </button>
            <button
              onClick={() => handleSpecialPlay('PUNT')}
              className={`h-9 px-3 rounded-lg border text-xs font-athletic font-black tracking-wide whitespace-nowrap shrink-0 cursor-pointer transition ${
                isPuntLinedUp
                  ? 'bg-sky-400 border-sky-200 text-slate-950'
                  : 'bg-sky-700 hover:bg-sky-600 border-sky-400/60 text-white'
              }`}
              title={isPuntLinedUp ? 'Kick Punt Now' : 'Line Up 11-Man Punt Formation'}
            >
              {isPuntLinedUp ? 'KICK PUNT' : 'PUNT'}
            </button>
          </>
        )}
        <button
          disabled={mpOffLocked}
          onClick={handleSnap}
          className={`h-9 px-4 rounded-lg font-black text-xs font-athletic tracking-wider shadow whitespace-nowrap shrink-0 cursor-pointer transition ${
            mpOffLocked
              ? 'bg-emerald-950 border border-emerald-400 text-emerald-300 cursor-default'
              : 'bg-amber-400 hover:bg-amber-300 text-slate-950 border border-amber-200'
          }`}
          title={
            isMp
              ? mpOffLocked
                ? 'Waiting for opponent to lock defense'
                : 'Lock your offensive play'
              : isPuntLinedUp
                ? 'Snap & Punt Ball'
                : 'Snap Ball'
          }
        >
          {isMp ? (mpOffLocked ? 'LOCKED' : 'LOCK PLAY') : isPuntLinedUp ? 'SNAP PUNT' : 'SNAP'}
        </button>
      </div>
    ) : (
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        {isMp && mpOffLocked && (
          <span className="h-9 px-2.5 rounded-lg bg-emerald-950/90 border border-emerald-500/60 text-emerald-300 text-[10px] font-athletic font-bold tracking-wide flex items-center gap-1 whitespace-nowrap shrink-0">
            <Check className="w-3 h-3" />
            <span>OPP LOCKED</span>
          </span>
        )}
        <button
          disabled={mpDefLocked}
          onClick={() => { audio.playClick(); setShowDefPlaybook(v => !v); }}
          className="h-9 px-3 rounded-lg bg-[#0d1526] hover:bg-slate-800 disabled:opacity-50 border border-sky-400/45 text-sky-300 text-xs font-athletic font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition"
          title="Open Defensive Playbook"
        >
          <Shield className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="truncate max-w-[130px]">{defSchemeLabel}</span>
        </button>
        {!isMp && (
          <button
            onClick={() => { audio.playClick(); engineRef.current?.enterDefenseDesigner(); }}
            className="h-9 px-2.5 rounded-lg bg-[#0d1526] hover:bg-cyan-950 text-cyan-300 border border-cyan-500/45 text-xs font-athletic font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition"
            title="Open Pro Defense Play Designer"
          >
            <Pencil className="w-3.5 h-3.5 shrink-0" />
            <span>Design</span>
          </button>
        )}
        <button
          disabled={mpDefLocked}
          onClick={() => {
            audio.playClick();
            engineRef.current?.cycleUserDefensiveScheme();
          }}
          className="h-9 px-2.5 rounded-lg bg-[#0d1526] hover:bg-slate-800 border border-slate-700 text-sky-300 hover:text-white disabled:opacity-50 text-xs font-athletic font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition"
          title="Quick Cycle Coverage"
        >
          <RefreshCw className="w-3.5 h-3.5 shrink-0" />
          <span>{defSchemeShort}</span>
        </button>
        {!isMp && (
          <button
            onClick={() => openSubModal(true)}
            className="h-9 px-2.5 rounded-lg bg-[#0d1526] hover:bg-slate-800 text-emerald-300 border border-emerald-500/40 text-xs font-athletic font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition"
            title="Substitute Player"
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>Sub</span>
          </button>
        )}
        <button
          disabled={mpDefLocked}
          onClick={handleSnap}
          className={`h-9 px-4 rounded-lg font-black text-xs font-athletic tracking-wider shadow whitespace-nowrap shrink-0 cursor-pointer transition ${
            mpDefLocked
              ? 'bg-emerald-950 border border-emerald-400 text-emerald-300 cursor-default'
              : 'bg-amber-400 hover:bg-amber-300 text-slate-950 border border-amber-200'
          }`}
        >
          {isMp ? (mpDefLocked ? 'LOCKED' : 'LOCK DEF') : 'READY'}
        </button>
      </div>
    )
  );

  const getBtnPos = (pos: ControlClusterOffset) => ({
    xPct: Math.max(10, Math.min(90, resolvedLayout.leftHanded ? 100 - pos.xPct : pos.xPct)),
    yPct: Math.max(16, Math.min(86, pos.yPct))
  });

  const renderVirtualThumbstickControl = () => {
    if (!resolvedLayout.showThumbstick) return null;
    const offMap = resolvedLayout.offenseButtons || DEFAULT_OFFENSE_BUTTONS;
    const defMap = resolvedLayout.defenseButtons || DEFAULT_DEFENSE_BUTTONS;
    const stickRaw = liveControls.isUserOffense ? offMap.STICK : defMap.STICK;
    const stickPos = getBtnPos(stickRaw || DEFAULT_OFFENSE_BUTTONS.STICK);

    if (floatingFieldStick && floatingFieldStick.visible && resolvedLayout.floatingThumbstick !== false) {
      return (
        <div
          key="floating-field-stick"
          style={{
            left: `${floatingFieldStick.originX}px`,
            top: `${floatingFieldStick.originY}px`,
            opacity: Math.max(0.75, resolvedLayout.buttonOpacity),
            transform: `translate(-50%, -50%) scale(${resolvedLayout.buttonScale})`
          }}
          className="fixed z-30 pointer-events-none"
        >
          <div className="relative w-[84px] h-[84px] rounded-full bg-slate-900/80 border-2 border-amber-400/80 shadow-xl flex items-center justify-center">
            <div className="w-2/3 h-2/3 rounded-full border border-slate-600/70" />
            <div
              style={{
                transform: `translate(${floatingFieldStick.knobX}px, ${floatingFieldStick.knobY}px)`
              }}
              className="absolute w-7 h-7 rounded-full bg-amber-400 border-2 border-white shadow-lg"
            />
          </div>
        </div>
      );
    }

    return (
      <div
        key="stick"
        style={{
          left: `${stickPos.xPct}%`,
          top: `${stickPos.yPct}%`,
          opacity: resolvedLayout.buttonOpacity,
          transform: `translate(-50%, -50%) scale(${resolvedLayout.buttonScale})`
        }}
        className="absolute z-20 pointer-events-auto"
      >
        <VirtualThumbstick
          size={84}
          floating={resolvedLayout.floatingThumbstick !== false}
          onMove={(dx, dy) => engineRef.current?.setVirtualMove(dx, dy)}
          onSprint={(active) => engineRef.current?.setVirtualSprint(active)}
          onActiveChange={(active) => { isThumbstickActiveRef.current = active; }}
        />
      </div>
    );
  };

  const renderAlwaysOnControls = () => {
    if (showOnScreenControls) return null;
    if (!liveControls.isUserOffense || !liveControls.isQbBehindLos || liveControls.isBallAirborne) {
      return null;
    }

    return (
      <div
        style={{ opacity: Math.max(0.88, resolvedLayout.buttonOpacity) }}
        className="absolute bottom-3.5 right-3 sm:bottom-5 sm:right-5 z-20 pointer-events-auto"
      >
        <button
          type="button"
          onPointerDown={e => {
            e.stopPropagation();
            engineRef.current?.triggerRollOut();
          }}
          className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-black font-athletic tracking-wider shadow-[0_8px_24px_rgba(0,0,0,0.6)] transition active:scale-95 whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer ${
            liveControls.isQbRollingOut
              ? 'bg-sky-400 border-sky-200 text-slate-950'
              : 'bg-[#0b1324]/92 hover:bg-slate-800 border-sky-400/75 text-sky-200'
          }`}
          title="Roll QB out of the pocket while keeping pass options live"
        >
          <ArrowRight className={`w-4 h-4 shrink-0 ${liveControls.isQbRollingOut ? 'text-slate-950' : 'text-sky-400'}`} />
          <span>{liveControls.isQbRollingOut ? 'ROLLING OUT' : 'ROLL OUT'}</span>
        </button>
      </div>
    );
  };

  const renderIndividuallyPositionedButtons = () => {
    const offMap = resolvedLayout.offenseButtons || DEFAULT_OFFENSE_BUTTONS;
    const defMap = resolvedLayout.defenseButtons || DEFAULT_DEFENSE_BUTTONS;

    const wrapStyle = (pos: { xPct: number; yPct: number }): React.CSSProperties => ({
      left: `${pos.xPct}%`,
      top: `${pos.yPct}%`,
      opacity: resolvedLayout.buttonOpacity,
      transform: `translate(-50%, -50%) scale(${resolvedLayout.buttonScale})`
    });

    const buttons: React.ReactNode[] = [];

    if (liveControls.isUserOffense) {
      if (liveControls.isQbBehindLos && !liveControls.isBallAirborne) {
        const specs: { id: OffenseButtonId; label: string; onClick: () => void; cls: string; title: string; show?: boolean }[] = [
          { id: 'WR1', label: 'WR1', onClick: () => engineRef.current?.throwToReceiver(0), cls: 'bg-slate-900/95 hover:bg-amber-400 hover:text-slate-950 border-amber-400 text-amber-300', title: 'Quick Pass to WR1' },
          { id: 'WR2', label: 'WR2', onClick: () => engineRef.current?.throwToReceiver(1), cls: 'bg-slate-900/95 hover:bg-amber-400 hover:text-slate-950 border-amber-400 text-amber-300', title: 'Quick Pass to WR2' },
          { id: 'TE', label: 'TE', onClick: () => engineRef.current?.throwToReceiver(2), cls: 'bg-slate-900/95 hover:bg-amber-400 hover:text-slate-950 border-amber-400 text-amber-300', title: 'Quick Pass to TE' },
          { id: 'WR3', label: 'WR3', onClick: () => engineRef.current?.throwToReceiver(3), cls: 'bg-slate-900/95 hover:bg-amber-400 hover:text-slate-950 border-amber-400 text-amber-300', title: 'Quick Pass to WR3' },
          { id: 'PUMP', label: 'PUMP', onClick: () => engineRef.current?.triggerPumpFake(), cls: 'bg-indigo-950/95 hover:bg-indigo-600 hover:text-white border-indigo-400 text-indigo-200', title: 'QB Pump Fake', show: liveControls.canPumpFake },
          { id: 'QBRUN', label: 'ROLL OUT', onClick: () => engineRef.current?.triggerRollOut(), cls: liveControls.isQbRollingOut ? 'bg-sky-400 border-white text-slate-950' : 'bg-sky-950/95 hover:bg-sky-500 hover:text-slate-950 border-sky-400 text-sky-200', title: 'Roll QB Out of Pocket (Still able to throw!)', show: liveControls.canScramble },
          { id: 'TRAJ', label: liveControls.passTrajectory || 'AUTO', onClick: () => engineRef.current?.cyclePassTrajectory(), cls: 'bg-slate-900/95 hover:bg-slate-700 border-cyan-400 text-cyan-300', title: 'Cycle Pass Trajectory' },
          { id: 'HURDLE', label: 'HURDLE', onClick: () => engineRef.current?.triggerJump(), cls: 'bg-slate-900/95 hover:bg-amber-400 hover:text-slate-950 border-amber-400 text-amber-300', title: 'Hurdle / Jump' }
        ];
        const qbRunPos = getBtnPos(offMap.QBRUN || DEFAULT_OFFENSE_BUTTONS.QBRUN);
        if (liveControls.canScramble) {
          buttons.push(
            <div
              key="QB_SCRAMBLE_TUCK"
              style={wrapStyle({ xPct: qbRunPos.xPct, yPct: Math.max(14, qbRunPos.yPct - 12) })}
              className="absolute z-20 pointer-events-auto"
            >
              <button
                type="button"
                onPointerDown={e => {
                  e.stopPropagation();
                  engineRef.current?.triggerScramble();
                }}
                className="min-h-[38px] px-2.5 py-1 rounded-xl border-2 bg-amber-950/95 hover:bg-amber-500 hover:text-slate-950 border-amber-400 text-amber-300 text-[11px] font-black font-athletic shadow-lg transition active:scale-95 whitespace-nowrap"
                title="Tuck Ball & Scramble Past Line"
              >
                QB RUN
              </button>
            </div>
          );
        }
        for (const s of specs) {
          if (s.show === false) continue;
          const pos = getBtnPos(offMap[s.id] || DEFAULT_OFFENSE_BUTTONS[s.id]);
          buttons.push(
            <div key={s.id} style={wrapStyle(pos)} className="absolute z-20 pointer-events-auto">
              <button
                type="button"
                onPointerDown={e => {
                  e.stopPropagation();
                  s.onClick();
                }}
                className={`min-h-[42px] px-3 py-1.5 rounded-xl border-2 text-xs font-black font-athletic shadow-lg transition active:scale-95 whitespace-nowrap ${s.cls}`}
                title={s.title}
              >
                {s.label}
              </button>
            </div>
          );
        }
      } else {
        const specs: { id: OffenseButtonId; label: string; onClick: () => void; cls: string; title: string }[] = [
          { id: 'JUKE_UP', label: 'JUKE ▲', onClick: () => engineRef.current?.triggerJuke(-1), cls: 'bg-slate-900/95 hover:bg-sky-500 hover:text-slate-950 border-sky-400 text-sky-200', title: 'Juke Up' },
          { id: 'HURDLE', label: 'HURDLE', onClick: () => engineRef.current?.triggerJump(), cls: 'bg-slate-900/95 hover:bg-amber-400 hover:text-slate-950 border-amber-400 text-amber-300', title: 'Hurdle / Jump Catch' },
          { id: 'JUKE_DN', label: 'JUKE ▼', onClick: () => engineRef.current?.triggerJuke(1), cls: 'bg-slate-900/95 hover:bg-sky-500 hover:text-slate-950 border-sky-400 text-sky-200', title: 'Juke Down' },
          { id: 'STIFF_ARM', label: 'STIFF ARM', onClick: () => engineRef.current?.triggerStiffArm(), cls: 'bg-orange-600 hover:bg-orange-500 border-orange-300 text-white', title: 'Stiff Arm Defender (Tap or Swipe Back & Forth)' },
          {
            id: 'SLIDE',
            label: liveControls.canSlide ? 'SLIDE' : 'DIVE',
            onClick: () => engineRef.current?.triggerDive(),
            cls: liveControls.canSlide
              ? 'bg-sky-500 hover:bg-sky-400 border-sky-200 text-slate-950'
              : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-300 text-white',
            title: liveControls.canSlide ? 'QB Slide' : 'Dive Forward'
          }
        ];
        for (const s of specs) {
          const pos = getBtnPos(offMap[s.id] || DEFAULT_OFFENSE_BUTTONS[s.id]);
          buttons.push(
            <div key={s.id} style={wrapStyle(pos)} className="absolute z-20 pointer-events-auto">
              <button
                type="button"
                onPointerDown={e => {
                  e.stopPropagation();
                  s.onClick();
                }}
                className={`min-h-[44px] min-w-[74px] px-3 py-1.5 rounded-xl border-2 text-xs font-black font-athletic shadow-lg transition active:scale-95 whitespace-nowrap ${s.cls}`}
                title={s.title}
              >
                {s.label}
              </button>
            </div>
          );
        }
      }
    } else {
      const specs: { id: DefenseButtonId; label: string; onClick: () => void; cls: string; title: string }[] = [
        { id: 'SWITCH', label: 'SWITCH', onClick: () => engineRef.current?.switchDefender(), cls: 'bg-slate-900/95 hover:bg-sky-500 hover:text-slate-950 border-sky-400 text-sky-200', title: 'Switch Defender' },
        {
          id: 'PICK',
          label: 'PICK / LEAP',
          onClick: () => engineRef.current?.triggerJump(),
          cls: liveControls.isBallAirborne
            ? 'bg-sky-400 hover:bg-sky-300 border-white text-slate-950 animate-pulse'
            : 'bg-slate-900/95 hover:bg-sky-500 hover:text-slate-950 border-sky-400 text-sky-200',
          title: 'Ball-Hawk Pick / Leap'
        },
        {
          id: 'SHED',
          label: 'SHED',
          onClick: () => engineRef.current?.triggerActiveBlockShed(),
          cls: liveControls.isBlocked
            ? 'bg-amber-400 hover:bg-amber-300 border-amber-200 text-slate-950 animate-pulse'
            : 'bg-slate-900/95 hover:bg-amber-400 hover:text-slate-950 border-amber-400 text-amber-300',
          title: 'Shed Blocker'
        },
        { id: 'HIT', label: 'HIT-STICK', onClick: () => engineRef.current?.triggerDive(), cls: 'bg-rose-600 hover:bg-rose-500 border-rose-300 text-white', title: 'Hit-Stick Tackle' }
      ];
      for (const s of specs) {
        const pos = getBtnPos(defMap[s.id] || DEFAULT_DEFENSE_BUTTONS[s.id]);
        buttons.push(
          <div key={s.id} style={wrapStyle(pos)} className="absolute z-20 pointer-events-auto">
            <button
              type="button"
              onPointerDown={e => {
                e.stopPropagation();
                s.onClick();
              }}
              className={`min-h-[44px] min-w-[76px] px-3 py-1.5 rounded-xl border-2 text-xs font-black font-athletic shadow-lg transition active:scale-95 whitespace-nowrap ${s.cls}`}
              title={s.title}
            >
              {s.label}
            </button>
          </div>
        );
      }

      if (liveControls.isBallAirborne && !liveControls.isBlocked) {
        const pickPos = getBtnPos(defMap.PICK || DEFAULT_DEFENSE_BUTTONS.PICK);
        buttons.push(
          <div
            key="RETURN_KICK"
            style={wrapStyle({ xPct: pickPos.xPct, yPct: Math.max(14, pickPos.yPct - 14) })}
            className="absolute z-20 pointer-events-auto"
          >
            <button
              type="button"
              onPointerDown={e => {
                e.stopPropagation();
                engineRef.current?.triggerUserKickReturn();
              }}
              className="min-h-[42px] px-3 py-1.5 rounded-xl border-2 bg-slate-900/95 hover:bg-amber-400 hover:text-slate-950 border-amber-400 text-amber-300 font-athletic text-[11px] font-black shadow-lg transition active:scale-95 whitespace-nowrap"
              title="Return the kicked ball (Punt / Kickoff)"
            >
              ↩ RETURN KICK
            </button>
          </div>
        );
      }
    }

    return buttons;
  };

  return (
    <div
      tabIndex={-1}
      onBeforeInput={(e) => e.preventDefault()}
      className="fixed inset-0 z-50 w-screen h-screen bg-[#050811] flex flex-col overflow-hidden select-none touch-none overscroll-none"
    >
      {/* Pro Broadcast Top Scorebug */}
      <div className="w-full h-12 sm:h-[52px] shrink-0 bg-[#070b14] border-b border-slate-800/90 flex items-center justify-between gap-2 px-2.5 sm:px-4 z-20 tabular-nums shadow-[0_4px_16px_rgba(0,0,0,0.45)]">
        {/* Left: Broadcast Matchup Score Bug */}
        <div className="flex items-stretch h-9 sm:h-10 rounded-lg bg-[#0d1424] border border-slate-700/85 overflow-hidden shrink-0">
          {/* Away Team */}
          <div
            className={`relative flex items-center gap-1.5 sm:gap-2 pl-2.5 sm:pl-3 pr-2.5 sm:pr-3 transition-colors ${
              matchState.possession === 'AWAY' ? 'bg-slate-800/75' : 'bg-transparent'
            }`}
          >
            <span
              className="absolute left-0 top-0 bottom-0 w-1.5"
              style={{ backgroundColor: matchState.awayTeam.colors.primary }}
            />
            <TeamLogo team={matchState.awayTeam} size={22} />
            <div className="flex flex-col justify-center">
              <div className="flex items-center gap-1">
                <span className="font-athletic font-black text-xs tracking-wider leading-none text-white">
                  {matchState.awayTeam.abbreviation}
                </span>
                {matchState.possession === 'AWAY' && (
                  <span
                    className="inline-block w-0 h-0 border-y-[3.5px] border-y-transparent border-l-[5px] border-l-amber-400"
                    title="Possession"
                  />
                )}
              </div>
              <div className="flex items-center gap-0.5 mt-1" title={`Away Timeouts: ${matchState.awayTimeouts}`}>
                {[0, 1, 2].map(i => (
                  <span
                    key={i}
                    className={`w-2.5 h-[2.5px] rounded-xs ${
                      i < matchState.awayTimeouts ? 'bg-amber-400' : 'bg-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>
            <span
              className={`font-athletic font-black text-base sm:text-lg leading-none min-w-[1.5ch] text-right ${
                matchState.possession === 'AWAY' ? 'text-amber-300' : 'text-slate-100'
              }`}
            >
              {matchState.awayScore}
            </span>
          </div>

          <div className="w-px bg-slate-700/90" />

          {/* Home Team */}
          <div
            className={`relative flex items-center gap-1.5 sm:gap-2 pl-2.5 sm:pl-3 pr-2.5 sm:pr-3 transition-colors ${
              matchState.possession === 'HOME' ? 'bg-slate-800/75' : 'bg-transparent'
            }`}
          >
            <span
              className={`font-athletic font-black text-base sm:text-lg leading-none min-w-[1.5ch] text-left ${
                matchState.possession === 'HOME' ? 'text-amber-300' : 'text-slate-100'
              }`}
            >
              {matchState.homeScore}
            </span>
            <div className="flex flex-col items-end justify-center">
              <div className="flex items-center gap-1">
                {matchState.possession === 'HOME' && (
                  <span
                    className="inline-block w-0 h-0 border-y-[3.5px] border-y-transparent border-r-[5px] border-r-amber-400"
                    title="Possession"
                  />
                )}
                <span className="font-athletic font-black text-xs tracking-wider leading-none text-white">
                  {matchState.homeTeam.abbreviation}
                </span>
              </div>
              <div className="flex items-center gap-0.5 mt-1" title={`Home Timeouts: ${matchState.homeTimeouts}`}>
                {[0, 1, 2].map(i => (
                  <span
                    key={i}
                    className={`w-2.5 h-[2.5px] rounded-xs ${
                      i < matchState.homeTimeouts ? 'bg-amber-400' : 'bg-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>
            <TeamLogo team={matchState.homeTeam} size={22} />
            <span
              className="absolute right-0 top-0 bottom-0 w-1.5"
              style={{ backgroundColor: matchState.homeTeam.colors.primary }}
            />
          </div>
        </div>

        {/* Center: Quarter, Clock, Down & Distance + Conditions */}
        <div className="flex items-center justify-center gap-2 min-w-0">
          <div className="flex items-center h-9 sm:h-10 gap-2 sm:gap-3 px-3 sm:px-3.5 rounded-lg bg-[#0d1424] border border-slate-700/85 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0 font-athletic font-black text-xs sm:text-sm">
              <span className="text-amber-400 tracking-wide">
                {matchState.quarter === 5 ? 'OT' : `Q${matchState.quarter}`}
              </span>
              <span
                className={
                  matchState.timeRemaining <= 10 && matchState.quarter >= 4
                    ? 'text-rose-400'
                    : 'text-white'
                }
              >
                {clockStr}
              </span>
            </div>

            <div className="w-px h-4 bg-slate-700/90 shrink-0" />

            <div
              className={`flex items-center gap-1.5 font-athletic font-black text-xs sm:text-sm tracking-wide truncate ${
                los >= 80 ? 'text-rose-300' : 'text-amber-300'
              }`}
            >
              <span>
                {displayDown}{downSuffix} &amp; {matchState.firstDownLine >= 100 ? 'GOAL' : matchState.distance}
              </span>
              <span className="text-slate-600 hidden xs:inline">|</span>
              <span className="text-slate-300 hidden xs:inline">{yardStr}</span>
            </div>
          </div>

          {isRivalryGame && (
            <div className="hidden lg:flex items-center gap-1 h-9 px-2.5 rounded-lg bg-rose-950/70 border border-rose-500/45 text-rose-300 text-[10px] font-athletic font-black tracking-wider shrink-0">
              <Flame className="w-3.5 h-3.5 text-rose-400" />
              <span>RIVALRY</span>
            </div>
          )}

          {env && (
            <div
              className="hidden xl:flex items-center gap-1.5 h-9 px-2.5 rounded-lg bg-[#0d1424] border border-slate-700/85 text-[11px] font-athletic font-bold text-slate-300 shrink-0"
              title={`Visibility ${env.visibilityPct}% · Grip ${Math.round(env.turfGrip * 100)}%`}
            >
              <WeatherBadgeIcon className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span>
                {env.windSpeedMph}MPH {windArrow} · {fieldLabel}
              </span>
            </div>
          )}

          <div className="hidden 2xl:block text-slate-400 font-athletic text-xs font-bold truncate max-w-[180px]">
            {matchState.homeTeam.stadiumName}
          </div>
        </div>

        {/* Right: Pause Control */}
        <div className="flex items-center shrink-0">
          <button
            onClick={togglePause}
            className="h-9 sm:h-10 min-w-[42px] flex items-center justify-center gap-1.5 px-3 sm:px-3.5 rounded-lg bg-[#0d1424] hover:bg-slate-800 border border-slate-700 text-slate-100 font-athletic font-black text-xs transition whitespace-nowrap shrink-0 cursor-pointer"
            title="Pause Match"
          >
            {isPaused ? <Play className="w-3.5 h-3.5 text-amber-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
            <span className="hidden sm:inline">{isPaused ? 'Resume' : 'Pause'}</span>
          </button>
        </div>
      </div>

      {/* Field Viewport Container */}
      <div
        ref={viewportRef}
        onPointerDownCapture={(e) => {
          if (
            matchState.phase === 'TOUCHDOWN' &&
            !isPaused &&
            !matchState.simulatingGame
          ) {
            e.stopPropagation();
            audio.playClick();
            engineRef.current?.skipTouchdownToConversion();
          }
        }}
        onContextMenu={(e) => e.preventDefault()}
        style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
        className="relative flex-1 w-full min-h-0 bg-[#0b1220] overflow-hidden flex items-center justify-center select-none"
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
            tabIndex={-1}
            onBeforeInput={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              if (document.activeElement instanceof HTMLElement) {
                document.activeElement.blur();
              }
              window.getSelection?.()?.removeAllRanges();
              const isSteeringPhase =
                matchState.phase === 'PLAY_ACTIVE' &&
                !isPaused &&
                !matchState.simulatingGame &&
                (!liveControls.isUserOffense || !liveControls.isQbBehindLos || liveControls.isQbScrambling);
              if (
                resolvedLayout.showThumbstick &&
                resolvedLayout.floatingThumbstick !== false &&
                isSteeringPhase &&
                !isThumbstickActiveRef.current
              ) {
                const vpRect = viewportRef.current?.getBoundingClientRect();
                const inSteeringHalf = !vpRect
                  ? true
                  : resolvedLayout.leftHanded
                    ? e.clientX >= vpRect.left + vpRect.width * 0.46
                    : e.clientX <= vpRect.left + vpRect.width * 0.54;
                if (inSteeringHalf) {
                  setFloatingFieldStick(prev =>
                    prev
                      ? prev
                      : {
                          pointerId: e.pointerId,
                          originX: e.clientX,
                          originY: e.clientY,
                          knobX: 0,
                          knobY: 0,
                          visible: false
                        }
                  );
                }
              }
            }}
            onPointerMove={(e) => {
              setFloatingFieldStick(prev => {
                if (!prev || prev.pointerId !== e.pointerId) return prev;
                const dx = e.clientX - prev.originX;
                const dy = e.clientY - prev.originY;
                const dist = Math.hypot(dx, dy);
                const maxKnob = 28;
                const clamp = Math.min(dist, maxKnob);
                const ang = Math.atan2(dy, dx);
                return {
                  pointerId: prev.pointerId,
                  originX: prev.originX,
                  originY: prev.originY,
                  knobX: dist > 2 ? Math.cos(ang) * clamp : 0,
                  knobY: dist > 2 ? Math.sin(ang) * clamp : 0,
                  visible: prev.visible || dist > 8
                };
              });
            }}
            onPointerUp={(e) => {
              setFloatingFieldStick(prev => (prev && prev.pointerId === e.pointerId ? null : prev));
            }}
            onPointerCancel={(e) => {
              setFloatingFieldStick(prev => (prev && prev.pointerId === e.pointerId ? null : prev));
            }}
            onLostPointerCapture={(e) => {
              setFloatingFieldStick(prev => (prev && prev.pointerId === e.pointerId ? null : prev));
            }}
            onContextMenu={(e) => e.preventDefault()}
            style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
            className="w-full h-full block touch-none select-none cursor-crosshair"
          />

          {/* Storm Lightning Flash Overlay (crisp turf stays clear) */}
          {env && env.lightningFlash > 0.05 && (
            <div className="absolute inset-0 pointer-events-none z-10 overflow-hidden">
              <div
                className="absolute inset-0 bg-sky-100"
                style={{ opacity: Math.min(0.24, env.lightningFlash * 0.24) }}
              />
            </div>
          )}

          {/* Broadcast Lower-Third Scorer Chyron */}
          <AnimatePresence>
            {tdCelebration && !matchState.replayState?.active && (
              <motion.div
                key={tdCelebration.id}
                initial={{ opacity: 0, x: -28, scale: 0.94 }}
                animate={{
                  opacity: tdCelebration.step === 'FADEOUT' ? 0 : 1,
                  x: 0,
                  scale: 1
                }}
                exit={{ opacity: 0, x: -28, scale: 0.94 }}
                transition={{ duration: 0.24 }}
                className="absolute bottom-16 sm:bottom-6 left-3 sm:left-6 pointer-events-none z-30"
              >
                <div
                  style={{
                    borderColor: tdCelebration.scorer.teamColors.accent,
                    background: `linear-gradient(105deg, ${tdCelebration.scorer.teamColors.primary} 0%, #091124 72%)`
                  }}
                  className="pl-3 pr-3.5 py-2 rounded-xl border-2 shadow-[0_12px_32px_rgba(0,0,0,0.75)] font-athletic tracking-wide uppercase flex items-center gap-2.5"
                >
                  <span
                    className="px-2 py-1 rounded-lg font-black text-xs sm:text-sm leading-none shadow"
                    style={{
                      backgroundColor: tdCelebration.scorer.teamColors.accent,
                      color: '#050811'
                    }}
                  >
                    #{tdCelebration.scorer.jerseyNumber}
                  </span>
                  <div className="flex flex-col leading-tight">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-xs sm:text-sm text-white whitespace-nowrap">
                        {tdCelebration.scorer.playerName}
                      </span>
                      {tdCelebration.scorer.isLeadChange && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-pixel text-[8px] font-black">
                          LEAD CHANGE
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-bold text-amber-300 whitespace-nowrap">
                      {tdCelebration.scorer.isTwoPt
                        ? '2-POINT CONVERSION GOOD!'
                        : `${tdCelebration.scorer.yards}-YARD TOUCHDOWN${tdCelebration.scorer.celebrationLabel ? ` · ${tdCelebration.scorer.celebrationLabel}` : ''}`}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {matchState.phase === 'TOUCHDOWN' && !isPaused && !matchState.simulatingGame && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                audio.playClick();
                engineRef.current?.skipTouchdownToConversion();
              }}
              className="absolute bottom-4 right-4 z-30 min-h-[42px] px-4 py-2 rounded-xl bg-[#0b1324]/92 hover:bg-slate-800 border border-amber-400/75 text-amber-300 font-athletic font-black text-xs tracking-wider shadow-xl flex items-center gap-2 cursor-pointer transition active:scale-95"
            >
              <SkipForward className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>TAP ANYWHERE FOR CONVERSION</span>
            </button>
          )}
        </div>

        {/* Top-Left Referee Wire: Penalty Flag, Close Call / Measurement & Low Play Clock Alert */}
        {matchState.phase !== 'HALFTIME' && matchState.phase !== 'GAME_OVER' && matchState.phase !== 'ENDING_CELEBRATION' && !isPaused && (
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

            {matchState.phase === 'PRE_PLAY' && challengeablePlay && (matchState.userChallengesLeft ?? 2) > 0 && userTimeoutsLeft > 0 && (
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  engineRef.current?.throwChallengeFlag();
                }}
                className="pointer-events-auto min-h-[38px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 border-2 border-rose-300 text-white text-[11px] font-black font-athletic flex items-center gap-1.5 shadow-xl cursor-pointer transition active:scale-95"
                title={`Throw Red Challenge Flag (${matchState.userChallengesLeft ?? 2} Challenges left)`}
              >
                <Flag className="w-3.5 h-3.5 text-rose-100 shrink-0" />
                <span>CHALLENGE ({matchState.userChallengesLeft ?? 2}): {challengeablePlay.title.toUpperCase()}</span>
              </button>
            )}

            {matchState.phase === 'PRE_PLAY' && isUserOffense && matchState.playClock <= 8 && (
              <div className="px-2.5 py-1 rounded-lg bg-rose-950/92 border border-rose-500/75 text-rose-200 text-[10px] font-pixel tracking-wide tabular-nums flex items-center gap-1.5 shadow">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>PLAY CLOCK: {matchState.playClock}S</span>
              </div>
            )}
          </div>
        )}

        {/* Top-Right Compact Telemetry: Multiplayer Quick Chat / Disconnect Grace / Momentum / Accuracy / Injury */}
        <div
          className={`absolute right-2 z-20 flex flex-col items-end gap-1.5 pointer-events-none transition-all ${
            matchState.phase === 'PRE_PLAY' && !matchState.isDrawingCustomRoutes && !matchState.replayState?.active
              ? 'top-14 sm:top-13'
              : 'top-2'
          }`}
        >
          {isMp && matchState.multiplayer && !matchState.multiplayer.opponentConnected && (
            <div className="px-3 py-1.5 rounded-lg bg-rose-950/95 border border-rose-400 text-rose-100 text-[10px] sm:text-xs font-athletic font-bold flex items-center gap-1.5 shadow-xl animate-pulse">
              <WifiOff className="w-3.5 h-3.5 text-rose-300 shrink-0" />
              <span>OPPONENT DISCONNECTED · RECONNECT WINDOW ({mpGraceSeconds}s)</span>
            </div>
          )}

          {isMp && mpChatFeed && (
            <div className="px-3 py-1.5 rounded-lg bg-slate-950/95 border border-sky-400/70 text-sky-100 text-[11px] font-athletic font-bold flex items-center gap-1.5 shadow-xl">
              <MessageSquare className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="text-sky-300">{mpChatFeed.sender}:</span>
              <span>{mpChatFeed.text}</span>
            </div>
          )}

          {isMp && matchState.phase !== 'GAME_OVER' && !isPaused && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
              {/* Mobile Quick-Chat Popover Toggle + Desktop Always-Visible Chips */}
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  setShowMpEmotes((v) => !v);
                }}
                className={`sm:hidden px-2 py-1 rounded-lg border text-[9px] font-black font-athletic cursor-pointer shadow ${
                  showMpEmotes
                    ? 'bg-amber-400 border-amber-200 text-slate-950'
                    : 'bg-slate-950/92 border-slate-700/80 text-amber-300'
                }`}
              >
                💬 EMOTE
              </button>
              <div className={`${showMpEmotes ? 'flex' : 'hidden sm:flex'} flex-wrap items-center gap-1 bg-slate-950/88 border border-slate-700/80 rounded-lg px-1.5 py-1 shadow`}>
                {(['GG', 'NICE', 'LOCK_IN', 'BIG_HIT', 'NO_WAY', 'REMATCH'] as MpQuickChatCode[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      mpClient.sendQuickChat(code);
                      setShowMpEmotes(false);
                    }}
                    className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[9px] font-black font-athletic text-slate-200 border border-slate-700 cursor-pointer"
                  >
                    {MP_QUICK_CHAT_LABELS[code]}
                  </button>
                ))}
              </div>

              {/* Live Ping Latency Pill */}
              {mpPingMs !== null && (
                <span
                  className={`px-2 py-1 rounded-lg border text-[9px] font-mono font-bold shadow ${
                    mpPingMs < 85
                      ? 'bg-emerald-950/90 border-emerald-500/45 text-emerald-300'
                      : mpPingMs < 160
                        ? 'bg-amber-950/90 border-amber-500/45 text-amber-300'
                        : 'bg-rose-950/90 border-rose-500/45 text-rose-300'
                  }`}
                  title="Live connection latency to multiplayer server"
                >
                  {mpPingMs}ms
                </span>
              )}

              {/* Device / Phone Mic Voice Chat + Room Chat Drawer Toggle */}
              <div className="flex items-center gap-1 bg-slate-950/92 border border-slate-700/80 rounded-lg px-1.5 py-1 shadow">
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    if (!voiceState.micEnabled) {
                      void voiceChat.enableMic(multiplayer?.localSeat || 'HOME');
                    } else {
                      voiceChat.toggleMicMute();
                    }
                  }}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-black font-athletic border cursor-pointer transition ${
                    !voiceState.micEnabled
                      ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                      : voiceState.micMuted
                        ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                        : voiceState.localSpeaking
                          ? 'bg-emerald-500 border-emerald-200 text-slate-950'
                          : 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                  }`}
                  title={
                    !voiceState.micEnabled
                      ? 'Enable device microphone voice chat'
                      : voiceState.micMuted
                        ? 'Unmute microphone'
                        : 'Mute microphone'
                  }
                >
                  {voiceState.micEnabled && !voiceState.micMuted ? (
                    <Mic className="w-3 h-3" />
                  ) : (
                    <MicOff className="w-3 h-3" />
                  )}
                  <span>
                    {!voiceState.micEnabled ? 'MIC' : voiceState.micMuted ? 'MUTED' : 'VOICE'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    voiceChat.toggleSpeakerMute();
                  }}
                  className={`px-1.5 py-0.5 rounded border text-[9px] font-bold cursor-pointer ${
                    voiceState.speakerMuted
                      ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                      : voiceState.remoteSpeaking
                        ? 'bg-sky-500/30 border-sky-400 text-sky-200 animate-pulse'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                  title={voiceState.speakerMuted ? 'Unmute Opponent Voice' : 'Mute Opponent Voice'}
                >
                  {voiceState.speakerMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setMpUnreadChat(0);
                    setShowMpChatDrawer(v => !v);
                  }}
                  className="relative px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[9px] font-black font-athletic text-sky-300 flex items-center gap-1 cursor-pointer"
                  title="Open Room Chat"
                >
                  <MessageSquare className="w-3 h-3" />
                  <span>CHAT</span>
                  {!showMpChatDrawer && mpUnreadChat > 0 && (
                    <span className="px-1 rounded-full bg-sky-500 text-slate-950 text-[8px] font-mono font-black">
                      {mpUnreadChat}
                    </span>
                  )}
                </button>
              </div>
            </div>
          )}

          {isMp && showMpChatDrawer && !isPaused && (
            <div className="pointer-events-auto w-72 sm:w-80 p-2.5 rounded-xl bg-slate-950/95 border border-sky-500/50 shadow-2xl space-y-2">
              <div className="flex items-center justify-between text-[10px] font-pixel text-sky-300">
                <span>ROOM CHAT</span>
                <button
                  type="button"
                  onClick={() => setShowMpChatDrawer(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  CLOSE
                </button>
              </div>
              <div className="max-h-32 overflow-y-auto space-y-1 text-[11px] pr-1">
                {mpRoomMsgs.length === 0 ? (
                  <div className="text-slate-500 italic text-center py-2">No messages yet...</div>
                ) : (
                  mpRoomMsgs.slice(-15).map((m) => (
                    <div key={m.id} className="bg-slate-900/90 rounded px-2 py-1">
                      <span className="font-bold text-amber-300 mr-1.5">{m.callsign}:</span>
                      <span className="text-slate-100 break-words">{m.text}</span>
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = mpRoomDraft.trim();
                  if (!text) return;
                  mpClient.sendRoomChat(text);
                  setMpRoomDraft('');
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={mpRoomDraft}
                  onChange={(e) => setMpRoomDraft(e.target.value)}
                  maxLength={160}
                  placeholder="Type message..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none focus:border-sky-400"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-[10px] cursor-pointer"
                >
                  SEND
                </button>
              </form>
            </div>
          )}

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
        <div className="sm:hidden absolute bottom-2 left-2 flex items-center gap-1.5 pointer-events-none z-10">
          <div className="px-2.5 py-1 rounded bg-slate-950/85 border border-slate-700 text-amber-300 font-pixel text-[8px] tabular-nums">
            {displayDown}{downSuffix} &amp; {matchState.distance} · {yardStr}
          </div>
          {env && (
            <div className="px-2 py-1 rounded bg-slate-950/85 border border-slate-700 text-sky-200 font-athletic font-bold text-[10px] flex items-center gap-1 tabular-nums">
              <WeatherBadgeIcon className="w-3 h-3 text-sky-300" />
              <span>{env.windSpeedMph}MPH {windArrow}</span>
            </div>
          )}
        </div>

        {matchState.simulatingGame && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-pixel text-[10px] shadow-2xl border-2 border-amber-200 animate-pulse pointer-events-none">
            SIMULATING GAME · Q{matchState.quarter} {clockStr}
          </div>
        )}

        {matchState.twoMinuteWarningBanner && !matchState.simulatingGame && !isPaused && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-pixel text-[10px] shadow-2xl border-2 border-white pointer-events-none">
            ⏱ {matchState.twoMinuteWarningBanner} · CLOCK STOPPED
          </div>
        )}

        {matchState.phase === 'KICK_METER' && !isPaused && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-2 rounded-xl bg-slate-950/92 border-2 border-amber-400/80 shadow-2xl">
            <div className="text-left">
              <div className="text-[9px] font-pixel text-amber-400 tracking-wider">
                {isMp && !isUserOffense
                  ? 'OPPONENT KICKING'
                  : `STAGE ${matchState.kickMeterState?.stage === 'POWER' ? '2/2 · POWER' : '1/2 · AIM'}`}
              </div>
              <div className="text-[11px] font-bold text-slate-200">
                {isMp && !isUserOffense
                  ? 'Waiting on opponent kick attempt...'
                  : matchState.kickMeterState?.stage === 'POWER'
                    ? 'Tap in green zone for clean kick power'
                    : 'Tap to lock aim into wind-adjusted target'}
              </div>
            </div>
            {(!isMp || isUserOffense) && (
              <button
                type="button"
                onPointerDown={e => {
                  e.stopPropagation();
                  engineRef.current?.handleKickMeterPress();
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black font-athletic text-xs tracking-wider shadow cursor-pointer shrink-0"
              >
                {matchState.kickMeterState?.stage === 'POWER' ? 'KICK!' : 'LOCK AIM'}
              </button>
            )}
          </div>
        )}

        {/* Post-Skip Simulated Drive Summary Banner */}
        {activeSkipBanner && !matchState.simulatingGame && !isPaused && (
          <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 max-w-md w-[92%] sm:w-auto px-4 py-2.5 rounded-xl bg-slate-950/94 border-2 border-amber-400 shadow-2xl flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[9px] font-pixel text-amber-400 tracking-wider uppercase">
                SKIP {activeSkipBanner.kind} SUMMARY
              </div>
              <div className="text-xs sm:text-sm font-black font-athletic text-white truncate mt-0.5">
                {activeSkipBanner.title}
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                {activeSkipBanner.detail}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDismissedSkipId(activeSkipBanner.id)}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200 shrink-0 cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        {/* Independent Floating Thumbstick + Always-On Stiff Arm / Roll Out + Action Controls */}
        {matchState.phase === 'PLAY_ACTIVE' && !matchState.replayState?.active && !isPaused && !matchState.simulatingGame && (
          <>
            {renderVirtualThumbstickControl()}
            {showOnScreenControls ? renderIndividuallyPositionedButtons() : renderAlwaysOnControls()}
          </>
        )}

        {/* Interactive First-Career-Game Live Walkthrough Guide */}
        {showLiveFieldGuide && !isPaused && !matchState.simulatingGame && (
          <FirstCareerGuideOverlay
            matchState={matchState}
            onFinishGuide={() => {
              setShowLiveFieldGuide(false);
              onCompleteFirstGameGuide?.();
            }}
          />
        )}

        {/* Coin Flip Overlay (Start of Game & Overtime) */}
        {matchState.phase === 'COIN_FLIP' && matchState.coinFlip && !isPaused && (
          <div className="absolute inset-0 bg-slate-950/82 backdrop-blur-sm z-40 flex items-center justify-center p-4">
            <div className="retro-panel bg-slate-900 border-2 border-amber-400/80 rounded-2xl p-5 sm:p-6 max-w-md w-full text-center shadow-2xl">
              <div className="text-[10px] font-pixel text-amber-400 tracking-widest uppercase mb-1">
                {matchState.coinFlip.context === 'OVERTIME' ? 'OVERTIME COIN TOSS' : 'OPENING COIN TOSS'}
              </div>
              <h2 className="text-lg sm:text-xl font-black font-athletic text-white uppercase tracking-wide">
                {matchState.awayTeam.abbreviation} @ {matchState.homeTeam.abbreviation}
              </h2>
              <p className="text-xs sm:text-sm text-amber-200 font-athletic font-bold mt-1.5 min-h-[20px]">
                {matchState.lastPlayResultText}
              </p>

              <div className="my-5 flex justify-center">
                <div
                  className={`w-20 h-20 rounded-full border-4 border-amber-300 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 shadow-lg flex flex-col items-center justify-center text-slate-950 font-black select-none ${
                    matchState.coinFlip.stage === 'FLIPPING' ? 'animate-spin' : ''
                  }`}
                >
                  <Coins className="w-7 h-7 mb-0.5" />
                  <span className="font-pixel text-[8px] tracking-wider">
                    {matchState.coinFlip.stage === 'FLIPPING'
                      ? 'FLIP'
                      : matchState.coinFlip.coinResult || 'TOSS'}
                  </span>
                </div>
              </div>

              {matchState.coinFlip.stage === 'CALL' && (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.callCoinFlip('HEADS')}
                    className="min-h-[48px] px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black font-athletic text-sm tracking-wider shadow-lg border-2 border-amber-200 cursor-pointer"
                  >
                    CALL HEADS
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.callCoinFlip('TAILS')}
                    className="min-h-[48px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-black font-athletic text-sm tracking-wider shadow-lg border-2 border-amber-400/60 cursor-pointer"
                  >
                    CALL TAILS
                  </button>
                </div>
              )}

              {matchState.coinFlip.stage === 'FLIPPING' && (
                <div className="text-xs font-pixel text-slate-300 tracking-wider animate-pulse">
                  REFEREE FLIPPING COIN...
                </div>
              )}

              {matchState.coinFlip.stage === 'CHOOSE' && (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.chooseCoinFlipAction('RECEIVE')}
                    className="min-h-[48px] px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black font-athletic text-sm tracking-wider shadow-lg border-2 border-emerald-200 cursor-pointer"
                  >
                    RECEIVE KICKOFF
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.chooseCoinFlipAction('KICK')}
                    className="min-h-[48px] px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black font-athletic text-sm tracking-wider shadow-lg border-2 border-sky-200 cursor-pointer"
                  >
                    KICK TO OPPONENT
                  </button>
                </div>
              )}

              {matchState.coinFlip.stage === 'DONE' && (
                <div className="text-xs font-pixel text-emerald-300 tracking-wider">
                  SETTING UP KICKOFF...
                </div>
              )}
            </div>
          </div>
        )}

        {/* Offense Pro Play Designer Studio */}
        {matchState.phase === 'PRE_PLAY' && matchState.isDrawingCustomRoutes && (
          <div className="retro-panel absolute bottom-2 sm:bottom-4 left-2 sm:left-4 right-2 sm:right-4 flex flex-col gap-2 bg-slate-950/95 border-2 border-emerald-400/85 rounded-xl px-3.5 py-2.5 z-20 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Pencil className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="text-[9px] sm:text-[10px] font-pixel text-emerald-400">
                  PRO OFFENSE STUDIO
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['SHOTGUN', 'I_FORMATION', 'SINGLEBACK'] as const).map(fmt => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => engineRef.current?.setDesignerFormation(fmt)}
                    className={`px-2 py-1 rounded text-[10px] font-bold border ${
                      (matchState.selectedPlay.formation || 'SHOTGUN') === fmt
                        ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                  >
                    {fmt === 'I_FORMATION' ? 'I-FORM' : fmt}
                  </button>
                ))}
                <span className="text-slate-600">|</span>
                {(['NONE', 'WR1', 'WR2', 'TE', 'WR3'] as const).map(m => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => engineRef.current?.setDesignerMotion(m)}
                    className={`px-2 py-1 rounded text-[10px] font-bold border ${
                      (matchState.selectedPlay.motionTarget || 'NONE') === m
                        ? 'bg-sky-400 text-slate-950 border-sky-200'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                  >
                    {m === 'NONE' ? 'NO MOT' : `MOT ${m}`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleDesignerPlayAction()}
                  className={`px-2 py-1 rounded text-[10px] font-bold border ${
                    matchState.selectedPlay.isPlayAction
                      ? 'bg-amber-400 text-slate-950 border-amber-200'
                      : 'bg-slate-900 text-slate-300 border-slate-700'
                  }`}
                >
                  PA FAKE
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.flipSelectedPlay()}
                  className={`px-2 py-1 rounded text-[10px] font-bold border ${
                    matchState.playFlipped
                      ? 'bg-sky-500 text-slate-950 border-sky-300'
                      : 'bg-slate-900 text-slate-300 border-slate-700'
                  }`}
                >
                  FLIP
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['WR1', 'WR2', 'TE', 'WR3'] as const).map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => { audio.playClick(); setDesignerReceiverIdx(idx); }}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-black border ${
                      designerReceiverIdx === idx
                        ? 'bg-amber-400 text-slate-950 border-white'
                        : 'bg-slate-900 text-amber-300 border-amber-500/40'
                    }`}
                  >
                    {label}
                  </button>
                ))}
                <span className="text-[10px] text-slate-400 hidden md:inline">Route:</span>
                {(['STREAK', 'SLANT', 'OUT', 'POST', 'CORNER', 'CURL', 'DRAG', 'WHEEL', 'SCREEN'] as PlayRouteType[]).map(rt => (
                  <button
                    key={rt}
                    type="button"
                    onClick={() => engineRef.current?.setDesignerReceiverRoute(designerReceiverIdx, rt)}
                    className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-200"
                  >
                    {rt}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => engineRef.current?.undoLastCustomRoute()}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 border border-slate-700"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.clearCustomRoutes()}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 border border-slate-700"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!engineRef.current) return;
                    const snap = engineRef.current.getDesignedPlaySnapshot();
                    const updated = saveCustomOffensePlay(snap, undefined, slotId);
                    setCustomOffensePlays(updated);
                    setSavedPlayFeedback(true);
                    audio.playSelect();
                    window.setTimeout(() => setSavedPlayFeedback(false), 1600);
                  }}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-indigo-900/90 hover:bg-indigo-800 text-indigo-100 text-xs font-bold flex items-center gap-1 border border-indigo-500/60"
                  title="Save designed play to your Saved tab"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>{savedPlayFeedback ? 'Saved!' : 'Save'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.commitCustomRoutes(false)}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Apply</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.commitCustomRoutes(true)}
                  className="min-h-[38px] px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs tracking-wider font-athletic retro-btn-primary"
                >
                  APPLY &amp; SNAP
                </button>
              </div>
            </div>
            {customOffensePlays.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[10px] text-indigo-300 font-bold">Saved Plays:</span>
                {customOffensePlays.map(preset => (
                  <div key={preset.id} className="inline-flex items-center rounded-md bg-slate-900 border border-indigo-500/45 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => engineRef.current?.loadPlayIntoDesigner(preset.play)}
                      className="px-2 py-0.5 text-[10px] font-bold text-indigo-200 hover:bg-indigo-900/60"
                    >
                      {preset.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audio.playClick();
                        setCustomOffensePlays(deleteCustomOffensePlay(preset.id, slotId));
                      }}
                      className="px-1 py-0.5 text-slate-500 hover:text-rose-400 border-l border-slate-800"
                      title="Delete saved play"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="text-[10px] text-slate-400">
              Tap a preset route above OR drag your finger straight from any yellow receiver node (<strong className="text-amber-300">WR1 / WR2 / TE / WR3</strong>) on the turf.
            </div>
          </div>
        )}

        {/* Defense Pro Play Designer Studio */}
        {matchState.phase === 'PRE_PLAY' && matchState.isDesigningDefense && (() => {
          const cfg: CustomDefenseSchemeConfig = matchState.customDefenseConfig || {
            scheme: matchState.defensiveScheme || 'COVER_2_ZONE',
            coverageDepth: 'BALANCED',
            shadeDirection: 'BALANCED',
            qbSpyEnabled: false,
            blitzLanes: [],
            zoneDrops: []
          };
          const studioSchemes: { id: DefensiveScheme; label: string }[] = [
            { id: 'COVER_1_PRESS', label: 'COV 1' },
            { id: 'COVER_2_ZONE', label: 'COV 2' },
            { id: 'COVER_3_SKY', label: 'COV 3' },
            { id: 'TAMPA_2', label: 'TAMPA 2' },
            { id: 'QUARTERS_4', label: 'QTRS 4' },
            { id: 'NICKEL_BLITZ', label: 'BLITZ' },
            { id: 'FIRE_ZONE_BLITZ', label: 'FIRE ZN' },
            { id: 'ZERO_BLITZ', label: 'COV 0' },
            { id: 'GOAL_LINE', label: 'GOAL LN' },
            { id: 'PREVENT_DEEP', label: 'PREVENT' }
          ];
          return (
            <div className="retro-panel absolute bottom-2 sm:bottom-4 left-2 sm:left-4 right-2 sm:right-4 flex flex-col gap-2 bg-slate-950/95 border-2 border-cyan-400/85 rounded-xl px-3.5 py-2.5 z-20 shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Shield className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span className="text-[9px] sm:text-[10px] font-pixel text-cyan-300">
                    PRO DEFENSE STUDIO
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {studioSchemes.map(sc => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => engineRef.current?.updateDefenseDesignerConfig({ scheme: sc.id })}
                      className={`px-2 py-1 rounded text-[10px] font-bold border ${
                        cfg.scheme === sc.id
                          ? 'bg-cyan-400 text-slate-950 border-white'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['PRESS', 'BALANCED', 'CUSHION'] as const).map(d => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => engineRef.current?.updateDefenseDesignerConfig({ coverageDepth: d })}
                      className={`px-2 py-1 rounded text-[10px] font-bold border ${
                        cfg.coverageDepth === d
                          ? 'bg-sky-400 text-slate-950 border-white'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                  <span className="text-slate-600">|</span>
                  {(['INSIDE', 'BALANCED', 'OUTSIDE'] as const).map(sh => (
                    <button
                      key={sh}
                      type="button"
                      onClick={() => engineRef.current?.updateDefenseDesignerConfig({ shadeDirection: sh })}
                      className={`px-2 py-1 rounded text-[10px] font-bold border ${
                        cfg.shadeDirection === sh
                          ? 'bg-indigo-400 text-slate-950 border-white'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {sh === 'BALANCED' ? 'SHADE BAL' : `SHADE ${sh}`}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => engineRef.current?.updateDefenseDesignerConfig({ qbSpyEnabled: !cfg.qbSpyEnabled })}
                    className={`px-2 py-1 rounded text-[10px] font-bold border flex items-center gap-1 ${
                      cfg.qbSpyEnabled
                        ? 'bg-amber-400 text-slate-950 border-white'
                        : 'bg-slate-900 text-amber-300 border-slate-700'
                    }`}
                  >
                    <Crosshair className="w-3 h-3" />
                    <span>QB SPY</span>
                  </button>
                  <span className="text-slate-600">|</span>
                  <button
                    type="button"
                    onClick={() => { setDefDrawKind('BLITZ'); engineRef.current?.setDefenseDesignerKind('BLITZ'); }}
                    className={`px-2 py-1 rounded text-[10px] font-black border ${
                      defDrawKind === 'BLITZ'
                        ? 'bg-rose-500 text-white border-rose-200'
                        : 'bg-slate-900 text-rose-300 border-slate-700'
                    }`}
                  >
                    DRAW BLITZ
                  </button>
                  <button
                    type="button"
                    onClick={() => { setDefDrawKind('ZONE'); engineRef.current?.setDefenseDesignerKind('ZONE'); }}
                    className={`px-2 py-1 rounded text-[10px] font-black border ${
                      defDrawKind === 'ZONE'
                        ? 'bg-cyan-500 text-slate-950 border-cyan-200'
                        : 'bg-slate-900 text-cyan-300 border-slate-700'
                    }`}
                  >
                    DRAW ZONE
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.undoCustomDefense()}
                    className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 border border-slate-700"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Undo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.clearCustomDefense()}
                    className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 border border-slate-700"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.commitCustomDefense(false)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Apply</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.commitCustomDefense(true)}
                    className="min-h-[38px] px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs tracking-wider font-athletic retro-btn-primary"
                  >
                    APPLY &amp; SNAP
                  </button>
                </div>
              </div>
              <div className="text-[10px] text-slate-400">
                Choose Blitz or Zone draw mode and drag from any blue defender on the turf to assign custom rush lanes or zone drops.
              </div>
            </div>
          );
        })()}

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

        {/* Top-Right On-Field Pre-Snap Controls & Auto-Coach Situational Call */}
        {matchState.phase === 'PRE_PLAY' && !matchState.isDrawingCustomRoutes && !matchState.isDesigningDefense && !matchState.replayState?.active && !isPaused && (
          <div className="absolute top-2 right-2 z-20 max-w-[calc(100%-1rem)] flex flex-col items-end gap-1 pointer-events-none">
            <div className="bg-slate-950/95 border border-slate-700/90 rounded-xl px-2.5 py-1.5 shadow-xl pointer-events-auto">
              {renderPrePlayBarContent()}
            </div>
            {matchState.autoCoachCall && isUserOffense && (
              <button
                type="button"
                disabled={mpOffLocked}
                onClick={handleAutoCoach}
                title="Tap to let Auto Coach dial up another strength-matched play"
                className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/90 hover:bg-slate-900 border border-amber-500/40 text-[10px] font-athletic font-bold text-slate-200 shadow max-w-full cursor-pointer disabled:opacity-60"
              >
                <Cpu className="w-3 h-3 text-amber-400 shrink-0" />
                <span className="text-amber-300 shrink-0">COACH:</span>
                <span className="truncate max-w-[230px] sm:max-w-[340px]">{matchState.autoCoachCall.reason}</span>
              </button>
            )}
          </div>
        )}

        {/* Playbook Modal Drawer (ALL, FAV, RECENT & Categories) */}
        {showPlaybook && (
          <div className="absolute inset-0 bg-slate-950/96 flex flex-col p-4 sm:p-6 z-20 overflow-y-auto touch-pan-y">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-slate-800 max-w-5xl w-full mx-auto">
              <div>
                <h3 className="text-sm sm:text-base font-black text-amber-400 font-pixel tracking-wide">
                  OFFENSIVE PLAYBOOK ({filteredPlays.length} PLAYS)
                </h3>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {([
                    { id: 'ALL', label: 'ALL' },
                    { id: 'FAV', label: `★ FAV (${playbookPrefs.favoriteOffenseIds.length})` },
                    { id: 'SAVED', label: `SAVED (${customOffensePlays.length})` },
                    { id: 'RECENT', label: `RECENT (${playbookPrefs.recentOffenseIds.length})` },
                    { id: 'PASS', label: 'PASS' },
                    { id: 'RUN', label: 'RUN' },
                    { id: 'PA', label: 'PA' },
                    { id: 'QUICK', label: 'QUICK' }
                  ] as const).map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => { audio.playClick(); setPlaybookFilter(tab.id); }}
                      className={`min-h-[40px] px-3 py-1 rounded-md text-[10px] font-pixel transition flex items-center gap-1 ${
                        playbookFilter === tab.id
                          ? 'bg-amber-400 text-slate-950 font-bold'
                          : 'bg-slate-900 text-slate-300 border border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {tab.id === 'RECENT' && <Clock className="w-3 h-3" />}
                      {tab.id === 'SAVED' && <Bookmark className="w-3 h-3" />}
                      <span>{tab.label}</span>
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
            {filteredPlays.length === 0 ? (
              <div className="max-w-md mx-auto my-auto text-center py-12 px-4">
                <p className="text-sm font-bold text-slate-300">
                  {playbookFilter === 'FAV'
                    ? 'No favorite offensive plays yet. Tap the ★ star on any play to pin it here.'
                    : playbookFilter === 'SAVED'
                      ? 'No saved custom plays yet. Open Design in pre-play and tap Save to keep your custom plays here.'
                      : 'No recently called offensive plays in this session yet.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-4 max-w-5xl w-full mx-auto pb-4">
                {filteredPlays.map(play => {
                  const isFav = playbookPrefs.favoriteOffenseIds.includes(play.id);
                  return (
                    <div
                      key={play.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleSelectPlay(play)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') handleSelectPlay(play);
                      }}
                      className={`relative p-3 rounded-lg text-left transition cursor-pointer ${
                        matchState.selectedPlay.id === play.id
                          ? 'retro-card-gold'
                          : 'retro-card hover:border-slate-500'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          audio.playClick();
                          setPlaybookPrefs(toggleFavoriteOffensePlay(play.id, slotId));
                        }}
                        aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                        className={`absolute top-2 right-2 z-10 w-7 h-7 rounded-md flex items-center justify-center border transition ${
                          isFav
                            ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                            : 'bg-slate-900/90 border-slate-700 text-slate-400 hover:text-amber-300'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
                      </button>
                      <PlayRouteDiagram play={play} />
                      <div className="flex items-center justify-between gap-1 pr-7">
                        <div className="text-[9px] sm:text-[10px] text-amber-400 font-pixel">
                          {play.type} · {play.formation}
                        </div>
                        {play.isAlwaysWorks && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-pixel text-[8px] font-black">
                            ALWAYS WORKS
                          </span>
                        )}
                      </div>
                      <div className="font-bold text-white text-xs sm:text-sm mt-0.5 font-athletic">{play.name}</div>
                      <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 line-clamp-2">{play.description}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Defensive Playbook Modal Drawer (18 Schemes, Recent & Favorited) */}
        {showDefPlaybook && (
          <div className="absolute inset-0 bg-slate-950/96 flex flex-col p-4 sm:p-6 z-20 overflow-y-auto touch-pan-y">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-slate-800 max-w-5xl w-full mx-auto">
              <div>
                <h3 className="text-sm sm:text-base font-black text-sky-400 font-pixel tracking-wide flex items-center gap-2">
                  <Shield className="w-4 h-4" />
                  <span>DEFENSIVE PLAYBOOK ({filteredDefSchemes.length} SCHEMES)</span>
                </h3>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {([
                    { id: 'ALL', label: 'ALL' },
                    { id: 'FAV', label: `★ FAV (${playbookPrefs.favoriteDefenseIds.length})` },
                    { id: 'RECENT', label: `RECENT (${playbookPrefs.recentDefenseIds.length})` },
                    { id: 'MAN', label: 'MAN' },
                    { id: 'ZONE', label: 'ZONE' },
                    { id: 'BLITZ', label: 'BLITZ' },
                    { id: 'GOAL_LINE', label: 'GOAL LINE' }
                  ] as const).map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => { audio.playClick(); setDefFilter(tab.id); }}
                      className={`min-h-[40px] px-3 py-1 rounded-md text-[10px] font-pixel transition flex items-center gap-1 ${
                        defFilter === tab.id
                          ? 'bg-sky-400 text-slate-950 font-bold'
                          : 'bg-slate-900 text-slate-300 border border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {tab.id === 'RECENT' && <Clock className="w-3 h-3" />}
                      <span>{tab.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <button
                onClick={() => setShowDefPlaybook(false)}
                className="retro-btn-dark min-h-[44px] px-4 py-2 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-semibold"
              >
                Close
              </button>
            </div>
            {filteredDefSchemes.length === 0 ? (
              <div className="max-w-md mx-auto my-auto text-center py-12 px-4">
                <p className="text-sm font-bold text-slate-300">
                  {defFilter === 'FAV'
                    ? 'No favorite defensive plays yet. Tap the ★ star on any scheme to pin it here.'
                    : 'No recently called defensive plays yet.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 mt-4 max-w-5xl w-full mx-auto pb-4">
                {filteredDefSchemes.map(sc => {
                  const isSelected = matchState.defensiveScheme === sc.id;
                  const isFav = playbookPrefs.favoriteDefenseIds.includes(sc.id);
                  const roleTag =
                    ['NICKEL_BLITZ', 'DOUBLE_A_GAP', 'CORNER_CAT_BLITZ', 'FIRE_ZONE_BLITZ', 'ZERO_BLITZ'].includes(sc.id)
                      ? 'BLITZ'
                      : sc.id === 'GOAL_LINE'
                        ? 'RUN STOP'
                        : ['COVER_1_PRESS', 'COVER_1_ROBBER', 'COVER_2_MAN'].includes(sc.id)
                          ? 'MAN PRESS'
                          : 'ZONE SHELL';
                  return (
                    <div
                      key={sc.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        audio.playSelect();
                        engineRef.current?.setDefensiveScheme(sc.id);
                        setPlaybookPrefs(recordRecentDefenseScheme(sc.id, slotId));
                        setShowDefPlaybook(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          audio.playSelect();
                          engineRef.current?.setDefensiveScheme(sc.id);
                          setPlaybookPrefs(recordRecentDefenseScheme(sc.id, slotId));
                          setShowDefPlaybook(false);
                        }
                      }}
                      className={`relative p-3 rounded-lg text-left transition cursor-pointer ${
                        isSelected
                          ? 'bg-sky-950/80 border-2 border-sky-400 shadow-lg'
                          : 'retro-card hover:border-sky-500/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          audio.playClick();
                          setPlaybookPrefs(toggleFavoriteDefenseScheme(sc.id, slotId));
                        }}
                        aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                        className={`absolute top-2 right-2 z-10 w-7 h-7 rounded-md flex items-center justify-center border transition ${
                          isFav
                            ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                            : 'bg-slate-900/90 border-slate-700 text-slate-400 hover:text-amber-300'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
                      </button>
                      <DefPlayDiagram scheme={sc.id} />
                      <div className="flex items-center justify-between gap-1 pr-7">
                        <div className="text-[9px] text-sky-400 font-pixel">{roleTag}</div>
                        {isSelected && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-400 text-slate-950 font-pixel text-[8px] font-black">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <div className="font-bold text-white text-xs sm:text-sm mt-0.5 font-athletic">{sc.label}</div>
                      <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 line-clamp-2">{sc.desc}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Extra Point Choice Overlay */}
        {matchState.phase === 'EXTRA_POINT_CHOICE' && (
          <div className="absolute inset-0 bg-[#050811]/88 backdrop-blur-xs flex flex-col items-center justify-center p-4 sm:p-6 z-30 text-center">
            <div className="bg-[#0a1120] border border-slate-700/85 rounded-2xl p-6 max-w-lg w-full shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
              <div className="text-[10px] sm:text-xs font-pixel text-emerald-400 tracking-widest mb-2">
                TOUCHDOWN CONVERSION
              </div>
              <h2 className="text-xl sm:text-2xl font-black font-athletic text-white tracking-wide mb-5">
                {isMp && !isUserOffense ? 'OPPONENT CHOOSING CONVERSION...' : 'CHOOSE CONVERSION PLAY'}
              </h2>
              {(!isMp || isUserOffense) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                  <button
                    type="button"
                    onClick={() => {
                      audio.playSelect();
                      engineRef.current?.chooseExtraPoint('PAT');
                    }}
                    className="group min-h-[76px] p-4 rounded-xl bg-[#111b30] hover:bg-[#16233d] border border-amber-400/70 hover:border-amber-300 transition flex flex-col justify-between cursor-pointer active:scale-[0.98]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-athletic font-black text-base text-white group-hover:text-amber-300">
                        KICK PAT
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-athletic font-black text-xs tabular-nums">
                        +1 PT
                      </span>
                    </div>
                    <span className="text-xs text-slate-300 mt-1.5">
                      High-percentage kick through the uprights.
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audio.playSelect();
                      engineRef.current?.chooseExtraPoint('TWO_PT');
                    }}
                    className="group min-h-[76px] p-4 rounded-xl bg-[#111b30] hover:bg-[#16233d] border border-emerald-500/70 hover:border-emerald-400 transition flex flex-col justify-between cursor-pointer active:scale-[0.98]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-athletic font-black text-base text-white group-hover:text-emerald-300">
                        GO FOR 2
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 font-athletic font-black text-xs tabular-nums">
                        +2 PTS
                      </span>
                    </div>
                    <span className="text-xs text-slate-300 mt-1.5">
                      Run or pass from the 2-yard line for double points.
                    </span>
                  </button>
                </div>
              )}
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
              <div className="flex items-center justify-center gap-3 mb-4">
                <TeamLogo team={matchState.awayTeam} size={32} />
                <h2 className="text-2xl sm:text-3xl font-black font-athletic text-white tabular-nums">
                  {matchState.awayTeam.abbreviation} {matchState.awayScore} — {matchState.homeTeam.abbreviation} {matchState.homeScore}
                </h2>
                <TeamLogo team={matchState.homeTeam} size={32} />
              </div>
              {matchState.teamStats && (
                <div className="retro-card rounded-xl p-3 mb-5 grid grid-cols-3 gap-2 text-xs tabular-nums">
                  <div className="text-left font-bold text-slate-400">
                    <div className="text-[10px] text-slate-500 mb-1">TEAM</div>
                    <div className="text-white">{matchState.isUserHome ? matchState.homeTeam.abbreviation : matchState.awayTeam.abbreviation} (YOU)</div>
                    <div className="text-slate-300 mt-1">{matchState.isUserHome ? matchState.awayTeam.abbreviation : matchState.homeTeam.abbreviation} ({isMp ? 'OPPONENT' : 'CPU'})</div>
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
              {isMp && !matchState.multiplayer?.isHost ? (
                <div className="min-h-[48px] px-6 py-3 rounded-xl bg-slate-800 border border-amber-400/50 text-amber-200 font-black font-athletic text-xs sm:text-sm flex items-center justify-center">
                  WAITING FOR HOST TO START 2ND HALF...
                </div>
              ) : (
                <button
                  onClick={() => engineRef.current?.resumeFromHalftime()}
                  className="min-h-[48px] px-8 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black font-athletic text-sm retro-btn-primary"
                >
                  START 2ND HALF
                </button>
              )}
            </div>
          </div>
        )}

        {/* Pause Modal — Includes Standard Timeouts, Play A Timeout (Custom Route), Challenges & Home Menu Exit */}
        {isPaused && (
          <div className="absolute inset-0 bg-slate-950/92 flex flex-col items-center justify-center z-30 p-4 overflow-y-auto touch-pan-y">
            <div className="retro-panel bg-slate-900 border-2 border-slate-700 rounded-2xl p-5 flex flex-col items-center gap-3 max-w-sm w-full">
              <h2 className="text-xl sm:text-2xl font-bold font-pixel text-amber-400">
                {isMp ? 'ONLINE MENU' : 'GAME PAUSED'}
              </h2>
              <div className="text-xs text-slate-300 font-mono flex flex-wrap items-center justify-center gap-3 tabular-nums">
                <span>Timeouts: <strong className="text-amber-300">{userTimeoutsLeft}/3</strong></span>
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
                <div className="text-amber-400 font-pixel text-[9px] mb-1">TOUCH &amp; GESTURE CONTROLS</div>
                <div><strong className="text-white">Pass:</strong> Pull back &amp; release on turf or tap <span className="text-amber-300 font-bold">WR1 / WR2 / TE / WR3</span></div>
                <div><strong className="text-white">Run / Defend:</strong> Drag thumbstick or touch anywhere on field to steer &amp; sprint</div>
                <div><strong className="text-white">Juke / Stiff Arm:</strong> Swipe Up/Down to juke · Swipe Back &amp; Forth or tap <span className="text-orange-300 font-bold">STIFF ARM</span></div>
                <div><strong className="text-white">Dive / Hurdle / Defense:</strong> Tap <span className="text-sky-300 font-bold">SLIDE/DIVE · HURDLE · SWITCH · SHED · HIT</span></div>
                <div><strong className="text-white">Kicks:</strong> Two-tap meter — <span className="text-amber-300 font-bold">1/2 Lock Aim</span> then <span className="text-emerald-300 font-bold">2/2 Set Power</span></div>
              </div>

              {/* Coaching Utility: Skip Offense / Skip Defense / Simulate Whole Game (Single-player only) */}
              {!isMp && (
                <div className="grid grid-cols-3 gap-2 w-full">
                  <button
                    disabled={!canSkipOffense}
                    onClick={() => {
                      audio.playClick();
                      if (engineRef.current?.skipOffensePlay()) {
                        setIsPaused(false);
                        saveLiveSnapshot();
                      }
                    }}
                    className="min-h-[44px] py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 font-bold text-[11px] hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
                    title={canSkipOffense ? 'Simulate the current offensive drive and jump to defense' : 'Available when you are on offense'}
                  >
                    SKIP OFFENSE
                  </button>
                  <button
                    disabled={!canSkipDefense}
                    onClick={() => {
                      audio.playClick();
                      if (engineRef.current?.skipDefensePlay()) {
                        setIsPaused(false);
                        saveLiveSnapshot();
                      }
                    }}
                    className="min-h-[44px] py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 font-bold text-[11px] hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
                    title={canSkipDefense ? 'Simulate the current defensive possession and jump back to offense' : 'Available when you are on defense'}
                  >
                    SKIP DEFENSE
                  </button>
                  <button
                    onClick={() => {
                      audio.playClick();
                      if (engineRef.current?.simulateWholeGame()) {
                        setIsPaused(false);
                      }
                    }}
                    className="min-h-[44px] py-2.5 rounded-lg bg-amber-500/20 border border-amber-400/60 text-amber-300 font-bold text-[11px] hover:bg-amber-500/30"
                    title="Simulate the rest of the whole game to the final whistle"
                  >
                    SIMULATE GAME
                  </button>
                </div>
              )}
              <div className="flex flex-col gap-2.5 w-full">
                <button
                  onClick={togglePause}
                  className="min-h-[44px] py-2.5 rounded-lg bg-amber-400 text-slate-950 font-black text-sm tracking-wide font-athletic hover:bg-amber-300 retro-btn-primary"
                >
                  {isMp ? 'Return to Match' : 'Resume Match'}
                </button>

                {matchState.phase !== 'HALFTIME' && matchState.phase !== 'GAME_OVER' && matchState.phase !== 'ENDING_CELEBRATION' && (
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

                    {!isMp && (
                      <button
                        onClick={() => openSubModal(false)}
                        className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-lg bg-slate-900 border border-emerald-500/50 text-emerald-300 font-bold text-xs hover:bg-slate-800 cursor-pointer"
                      >
                        <ArrowLeftRight className="w-4 h-4" />
                        <span>Sub Players (Free · Unlimited)</span>
                      </button>
                    )}

                    {!isMp && (isUserOffense ? (
                      <button
                        onClick={() => {
                          const ok = engineRef.current?.enterPlayTimeoutDrawMode();
                          if (ok) setIsPaused(false);
                        }}
                        className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-lg bg-emerald-600/25 border border-emerald-400/60 text-emerald-300 font-bold text-xs hover:bg-emerald-600/40"
                      >
                        <Pencil className="w-4 h-4" />
                        <span>Offense Play Designer</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          const ok = engineRef.current?.enterDefenseDesigner();
                          if (ok) setIsPaused(false);
                        }}
                        className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-lg bg-cyan-600/25 border border-cyan-400/60 text-cyan-300 font-bold text-xs hover:bg-cyan-600/40"
                      >
                        <Shield className="w-4 h-4" />
                        <span>Defense Play Designer</span>
                      </button>
                    ))}
                  </>
                )}

                <button
                  onClick={() => {
                    audio.playClick();
                    onOpenGeneralSettings?.();
                  }}
                  className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-lg bg-slate-900 border border-amber-500/50 text-amber-300 font-bold text-xs hover:bg-slate-800"
                >
                  <Volume2 className="w-4 h-4 text-amber-400" />
                  <span>Audio &amp; Game Settings</span>
                </button>

                <button
                  onClick={() => {
                    audio.playClick();
                    onOpenControlsCustomizer?.();
                  }}
                  className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-lg bg-slate-900 border border-sky-500/50 text-sky-300 font-bold text-xs hover:bg-slate-800"
                >
                  <Sliders className="w-4 h-4 text-sky-400" />
                  <span>Customize Controls &amp; Speed</span>
                </button>

                <button
                  onClick={toggleAudioMute}
                  className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 font-semibold text-xs hover:bg-slate-800"
                >
                  {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
                  <span>{isMuted ? 'Sound: Muted' : 'Sound: ON'}</span>
                </button>

                {isMp ? (
                  <button
                    onClick={() => {
                      audio.playClick();
                      if (!mpForfeitConfirm) {
                        setMpForfeitConfirm(true);
                        return;
                      }
                      voiceChat.stop();
                      mpClient.forfeit();
                      mpClient.leaveRoom();
                      onExit();
                    }}
                    className={`min-h-[44px] py-2.5 rounded-lg font-bold text-xs mt-1 flex items-center justify-center gap-2 border ${
                      mpForfeitConfirm
                        ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-300'
                        : 'bg-rose-950/70 hover:bg-rose-900 text-rose-200 border-rose-500/50'
                    }`}
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{mpForfeitConfirm ? 'Confirm Forfeit (Counts as Loss)' : 'Forfeit & Leave Match'}</span>
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      audio.playClick();
                      saveLiveSnapshot();
                      onExit();
                    }}
                    className="min-h-[44px] py-2.5 rounded-lg bg-slate-800 text-slate-200 font-semibold text-xs hover:bg-slate-700 retro-btn-dark mt-1"
                  >
                    Save &amp; Exit to Menu
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Mid-Game Player Substitution Modal (Always Free) */}
        {isPaused && showSubModal && (() => {
          const userTeam = matchState.isUserHome ? matchState.homeTeam : matchState.awayTeam;
          const activeStarters = userTeam.roster.filter(p => !p.isBenched && !p.injuryStatus);
          const benchPlayers = userTeam.roster.filter(p => p.isBenched && !p.injuryStatus);
          const selectedOut = activeStarters.find(p => p.id === subOutPlayerId) || null;
          const sortedBench = [...benchPlayers].sort((a, b) => {
            if (selectedOut) {
              const aMatch = a.position === selectedOut.position ? 1 : 0;
              const bMatch = b.position === selectedOut.position ? 1 : 0;
              if (aMatch !== bMatch) return bMatch - aMatch;
            }
            return b.overall - a.overall;
          });

          return (
            <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center z-40 p-4 overflow-y-auto touch-pan-y">
              <div className="retro-panel bg-slate-900 border-2 border-emerald-500/60 rounded-2xl p-5 max-w-lg w-full space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                  <div>
                    <div className="text-[10px] font-pixel text-emerald-400">MID-GAME SUBSTITUTION</div>
                    <h3 className="text-lg font-black font-athletic text-white">
                      {userTeam.abbreviation} · FREE LINEUP SWAP
                    </h3>
                  </div>
                  <button
                    onClick={() => {
                      audio.playClick();
                      closeSubModal(false);
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
                  >
                    {openedSubFromPrePlay ? 'Resume' : 'Back'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-pixel text-amber-400">1. SELECT STARTER OUT</div>
                    <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
                      {activeStarters.map(p => (
                        <button
                          key={p.id}
                          onClick={() => {
                            audio.playClick();
                            setSubOutPlayerId(p.id);
                          }}
                          className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between border transition ${
                            subOutPlayerId === p.id
                              ? 'bg-amber-400 text-slate-950 border-white font-black'
                              : 'bg-slate-950 text-slate-200 border-slate-800 hover:border-slate-600'
                          }`}
                        >
                          <span className="truncate">
                            <strong>{p.position}</strong> #{p.number} {p.firstName.charAt(0)}. {p.lastName}
                          </span>
                          <span className="font-mono text-[11px] font-bold shrink-0 ml-1">{p.overall}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[10px] font-pixel text-emerald-400">2. SELECT BENCH SUB IN</div>
                    <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
                      {sortedBench.length === 0 ? (
                        <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-400">
                          No healthy bench players available.
                        </div>
                      ) : (
                        sortedBench.map(p => (
                          <button
                            key={p.id}
                            disabled={!selectedOut}
                            onClick={() => {
                              if (!selectedOut) return;
                              const ok = engineRef.current?.substitutePlayer(selectedOut.id, p.id);
                              if (ok) {
                                closeSubModal(true);
                              }
                            }}
                            className="w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between bg-slate-950 hover:bg-emerald-900/50 text-slate-200 border border-slate-800 hover:border-emerald-400 disabled:opacity-45 transition"
                          >
                            <span className="truncate">
                              <strong className="text-emerald-300">{p.position}</strong> #{p.number} {p.firstName.charAt(0)}. {p.lastName}
                            </span>
                            <span className="font-mono text-[11px] font-bold text-amber-300 shrink-0 ml-1">{p.overall}</span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* End-of-Game Field Celebration Banner (Shows live celebrating sprites + fireworks before Final Score) */}
        {matchState.phase === 'ENDING_CELEBRATION' && (
          <div className="absolute bottom-4 inset-x-4 flex justify-center z-30 pointer-events-none">
            <div className="retro-panel bg-slate-950/92 border-2 border-amber-400 rounded-2xl px-5 py-3.5 max-w-lg w-full flex flex-wrap items-center justify-between gap-3 shadow-2xl pointer-events-auto">
              <div className="min-w-0">
                <div className="text-[10px] font-pixel text-amber-400 tracking-wider">
                  {matchState.homeScore === matchState.awayScore ? 'FINAL WHISTLE · TIE GAME' : 'FINAL WHISTLE · VICTORY CELEBRATION'}
                </div>
                <div className="text-base sm:text-lg font-black font-athletic text-white truncate">
                  {matchState.homeScore === matchState.awayScore
                    ? 'TIE GAME!'
                    : matchState.homeScore > matchState.awayScore
                      ? `${matchState.homeTeam.city} ${matchState.homeTeam.name} WIN!`
                      : `${matchState.awayTeam.city} ${matchState.awayTeam.name} WIN!`}
                  {' '}({matchState.awayTeam.abbreviation} {matchState.awayScore} — {matchState.homeTeam.abbreviation} {matchState.homeScore})
                </div>
              </div>
              {(!isMp || matchState.multiplayer?.isHost) && (
                <button
                  onClick={() => {
                    audio.playSelect();
                    engineRef.current?.finishEndGameCelebration();
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black font-athletic text-xs flex items-center gap-1.5 retro-btn-primary shrink-0"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>FINAL BOXSCORE</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Game Over Screen */}
        {matchState.phase === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-4 sm:p-6 z-40 text-center overflow-y-auto touch-pan-y">
            <div className="retro-panel bg-slate-900 border-2 border-amber-400/70 rounded-2xl p-5 sm:p-6 max-w-md w-full flex flex-col items-center">
              <Trophy className="w-8 h-8 sm:w-10 sm:h-10 text-amber-400 mb-2" />
              <div className="text-[10px] sm:text-xs font-pixel text-amber-400 tracking-widest mb-1">FINAL SCORE</div>
              <h1 className="text-2xl sm:text-3xl font-black font-athletic text-white mb-3 tabular-nums">
                {matchState.awayTeam.city} {matchState.awayScore} — {matchState.homeTeam.city} {matchState.homeScore}
              </h1>

              {isMp && mpEndedReason && (
                <div className="w-full px-3 py-1.5 rounded-lg bg-rose-950/70 border border-rose-500/50 text-rose-200 text-xs font-bold mb-3">
                  {mpEndedReason}
                </div>
              )}

              <div className="retro-card p-3 rounded-xl mb-3 w-full">
                <div className="text-xs text-slate-400 mb-0.5">
                  {matchState.homeScore === matchState.awayScore ? 'Result' : 'Winner'}
                </div>
                <div className="text-lg sm:text-xl font-bold text-amber-400 font-athletic">
                  {matchState.homeScore === matchState.awayScore
                    ? 'TIE GAME (EVEN)'
                    : matchState.homeScore > matchState.awayScore
                      ? `${matchState.homeTeam.city} ${matchState.homeTeam.name}`
                      : `${matchState.awayTeam.city} ${matchState.awayTeam.name}`}
                </div>
              </div>

              {matchLeaders.length > 0 && (
                <div className="retro-card-gold p-3 rounded-xl mb-3 w-full text-left space-y-1.5 bg-[#0b1220]">
                  <div className="flex items-center gap-1.5 text-[9px] font-pixel text-amber-400 mb-1">
                    <Award className="w-3.5 h-3.5" />
                    <span className="font-black uppercase tracking-wider">GAME MVP &amp; TOP PERFORMERS</span>
                  </div>
                  {matchLeaders.map((leader, idx) => (
                    <div key={leader.playerId} className="flex items-center justify-between text-xs tabular-nums">
                      <span className={idx === 0 ? 'text-amber-300 font-black' : 'text-slate-200 font-semibold'}>
                        {idx === 0 ? '🏆 MVP · ' : ''}#{leader.jerseyNumber} {leader.name} ({leader.position})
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
                    <div className="text-slate-300 mt-1">{matchState.isUserHome ? matchState.awayTeam.abbreviation : matchState.homeTeam.abbreviation} ({isMp ? 'OPPONENT' : 'CPU'})</div>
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

              {isMp ? (
                <div className="flex flex-wrap gap-2.5 justify-center w-full">
                  {!mpEndedReason && (() => {
                    const localVoted = matchState.multiplayer?.localSeat === 'HOME' ? mpRematchStatus.homeVote : mpRematchStatus.awayVote;
                    const voteCount = (mpRematchStatus.homeVote ? 1 : 0) + (mpRematchStatus.awayVote ? 1 : 0);
                    return (
                      <button
                        disabled={localVoted}
                        onClick={() => {
                          audio.playSelect();
                          mpClient.voteRematch(true);
                        }}
                        className="min-h-[48px] px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-900 disabled:text-emerald-300 text-white font-black text-xs sm:text-sm tracking-wider font-athletic flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>{localVoted ? `VOTED REMATCH (${voteCount}/2)` : `VOTE REMATCH (${voteCount}/2)`}</span>
                      </button>
                    );
                  })()}
                  <button
                    onClick={() => {
                      voiceChat.stop();
                      onMatchComplete(
                        matchState.homeScore,
                        matchState.awayScore,
                        engineRef.current?.state.homeTeam,
                        engineRef.current?.state.awayTeam,
                        completedChallengeCrazers
                      );
                    }}
                    className="min-h-[48px] px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm tracking-wider font-athletic retro-btn-primary"
                  >
                    LEAVE ROOM &amp; COLLECT REWARDS
                  </button>
                </div>
              ) : (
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
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const GameCanvas = React.memo(GameCanvasComponent);

