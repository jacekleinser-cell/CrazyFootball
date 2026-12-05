import {
  Team,
  Player,
  WeatherType,
  OffensivePlay,
  PlayRouteType,
  GameDifficulty,
  StadiumType,
  CustomRouteOffset,
  BallStyle,
  GameplanType,
  FieldCondition,
  MatchEnvironmentState,
  DefensiveScheme,
  SavedMatchSnapshot,
  CustomDefenseSchemeConfig,
  AutoCoachCallInfo,
  DefenseBlitzLane,
  DefenseZoneDrop
} from '../types';
import { calculateQbMaxThrowYards } from '../data/teams';
import { audio } from '../utils/audio';
import { formatPlayerName } from '../utils/storage';
import { PLAYBOOK } from './playbook';

export { PLAYBOOK };

function cloneRoster(roster?: Player[]): Player[] | undefined {
  if (!roster) return undefined;
  return roster.map(p => ({
    ...p,
    attributes: { ...p.attributes },
    seasonStats: { ...p.seasonStats },
    careerStats: { ...p.careerStats },
    portrait: { ...p.portrait },
    injuryStatus: p.injuryStatus ? { ...p.injuryStatus } : undefined
  }));
}

export const DEFENSIVE_SCHEMES: { id: DefensiveScheme; label: string; short: string; desc: string }[] = [
  { id: 'COVER_1_PRESS', label: 'Cover 1 Press', short: 'C1 PRESS', desc: 'Tight man press outside with a single deep middle safety.' },
  { id: 'COVER_1_ROBBER', label: 'Cover 1 Robber', short: 'ROBBER', desc: 'Man press outside with safety lurking underneath slants and crossers.' },
  { id: 'COVER_2_ZONE', label: 'Cover 2 Zone', short: 'COV 2', desc: 'Corners funnel flats under two deep split safeties.' },
  { id: 'COVER_2_MAN', label: 'Cover 2 Man', short: '2 MAN', desc: 'Trailed man coverage underneath with two deep halves over top.' },
  { id: 'COVER_3_SKY', label: 'Cover 3 Sky', short: 'COV 3', desc: 'Three deep vertical defenders with underneath zone hooks.' },
  { id: 'COVER_3_MATCH', label: 'Cover 3 Match', short: 'C3 MATCH', desc: 'Pattern-match deep thirds jumping vertical seam cuts.' },
  { id: 'TAMPA_2', label: 'Tampa 2', short: 'TAMPA 2', desc: 'Deep middle MLB drop protecting seams between two safeties.' },
  { id: 'QUARTERS_4', label: 'Quarters Shell', short: 'COV 4', desc: 'Four-across deep shell built to stop explosive deep shots.' },
  { id: 'COVER_6_HALF', label: 'Cover 6 Split', short: 'COV 6', desc: 'Quarter-quarter-half hybrid cloud shell against trips looks.' },
  { id: 'NICKEL_COVER_3', label: 'Nickel Cover 3', short: 'NKL C3', desc: 'Wide sub-package corners dropping into deep perimeter thirds.' },
  { id: 'DIME_PASS_SHELL', label: 'Dime Pass Shell', short: 'DIME', desc: 'Extra-deep DB umbrella built for 3rd-and-long passing downs.' },
  { id: 'PREVENT_DEEP', label: 'Prevent Deep', short: 'PREVENT', desc: 'Maximum cushion deep secondary protecting against Hail Mary bombs.' },
  { id: 'NICKEL_BLITZ', label: 'Nickel Edge Blitz', short: 'NKL BLZ', desc: 'Linebacker fires off the edge with tight man behind.' },
  { id: 'DOUBLE_A_GAP', label: 'Double A-Gap Mug', short: 'A-GAP', desc: 'Interior linebacker pressure threatening the center gaps.' },
  { id: 'CORNER_CAT_BLITZ', label: 'Corner Cat Blitz', short: 'CAT BLZ', desc: 'Boundary cornerback screams off the slot while safety rotates.' },
  { id: 'FIRE_ZONE_BLITZ', label: 'Fire Zone Blitz', short: 'FIRE ZN', desc: 'Heavy LB edge heat backed by disciplined three-deep zone.' },
  { id: 'ZERO_BLITZ', label: 'Cover 0 All-Out', short: '0 BLITZ', desc: 'Heavy LB + Safety rush leaving zero deep safety help.' },
  { id: 'GOAL_LINE', label: 'Goal Line 8-Box', short: 'GOAL LINE', desc: 'Tight stacked front built to stonewall short yardage runs.' }
];

export type GameRole =
  | 'QB' | 'RB' | 'WR' | 'TE'
  | 'LT' | 'LG' | 'C' | 'RG' | 'RT'
  | 'LE' | 'DT1' | 'DT2' | 'RE' | 'LB' | 'CB' | 'S'
  | 'K' | 'P';

export interface GameEntity {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  speed: number;
  team: 'OFFENSE' | 'DEFENSE';
  role: GameRole;
  receiverIdx?: number;
  playerRef?: Player;
  jerseyNumber: number;
  targetX?: number;
  targetY?: number;
  routeProgress?: number;
  routeWaypoints?: { x: number; y: number }[];
  extendDirX?: number;
  extendDirY?: number;
  isBlocked?: boolean;
  blockTimer?: number;
  blockTarget?: GameEntity | null;
  isBlitzing?: boolean;
  coverZone?: 'MAN' | 'DEEP_MID' | 'DEEP_TOP' | 'DEEP_BOT' | 'DEEP_THIRD' | 'HOOK' | 'FLAT' | 'BOX' | 'BLITZ';
  zoneAnchorY?: number;
  shedTimer?: number;
  shedBurstTimer?: number;
  shedCooldown?: number;
  animFrame: number;
  facing: 1 | -1;
  hasBall: boolean;
  isTackled: boolean;
  isDiving: boolean;
  diveTimer: number;
  knockdownTimer: number;
  throwAnimTimer: number;
  jukeCooldown: number;
  hurdleCooldown: number;
  stamina: number;
  bodyType: Player['bodyType'];
  skinTone: number;
  hasVisor: boolean;
  hasHelmetStripe: boolean;
  hasGloves: boolean;
  hasArmSleeves?: boolean;
  hasHighSocks?: boolean;
  isSliding?: boolean;
  isHurdling?: boolean;
  prevWrVy?: number;
  reactionLagTimer?: number;
  celebrationType?: 'SPIKE' | 'BACKFLIP' | 'GRIDDY' | 'FLEX' | 'SKY_POINT' | 'BOW_ARROW' | 'CROWN' | 'PEACE_SIGN' | 'TEAMMATE_CHEER';
  celebrationTimer?: number;
  celebrationPitch?: number;
  celebrationTargetX?: number;
  celebrationTargetY?: number;
  isHitSticking?: boolean;
  isBallHawking?: boolean;
  pumpFakeBiteTimer?: number;
  kickAnimTimer?: number;
  stiffArmCooldown?: number;
  stiffArmTimer?: number;
  heldSlowTimer?: number;
  jukeBurstTimer?: number;
  jukeVisualDir?: number;
  downfieldBlockCd?: number;
  snapReleaseTimer?: number;
}

export interface FootballBall {
  x: number;
  y: number;
  z: number;
  startX: number;
  startY: number;
  vx: number;
  vy: number;
  vz: number;
  isAirborne: boolean;
  targetX: number;
  targetY: number;
  flightProgress: number;
  flightDuration: number;
  passType: 'BULLET' | 'NORMAL' | 'LOB';
  carrier: GameEntity | null;
  intendedReceiver?: GameEntity | null;
  isKick: boolean;
  isFieldGoal: boolean;
  isPunt?: boolean;
  isKickoff?: boolean;
  rotAngle: number;
  spiralPhase: number;
  spiralRate: number;
  wobbleAmp: number;
  deflected: boolean;
  windCurveY?: number;
  isLooseFumble?: boolean;
  fumbleGraceTimer?: number;
  fumbledBy?: GameEntity | null;
  trailHistory: { x: number; y: number; z: number }[];
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface PenaltyInfo {
  id: string;
  name: string;
  offendingSide: 'OFFENSE' | 'DEFENSE';
  offendingTeamAbbr: string;
  yards: number;
  autoFirstDown?: boolean;
  lossOfDown?: boolean;
  spotYardsFromLos?: number;
  isDeadBall?: boolean;
  isEndzoneSafety?: boolean;
  description: string;
  acceptSummary?: string;
  declineSummary?: string;
}

export interface ChallengeablePlay {
  id: string;
  title: string;
  rulingOnField: string;
  challengeTarget: 'SIDELINE_CATCH' | 'SPOT_FIRST_DOWN' | 'GOAL_LINE_TD' | 'FUMBLE_RECOVERY' | 'INTERCEPTION_CATCH';
  benefitedUser: boolean;
  prevLos: number;
  prevDown: number;
  prevDistance: number;
  prevFirstDownLine: number;
  prevPossession: 'HOME' | 'AWAY';
  spotYard: number;
  overturnedYard: number;
  receiverName?: string;
}

export interface MatchChallenge {
  id: string;
  title: string;
  progress: number;
  target: number;
  rewardCrazers: number;
  completed: boolean;
}

export interface MatchLeaderSummary {
  playerId: string;
  name: string;
  position: string;
  jerseyNumber: number;
  statLine: string;
  mvpScore: number;
}

export interface MomentumState {
  value: number; // -100 to +100
  streak: number;
  label: string;
}

export interface MatchState {
  homeTeam: Team;
  awayTeam: Team;
  userTeamId: string;
  isUserHome: boolean;
  quarter: number;
  timeRemaining: number;
  playClock: number;
  homeScore: number;
  awayScore: number;
  homeTimeouts: number;
  awayTimeouts: number;
  homePlayTimeouts?: number;
  awayPlayTimeouts?: number;
  homeOffPlayDesignsLeft?: number;
  awayOffPlayDesignsLeft?: number;
  homeDefPlayDesignsLeft?: number;
  awayDefPlayDesignsLeft?: number;
  userChallengesLeft?: number;
  cpuChallengesLeft?: number;
  isClockStopped?: boolean;
  twoMinuteWarningBanner?: string | null;
  possession: 'HOME' | 'AWAY';
  down: number;
  distance: number;
  lineOfScrimmage: number;
  firstDownLine: number;
  weather: WeatherType;
  stadiumType: StadiumType;
  difficulty: GameDifficulty;
  quarterLengthMin: number;
  odds?: {
    cpuDefenseOdds?: number;
    cpuOffenseOdds?: number;
  };
  ballStyle?: BallStyle;
  gameplan?: GameplanType;
  gameSpeed?: number;
  showPassGuide?: boolean;
  alternateFieldSides?: boolean;
  simulatingGame?: boolean;
  isReturnPlay?: boolean;
  returnType?: 'PUNT' | 'KICKOFF';
  playFlipped?: boolean;
  isRivalry?: boolean;
  rivalryTitle?: string;
  isDrawingCustomRoutes?: boolean;
  isDesigningDefense?: boolean;
  customDefenseConfig?: CustomDefenseSchemeConfig;
  autoCoachCall?: AutoCoachCallInfo | null;
  kickMeterState?: {
    stage: 'AIM' | 'POWER';
    aimValue: number;
    powerValue: number;
    targetAim: number;
    sweetSpotWidth: number;
  };
  recentInjuryText?: string;
  activePenaltyText?: string | null;
  pendingPenalty?: PenaltyInfo | null;
  activeCloseCallText?: string | null;
  challengeablePlay?: ChallengeablePlay | null;
  activeChallengeReview?: {
    disputedText: string;
    stage: 'REVIEWING' | 'VERDICT';
    overturned: boolean;
    summary: string;
  } | null;
  momentum?: MomentumState;
  challenges?: MatchChallenge[];
  matchLeaders?: MatchLeaderSummary[];
  throwFeedback?: {
    label: string;
    accuracyPct: number;
    quality: 'PINPOINT' | 'GOOD' | 'SCATTERED';
  };
  teamStats?: {
    userYards: number;
    cpuYards: number;
    userFirstDowns: number;
    cpuFirstDowns: number;
    userTurnovers: number;
    cpuTurnovers: number;
  };

  phase:
    | 'COIN_FLIP'
    | 'PRE_PLAY'
    | 'PLAY_ACTIVE'
    | 'TACKLE'
    | 'TOUCHDOWN'
    | 'EXTRA_POINT_CHOICE'
    | 'KICK_METER'
    | 'PENALTY_CHOICE'
    | 'CHALLENGE_REVIEW'
    | 'TURNOVER'
    | 'INCOMPLETE'
    | 'INTERCEPTION'
    | 'FIRST_DOWN'
    | 'HALFTIME'
    | 'ENDING_CELEBRATION'
    | 'GAME_OVER';

  isPlayoff?: boolean;
  firstHalfReceiver?: 'HOME' | 'AWAY';
  coinFlip?: {
    context: 'START' | 'OVERTIME';
    stage: 'CALL' | 'FLIPPING' | 'CHOOSE' | 'DONE';
    callerSide: 'HOME' | 'AWAY';
    userPick?: 'HEADS' | 'TAILS';
    coinResult?: 'HEADS' | 'TAILS';
    winnerSide?: 'HOME' | 'AWAY';
    chosenAction?: 'RECEIVE' | 'KICK';
  } | null;
  overtimeState?: {
    period: number;
    firstPossessor: 'HOME' | 'AWAY';
    homePossessed: boolean;
    awayPossessed: boolean;
    isPlayoff: boolean;
  } | null;

  selectedPlay: OffensivePlay;
  offensiveAlignment?: string;
  defensiveScheme?: DefensiveScheme;
  defensiveSchemeLabel?: string;
  rbRunArmed?: boolean;
  lastPlayResultText: string;
  driveYards: number;
  currentDrivePlays: number;
  extraPointMode?: 'PAT' | 'TWO_PT' | null;
  touchdownScorer?: {
    playerName: string;
    jerseyNumber: number;
    position: string;
    xPct: number;
    yPct: number;
    isTwoPt: boolean;
    yards: number;
    celebrationMove?: 'SPIKE' | 'BACKFLIP' | 'GRIDDY' | 'FLEX' | 'SKY_POINT' | 'BOW_ARROW' | 'CROWN' | 'PEACE_SIGN';
    celebrationLabel?: string;
    teamColors: {
      primary: string;
      secondary: string;
      accent: string;
      text: string;
    };
  };
  replayState?: {
    active: boolean;
    mode: 'INSTANT_REPLAY' | 'BOOTH_REVIEW';
    headline: string;
    speed: number;
    progressPct: number;
  } | null;
  canShowReplay?: boolean;
  environment?: MatchEnvironmentState;
  skipDriveSummary?: {
    id: number;
    kind: 'OFFENSE' | 'DEFENSE';
    title: string;
    detail: string;
    plays: number;
    yards: number;
    pointsScored: number;
    scoringTeamAbbr?: string;
  } | null;
  liveControls?: {
    isUserOffense: boolean;
    isQbBehindLos: boolean;
    isQbScrambling: boolean;
    isBallAirborne: boolean;
    isBlocked: boolean;
    canSlide: boolean;
    passTrajectory: string;
    canPumpFake: boolean;
    canScramble: boolean;
    isQbRollingOut: boolean;
  };
}

interface ReplayFrame {
  cameraX: number;
  ball: {
    x: number;
    y: number;
    z: number;
    rotAngle: number;
    spiralPhase: number;
    isAirborne: boolean;
    isFieldGoal: boolean;
    isLooseFumble?: boolean;
    passType: 'BULLET' | 'NORMAL' | 'LOB';
    trailHistory: { x: number; y: number; z: number }[];
  };
  entities: GameEntity[];
  referees: {
    x: number;
    y: number;
    role: 'REFEREE' | 'UMPIRE' | 'LINE_JUDGE';
    facing: 1 | -1;
    animFrame: number;
    signal: 'NONE' | 'PENALTY' | 'TD' | 'FIRST_DOWN' | 'INCOMPLETE' | 'REVIEW' | 'SAFETY';
    signalTimer: number;
  }[];
  penaltyFlag: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    active: boolean;
  } | null;
  spikedBall: { x: number; y: number; z: number; vx: number; vy: number; vz: number; rot: number; active: boolean } | null;
}

const SKIN_PALETTE = ['#fbd3b6', '#e8b48e', '#c68642', '#8d5524', '#5c3818'];

export class FootballGameEngine {
  public canvas: HTMLCanvasElement;
  public ctx: CanvasRenderingContext2D;
  public state: MatchState;

  public entities: GameEntity[] = [];
  public ball: FootballBall;
  public cameraX = 0;

  // Pause & Timers
  public isPaused = false;
  private playTimeoutId: number | null = null;
  private simTimerId: number | null = null;
  private clockAccumulator = 0;
  private cpuThrowTimer = 0;
  private cpuRunPlay = false;
  private autoDropbackTimer = 0;
  private qbScrambling = false;
  private handoffTimer = 0;
  private handoffTargetRb: GameEntity | null = null;
  private playActionFreezeTimer = 0;
  private qbArmStamina = 100;
  public selectedPassTrajectory: 'AUTO' | 'BULLET' | 'TOUCH' | 'LOB' = 'AUTO';
  private pumpFakeCooldown = 0;
  private frameCount = 0;
  private endCelebrationTimer = 0;
  private endCelebrationConfettiTick = 0;
  private kickPhaseState: {
    active: boolean;
    kind: 'PUNT' | 'KICKOFF';
    prepTimer: number;
    kicker: GameEntity | null;
    snapFromX: number;
    landTargetX: number;
    landTargetY: number;
    kickYards: number;
    receivingTeam: 'HOME' | 'AWAY';
  } | null = null;

  // Custom Route & Defense Play Designers (2/Qtr Offense + 2/Qtr Defense)
  public isDrawingCustomRoutes = false;
  private drawingReceiverIdx: number | null = null;
  public drawnRoutes: Record<number, { x: number; y: number }[]> = {};
  private customRouteUndoStack: Record<number, { x: number; y: number }[]>[] = [];

  public isDesigningDefense = false;
  public defDrawKind: 'BLITZ' | 'ZONE' = 'BLITZ';
  private activeDefDesignSlot: number | null = null;
  private customDefenseUndoStack: CustomDefenseSchemeConfig[] = [];
  public customDefenseConfig: CustomDefenseSchemeConfig = {
    scheme: 'COVER_2_ZONE',
    coverageDepth: 'CUSHION',
    shadeDirection: 'BALANCED',
    qbSpyEnabled: false,
    blitzLanes: [],
    zoneDrops: []
  };

  // Running Clock & Two-Minute Warning
  private clockStoppedForStoppage = true;
  private twoMinuteWarnedQ2 = false;
  private twoMinuteWarnedQ4 = false;
  private wasOutOfBoundsThisPlay = false;

  // Live Tackle & Turnover Stat Refs
  private tackleResolveTimer = 0;
  private pendingTackleYards = 0;
  private tacklerRef: GameEntity | null = null;
  private interceptorRef: GameEntity | null = null;
  private playPassReceiver: GameEntity | null = null;

  // User controlled defender when on defense
  private activeDefender: GameEntity | null = null;

  // Pull-Back Slingshot Passing Aim
  public isAiming = false;
  public aimHoldTime = 0;
  public aimAnchorX = 0; // Canvas-space X where drag started
  public aimAnchorY = 0; // Canvas-space Y where drag started
  public aimDragX = 0;   // Current canvas-space X
  public aimDragY = 0;   // Current canvas-space Y
  public aimTargetX = 0; // Computed World X landing target
  public aimTargetY = 0; // Computed World Y landing target
  public aimLockedReceiver: GameEntity | null = null;
  public aimAtMaxRange = false;

  // Dual-Stage Precision Kick Meter
  public kickStage: 'AIM' | 'POWER' = 'AIM';
  public kickAimValue = 0.5;
  public kickPowerValue = 0.85;
  public kickTargetCenter = 0.5;
  public kickMeterValue = 0;
  public kickMeterSpeed = 0.032;
  public kickMeterDirection = 1;

  // Arcade Juice & Atmosphere
  private weatherParticles: { x: number; y: number; speed: number; size: number; layer: 0 | 1; driftOffset: number }[] = [];
  private rainSplashes: { x: number; y: number; radius: number; maxRadius: number; alpha: number }[] = [];
  private fogBanks: { x: number; y: number; width: number; height: number; speed: number; alpha: number }[] = [];
  private turfPatches: { x: number; y: number; rx: number; ry: number; kind: 'PUDDLE' | 'MUD' }[] = [];
  private envElapsed = 0;
  private nextLightningTimer = 7;
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private spikedBall: { x: number; y: number; z: number; vx: number; vy: number; vz: number; rot: number; active: boolean } | null = null;
  private cameraFlashes: { x: number; y: number; life: number; maxLife: number }[] = [];
  private lowStaminaWarned = false;
  private screenShake = 0;
  private crowdExcitement = 0.25;
  private crowdPulse = 0;
  private hitStopFrames = 0;

  // Performance optimizations: Offscreen static field buffer & weather gradient cache
  private staticFieldCanvas: HTMLCanvasElement | null = null;
  private staticFieldKey = '';
  private weatherCacheCanvas: HTMLCanvasElement | null = null;
  private weatherCacheKey = '';

  // Referees, Penalties, Close Calls & Challenge Review State
  private referees: {
    x: number;
    y: number;
    role: 'REFEREE' | 'UMPIRE' | 'LINE_JUDGE';
    facing: 1 | -1;
    animFrame: number;
    signal: 'NONE' | 'PENALTY' | 'TD' | 'FIRST_DOWN' | 'INCOMPLETE' | 'REVIEW' | 'SAFETY';
    signalTimer: number;
  }[] = [];
  private penaltyFlag: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    active: boolean;
  } | null = null;
  private challengeRedFlag: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    active: boolean;
  } | null = null;
  private chainMeasurement: {
    x: number;
    firstDownX: number;
    active: boolean;
    isFirstDown: boolean;
    timer: number;
  } | null = null;
  private livePlayPenalty: PenaltyInfo | null = null;
  private secondaryLivePenalty: PenaltyInfo | null = null;
  private pendingPlayOutcome: {
    result: 'TACKLE' | 'TOUCHDOWN' | 'INCOMPLETE' | 'INTERCEPTION' | 'FIRST_DOWN';
    yardsGained: number;
    prevLos: number;
    prevDown: number;
    prevDistance: number;
    prevFirstDownLine: number;
    prevPossession: 'HOME' | 'AWAY';
    newSpotYard: number;
    wasTwoPt: boolean;
    wasTurnoverOnDowns?: boolean;
  } | null = null;
  private holdingCheckedThisPlay = false;
  private defHoldCheckedThisPlay = false;
  private rtpCheckedThisPlay = false;
  private fumbleOccurredThisPlay = false;
  private qbReleaseTimer = 0;
  private prePlayClockAcc = 0;
  private closeCallForNextPrePlay: ChallengeablePlay | null = null;

  // Broadcast Instant Replay & Booth Review Buffer
  private playReplayFrames: ReplayFrame[] = [];
  private lastCompletedPlayFrames: ReplayFrame[] = [];
  private lastPlayReplayHeadline = 'INSTANT REPLAY';
  private replayTickCounter = 0;
  private replayPlayback: {
    active: boolean;
    mode: 'INSTANT_REPLAY' | 'BOOTH_REVIEW';
    frames: ReplayFrame[];
    cursor: number;
    speed: number;
    headline: string;
    loop: boolean;
    onComplete?: () => void;
  } | null = null;

  private cpuMemory = {
    recentPlays: [] as ('RUN' | 'PASS')[],
    wrTargets: [0, 0, 0]
  };
  private userCompletions = 0;
  private userPassAttempts = 0;
  private userTouchdowns = 0;
  private userStopsAndTurnovers = 0;
  private initialStatsSnap = new Map<string, {
    passYards: number;
    passTds: number;
    rushYards: number;
    rushTds: number;
    recYards: number;
    recTds: number;
    tackles: number;
    sacks: number;
    interceptions: number;
  }>();

  // Mobile Touch & Desktop Keyboard Inputs
  public virtualMove = { x: 0, y: 0 };
  public virtualSprint = false;
  private keyMove = { x: 0, y: 0 };
  private keySprint = false;
  private keysHeld = new Set<string>();
  public activePointerId: number | null = null;
  private pointerMode: 'NONE' | 'AIM_OR_SCRAMBLE' | 'STEER_GESTURE' | 'CUSTOM_ROUTE' | 'CUSTOM_DEFENSE' | 'RB_PRE_SNAP' = 'NONE';
  private startedInPrePlay = false;
  private rbSnapHintPulse = 0;
  private gestureStartX = 0;
  private gestureStartY = 0;
  private gestureStartTime = 0;
  private gestureMovedMax = 0;
  private gestureSwipeConsumed = false;
  private gestureMoveVec = { x: 0, y: 0 };
  private gestureSprint = false;
  private prevMoveX = 0;
  private prevMoveY = 0;
  private prevMoveDirX = 0;
  private prevMoveDirY = 0;
  private swipeWiggleCount = 0;
  private lastSwipeWiggleAt = 0;
  private recentPointerTrail: { x: number; y: number; t: number }[] = [];
  private secondaryActionPointer: {
    id: number;
    startX: number;
    startY: number;
    startTime: number;
    movedMax: number;
    prevX: number;
    prevY: number;
    prevDirX: number;
    prevDirY: number;
    wiggleCount: number;
    lastWiggleAt: number;
    consumed: boolean;
    trail: { x: number; y: number; t: number }[];
  } | null = null;
  private hasUserSteeredDefense = false;
  private isQbRollingOut = false;
  private qbRollOutDir = 1;

  private lastTime = 0;
  private animId = 0;
  public onStateUpdate?: (state: MatchState) => void;
  public onPlayOver?: () => void;
  public onPlayerInjured?: (teamId: string, playerId: string, injuryType: string, weeks: number) => void;

  public readonly YARD_PX = 20;
  public readonly FIELD_WIDTH_YARDS = 120;
  public readonly FIELD_HEIGHT_PX = 368;
  // Full-bleed Retro Bowl proportions: grass reaches cleanly across the viewport with crisp border trim
  public readonly FIELD_TOP = 44;
  public readonly FIELD_BOTTOM = 350;

  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundPreventNativeTouch: (e: Event) => void;

  constructor(canvas: HTMLCanvasElement, matchState: MatchState, initialSnapshot?: SavedMatchSnapshot) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;
    this.state = matchState;
    this.crowdExcitement = matchState.isRivalry ? 0.58 : 0.25;
    if (this.state.gameSpeed === undefined) this.state.gameSpeed = 1.0;

    this.ball = {
      x: 0,
      y: 0,
      z: 0,
      startX: 0,
      startY: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      isAirborne: false,
      targetX: 0,
      targetY: 0,
      flightProgress: 0,
      flightDuration: 0,
      passType: 'NORMAL',
      carrier: null,
      isKick: false,
      isFieldGoal: false,
      isPunt: false,
      isKickoff: false,
      rotAngle: 0,
      spiralPhase: 0,
      spiralRate: 0.44,
      wobbleAmp: 0,
      deflected: false,
      isLooseFumble: false,
      fumbleGraceTimer: 0,
      fumbledBy: null,
      trailHistory: []
    };

    this.boundPointerDown = this.handlePointerDown.bind(this);
    this.boundPointerMove = this.handlePointerMove.bind(this);
    this.boundPointerUp = this.handlePointerUp.bind(this);
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundPreventNativeTouch = (e: Event) => {
      e.preventDefault();
    };

    if (this.state.userChallengesLeft === undefined) this.state.userChallengesLeft = 2;
    if (this.state.cpuChallengesLeft === undefined) this.state.cpuChallengesLeft = 2;
    if (this.state.homeOffPlayDesignsLeft === undefined) this.state.homeOffPlayDesignsLeft = 2;
    if (this.state.awayOffPlayDesignsLeft === undefined) this.state.awayOffPlayDesignsLeft = 2;
    if (this.state.homeDefPlayDesignsLeft === undefined) this.state.homeDefPlayDesignsLeft = 2;
    if (this.state.awayDefPlayDesignsLeft === undefined) this.state.awayDefPlayDesignsLeft = 2;
    if (this.state.homePlayTimeouts === undefined) this.state.homePlayTimeouts = this.state.homeOffPlayDesignsLeft;
    if (this.state.awayPlayTimeouts === undefined) this.state.awayPlayTimeouts = this.state.awayOffPlayDesignsLeft;
    this.clockStoppedForStoppage = true;
    this.state.isClockStopped = true;

    if (!this.state.defensiveScheme) {
      this.applyDefensiveScheme(this.chooseDynamicDefensiveScheme(false));
    } else {
      this.applyDefensiveScheme(this.state.defensiveScheme);
    }

    this.snapshotBaselinePlayerStats();
    this.initMatchChallenges();
    this.initEnvironment();
    this.initWeatherParticles();
    this.initTurfPatches();

    if (initialSnapshot) {
      this.applySavedSnapshot(initialSnapshot);
      this.setupEntities();
    } else {
      this.setupEntities();
      this.initCoinFlip('START');
    }

    this.bindInputs();
  }

  private initCoinFlip(context: 'START' | 'OVERTIME') {
    const userSide: 'HOME' | 'AWAY' = this.state.isUserHome ? 'HOME' : 'AWAY';
    this.state.phase = 'COIN_FLIP';
    this.state.coinFlip = {
      context,
      stage: 'CALL',
      callerSide: userSide
    };
    this.state.lastPlayResultText = context === 'OVERTIME' ? 'OVERTIME COIN TOSS — CALL HEADS OR TAILS!' : 'OPENING COIN TOSS — CALL HEADS OR TAILS!';
    this.emitState();
  }

  public callCoinFlip(pick: 'HEADS' | 'TAILS') {
    const cf = this.state.coinFlip;
    if (!cf || this.state.phase !== 'COIN_FLIP' || cf.stage !== 'CALL') return;
    audio.playClick();
    const result: 'HEADS' | 'TAILS' = Math.random() < 0.5 ? 'HEADS' : 'TAILS';
    const userSide: 'HOME' | 'AWAY' = this.state.isUserHome ? 'HOME' : 'AWAY';
    const cpuSide: 'HOME' | 'AWAY' = userSide === 'HOME' ? 'AWAY' : 'HOME';
    const winnerSide: 'HOME' | 'AWAY' = pick === result ? userSide : cpuSide;
    const winnerTeam = winnerSide === 'HOME' ? this.state.homeTeam : this.state.awayTeam;

    this.state.coinFlip = {
      ...cf,
      stage: 'FLIPPING',
      userPick: pick,
      coinResult: result,
      winnerSide
    };
    this.state.lastPlayResultText = `COIN IN THE AIR... CALLED ${pick}!`;
    this.emitState();

    this.scheduleNext(() => {
      if (!this.state.coinFlip || this.state.phase !== 'COIN_FLIP') return;
      audio.playWhistle();
      if (winnerSide === userSide) {
        this.state.coinFlip = {
          ...this.state.coinFlip,
          stage: 'CHOOSE'
        };
        this.state.lastPlayResultText = `${result}! YOU WON THE TOSS — KICK OR RECEIVE!`;
        this.emitState();
      } else {
        const cpuAction: 'RECEIVE' | 'KICK' = cf.context === 'OVERTIME'
          ? 'RECEIVE'
          : (Math.random() < 0.45 ? 'RECEIVE' : 'KICK');
        this.state.coinFlip = {
          ...this.state.coinFlip,
          stage: 'DONE',
          chosenAction: cpuAction
        };
        this.state.lastPlayResultText = `${result}! ${winnerTeam.abbreviation} WON THE TOSS & ELECTED TO ${cpuAction}!`;
        this.emitState();
        this.scheduleNext(() => {
          this.finalizeCoinFlipKickoff(winnerSide, cpuAction, cf.context);
        }, 1250);
      }
    }, 1150);
  }

  public chooseCoinFlipAction(action: 'RECEIVE' | 'KICK') {
    const cf = this.state.coinFlip;
    if (!cf || this.state.phase !== 'COIN_FLIP' || cf.stage !== 'CHOOSE') return;
    audio.playSelect();
    const winnerSide = cf.winnerSide || (this.state.isUserHome ? 'HOME' : 'AWAY');
    this.state.coinFlip = {
      ...cf,
      stage: 'DONE',
      chosenAction: action
    };
    const winnerTeam = winnerSide === 'HOME' ? this.state.homeTeam : this.state.awayTeam;
    this.state.lastPlayResultText = `${winnerTeam.abbreviation} CHOSE TO ${action}!`;
    this.emitState();
    this.scheduleNext(() => {
      this.finalizeCoinFlipKickoff(winnerSide, action, cf.context);
    }, 650);
  }

  private finalizeCoinFlipKickoff(winnerSide: 'HOME' | 'AWAY', action: 'RECEIVE' | 'KICK', context: 'START' | 'OVERTIME') {
    const otherSide: 'HOME' | 'AWAY' = winnerSide === 'HOME' ? 'AWAY' : 'HOME';
    const receivingTeam: 'HOME' | 'AWAY' = action === 'RECEIVE' ? winnerSide : otherSide;
    if (context === 'START') {
      this.state.firstHalfReceiver = receivingTeam;
    } else if (this.state.overtimeState) {
      this.state.overtimeState.firstPossessor = receivingTeam;
    }
    this.state.coinFlip = null;
    this.startKickoff(
      receivingTeam,
      context === 'OVERTIME' ? 'OVERTIME KICKOFF!' : 'OPENING KICKOFF!'
    );
  }

  private applySavedSnapshot(snap: SavedMatchSnapshot) {
    this.state.quarter = snap.quarter;
    if (snap.quarterLengthMin && snap.quarterLengthMin !== this.state.quarterLengthMin) {
      const oldMax = Math.max(60, snap.quarterLengthMin * 60);
      const newMax = Math.max(60, (this.state.quarterLengthMin || 3) * 60);
      this.state.timeRemaining = Math.max(1, Math.min(newMax, Math.round(snap.timeRemaining * (newMax / oldMax))));
    } else {
      const maxSec = Math.max(60, (this.state.quarterLengthMin || 3) * 60);
      this.state.timeRemaining = Math.min(maxSec, snap.timeRemaining);
    }
    this.state.playClock = snap.playClock ?? 25;
    this.state.homeScore = snap.homeScore;
    this.state.awayScore = snap.awayScore;
    this.state.homeTimeouts = snap.homeTimeouts;
    this.state.awayTimeouts = snap.awayTimeouts;
    if (snap.homeOffPlayDesignsLeft !== undefined) this.state.homeOffPlayDesignsLeft = snap.homeOffPlayDesignsLeft;
    else if (snap.homePlayTimeouts !== undefined) this.state.homeOffPlayDesignsLeft = snap.homePlayTimeouts;
    if (snap.awayOffPlayDesignsLeft !== undefined) this.state.awayOffPlayDesignsLeft = snap.awayOffPlayDesignsLeft;
    else if (snap.awayPlayTimeouts !== undefined) this.state.awayOffPlayDesignsLeft = snap.awayPlayTimeouts;
    if (snap.homeDefPlayDesignsLeft !== undefined) this.state.homeDefPlayDesignsLeft = snap.homeDefPlayDesignsLeft;
    if (snap.awayDefPlayDesignsLeft !== undefined) this.state.awayDefPlayDesignsLeft = snap.awayDefPlayDesignsLeft;
    this.state.homePlayTimeouts = this.state.homeOffPlayDesignsLeft ?? 2;
    this.state.awayPlayTimeouts = this.state.awayOffPlayDesignsLeft ?? 2;
    if (snap.userChallengesLeft !== undefined) this.state.userChallengesLeft = snap.userChallengesLeft;
    if (snap.cpuChallengesLeft !== undefined) this.state.cpuChallengesLeft = snap.cpuChallengesLeft;
    this.clockStoppedForStoppage = snap.clockStoppedForStoppage ?? true;
    this.state.isClockStopped = this.clockStoppedForStoppage;
    this.twoMinuteWarnedQ2 = snap.twoMinuteWarnedQ2 ?? false;
    this.twoMinuteWarnedQ4 = snap.twoMinuteWarnedQ4 ?? false;
    this.state.possession = snap.possession;
    this.state.down = snap.down;
    this.state.distance = snap.distance;
    this.state.lineOfScrimmage = snap.lineOfScrimmage;
    this.state.firstDownLine = snap.firstDownLine;
    this.state.extraPointMode = snap.extraPointMode ?? null;
    this.state.firstHalfReceiver = snap.firstHalfReceiver ?? (this.state.isUserHome ? 'HOME' : 'AWAY');
    if (snap.overtimeState) {
      this.state.overtimeState = { ...snap.overtimeState };
    }
    if (snap.teamStats) {
      this.state.teamStats = { ...snap.teamStats };
    }
    if (snap.driveYards !== undefined) this.state.driveYards = snap.driveYards;
    if (snap.currentDrivePlays !== undefined) this.state.currentDrivePlays = snap.currentDrivePlays;
    if (snap.lastPlayResultText) this.state.lastPlayResultText = snap.lastPlayResultText;
    if (snap.homeTeamRoster && snap.homeTeamRoster.length > 0) {
      this.state.homeTeam.roster = cloneRoster(snap.homeTeamRoster) || this.state.homeTeam.roster;
    }
    if (snap.awayTeamRoster && snap.awayTeamRoster.length > 0) {
      this.state.awayTeam.roster = cloneRoster(snap.awayTeamRoster) || this.state.awayTeam.roster;
    }
    this.state.phase = 'PRE_PLAY';
    if (!this.isUserOffense()) {
      this.state.selectedPlay = this.pickCpuPlay();
    } else {
      this.state.selectedPlay = this.selectFreshOffensivePlay();
    }
  }

  public exportSnapshot(): SavedMatchSnapshot {
    return {
      quarter: this.state.quarter,
      timeRemaining: this.state.timeRemaining,
      quarterLengthMin: this.state.quarterLengthMin,
      playClock: this.state.playClock ?? 25,
      homeScore: this.state.homeScore,
      awayScore: this.state.awayScore,
      homeTimeouts: this.state.homeTimeouts,
      awayTimeouts: this.state.awayTimeouts,
      homePlayTimeouts: this.state.homeOffPlayDesignsLeft ?? this.state.homePlayTimeouts ?? 2,
      awayPlayTimeouts: this.state.awayOffPlayDesignsLeft ?? this.state.awayPlayTimeouts ?? 2,
      homeOffPlayDesignsLeft: this.state.homeOffPlayDesignsLeft ?? 2,
      awayOffPlayDesignsLeft: this.state.awayOffPlayDesignsLeft ?? 2,
      homeDefPlayDesignsLeft: this.state.homeDefPlayDesignsLeft ?? 2,
      awayDefPlayDesignsLeft: this.state.awayDefPlayDesignsLeft ?? 2,
      userChallengesLeft: this.state.userChallengesLeft,
      cpuChallengesLeft: this.state.cpuChallengesLeft,
      clockStoppedForStoppage: this.clockStoppedForStoppage,
      twoMinuteWarnedQ2: this.twoMinuteWarnedQ2,
      twoMinuteWarnedQ4: this.twoMinuteWarnedQ4,
      possession: this.state.possession,
      down: this.state.down,
      distance: this.state.distance,
      lineOfScrimmage: this.state.lineOfScrimmage,
      firstDownLine: this.state.firstDownLine,
      extraPointMode: this.state.extraPointMode ?? null,
      weather: this.state.weather,
      ballStyle: this.state.ballStyle,
      gameplan: this.state.gameplan,
      teamStats: this.state.teamStats ? { ...this.state.teamStats } : undefined,
      homeTeamRoster: cloneRoster(this.state.homeTeam.roster),
      awayTeamRoster: cloneRoster(this.state.awayTeam.roster),
      driveYards: this.state.driveYards,
      currentDrivePlays: this.state.currentDrivePlays,
      lastPlayResultText: this.state.lastPlayResultText,
      firstHalfReceiver: this.state.firstHalfReceiver,
      overtimeState: this.state.overtimeState ? { ...this.state.overtimeState } : undefined
    };
  }

  public setQuarterLength(mins: number) {
    const validMins = [1, 2, 3, 5].includes(mins) ? mins : 3;
    const prevMins = Math.max(1, this.state.quarterLengthMin || 3);
    if (prevMins === validMins) return;
    const prevMaxSec = prevMins * 60;
    const nextMaxSec = validMins * 60;
    this.state.quarterLengthMin = validMins;

    if (
      this.state.timeRemaining >= prevMaxSec ||
      (this.state.phase === 'PRE_PLAY' && this.state.currentDrivePlays === 0 && this.state.quarter === 1 && this.state.homeScore === 0 && this.state.awayScore === 0)
    ) {
      this.state.timeRemaining = nextMaxSec;
    } else {
      this.state.timeRemaining = Math.max(1, Math.min(nextMaxSec, Math.round(this.state.timeRemaining * (nextMaxSec / prevMaxSec))));
    }

    if (this.state.challenges) {
      const qScale = Math.max(1, validMins);
      const yardsTarget = Math.round(90 + qScale * 40);
      const tdTarget = qScale >= 3 ? 3 : 2;
      for (const c of this.state.challenges) {
        if (c.id === 'chal-yards' && !c.completed) c.target = yardsTarget;
        if (c.id === 'chal-tds' && !c.completed) c.target = tdTarget;
      }
    }
    this.emitState();
  }

  public setDifficulty(diff: GameDifficulty) {
    this.state.difficulty = diff;
    this.emitState();
  }

  public setShowPassGuide(enabled: boolean) {
    this.state.showPassGuide = enabled;
    this.emitState();
  }

  public setOdds(odds?: { cpuDefenseOdds?: number; cpuOffenseOdds?: number }) {
    this.state.odds = odds;
    this.emitState();
  }

  public setGameSpeed(speed: number) {
    this.state.gameSpeed = Math.max(0.75, Math.min(1.35, speed || 1.0));
  }

  public setAlternateFieldSides(enabled: boolean) {
    this.state.alternateFieldSides = enabled;
    this.emitState();
  }

  private isFlippedSide(): boolean {
    return this.state.alternateFieldSides !== false && this.state.possession === 'AWAY';
  }

  public finishEndGameCelebration() {
    if (this.state.phase !== 'ENDING_CELEBRATION') return;
    this.endCelebrationTimer = 0;
    this.state.phase = 'GAME_OVER';
    this.state.lastPlayResultText = 'FINAL WHISTLE — GAME OVER!';
    this.emitState();
  }

  public substitutePlayer(outPlayerId: string, inPlayerId: string): boolean {
    if (
      this.state.phase === 'HALFTIME' ||
      this.state.phase === 'GAME_OVER' ||
      this.state.phase === 'ENDING_CELEBRATION'
    ) {
      return false;
    }
    const isHome = this.state.isUserHome;
    const userTeam = isHome ? this.state.homeTeam : this.state.awayTeam;
    const outPlayer = userTeam.roster.find(p => p.id === outPlayerId);
    const inPlayer = userTeam.roster.find(p => p.id === inPlayerId);
    if (!outPlayer || !inPlayer || inPlayer.injuryStatus) return false;

    outPlayer.isBenched = true;
    inPlayer.isBenched = false;

    // Substitutions are free — no timeout cost
    this.state.lastPlayResultText = `SUB: #${inPlayer.number} ${formatPlayerName(inPlayer).toUpperCase()} IN`;
    if (this.state.phase === 'PRE_PLAY') {
      this.setupEntities(false);
    }
    audio.playWhistle();
    this.emitState();
    return true;
  }

  private getFieldZoneLabel(los = this.state.lineOfScrimmage): string {
    if (los < 10) return 'BACKED UP';
    if (los < 45) return 'OWN TERRITORY';
    if (los < 65) return 'MIDFIELD';
    if (los < 80) return 'FG RANGE';
    if (los < 95) return 'RED ZONE';
    return 'GOAL LINE';
  }

  private applyDefensiveScheme(scheme: DefensiveScheme) {
    this.state.defensiveScheme = scheme;
    const meta = DEFENSIVE_SCHEMES.find(s => s.id === scheme) || DEFENSIVE_SCHEMES[0];
    this.state.defensiveSchemeLabel = meta.label;
    this.customDefenseConfig = {
      ...this.customDefenseConfig,
      scheme: meta.id
    };
    this.state.customDefenseConfig = {
      ...this.customDefenseConfig,
      blitzLanes: [...this.customDefenseConfig.blitzLanes],
      zoneDrops: [...this.customDefenseConfig.zoneDrops]
    };
  }

  private chooseDynamicDefensiveScheme(excludeCurrent = true): DefensiveScheme {
    const down = this.state.down;
    const dist = this.state.distance;
    const los = this.state.lineOfScrimmage;
    const qtr = this.state.quarter;
    const time = this.state.timeRemaining;
    const current = this.state.defensiveScheme;
    const fieldZone = this.getFieldZoneLabel(los);
    const twoMinRush = (qtr === 2 || qtr >= 4) && time <= 125;

    // Reset per-snap custom drawn defense overrides when Auto-Coach picks a fresh shell
    this.customDefenseConfig = {
      scheme: current || 'COVER_2_ZONE',
      coverageDepth: los >= 95 ? 'PRESS' : twoMinRush ? 'CUSHION' : 'CUSHION',
      shadeDirection: 'BALANCED',
      qbSpyEnabled: false,
      blitzLanes: [],
      zoneDrops: []
    };

    let candidates: DefensiveScheme[];
    let reason = `${fieldZone} · ${down}&${dist}`;
    if (los >= 95 || (down >= 3 && dist <= 2)) {
      candidates = ['GOAL_LINE', 'DOUBLE_A_GAP', 'COVER_1_PRESS', 'ZERO_BLITZ', 'CORNER_CAT_BLITZ'];
      reason = los >= 95 ? 'Goal Line Stand · Heavy Box' : `Short Yardage (${down}&${dist})`;
    } else if (los < 12) {
      candidates = ['FIRE_ZONE_BLITZ', 'COVER_1_PRESS', 'DOUBLE_A_GAP', 'NICKEL_BLITZ'];
      reason = 'Backed Up · Safety Pressure';
    } else if (los >= 80) {
      candidates = ['COVER_1_ROBBER', 'COVER_2_MAN', 'FIRE_ZONE_BLITZ', 'COVER_3_MATCH', 'TAMPA_2'];
      reason = `Red Zone Clamp · ${down}&${dist}`;
    } else if (twoMinRush && down >= 2) {
      candidates = ['QUARTERS_4', 'DIME_PASS_SHELL', 'PREVENT_DEEP', 'COVER_3_MATCH', 'COVER_6_HALF'];
      reason = 'Late Clock · Deep Shell';
    } else if (down >= 3 && dist >= 7) {
      candidates = ['DIME_PASS_SHELL', 'QUARTERS_4', 'PREVENT_DEEP', 'COVER_6_HALF', 'COVER_3_MATCH', 'TAMPA_2'];
      reason = `3rd & Long · Pass Umbrella`;
    } else if (down === 2 && dist >= 7) {
      candidates = ['COVER_2_ZONE', 'COVER_2_MAN', 'TAMPA_2', 'COVER_3_MATCH', 'NICKEL_COVER_3', 'FIRE_ZONE_BLITZ', 'COVER_1_ROBBER'];
      reason = `2nd & ${dist} · Split Shell`;
    } else {
      candidates = ['COVER_1_PRESS', 'COVER_1_ROBBER', 'COVER_2_ZONE', 'COVER_3_SKY', 'NICKEL_COVER_3', 'TAMPA_2', 'NICKEL_BLITZ', 'FIRE_ZONE_BLITZ', 'DOUBLE_A_GAP', 'COVER_6_HALF'];
      reason = `${fieldZone} · Balanced Call`;
    }

    if (excludeCurrent && current && candidates.length > 1) {
      candidates = candidates.filter(s => s !== current);
    }
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    if (!this.isUserOffense()) {
      const meta = DEFENSIVE_SCHEMES.find(s => s.id === chosen) || DEFENSIVE_SCHEMES[0];
      this.state.autoCoachCall = {
        side: 'DEFENSE',
        playName: meta.label,
        fieldZone,
        reason
      };
    }
    return chosen;
  }

  public setDefensiveScheme(scheme: DefensiveScheme): DefensiveScheme {
    const meta = DEFENSIVE_SCHEMES.find(s => s.id === scheme) || DEFENSIVE_SCHEMES[0];
    this.applyDefensiveScheme(meta.id);
    if (this.state.phase === 'PRE_PLAY') {
      this.setupEntities(false);
    }
    audio.playClick();
    const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    this.addFloatingText(losX + 4 * this.YARD_PX, 180, `DEF: ${meta.short}`, '#38bdf8');
    this.emitState();
    return meta.id;
  }

  public cycleUserDefensiveScheme(): DefensiveScheme {
    const idx = DEFENSIVE_SCHEMES.findIndex(s => s.id === this.state.defensiveScheme);
    const nextMeta = DEFENSIVE_SCHEMES[(idx + 1) % DEFENSIVE_SCHEMES.length];
    return this.setDefensiveScheme(nextMeta.id);
  }

  private isDesignedQbRunPlay(play = this.state.selectedPlay): boolean {
    return play.type === 'RUN' && Boolean(play.isQbBootleg);
  }

  private selectFreshOffensivePlay(currentId?: string): OffensivePlay {
    const down = this.state.down;
    const dist = this.state.distance;
    const los = this.state.lineOfScrimmage;
    const qtr = this.state.quarter;
    const time = this.state.timeRemaining;
    const curPlay = PLAYBOOK.find(p => p.id === currentId);
    const fieldZone = this.getFieldZoneLabel(los);

    let pool = PLAYBOOK.filter(p => p.id !== currentId && p.id !== 'special-fg' && p.id !== 'special-punt');
    const runPlays = pool.filter(p => p.type === 'RUN');
    const passPlays = pool.filter(p => p.type === 'PASS');
    const isTwoMinDrill = (qtr === 2 || qtr >= 4) && time <= 125;

    let reason = `${fieldZone} · ${down}&${dist}`;

    if (los < 10) {
      // Backed up inside own 10: quick rhythm throws & safe downhill runs
      const safePlays = pool.filter(
        p =>
          p.name.toLowerCase().includes('slant') ||
          p.name.toLowerCase().includes('quick') ||
          p.name.toLowerCase().includes('flat') ||
          p.isRunInside
      );
      if (safePlays.length >= 2) pool = safePlays;
      reason = 'Backed Up · Safe Gain';
    } else if (los >= 95 && dist <= 5) {
      // Goal line: power runs, fades, quick slants
      const glPlays = pool.filter(
        p =>
          p.type === 'RUN' ||
          p.name.toLowerCase().includes('fade') ||
          p.name.toLowerCase().includes('slant') ||
          p.name.toLowerCase().includes('corner')
      );
      if (glPlays.length >= 2) pool = glPlays;
      reason = 'Goal Line Attack';
    } else if (los >= 80 && los < 95) {
      // Red zone: quick hitters, corner routes, screens, tough runs
      const rzPlays = pool.filter(
        p =>
          p.name.toLowerCase().includes('slant') ||
          p.name.toLowerCase().includes('corner') ||
          p.name.toLowerCase().includes('out') ||
          p.name.toLowerCase().includes('screen') ||
          p.type === 'RUN'
      );
      if (rzPlays.length >= 3) pool = rzPlays;
      reason = `Red Zone · ${down}&${dist}`;
    } else if (isTwoMinDrill && passPlays.length > 4) {
      const hurryPlays = passPlays.filter(
        p =>
          p.routes.some(r => r.route === 'OUT' || r.route === 'CORNER' || r.route === 'STREAK' || r.route === 'SLANT' || r.route === 'WHEEL')
      );
      pool = hurryPlays.length >= 3 ? hurryPlays : passPlays;
      reason = '2-Min Drill · Quick Sideline';
    } else if (down >= 3 && dist >= 7) {
      if (passPlays.length > 4) pool = passPlays;
      reason = `${down === 4 ? '4th' : '3rd'} & ${dist} · Move Chains`;
    } else if (dist <= 3 && (down >= 3 || Math.random() < 0.72)) {
      const shortYdg = pool.filter(p => p.type === 'RUN' || p.name.toLowerCase().includes('slant') || p.name.toLowerCase().includes('quick'));
      if (shortYdg.length >= 2) pool = shortYdg;
      reason = `Short Yardage (${down}&${dist})`;
    } else if (curPlay?.type === 'PASS' && (dist <= 4 || this.state.gameplan === 'GROUND_POUND' || (down <= 2 && Math.random() < 0.72))) {
      if (runPlays.length > 0) pool = runPlays;
      reason = `${fieldZone} · Establish Run`;
    } else if (curPlay?.type === 'RUN' && down >= 2 && dist >= 5 && Math.random() < 0.72) {
      if (passPlays.length > 4) pool = passPlays;
      reason = `${fieldZone} · Play Action / Air`;
    }

    const diffFormation = pool.filter(p => p.formation !== curPlay?.formation);
    const finalPool = diffFormation.length >= 3 ? diffFormation : pool;
    const chosen = finalPool[Math.floor(Math.random() * finalPool.length)] || PLAYBOOK[0];

    if (this.isUserOffense()) {
      this.state.autoCoachCall = {
        side: 'OFFENSE',
        playName: chosen.name,
        fieldZone,
        reason
      };
    }
    return chosen;
  }

  public setPaused(paused: boolean) {
    this.isPaused = paused;
    if (paused) {
      this.activePointerId = null;
      this.secondaryActionPointer = null;
      this.pointerMode = 'NONE';
      this.gestureMoveVec = { x: 0, y: 0 };
      this.gestureSprint = false;
      this.recentPointerTrail = [];
    } else {
      this.lastTime = performance.now();
    }
  }

  public resizeViewport(containerWidth: number, containerHeight: number) {
    if (containerWidth <= 0 || containerHeight <= 0) return;
    const aspect = containerWidth / containerHeight;
    const nextWidth = Math.max(600, Math.min(880, Math.round(this.FIELD_HEIGHT_PX * aspect)));
    if (this.canvas.width !== nextWidth || this.canvas.height !== this.FIELD_HEIGHT_PX) {
      this.canvas.width = nextWidth;
      this.canvas.height = this.FIELD_HEIGHT_PX;
      this.ctx.imageSmoothingEnabled = false;
      const maxCamX = this.FIELD_WIDTH_YARDS * this.YARD_PX - this.canvas.width;
      this.cameraX = Math.max(0, Math.min(maxCamX, this.cameraX));
    }
  }

  private getDifficultyProfile() {
    const d = this.state.difficulty as string;
    let base = {
      offSpeedMult: 0.82,
      sprintMult: 1.14,
      defSpeedMult: 0.88,
      passRushFactor: 0.94,
      coverageTightness: 1.01,
      blitzChance: 0.30,
      olBlockBonusSec: 0.08
    };

    if (d === 'Rookie' || d === 'Easy') {
      base = {
        offSpeedMult: 0.85,
        sprintMult: 1.16,
        defSpeedMult: 0.78,
        passRushFactor: 0.70,
        coverageTightness: 0.86,
        blitzChance: 0.18,
        olBlockBonusSec: 0.90
      };
    } else if (d === 'All-Star' || d === 'Hard') {
      base = {
        offSpeedMult: 0.80,
        sprintMult: 1.13,
        defSpeedMult: 0.92,
        passRushFactor: 1.08,
        coverageTightness: 1.06,
        blitzChance: 0.38,
        olBlockBonusSec: -0.14
      };
    } else if (d === 'Legend' || d === 'Expert') {
      base = {
        offSpeedMult: 0.78,
        sprintMult: 1.12,
        defSpeedMult: 0.96,
        passRushFactor: 1.20,
        coverageTightness: 1.11,
        blitzChance: 0.46,
        olBlockBonusSec: -0.28
      };
    }

    const defOdds = Math.max(0.6, Math.min(1.4, (this.state.odds?.cpuDefenseOdds ?? 100) / 100));
    const offOdds = Math.max(0.6, Math.min(1.4, (this.state.odds?.cpuOffenseOdds ?? 100) / 100));

    if (this.isUserOffense()) {
      base.defSpeedMult *= 0.85 + defOdds * 0.15;
      base.passRushFactor *= defOdds;
      base.coverageTightness *= 0.86 + defOdds * 0.14;
      base.olBlockBonusSec += (1 - defOdds) * 0.75;
    } else {
      base.offSpeedMult *= 0.86 + offOdds * 0.14;
    }

    // Weekly Coach Gameplan Strategy modifiers for User team
    const gp = this.state.gameplan || 'BALANCED';
    if (this.isUserOffense()) {
      if (gp === 'AIR_RAID') {
        base.offSpeedMult *= 1.04;
      } else if (gp === 'GROUND_POUND') {
        base.olBlockBonusSec += 0.32;
      }
    } else {
      if (gp === 'BLITZ_HEAVY') {
        base.blitzChance = Math.min(0.65, base.blitzChance + 0.2);
        base.passRushFactor *= 1.12;
      } else if (gp === 'PREVENT_SHELL') {
        base.coverageTightness *= 1.07;
        base.blitzChance = Math.max(0.08, base.blitzChance - 0.12);
      }
    }

    // Adaptive CPU AI: Tracks user's recent play calls and counters spam
    if (this.isUserOffense() && this.cpuMemory.recentPlays.length >= 4) {
      const recent = this.cpuMemory.recentPlays;
      const runShare = recent.filter(p => p === 'RUN').length / recent.length;
      const passShare = 1 - runShare;
      if (passShare >= 0.68) {
        base.coverageTightness = Math.min(1.18, base.coverageTightness * 1.06);
        base.passRushFactor *= 1.05;
      } else if (runShare >= 0.65) {
        base.blitzChance = Math.min(0.7, base.blitzChance + 0.18);
        base.defSpeedMult *= 1.03;
      }
    }

    // Momentum & Hot-Streak Boost
    const momVal = this.state.momentum?.value ?? 0;
    if (this.isUserOffense()) {
      if (momVal >= 45) base.offSpeedMult *= 1.035;
      else if (momVal <= -45) base.passRushFactor *= 1.08;
    } else {
      if (momVal >= 45) {
        base.defSpeedMult *= 1.04;
        base.passRushFactor *= 1.08;
      } else if (momVal <= -45) {
        base.offSpeedMult *= 1.035;
      }
    }

    return base;
  }

  public flipSelectedPlay() {
    if (this.state.phase !== 'PRE_PLAY' || !this.isUserOffense()) return;
    const play = this.state.selectedPlay;
    if (play.id === 'special-fg' || play.id === 'special-punt') return;

    audio.playClick();
    const mirroredRoutes = play.routes.map(r => ({
      receiverIndex: r.receiverIndex === 0 ? 1 : r.receiverIndex === 1 ? 0 : r.receiverIndex,
      route: r.route
    }));
    const nextPlay: OffensivePlay = {
      ...play,
      isRunLeft: play.isRunInside ? play.isRunLeft : !play.isRunLeft,
      routes: mirroredRoutes
    };
    this.state.playFlipped = !this.state.playFlipped;
    this.state.selectedPlay = nextPlay;
    this.setupEntities(false);
    this.addFloatingText((10 + this.state.lineOfScrimmage) * this.YARD_PX, 220, 'PLAY FLIPPED!', '#38bdf8');
    this.emitState();
  }

  private isEligiblePassCatcher(ent: GameEntity): boolean {
    return ent.team === 'OFFENSE' && !ent.hasBall && (ent.receiverIdx !== undefined || ent.role === 'RB');
  }

  private getSkillSpeed(attr: number, minBase: number, span: number, mult = 1): number {
    const norm = Math.max(0, Math.min(1, (attr - 50) / 49));
    return (minBase + norm * span) * mult;
  }

  private getCoachBonus(team: Team, role: Team['coaches'][number]['role']): number {
    const rating = team.coaches?.find(c => c.role === role)?.rating ?? 2;
    return rating - 2;
  }

  private getKickAccuracyThreshold(kicker?: Player, stBonus = 0): number {
    const acc = (kicker?.attributes.kickAccuracy ?? 76) + stBonus * 2.5;
    const env = this.getEnv();
    const windPenalty = (env.windSpeedMph / 25) * 0.04 + env.rainIntensity * 0.022;
    const baseWindow = 0.14 + Math.max(0, (acc - 55) / 44) * 0.16;
    return Math.max(0.11, Math.min(0.32, baseWindow - windPenalty));
  }

  private configureKickMeterForTeam(team: Team) {
    const kicker = team.roster.find(p => p.position === 'K');
    const stBonus = this.getCoachBonus(team, 'SPECIAL_TEAMS');
    const acc = (kicker?.attributes.kickAccuracy ?? 76) + stBonus * 2;
    const norm = Math.max(0, Math.min(1, (acc - 55) / 44));
    const env = this.getEnv();
    const windCrossShift = -env.windDirection * (env.windSpeedMph / 25) * 0.14;
    this.kickTargetCenter = Math.max(0.24, Math.min(0.76, 0.5 + windCrossShift));
    this.kickStage = 'AIM';
    this.kickAimValue = this.kickTargetCenter;
    this.kickPowerValue = 0.86;
    this.kickMeterSpeed = 0.036 - norm * 0.011;
    this.kickMeterValue = 0.12;
    this.kickMeterDirection = 1;
    const windCrossPenalty = Math.max(0, (env.windSpeedMph - 8) / 17) * 0.04;
    const thresh = Math.max(0.075, this.getKickAccuracyThreshold(kicker, stBonus) - windCrossPenalty);
    this.state.kickMeterState = {
      stage: 'AIM',
      aimValue: this.kickAimValue,
      powerValue: this.kickPowerValue,
      targetAim: this.kickTargetCenter,
      sweetSpotWidth: thresh * 2
    };
  }

  public getMaxThrowRangePx(qb?: GameEntity): number {
    const throwAttr = qb?.playerRef?.attributes.throwPower || 78;
    const stamina = qb?.stamina ?? this.qbArmStamina ?? 100;
    const env = this.getEnv();
    const wetBallDrag = env.rainIntensity * (this.state.ballStyle === 'SNOW_GRIP' ? 0.025 : 0.06);
    const windRangeMod = env.windAlongX * (env.windSpeedMph / 25) * 0.06;
    const weatherMult = Math.max(0.86, Math.min(1.06, 1 - wetBallDrag + windRangeMod));
    return calculateQbMaxThrowYards(throwAttr, stamina) * this.YARD_PX * weatherMult;
  }

  // Gesture & Action Triggers
  public setVirtualMove(dx: number, dy: number) {
    this.virtualMove.x = Math.max(-1, Math.min(1, dx));
    this.virtualMove.y = Math.max(-1, Math.min(1, dy));
  }

  public setVirtualSprint(active: boolean) {
    this.virtualSprint = active;
  }

  public triggerJuke(dirOverride?: number) {
    if (this.state.phase !== 'PLAY_ACTIVE' || !this.isUserOffense()) return;
    const carrier = this.entities.find(e => e.hasBall);
    if (carrier && (carrier.jukeCooldown || 0) === 0 && !carrier.isTackled) {
      const agility = carrier.playerRef?.attributes.agility ?? 78;
      const agiNorm = Math.max(0, Math.min(1, (agility - 55) / 44));
      carrier.jukeCooldown = Math.round(33 - agiNorm * 15);
      const staScale = carrier.stamina > 18 ? 1 : 0.78;
      carrier.stamina = Math.max(0, carrier.stamina - 9);
      const dirY =
        dirOverride !== undefined && dirOverride !== 0
          ? Math.sign(dirOverride)
          : this.gestureMoveVec.y !== 0
            ? Math.sign(this.gestureMoveVec.y)
            : this.virtualMove.y !== 0
              ? Math.sign(this.virtualMove.y)
              : Math.random() > 0.5
                ? 1
                : -1;
      const grip = this.getEnv().turfGrip;
      carrier.jukeBurstTimer = 14;
      carrier.jukeVisualDir = dirY;
      carrier.vy = dirY * ((6.7 + agiNorm * 2.9) * staScale * (0.86 + grip * 0.14));
      carrier.vx += (1.35 + agiNorm * 1.2) * staScale * grip;
      carrier.x += 2.2;
      audio.playJuke();
      this.spawnTurfBurst(carrier.x, carrier.y + 10, this.getFieldSplashColor());

      // Snappy ankle-breaker fakeout on nearby tacklers!
      let shakedDefender = false;
      for (const def of this.entities) {
        if (def.team !== 'DEFENSE' || def.knockdownTimer > 0) continue;
        const d = Math.hypot(def.x - carrier.x, def.y - carrier.y);
        if (d < 46 && def.x >= carrier.x - 14) {
          const defAwr = def.playerRef?.attributes.awareness ?? 76;
          const shakeProb = Math.max(0.28, Math.min(0.84, 0.44 + agiNorm * 0.34 - (defAwr - 75) * 0.005));
          if (Math.random() < shakeProb) {
            def.reactionLagTimer = Math.max(def.reactionLagTimer || 0, 18);
            def.vx *= 0.18;
            def.vy = -dirY * 2.5;
            shakedDefender = true;
          }
        }
      }

      this.addFloatingText(
        carrier.x,
        carrier.y - 24,
        shakedDefender ? 'ANKLE BREAKER!' : 'JUKE!',
        shakedDefender ? '#facc15' : '#38bdf8'
      );
    }
  }

  public triggerJump() {
    if (this.state.phase !== 'PLAY_ACTIVE') return;
    const calcJumpVz = (ent: GameEntity, bonus = 0) => {
      const jmp = ent.playerRef?.attributes.jumping ?? 76;
      return 5.4 + (jmp / 100) * 1.75 + bonus;
    };

    if (this.isUserOffense()) {
      const carrier = this.entities.find(e => e.hasBall);
      if (carrier && carrier.z === 0 && carrier.hurdleCooldown === 0 && !carrier.isTackled && !carrier.isSliding) {
        carrier.stamina = Math.max(0, carrier.stamina - 11);
        carrier.isHurdling = true;
        carrier.isSliding = false;
        carrier.vz = calcJumpVz(carrier, 0.25);
        carrier.z = 1;
        carrier.vx += 2.3;
        carrier.hurdleCooldown = 38;
        audio.playJump();
        this.spawnTurfBurst(carrier.x, carrier.y + 10, '#facc15');
        this.addFloatingText(carrier.x, carrier.y - 26, 'HURDLE!', '#facc15');
      } else if (this.ball.isAirborne) {
        let bestWr: GameEntity | null = null;
        let minD = 999;
        for (const wr of this.entities.filter(e => this.isEligiblePassCatcher(e))) {
          const d = Math.hypot(wr.x - this.ball.targetX, wr.y - this.ball.targetY);
          if (d < minD) {
            minD = d;
            bestWr = wr;
          }
        }
        if (bestWr && bestWr.z === 0 && minD < 145) {
          bestWr.vz = calcJumpVz(bestWr, 0.35);
          bestWr.z = 1;
          audio.playJump();
        }
      }
    } else if (this.activeDefender && this.activeDefender.z === 0 && !this.activeDefender.isDiving && this.activeDefender.knockdownTimer === 0) {
      const def = this.activeDefender;
      if (this.ball.isAirborne && !this.ball.isFieldGoal) {
        const dx = this.ball.targetX - def.x;
        const dy = this.ball.targetY - def.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 4 && dist < 175) {
          const lungeSpeed = Math.max(def.speed * 1.48, 4.9);
          def.vx = (dx / dist) * lungeSpeed;
          def.vy = (dy / dist) * lungeSpeed;
          def.facing = dx >= 0 ? 1 : -1;
        }
        def.isHurdling = true;
        def.vz = calcJumpVz(def, 0.65);
        def.z = 1;
        def.hurdleCooldown = 26;
        audio.playJump();
        this.spawnTurfBurst(def.x, def.y + 10, '#38bdf8');
        this.addFloatingText(def.x, def.y - 26, 'BALL HAWK!', '#38bdf8');
      } else {
        def.isHurdling = true;
        def.vz = calcJumpVz(def, 0.35);
        def.z = 1;
        def.hurdleCooldown = 26;
        audio.playJump();
        this.addFloatingText(def.x, def.y - 26, 'LEAP!', '#38bdf8');
      }
    }
  }

  public triggerDive() {
    if (this.state.phase !== 'PLAY_ACTIVE') return;

    if (this.isUserOffense()) {
      const carrier = this.entities.find(e => e.hasBall);
      if (carrier && !carrier.isDiving && !carrier.isTackled) {
        const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
        if (carrier.role === 'QB' && (carrier.x > losX + 6 || this.qbScrambling)) {
          carrier.isSliding = true;
          carrier.isHurdling = false;
          carrier.isDiving = true;
          carrier.diveTimer = 18;
          carrier.vx = 4.6;
          carrier.vy *= 0.25;
          carrier.vz = 0;
          carrier.z = 0;
          audio.playDive();
          this.spawnTurfBurst(carrier.x, carrier.y + 10, '#7dd3fc');
          this.addFloatingText(carrier.x, carrier.y - 24, 'QB SLIDE!', '#38bdf8');
          return;
        }

        carrier.stamina = Math.max(0, carrier.stamina - 9);
        carrier.isSliding = false;
        carrier.isHurdling = false;
        carrier.isDiving = true;
        carrier.diveTimer = 20;
        carrier.vx = 6.9;
        carrier.vz = 2.9;
        carrier.z = Math.max(carrier.z, 1);
        audio.playDive();
        this.spawnTurfBurst(carrier.x, carrier.y + 10, '#86efac');
        this.addFloatingText(carrier.x, carrier.y - 24, 'DIVE!', '#4ade80');
      }
    } else if (this.activeDefender && !this.activeDefender.isDiving && this.activeDefender.knockdownTimer === 0) {
      this.executeDefenderDive(this.activeDefender);
    }
  }

  public triggerStiffArm() {
    if (this.state.phase !== 'PLAY_ACTIVE' || !this.isUserOffense() || this.isAiming) return;
    const carrier = this.entities.find(e => e.hasBall);
    if (!carrier || carrier.isTackled || carrier.isDiving || carrier.isSliding || (carrier.stiffArmCooldown || 0) > 0) {
      return;
    }
    carrier.stamina = Math.max(0, carrier.stamina - 8);
    carrier.stiffArmTimer = 18;
    carrier.stiffArmCooldown = 34;
    carrier.vx += 0.95;
    audio.playStiffArm();

    const nearDef = this.entities
      .filter(d => d.team === 'DEFENSE' && d.knockdownTimer === 0 && d.x >= carrier.x - 10 && d.x <= carrier.x + 36 && Math.abs(d.y - carrier.y) <= 24)
      .sort((a, b) => Math.hypot(a.x - carrier.x, a.y - carrier.y) - Math.hypot(b.x - carrier.x, b.y - carrier.y))[0];

    if (nearDef) {
      const strStat = carrier.playerRef?.attributes.strength ?? 76;
      const defTck = nearDef.playerRef?.attributes.tackling ?? 76;
      const successProb = Math.max(0.45, Math.min(0.88, 0.68 + (strStat - defTck) * 0.008));
      if (Math.random() < successProb) {
        nearDef.knockdownTimer = 28;
        nearDef.isDiving = false;
        nearDef.isHitSticking = false;
        nearDef.vx = -5.4;
        nearDef.vy = (nearDef.y >= carrier.y ? 1 : -1) * 4.2;
        this.screenShake = Math.max(this.screenShake, 6);
        this.hitStopFrames = 2;
        this.spawnTurfBurst(carrier.x + 12, carrier.y, '#fb923c');
        this.addFloatingText(carrier.x, carrier.y - 28, 'STIFF ARM!', '#fb923c');
      } else {
        this.spawnTurfBurst(carrier.x + 10, carrier.y, '#fbbf24');
        this.addFloatingText(carrier.x, carrier.y - 24, 'STIFF ARM CHECK!', '#fbbf24');
      }
    } else {
      this.spawnTurfBurst(carrier.x + 10, carrier.y, '#fb923c');
      this.addFloatingText(carrier.x, carrier.y - 24, 'STIFF ARM!', '#fb923c');
    }
  }

  public triggerActiveBlockShed() {
    if (this.state.phase !== 'PLAY_ACTIVE' || this.isUserOffense() || !this.activeDefender) return;
    const def = this.activeDefender;
    if ((def.shedCooldown || 0) > 0 || def.knockdownTimer > 0) return;

    const nearBlk = this.entities
      .filter(b => b.team === 'OFFENSE' && ['LT', 'LG', 'C', 'RG', 'RT', 'TE'].includes(b.role))
      .sort((a, b) => Math.hypot(a.x - def.x, a.y - def.y) - Math.hypot(b.x - def.x, b.y - def.y))[0];

    if (nearBlk && Math.hypot(nearBlk.x - def.x, nearBlk.y - def.y) < 38) {
      this.attemptBlockShed(def, nearBlk);
      return;
    }

    def.shedCooldown = 22;
    def.shedBurstTimer = 14;
    def.vx = (def.facing || -1) * Math.max(def.speed * 1.38, 4.4);
    audio.playStiffArm();
    this.spawnTurfBurst(def.x, def.y + 6, '#38bdf8');
    this.addFloatingText(def.x, def.y - 24, 'RIP MOVE!', '#38bdf8');
  }

  public getLiveControlFlags() {
    const isUserOffense = this.isUserOffense();
    const qb = this.entities.find(e => e.role === 'QB' && e.hasBall);
    const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    const isQbRun = this.isDesignedQbRunPlay();
    const isQbBehindLos = Boolean(isUserOffense && qb && qb.x <= losX + 12 && !this.qbScrambling && !isQbRun);
    const canSlide = Boolean(isUserOffense && qb && (qb.x > losX + 6 || this.qbScrambling || isQbRun));
    return {
      isUserOffense,
      isQbBehindLos,
      isQbScrambling: this.qbScrambling,
      isBallAirborne: this.ball.isAirborne && !this.ball.isFieldGoal,
      isBlocked: Boolean(!isUserOffense && this.activeDefender?.isBlocked),
      canSlide,
      passTrajectory: this.selectedPassTrajectory,
      canPumpFake: Boolean(isQbBehindLos && (this.pumpFakeCooldown || 0) === 0),
      canScramble: Boolean(isQbBehindLos),
      isQbRollingOut: this.isQbRollingOut
    };
  }

  public cyclePassTrajectory(): 'AUTO' | 'BULLET' | 'TOUCH' | 'LOB' {
    const modes: ('AUTO' | 'BULLET' | 'TOUCH' | 'LOB')[] = ['AUTO', 'BULLET', 'TOUCH', 'LOB'];
    const curIdx = modes.indexOf(this.selectedPassTrajectory);
    this.selectedPassTrajectory = modes[(curIdx + 1) % modes.length];
    audio.playClick();
    const qb = this.entities.find(e => e.role === 'QB');
    const color =
      this.selectedPassTrajectory === 'BULLET'
        ? '#38bdf8'
        : this.selectedPassTrajectory === 'LOB'
          ? '#f59e0b'
          : this.selectedPassTrajectory === 'TOUCH'
            ? '#a855f7'
            : '#4ade80';
    this.addFloatingText(qb?.x || 200, (qb?.y || 160) - 28, `TRAJECTORY: ${this.selectedPassTrajectory}`, color);
    this.emitState();
    return this.selectedPassTrajectory;
  }

  public setPassTrajectory(mode: 'AUTO' | 'BULLET' | 'TOUCH' | 'LOB') {
    this.selectedPassTrajectory = mode;
    this.emitState();
  }

  public triggerPumpFake() {
    if (this.state.phase !== 'PLAY_ACTIVE' || !this.isUserOffense()) return;
    const qb = this.entities.find(e => e.role === 'QB' && e.hasBall);
    const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    if (!qb || qb.x > losX + 12 || this.qbScrambling || this.pumpFakeCooldown > 0) return;

    this.pumpFakeCooldown = 32;
    qb.throwAnimTimer = 8;
    audio.playThrow('NORMAL');
    this.addFloatingText(qb.x, qb.y - 28, '💨 PUMP FAKE!', '#38bdf8');

    for (const def of this.entities) {
      if (def.team === 'DEFENSE' && (def.role === 'LB' || def.role === 'S' || def.role === 'CB')) {
        const dist = Math.hypot(def.x - qb.x, def.y - qb.y);
        if (dist < 260) {
          def.pumpFakeBiteTimer = 22;
          this.addFloatingText(def.x, def.y - 20, 'BITES!', '#facc15');
        }
      }
    }
    this.emitState();
  }

  public triggerScramble() {
    if (this.state.phase !== 'PLAY_ACTIVE' || !this.isUserOffense()) return;
    const qb = this.entities.find(e => e.role === 'QB' && e.hasBall);
    if (!qb) return;
    this.qbScrambling = true;
    this.isQbRollingOut = false;
    qb.speed = Math.max(qb.speed, 2.9);
    qb.vx += 2.2;
    audio.playJuke();
    this.spawnTurfBurst(qb.x, qb.y + 10, '#38bdf8');
    this.addFloatingText(qb.x, qb.y - 28, '⚡ SCRAMBLE BURST!', '#38bdf8');
    this.emitState();
  }

  public triggerRollOut(dirOverride?: number) {
    if (this.state.phase !== 'PLAY_ACTIVE' || !this.isUserOffense()) return;
    const qb = this.entities.find(e => e.role === 'QB' && e.hasBall);
    if (!qb) return;
    const dir = dirOverride !== undefined && dirOverride !== 0
      ? Math.sign(dirOverride)
      : (this.isQbRollingOut ? -this.qbRollOutDir : (qb.y > (this.FIELD_TOP + this.FIELD_BOTTOM) / 2 ? -1 : 1));
    this.isQbRollingOut = true;
    this.qbRollOutDir = dir;
    this.autoDropbackTimer = 0;
    qb.vy = dir * Math.max(2.9, qb.speed * 1.15);
    qb.vx = 0.65;
    qb.facing = 1;
    audio.playJuke();
    this.spawnTurfBurst(qb.x, qb.y + 10, '#38bdf8');
    this.addFloatingText(qb.x, qb.y - 28, dir < 0 ? 'ROLL LEFT!' : 'ROLL RIGHT!', '#38bdf8');
    this.emitState();
  }

  public triggerHitStick() {
    if (this.state.phase !== 'PLAY_ACTIVE' || this.isUserOffense() || !this.activeDefender) return;
    const def = this.activeDefender;
    if (def.knockdownTimer > 0 || def.isDiving) return;
    this.executeDefenderDive(def);
    this.emitState();
  }

  public triggerBallHawk() {
    if (this.state.phase !== 'PLAY_ACTIVE' || this.isUserOffense()) return;
    if (!this.ball.isAirborne || this.ball.isFieldGoal) return;

    const defenders = this.entities.filter(e => e.team === 'DEFENSE' && e.knockdownTimer === 0);
    if (defenders.length === 0) return;

    defenders.sort(
      (a, b) =>
        Math.hypot(a.x - this.ball.targetX, a.y - this.ball.targetY) -
        Math.hypot(b.x - this.ball.targetX, b.y - this.ball.targetY)
    );
    const bestDef = defenders[0];
    this.activeDefender = bestDef;

    const dx = this.ball.targetX - bestDef.x;
    const dy = this.ball.targetY - bestDef.y;
    const dist = Math.hypot(dx, dy);
    const hawkSpeed = Math.max(bestDef.speed * 1.65, 5.6);
    if (dist > 2) {
      bestDef.vx = (dx / dist) * hawkSpeed;
      bestDef.vy = (dy / dist) * hawkSpeed;
      bestDef.facing = dx >= 0 ? 1 : -1;
    }
    bestDef.z = 1;
    const jmp = bestDef.playerRef?.attributes.jumping ?? 78;
    bestDef.vz = 5.8 + (jmp / 100) * 2.2;
    bestDef.isHurdling = true;
    bestDef.isBallHawking = true;
    bestDef.hurdleCooldown = 28;
    audio.playJump();
    this.spawnTurfBurst(bestDef.x, bestDef.y + 8, '#38bdf8');
    this.addFloatingText(bestDef.x, bestDef.y - 28, '🦅 BALL-HAWK PICK!', '#38bdf8');
    this.emitState();
  }

  public hotRouteReceiver(receiverIdx: number): string {
    if (this.state.phase !== 'PRE_PLAY' || !this.isUserOffense()) return '';
    const availableRoutes: ('STREAK' | 'SLANT' | 'OUT' | 'POST' | 'CURL' | 'CORNER')[] = [
      'STREAK',
      'SLANT',
      'OUT',
      'POST',
      'CURL',
      'CORNER'
    ];
    const curRoutes = [...this.state.selectedPlay.routes];
    const existing = curRoutes.find(r => r.receiverIndex === receiverIdx);
    const curRouteType = existing ? existing.route : 'STREAK';
    const curIdx = availableRoutes.indexOf(curRouteType as any);
    const nextRoute = availableRoutes[(curIdx + 1) % availableRoutes.length];

    this.state.selectedPlay = {
      ...this.state.selectedPlay,
      routes: curRoutes.some(r => r.receiverIndex === receiverIdx)
        ? curRoutes.map(r => (r.receiverIndex === receiverIdx ? { ...r, route: nextRoute } : r))
        : [...curRoutes, { receiverIndex: receiverIdx, route: nextRoute }]
    };

    this.setupEntities(false);
    audio.playSelect();
    const label = receiverIdx === 0 ? 'WR1' : receiverIdx === 1 ? 'WR2' : 'TE';
    this.addFloatingText(
      (10 + this.state.lineOfScrimmage) * this.YARD_PX,
      this.FIELD_TOP + 50 + receiverIdx * 45,
      `${label}: ${nextRoute}`,
      '#38bdf8'
    );
    this.emitState();
    return nextRoute;
  }

  public switchDefender() {
    if (this.state.phase !== 'PLAY_ACTIVE' || this.isUserOffense()) return;
    const targetX = this.ball.isAirborne ? this.ball.targetX : this.ball.carrier?.x || this.ball.x;
    const targetY = this.ball.isAirborne ? this.ball.targetY : this.ball.carrier?.y || this.ball.y;
    const defenders = this.entities.filter(ent => ent.team === 'DEFENSE' && ent !== this.activeDefender);
    defenders.sort((a, b) => Math.hypot(a.x - targetX, a.y - targetY) - Math.hypot(b.x - targetX, b.y - targetY));
    if (defenders[0]) {
      this.activeDefender = defenders[0];
      if (Math.hypot(this.gestureMoveVec.x, this.gestureMoveVec.y) <= 0.05 && Math.hypot(this.virtualMove.x, this.virtualMove.y) <= 0.05) {
        this.hasUserSteeredDefense = false;
      }
      audio.playDefenseSwitch();
      this.addFloatingText(defenders[0].x, defenders[0].y - 24, 'SWITCH', '#38bdf8');
    }
  }

  private attemptBlockShed(def: GameEntity, blk: GameEntity): boolean {
    if ((def.shedCooldown || 0) > 0) return false;
    def.shedCooldown = 22;
    const rushStat = def.playerRef?.attributes.passRush || def.playerRef?.attributes.runDefense || def.playerRef?.attributes.strength || 78;
    const blkStat = blk.playerRef?.attributes.passBlock || blk.playerRef?.attributes.runBlock || 76;
    const shedProb = Math.max(0.32, Math.min(0.78, 0.52 + (rushStat - blkStat) * 0.009));

    if (Math.random() < shedProb) {
      def.shedBurstTimer = 24;
      def.isBlocked = false;
      blk.blockTimer = Math.max(0, (blk.blockTimer || 0) - 45);
      blk.knockdownTimer = 18;
      def.vx = -def.speed * 1.45;
      audio.playStiffArm();
      this.spawnTurfBurst(def.x, def.y + 6, '#38bdf8');
      this.addFloatingText(def.x, def.y - 26, 'SHED!', '#38bdf8');
      return true;
    } else {
      audio.playTackle();
      this.addFloatingText(blk.x, blk.y - 24, 'BLOCKED!', '#f59e0b');
      return false;
    }
  }

  private executeDefenderDive(def: GameEntity) {
    def.isDiving = true;
    def.isHurdling = false;
    def.isHitSticking = true;

    const carrier =
      this.ball.carrier ||
      this.entities.find(e => e.hasBall) ||
      this.handoffTargetRb ||
      (this.ball.isAirborne && this.ball.intendedReceiver ? this.ball.intendedReceiver : null) ||
      this.entities
        .filter(e => e.team === 'OFFENSE' && ['RB', 'QB', 'WR', 'TE'].includes(e.role))
        .sort((a, b) => Math.hypot(a.x - def.x, a.y - def.y) - Math.hypot(b.x - def.x, b.y - def.y))[0] ||
      null;

    if (carrier) {
      const rawDist = Math.max(1, Math.hypot(carrier.x - def.x, carrier.y - def.y));
      const leadFrames = Math.min(5, rawDist / 24);
      const tx = carrier.x + (carrier.vx || 0) * leadFrames;
      const ty = Math.max(this.FIELD_TOP + 8, Math.min(this.FIELD_BOTTOM - 8, carrier.y + (carrier.vy || 0) * leadFrames));
      const dx = tx - def.x;
      const dy = ty - def.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const hitSpeed = Math.min(7.2, Math.max(4.4, dist / 6.0));
      def.diveTimer = Math.max(8, Math.min(18, Math.round(dist / Math.max(4.2, hitSpeed)) + 2));
      def.vx = (dx / dist) * hitSpeed;
      def.vy = (dy / dist) * hitSpeed;
      def.facing = dx >= 0 ? 1 : -1;
    } else {
      def.diveTimer = 14;
      def.vx = def.facing * 5.6;
      def.vy = 0;
    }

    def.vz = 2.5;
    def.z = Math.max(def.z, 1);
    audio.playBigHit();
    this.spawnTurfBurst(def.x, def.y + 8, '#f43f5e');
    if (def === this.activeDefender && !this.isUserOffense()) {
      this.addFloatingText(def.x, def.y - 26, 'HIT!', '#ef4444');
    }
  }

  private emitState() {
    this.state.liveControls = this.getLiveControlFlags();
    if (this.onPlayOver) this.onPlayOver();
    if (this.onStateUpdate) this.onStateUpdate({ ...this.state });
  }

  private getOffenseTeam(): Team {
    return this.state.possession === 'HOME' ? this.state.homeTeam : this.state.awayTeam;
  }

  private getDefenseTeam(): Team {
    return this.state.possession === 'HOME' ? this.state.awayTeam : this.state.homeTeam;
  }

  private isUserOffense(): boolean {
    const isUserHome = this.state.isUserHome;
    return (this.state.possession === 'HOME' && isUserHome) ||
           (this.state.possession === 'AWAY' && !isUserHome);
  }

  private getEnv(): MatchEnvironmentState {
    if (!this.state.environment) {
      this.initEnvironment();
    }
    return this.state.environment!;
  }

  private snapshotBaselinePlayerStats() {
    this.initialStatsSnap.clear();
    const userTeam = this.state.isUserHome ? this.state.homeTeam : this.state.awayTeam;
    for (const p of userTeam.roster) {
      this.initialStatsSnap.set(p.id, {
        passYards: p.seasonStats.passYards,
        passTds: p.seasonStats.passTds,
        rushYards: p.seasonStats.rushYards,
        rushTds: p.seasonStats.rushTds,
        recYards: p.seasonStats.recYards,
        recTds: p.seasonStats.recTds,
        tackles: p.seasonStats.tackles,
        sacks: p.seasonStats.sacks,
        interceptions: p.seasonStats.interceptions
      });
    }
  }

  private initMatchChallenges() {
    const qScale = Math.max(1, this.state.quarterLengthMin);
    const yardsTarget = Math.round(90 + qScale * 40);
    const tdTarget = qScale >= 3 ? 3 : 2;
    this.state.momentum = { value: 0, streak: 0, label: 'EVEN' };
    this.state.challenges = [
      {
        id: 'chal-yards',
        title: `Gain ${yardsTarget}+ Total Yards`,
        progress: 0,
        target: yardsTarget,
        rewardCrazers: 5,
        completed: false
      },
      {
        id: 'chal-tds',
        title: `Score ${tdTarget}+ Touchdowns`,
        progress: 0,
        target: tdTarget,
        rewardCrazers: 8,
        completed: false
      },
      {
        id: 'chal-def',
        title: 'Force 2+ Stops or Turnovers',
        progress: 0,
        target: 2,
        rewardCrazers: 8,
        completed: false
      }
    ];
  }

  private adjustMomentum(delta: number, isPositiveStreak: boolean) {
    if (!this.state.momentum) {
      this.state.momentum = { value: 0, streak: 0, label: 'EVEN' };
    }
    const nextVal = Math.max(-100, Math.min(100, this.state.momentum.value + delta));
    const nextStreak = isPositiveStreak
      ? Math.max(1, this.state.momentum.streak + 1)
      : delta < -8
        ? 0
        : this.state.momentum.streak;
    const label =
      nextVal >= 55
        ? 'UNSTOPPABLE'
        : nextVal >= 25
          ? 'ON FIRE'
          : nextVal <= -55
            ? 'CPU SURGE'
            : nextVal <= -25
              ? 'COLD'
              : 'EVEN';
    this.state.momentum = { value: nextVal, streak: nextStreak, label };
  }

  private updateChallenges() {
    if (!this.state.challenges || !this.state.teamStats) return;
    for (const c of this.state.challenges) {
      if (c.completed) continue;
      if (c.id === 'chal-yards') c.progress = Math.max(0, this.state.teamStats.userYards);
      if (c.id === 'chal-tds') c.progress = this.userTouchdowns;
      if (c.id === 'chal-def') c.progress = this.userStopsAndTurnovers;
      if (c.progress >= c.target) {
        c.progress = c.target;
        c.completed = true;
        audio.playSuccess();
        this.addFloatingText(this.ball.x || 400, 170, `CHALLENGE +${c.rewardCrazers} ZAP!`, '#4ade80');
      }
    }
  }

  private computeMatchLeaders() {
    const userTeam = this.state.isUserHome ? this.state.homeTeam : this.state.awayTeam;
    const leaders: MatchLeaderSummary[] = [];
    for (const p of userTeam.roster) {
      const base = this.initialStatsSnap.get(p.id);
      if (!base) continue;
      const pYds = p.seasonStats.passYards - base.passYards;
      const pTds = p.seasonStats.passTds - base.passTds;
      const ruYds = p.seasonStats.rushYards - base.rushYards;
      const ruTds = p.seasonStats.rushTds - base.rushTds;
      const reYds = p.seasonStats.recYards - base.recYards;
      const reTds = p.seasonStats.recTds - base.recTds;
      const tck = p.seasonStats.tackles - base.tackles;
      const sck = p.seasonStats.sacks - base.sacks;
      const ints = p.seasonStats.interceptions - base.interceptions;

      const score = pYds * 0.4 + pTds * 45 + ruYds * 0.9 + ruTds * 55 + reYds * 0.95 + reTds * 55 + tck * 12 + sck * 35 + ints * 55;
      if (score <= 5) continue;

      let statLine = '';
      if (p.position === 'QB') {
        statLine = `${pYds} PASS YDS${pTds > 0 ? ` · ${pTds} TD` : ''}${ruYds > 10 ? ` · ${ruYds} RUSH` : ''}`;
      } else if (p.position === 'RB') {
        statLine = `${ruYds} RUSH YDS${ruTds > 0 ? ` · ${ruTds} TD` : ''}${reYds > 8 ? ` · ${reYds} REC` : ''}`;
      } else if (p.position === 'WR' || p.position === 'TE') {
        statLine = `${reYds} REC YDS${reTds > 0 ? ` · ${reTds} TD` : ''}`;
      } else {
        statLine = `${tck} TKL${sck > 0 ? ` · ${sck} SCK` : ''}${ints > 0 ? ` · ${ints} INT` : ''}`;
      }
      leaders.push({
        playerId: p.id,
        name: formatPlayerName(p),
        position: p.position,
        jerseyNumber: p.number,
        statLine,
        mvpScore: score
      });
    }
    leaders.sort((a, b) => b.mvpScore - a.mvpScore);
    this.state.matchLeaders = leaders.slice(0, 3);
  }

  private getFieldSplashColor(): string {
    const cond = this.getEnv().fieldCondition;
    if (cond === 'WET_SLIPPERY') return '#7dd3fc';
    if (cond === 'MUDDY') return '#92400e';
    if (cond === 'FROZEN') return '#e2e8f0';
    return '#86efac';
  }

  private initEnvironment() {
    const w = this.state.weather;
    const isSnowStadium = this.state.stadiumType === 'SNOW_COLISEUM';
    const isDome = this.state.stadiumType === 'MODERN_DOME';
    const isSmallTown = this.state.stadiumType === 'SMALL_TOWN';

    let fieldCondition: FieldCondition = 'DRY_TURF';
    let fogDensity = 0;
    let rainIntensity = 0;
    let windSpeedMph = 4;
    const windDirection: -1 | 1 = Math.random() > 0.5 ? 1 : -1;
    const windAlongX = Number(((Math.random() - 0.5) * 1.4).toFixed(2));
    let turfGrip = 1.0;

    if (w === 'RAIN') {
      rainIntensity = 0.72;
      fieldCondition = isSmallTown ? 'MUDDY' : 'WET_SLIPPERY';
      fogDensity = 0.28;
      windSpeedMph = 12 + Math.round(Math.random() * 5);
      turfGrip = isSmallTown ? 0.80 : 0.84;
    } else if (w === 'FOG') {
      fogDensity = 0.66;
      fieldCondition = 'MISTY';
      windSpeedMph = 3 + Math.round(Math.random() * 4);
      turfGrip = 0.92;
    } else if (w === 'SNOW' || (isSnowStadium && (w === 'CLEAR' || w === 'CLOUDY'))) {
      fogDensity = 0.34;
      fieldCondition = 'FROZEN';
      windSpeedMph = 10 + Math.round(Math.random() * 6);
      turfGrip = 0.84;
    } else if (w === 'WINDY') {
      fogDensity = 0.06;
      fieldCondition = 'DRY_TURF';
      windSpeedMph = 17 + Math.round(Math.random() * 6);
      turfGrip = 0.98;
    } else if (w === 'CLOUDY') {
      fogDensity = isDome ? 0 : isSmallTown ? 0.24 : 0.14;
      fieldCondition = isDome ? 'DRY_TURF' : isSmallTown ? 'DAMP' : 'DRY_TURF';
      windSpeedMph = isDome ? 0 : 6 + Math.round(Math.random() * 4);
      turfGrip = isDome ? 1.0 : isSmallTown ? 0.94 : 0.98;
    } else if (w === 'NIGHT') {
      fogDensity = isDome ? 0 : 0.17;
      fieldCondition = isDome ? 'DRY_TURF' : 'DAMP';
      windSpeedMph = isDome ? 0 : 5 + Math.round(Math.random() * 4);
      turfGrip = isDome ? 1.0 : 0.94;
    } else {
      fogDensity = 0;
      fieldCondition = 'DRY_TURF';
      windSpeedMph = isDome ? 0 : 2 + Math.round(Math.random() * 4);
      turfGrip = 1.0;
    }

    const visibilityPct = Math.round(Math.max(40, Math.min(100, 100 - fogDensity * 66 - rainIntensity * 14)));
    this.state.environment = {
      fieldCondition,
      fogDensity,
      rainIntensity,
      windSpeedMph,
      windDirection,
      windAlongX,
      turfGrip,
      visibilityPct,
      lightningFlash: 0,
      ballFocusPctX: 40,
      ballFocusPctY: 50
    };
  }

  private initTurfPatches() {
    this.turfPatches = [];
    for (let yrd = 18; yrd <= 102; yrd += 7) {
      const seed = (yrd * 31) % 100;
      const px = yrd * this.YARD_PX + (seed % 18) - 9;
      const py = this.FIELD_TOP + 52 + ((seed * 17) % (this.FIELD_BOTTOM - this.FIELD_TOP - 104));
      this.turfPatches.push({
        x: px,
        y: py,
        rx: 14 + (seed % 16),
        ry: 6 + (seed % 8),
        kind: seed % 3 === 0 ? 'MUD' : 'PUDDLE'
      });
    }
  }

  private initWeatherParticles() {
    this.weatherParticles = [];
    this.rainSplashes = [];
    this.fogBanks = [];
    const env = this.getEnv();

    const isRain = this.state.weather === 'RAIN';
    const isSnow = this.state.weather === 'SNOW' || this.state.stadiumType === 'SNOW_COLISEUM';
    const isWindy = this.state.weather === 'WINDY';

    const count = isRain ? 180 : isSnow ? 115 : isWindy ? 44 : 0;
    for (let i = 0; i < count; i++) {
      const layer: 0 | 1 = i % 3 === 0 ? 1 : 0;
      this.weatherParticles.push({
        x: Math.random() * 1400,
        y: Math.random() * this.FIELD_HEIGHT_PX,
        speed: isRain
          ? (layer === 1 ? 14 : 10.5) + Math.random() * 4.5
          : isWindy
            ? 8 + Math.random() * 5
            : (layer === 1 ? 2.4 : 1.4) + Math.random() * 1.8,
        size: isRain ? (layer === 1 ? 13 : 9) : isWindy ? 16 + Math.random() * 14 : layer === 1 ? 3.5 : 2.5,
        layer,
        driftOffset: Math.random() * Math.PI * 2
      });
    }

    const fogCount = env.fogDensity > 0.04 ? Math.max(10, Math.round(env.fogDensity * 28)) : 0;
    for (let i = 0; i < fogCount; i++) {
      this.fogBanks.push({
        x: Math.random() * 1400,
        y: 24 + Math.random() * (this.FIELD_HEIGHT_PX - 48),
        width: 210 + Math.random() * 240,
        height: 75 + Math.random() * 95,
        speed: 0.25 + Math.random() * 0.55,
        alpha: 0.22 + Math.random() * 0.28
      });
    }
  }

  public setupEntities(resetPlayClock = true) {
    this.entities = [];
    this.isAiming = false;
    this.aimHoldTime = 0;
    this.aimLockedReceiver = null;
    this.aimAtMaxRange = false;
    this.tackleResolveTimer = 0;
    this.tacklerRef = null;
    this.interceptorRef = null;
    this.autoDropbackTimer = 0;
    this.qbScrambling = false;
    this.isQbRollingOut = false;
    this.hasUserSteeredDefense = false;
    this.pointerMode = 'NONE';
    this.gestureMoveVec = { x: 0, y: 0 };
    this.gestureSprint = false;
    this.ball.intendedReceiver = null;
    this.state.touchdownScorer = undefined;
    this.spikedBall = null;
    this.lowStaminaWarned = false;
    this.livePlayPenalty = null;
    this.secondaryLivePenalty = null;
    this.pendingPlayOutcome = null;
    this.holdingCheckedThisPlay = false;
    this.defHoldCheckedThisPlay = false;
    this.rtpCheckedThisPlay = false;
    this.fumbleOccurredThisPlay = false;
    this.qbReleaseTimer = 0;
    this.state.rbRunArmed = false;
    this.rbSnapHintPulse = 0;
    if (resetPlayClock) {
      this.prePlayClockAcc = 0;
      this.state.playClock = 25;
    }
    this.state.activePenaltyText = null;
    this.state.pendingPenalty = null;
    this.state.activeChallengeReview = null;
    this.replayPlayback = null;
    this.state.replayState = null;
    this.state.canShowReplay = this.lastCompletedPlayFrames.length >= 8;
    this.penaltyFlag = null;
    this.challengeRedFlag = null;
    this.chainMeasurement = null;
    this.kickPhaseState = null;
    this.ball.isPunt = false;
    this.ball.isKickoff = false;
    this.ball.isKick = false;
    this.ball.isLooseFumble = false;
    this.ball.fumbledBy = null;
    this.ball.fumbleGraceTimer = 0;

    if (this.state.homeOffPlayDesignsLeft === undefined) this.state.homeOffPlayDesignsLeft = 2;
    if (this.state.awayOffPlayDesignsLeft === undefined) this.state.awayOffPlayDesignsLeft = 2;
    if (this.state.homeDefPlayDesignsLeft === undefined) this.state.homeDefPlayDesignsLeft = 2;
    if (this.state.awayDefPlayDesignsLeft === undefined) this.state.awayDefPlayDesignsLeft = 2;
    this.state.homePlayTimeouts = this.state.homeOffPlayDesignsLeft;
    this.state.awayPlayTimeouts = this.state.awayOffPlayDesignsLeft;

    const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    const centerY = (this.FIELD_TOP + this.FIELD_BOTTOM) / 2;
    const scheme = this.state.defensiveScheme || 'COVER_2_ZONE';

    this.referees = [
      {
        x: Math.max(4 * this.YARD_PX, losX - 7.5 * this.YARD_PX),
        y: centerY - 22,
        role: 'REFEREE',
        facing: 1,
        animFrame: 0,
        signal: 'NONE',
        signalTimer: 0
      },
      {
        x: Math.min(115 * this.YARD_PX, losX + 12.0 * this.YARD_PX),
        y: centerY + 30,
        role: 'UMPIRE',
        facing: -1,
        animFrame: 0,
        signal: 'NONE',
        signalTimer: 0
      },
      {
        x: Math.min(110 * this.YARD_PX, losX + 0.6 * this.YARD_PX),
        y: this.FIELD_TOP + 10,
        role: 'LINE_JUDGE',
        facing: -1,
        animFrame: 0,
        signal: 'NONE',
        signalTimer: 0
      }
    ];

    const offTeam = this.getOffenseTeam();
    const defTeam = this.getDefenseTeam();

    const activeOffRoster = offTeam.roster.filter(p => !p.isBenched && !p.injuryStatus);
    const healthyOffPool = offTeam.roster.filter(p => !p.injuryStatus);
    const activeDefRoster = defTeam.roster.filter(p => !p.isBenched && !p.injuryStatus);
    const healthyDefPool = defTeam.roster.filter(p => !p.injuryStatus);

    const offPool = activeOffRoster.length >= 6 ? activeOffRoster : healthyOffPool.length >= 6 ? healthyOffPool : offTeam.roster;
    const defPool = activeDefRoster.length >= 5 ? activeDefRoster : healthyDefPool.length >= 5 ? healthyDefPool : defTeam.roster;

    const pickSlot = (pool: Player[], full: Player[], pos: string, idx = 0) => {
      const fromPool = pool.filter(p => p.position === pos);
      if (fromPool[idx]) return fromPool[idx];
      const fromHealthy = full.filter(p => p.position === pos && !p.injuryStatus);
      if (fromHealthy[idx]) return fromHealthy[idx];
      if (fromHealthy[0]) return fromHealthy[0];
      return full.filter(p => p.position === pos)[idx] || full.find(p => p.position === pos);
    };

    const qbPlayer = pickSlot(offPool, offTeam.roster, 'QB', 0);
    const rbPlayer = pickSlot(offPool, offTeam.roster, 'RB', 0);
    const wr1 = pickSlot(offPool, offTeam.roster, 'WR', 0);
    const wr2 = pickSlot(offPool, offTeam.roster, 'WR', 1) || wr1;
    const tePlayer = pickSlot(offPool, offTeam.roster, 'TE', 0);

    const olFallback = offPool.filter(p => ['OL', 'LT', 'LG', 'C', 'RG', 'RT'].includes(p.position));
    const ltPlayer = pickSlot(offPool, offTeam.roster, 'LT', 0) || olFallback[0];
    const lgPlayer = pickSlot(offPool, offTeam.roster, 'LG', 0) || olFallback[1] || olFallback[0];
    const cPlayer = pickSlot(offPool, offTeam.roster, 'C', 0) || olFallback[2] || olFallback[0];
    const rgPlayer = pickSlot(offPool, offTeam.roster, 'RG', 0) || olFallback[3] || olFallback[0];
    const rtPlayer = pickSlot(offPool, offTeam.roster, 'RT', 0) || olFallback[4] || olFallback[0];

    const profile = this.getDifficultyProfile();
    const offOcBonus = this.getCoachBonus(offTeam, 'OFFENSIVE_COORD');
    const offTrainingBonus = Math.max(0, (offTeam.facilities?.training ?? 2) - 2) * 0.015;
    const defDcBonus = this.getCoachBonus(defTeam, 'DEFENSIVE_COORD');
    const defTrainingBonus = Math.max(0, (defTeam.facilities?.training ?? 2) - 2) * 0.015;
    const isRunPlay = this.state.selectedPlay.type === 'RUN';
    const isAlwaysWorks = Boolean(this.state.selectedPlay.isAlwaysWorks);

    const effOffSpeedMult = profile.offSpeedMult * (1 + offOcBonus * 0.015 + offTrainingBonus) * (isAlwaysWorks ? 1.18 : 1);
    const effDefSpeedMult = profile.defSpeedMult * (1 + defDcBonus * 0.015 + defTrainingBonus);

    const getBlockDuration = (ol?: Player) => {
      if (isAlwaysWorks) return 420;
      const blkRating = isRunPlay
        ? (ol?.attributes.runBlock || 75)
        : (ol?.attributes.passBlock || 75);
      const strRating = ol?.attributes.strength || 75;
      const effBlk = blkRating * 0.78 + strRating * 0.22;
      const baseSec = 2.05 + (effBlk / 100) * 1.35 + profile.olBlockBonusSec + offOcBonus * 0.22 + offTrainingBonus * 8;
      return Math.max(70, Math.round(baseSec * 60));
    };

    const makeOL = (role: GameRole, yOffset: number, xOffset: number, p?: Player, fallbackNum = 65): GameEntity => ({
      x: losX + xOffset,
      y: centerY + yOffset,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: 1.45,
      team: 'OFFENSE',
      role,
      playerRef: p,
      jerseyNumber: p?.number || fallbackNum,
      animFrame: 0,
      facing: 1,
      hasBall: false,
      isTackled: false,
      isDiving: false,
      diveTimer: 0,
      knockdownTimer: 0,
      throwAnimTimer: 0,
      jukeCooldown: 0,
      hurdleCooldown: 0,
      stamina: 100,
      bodyType: 'HEAVY_LINEMAN',
      skinTone: p?.portrait.skinTone ?? 1,
      hasVisor: p?.equipment?.visor ?? false,
      hasHelmetStripe: p?.equipment?.helmetStripe ?? true,
      hasGloves: p?.equipment?.gloves ?? true,
      hasArmSleeves: p?.equipment?.armSleeves ?? false,
      hasHighSocks: p?.equipment?.socksStyle === 'HIGH',
      blockTimer: getBlockDuration(p)
    });

    const ltEntity = makeOL('LT', -36, -9, ltPlayer, 72);
    const lgEntity = makeOL('LG', -18, -7, lgPlayer, 66);
    const cEntity = makeOL('C', 0, -6, cPlayer, 62);
    const rgEntity = makeOL('RG', 18, -7, rgPlayer, 68);
    const rtEntity = makeOL('RT', 36, -9, rtPlayer, 77);
    this.entities.push(ltEntity, lgEntity, cEntity, rgEntity, rtEntity);

    // Dynamic Offensive Alignment Variations per Play / Snap (Shotgun, I-Form, Singleback, Trips, Twins, Heavy TE)
    const baseFormation = this.state.selectedPlay.formation || 'SHOTGUN';
    const alignVariants =
      baseFormation === 'SHOTGUN'
        ? ['SHOTGUN SPREAD', 'SHOTGUN TRIPS', 'SHOTGUN TWINS']
        : baseFormation === 'I_FORMATION'
          ? ['I-FORMATION', 'HEAVY TE POWER']
          : ['SINGLEBACK', 'SINGLEBACK TWINS', 'SINGLEBACK TRIPS'];
    const snapHash = Math.abs(this.state.lineOfScrimmage * 7 + this.state.down * 3 + (this.state.currentDrivePlays || 0) + this.state.selectedPlay.name.length);
    const chosenAlign = alignVariants[snapHash % alignVariants.length];
    this.state.offensiveAlignment = chosenAlign;

    const isShotgun = baseFormation === 'SHOTGUN';
    const isIForm = baseFormation === 'I_FORMATION';
    const qbDepth = isShotgun ? 5.4 * this.YARD_PX : isIForm ? 3.2 * this.YARD_PX : 3.6 * this.YARD_PX;
    const qbX = Math.max(2 * this.YARD_PX, losX - qbDepth);

    const qbEntity: GameEntity = {
      x: qbX,
      y: centerY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: this.getSkillSpeed(qbPlayer?.attributes.mobility || 72, 1.95, 0.90, effOffSpeedMult),
      team: 'OFFENSE',
      role: 'QB',
      playerRef: qbPlayer,
      jerseyNumber: qbPlayer?.number || 12,
      animFrame: 0,
      facing: 1,
      hasBall: true,
      isTackled: false,
      isDiving: false,
      diveTimer: 0,
      knockdownTimer: 0,
      throwAnimTimer: 0,
      jukeCooldown: 0,
      hurdleCooldown: 0,
      stamina: this.qbArmStamina,
      bodyType: qbPlayer?.bodyType || 'BALANCED',
      skinTone: qbPlayer?.portrait.skinTone ?? 1,
      hasVisor: qbPlayer?.equipment?.visor ?? false,
      hasHelmetStripe: qbPlayer?.equipment?.helmetStripe ?? true,
      hasGloves: qbPlayer?.equipment?.gloves ?? false,
      hasArmSleeves: qbPlayer?.equipment?.armSleeves ?? false,
      hasHighSocks: qbPlayer?.equipment?.socksStyle === 'HIGH'
    };
    this.entities.push(qbEntity);

    this.ball.carrier = qbEntity;
    this.ball.x = qbEntity.x;
    this.ball.y = qbEntity.y;
    this.ball.z = 0;
    this.ball.isAirborne = false;
    this.ball.isFieldGoal = false;

    const rbRunsFlare = this.state.selectedPlay.type === 'PASS' || this.state.selectedPlay.isQbBootleg;
    const rbFlareWaypoints = rbRunsFlare
      ? [
          { x: Math.min(115 * this.YARD_PX, losX - 1.0 * this.YARD_PX), y: Math.min(this.FIELD_BOTTOM - 18, centerY + 56) },
          { x: Math.min(115 * this.YARD_PX, losX + 4.5 * this.YARD_PX), y: Math.min(this.FIELD_BOTTOM - 18, centerY + 74) },
          { x: Math.min(115 * this.YARD_PX, losX + 18 * this.YARD_PX), y: Math.min(this.FIELD_BOTTOM - 20, centerY + 64) }
        ]
      : undefined;

    const rbXOffset = isShotgun ? 6.0 * this.YARD_PX : isIForm ? 6.6 * this.YARD_PX : 6.2 * this.YARD_PX;
    const rbYOffset = isShotgun ? (this.state.playFlipped ? -18 : 18) : isIForm ? 0 : (this.state.playFlipped ? -10 : 10);
    const rbEntity: GameEntity = {
      x: Math.max(1.5 * this.YARD_PX, losX - rbXOffset),
      y: centerY + rbYOffset,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: this.getSkillSpeed(rbPlayer?.attributes.speed || 84, 2.38, 1.18, effOffSpeedMult),
      team: 'OFFENSE',
      role: 'RB',
      playerRef: rbPlayer,
      jerseyNumber: rbPlayer?.number || 24,
      animFrame: 0,
      facing: 1,
      hasBall: false,
      isTackled: false,
      isDiving: false,
      diveTimer: 0,
      knockdownTimer: 0,
      throwAnimTimer: 0,
      jukeCooldown: 0,
      hurdleCooldown: 0,
      stamina: 100,
      bodyType: rbPlayer?.bodyType || 'POWER_BUILD',
      skinTone: rbPlayer?.portrait.skinTone ?? 2,
      hasVisor: rbPlayer?.equipment?.visor ?? true,
      hasHelmetStripe: rbPlayer?.equipment?.helmetStripe ?? true,
      hasGloves: rbPlayer?.equipment?.gloves ?? true,
      hasArmSleeves: rbPlayer?.equipment?.armSleeves ?? false,
      hasHighSocks: rbPlayer?.equipment?.socksStyle === 'HIGH',
      routeProgress: 0,
      routeWaypoints: rbFlareWaypoints,
      extendDirX: 1,
      extendDirY: 0
    };
    this.entities.push(rbEntity);

    let wr1Y = centerY - 96;
    let wr2Y = centerY + 96;
    let teY = centerY - 50;
    let wr1X = losX - 6;
    let wr2X = losX - 6;
    let teX = losX - 8;

    if (chosenAlign.includes('TRIPS')) {
      wr1Y = centerY - 100;
      wr2Y = centerY - 64;
      teY = centerY + 78;
      wr2X = losX - 14;
    } else if (chosenAlign.includes('TWINS')) {
      wr1Y = centerY - 96;
      wr2Y = centerY - 54;
      teY = centerY + 50;
      wr2X = losX - 12;
    } else if (chosenAlign.includes('HEAVY TE')) {
      wr1Y = centerY - 78;
      wr2Y = centerY + 78;
      teY = this.state.playFlipped ? centerY + 48 : centerY - 48;
      teX = losX - 10;
    } else if (this.state.playFlipped) {
      teY = centerY + 50;
    }

    const clampFieldY = (y: number) => Math.max(this.FIELD_TOP + 18, Math.min(this.FIELD_BOTTOM - 18, y));

    const motionTarget = this.state.selectedPlay.motionTarget;
    if (motionTarget === 'WR1') {
      wr1Y = clampFieldY(wr1Y + (wr1Y < centerY ? 28 : -28));
      wr1X -= 4;
    } else if (motionTarget === 'WR2') {
      wr2Y = clampFieldY(wr2Y + (wr2Y < centerY ? 28 : -28));
      wr2X -= 4;
    } else if (motionTarget === 'TE') {
      teY = clampFieldY(teY + (teY < centerY ? 26 : -26));
      teX -= 5;
    }

    const wrConfigs = [
      { x: wr1X, y: wr1Y, p: wr1, num: 18, type: 'TALL_LEAN' as const, role: 'WR' as const },
      { x: wr2X, y: wr2Y, p: wr2, num: 88, type: 'AGILE' as const, role: 'WR' as const },
      { x: teX, y: teY, p: tePlayer, num: 85, type: 'POWER_BUILD' as const, role: 'TE' as const }
    ];

    wrConfigs.forEach((info, idx) => {
      const routeData = this.calculateRouteWaypoints(idx, losX, info.y, info.x);
      this.entities.push({
        x: info.x,
        y: info.y,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: this.getSkillSpeed(info.p?.attributes.speed || 80, info.role === 'TE' ? 2.10 : 2.24, info.role === 'TE' ? 0.90 : 1.12, effOffSpeedMult),
        team: 'OFFENSE',
        role: info.role,
        receiverIdx: idx,
        playerRef: info.p,
        jerseyNumber: info.p?.number || info.num,
        animFrame: 0,
        facing: 1,
        hasBall: false,
        isTackled: false,
        isDiving: false,
        diveTimer: 0,
        knockdownTimer: 0,
        throwAnimTimer: 0,
        jukeCooldown: 0,
        hurdleCooldown: 0,
        stamina: 100,
        bodyType: info.p?.bodyType || info.type,
        skinTone: info.p?.portrait.skinTone ?? (idx % 4),
        hasVisor: info.p?.equipment?.visor ?? false,
        hasHelmetStripe: info.p?.equipment?.helmetStripe ?? true,
        hasGloves: info.p?.equipment?.gloves ?? true,
        hasArmSleeves: info.p?.equipment?.armSleeves ?? false,
        hasHighSocks: info.p?.equipment?.socksStyle === 'HIGH',
        blockTimer: isRunPlay ? (info.role === 'TE' ? 210 : 170) : 0,
        snapReleaseTimer: 16,
        routeProgress: 0,
        routeWaypoints: routeData.waypoints,
        extendDirX: routeData.extendX,
        extendDirY: routeData.extendY
      });
    });

    const pickDefSlot = (pos: string, idx = 0) => {
      const fromPool = defPool.filter(p => p.position === pos);
      if (fromPool[idx]) return fromPool[idx];
      const fromHealthy = defTeam.roster.filter(p => p.position === pos && !p.injuryStatus);
      if (fromHealthy[idx]) return fromHealthy[idx];
      if (fromHealthy[0]) return fromHealthy[0];
      return defTeam.roster.filter(p => p.position === pos)[idx] || defTeam.roster.find(p => p.position === pos);
    };

    const dl1 = pickDefSlot('DE', 0);
    const dl2 = pickDefSlot('DT', 0);
    const lb1 = pickDefSlot('LB', 0);
    const cb1 = pickDefSlot('CB', 0);
    const cb2 = pickDefSlot('CB', 1) || cb1;
    const s1 = pickDefSlot('S', 0);

    const makeDL = (role: GameRole, yOffset: number, blockTarget: GameEntity, p?: Player, num = 99): GameEntity => {
      const rushRating = isRunPlay ? (p?.attributes.runDefense || 78) : (p?.attributes.passRush || 78);
      return {
        x: losX + (scheme === 'GOAL_LINE' ? 11 : 14),
        y: centerY + yOffset,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: this.getSkillSpeed(rushRating, 1.56, 0.68, effDefSpeedMult),
        team: 'DEFENSE',
        role,
        playerRef: p,
        jerseyNumber: p?.number || num,
        animFrame: 0,
        facing: -1,
        hasBall: false,
        isTackled: false,
        isDiving: false,
        diveTimer: 0,
        knockdownTimer: 0,
        throwAnimTimer: 0,
        jukeCooldown: 0,
        hurdleCooldown: 0,
        stamina: 100,
        bodyType: role.startsWith('DT') ? 'HEAVY_LINEMAN' : 'POWER_BUILD',
        skinTone: p?.portrait.skinTone ?? 2,
        hasVisor: p?.equipment?.visor ?? false,
        hasHelmetStripe: p?.equipment?.helmetStripe ?? false,
        hasGloves: p?.equipment?.gloves ?? true,
        hasArmSleeves: p?.equipment?.armSleeves ?? false,
        hasHighSocks: p?.equipment?.socksStyle === 'HIGH',
        blockTarget,
        shedTimer: Math.round(14 + Math.random() * 14),
        shedBurstTimer: 0,
        shedCooldown: 0
      };
    };

    const dlSpread =
      scheme === 'GOAL_LINE' || scheme === 'DOUBLE_A_GAP'
        ? 0.84
        : scheme === 'DIME_PASS_SHELL' || scheme === 'PREVENT_DEEP'
          ? 1.15
          : scheme === 'QUARTERS_4'
            ? 1.08
            : 1.0;
    const leEntity = makeDL('LE', Math.round(-36 * dlSpread), ltEntity, dl1, 99);
    const dt1Entity = makeDL('DT1', Math.round(-13 * dlSpread), cEntity, dl2, 92);
    const dt2Entity = makeDL('DT2', Math.round(14 * dlSpread), rgEntity, dl2, 95);
    const reEntity = makeDL('RE', Math.round(36 * dlSpread), rtEntity, dl1, 97);
    this.entities.push(leEntity, dt1Entity, dt2Entity, reEntity);

    // Real Defensive Scheme Positioning & Assignment Setup (18 Schemes)
    const lbBlitz =
      scheme === 'NICKEL_BLITZ' ||
      scheme === 'DOUBLE_A_GAP' ||
      scheme === 'FIRE_ZONE_BLITZ' ||
      scheme === 'ZERO_BLITZ' ||
      (scheme === 'GOAL_LINE' && Math.random() < 0.65) ||
      (!['TAMPA_2', 'QUARTERS_4', 'DIME_PASS_SHELL', 'PREVENT_DEEP'].includes(scheme) && Math.random() < profile.blitzChance * 0.45);

    const lbX =
      scheme === 'GOAL_LINE' || scheme === 'DOUBLE_A_GAP'
        ? losX + 2.2 * this.YARD_PX
        : scheme === 'NICKEL_BLITZ' || scheme === 'FIRE_ZONE_BLITZ' || scheme === 'ZERO_BLITZ'
          ? losX + 2.8 * this.YARD_PX
          : scheme === 'DIME_PASS_SHELL' || scheme === 'PREVENT_DEEP'
            ? losX + 5.6 * this.YARD_PX
            : losX + 4.0 * this.YARD_PX;
    const lbY =
      scheme === 'NICKEL_BLITZ' || scheme === 'FIRE_ZONE_BLITZ'
        ? centerY + (snapHash % 2 === 0 ? -38 : 38)
        : scheme === 'DOUBLE_A_GAP'
          ? centerY + (snapHash % 2 === 0 ? -8 : 8)
          : centerY + (scheme === 'COVER_3_SKY' || scheme === 'COVER_3_MATCH' ? -10 : 0);
    const lbCoverZone: GameEntity['coverZone'] = lbBlitz
      ? 'BLITZ'
      : scheme === 'TAMPA_2' || scheme === 'DIME_PASS_SHELL'
        ? 'DEEP_MID'
        : scheme === 'GOAL_LINE'
          ? 'BOX'
          : 'HOOK';

    const mlbEntity: GameEntity = {
      x: lbX,
      y: lbY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: this.getSkillSpeed(lb1?.attributes.speed || 80, 2.16, 0.98, effDefSpeedMult),
      team: 'DEFENSE',
      role: 'LB',
      playerRef: lb1,
      jerseyNumber: lb1?.number || 54,
      animFrame: 0,
      facing: -1,
      hasBall: false,
      isTackled: false,
      isDiving: false,
      diveTimer: 0,
      knockdownTimer: 0,
      throwAnimTimer: 0,
      jukeCooldown: 0,
      hurdleCooldown: 0,
      stamina: lb1?.attributes.stamina ?? 90,
      bodyType: 'POWER_BUILD',
      skinTone: lb1?.portrait.skinTone ?? 4,
      hasVisor: lb1?.equipment?.visor ?? false,
      hasHelmetStripe: lb1?.equipment?.helmetStripe ?? true,
      hasGloves: lb1?.equipment?.gloves ?? true,
      hasArmSleeves: lb1?.equipment?.armSleeves ?? false,
      hasHighSocks: lb1?.equipment?.socksStyle === 'HIGH',
      isBlitzing: lbBlitz,
      coverZone: lbCoverZone,
      zoneAnchorY: centerY,
      shedBurstTimer: 0,
      shedCooldown: 0
    };
    this.entities.push(mlbEntity);
    this.activeDefender = mlbEntity;

    const cbDepthYards =
      scheme === 'COVER_1_PRESS' || scheme === 'COVER_1_ROBBER' || scheme === 'COVER_2_MAN' || scheme === 'ZERO_BLITZ'
        ? 1.8
        : scheme === 'CORNER_CAT_BLITZ'
          ? 2.2
          : scheme === 'GOAL_LINE'
            ? 2.2
            : scheme === 'PREVENT_DEEP'
              ? 8.5
              : scheme === 'DIME_PASS_SHELL'
                ? 6.4
                : scheme === 'QUARTERS_4' || scheme === 'COVER_6_HALF'
                  ? 5.6
                  : scheme === 'COVER_3_SKY' || scheme === 'COVER_3_MATCH' || scheme === 'NICKEL_COVER_3' || scheme === 'FIRE_ZONE_BLITZ'
                    ? 4.8
                    : 3.6;
    const cbCoverZone: GameEntity['coverZone'] =
      scheme === 'COVER_2_ZONE' || scheme === 'TAMPA_2' || scheme === 'COVER_6_HALF'
        ? 'FLAT'
        : scheme === 'COVER_3_SKY' || scheme === 'COVER_3_MATCH' || scheme === 'QUARTERS_4' || scheme === 'NICKEL_COVER_3' || scheme === 'FIRE_ZONE_BLITZ' || scheme === 'DIME_PASS_SHELL' || scheme === 'PREVENT_DEEP'
          ? 'DEEP_THIRD'
          : 'MAN';

    const catBlitzIdx = scheme === 'CORNER_CAT_BLITZ' ? (snapHash % 2) : -1;

    this.entities.push({
      x: losX + cbDepthYards * this.YARD_PX,
      y: clampFieldY(wr1Y),
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: this.getSkillSpeed(cb1?.attributes.speed || 84, 2.26, 1.04, effDefSpeedMult),
      team: 'DEFENSE',
      role: 'CB',
      receiverIdx: 0,
      playerRef: cb1,
      jerseyNumber: cb1?.number || 21,
      animFrame: 0,
      facing: -1,
      hasBall: false,
      isTackled: false,
      isDiving: false,
      diveTimer: 0,
      knockdownTimer: 0,
      throwAnimTimer: 0,
      jukeCooldown: 0,
      hurdleCooldown: 0,
      stamina: cb1?.attributes.stamina ?? 92,
      bodyType: 'AGILE',
      skinTone: cb1?.portrait.skinTone ?? 3,
      hasVisor: cb1?.equipment?.visor ?? false,
      hasHelmetStripe: cb1?.equipment?.helmetStripe ?? true,
      hasGloves: cb1?.equipment?.gloves ?? true,
      hasArmSleeves: cb1?.equipment?.armSleeves ?? false,
      hasHighSocks: cb1?.equipment?.socksStyle === 'HIGH',
      isBlitzing: catBlitzIdx === 0,
      coverZone: catBlitzIdx === 0 ? 'BLITZ' : cbCoverZone,
      zoneAnchorY: clampFieldY(wr1Y),
      shedBurstTimer: 0,
      shedCooldown: 0
    });

    this.entities.push({
      x: losX + cbDepthYards * this.YARD_PX,
      y: clampFieldY(wr2Y),
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: this.getSkillSpeed(cb2?.attributes.speed || 84, 2.26, 1.04, effDefSpeedMult),
      team: 'DEFENSE',
      role: 'CB',
      receiverIdx: 1,
      playerRef: cb2,
      jerseyNumber: cb2?.number || 23,
      animFrame: 0,
      facing: -1,
      hasBall: false,
      isTackled: false,
      isDiving: false,
      diveTimer: 0,
      knockdownTimer: 0,
      throwAnimTimer: 0,
      jukeCooldown: 0,
      hurdleCooldown: 0,
      stamina: cb2?.attributes.stamina ?? 92,
      bodyType: 'AGILE',
      skinTone: cb2?.portrait.skinTone ?? 2,
      hasVisor: cb2?.equipment?.visor ?? false,
      hasHelmetStripe: cb2?.equipment?.helmetStripe ?? true,
      hasGloves: cb2?.equipment?.gloves ?? true,
      hasArmSleeves: cb2?.equipment?.armSleeves ?? false,
      hasHighSocks: cb2?.equipment?.socksStyle === 'HIGH',
      isBlitzing: catBlitzIdx === 1,
      coverZone: catBlitzIdx === 1 ? 'BLITZ' : cbCoverZone,
      zoneAnchorY: clampFieldY(wr2Y),
      shedBurstTimer: 0,
      shedCooldown: 0
    });

    let safetyStartY = centerY;
    if (scheme === 'COVER_2_ZONE' || scheme === 'COVER_2_MAN' || scheme === 'TAMPA_2' || scheme === 'QUARTERS_4' || scheme === 'COVER_6_HALF') {
      safetyStartY = centerY + (snapHash % 2 === 0 ? -44 : 44);
    } else if (scheme === 'CORNER_CAT_BLITZ') {
      safetyStartY = catBlitzIdx === 0 ? centerY - 40 : centerY + 40;
    } else if (this.isUserOffense()) {
      const topWrCount = this.cpuMemory.wrTargets[0];
      const botWrCount = this.cpuMemory.wrTargets[1];
      if (topWrCount >= botWrCount + 2) safetyStartY = centerY - 46;
      else if (botWrCount >= topWrCount + 2) safetyStartY = centerY + 46;
    }

    const safetyBlitz = scheme === 'ZERO_BLITZ' || scheme === 'DOUBLE_A_GAP';
    const safetyDepthYards =
      scheme === 'GOAL_LINE' || scheme === 'DOUBLE_A_GAP'
        ? 4.6
        : scheme === 'COVER_1_ROBBER'
          ? 5.8
          : scheme === 'ZERO_BLITZ'
            ? 4.4
            : scheme === 'PREVENT_DEEP'
              ? 13.5
              : scheme === 'DIME_PASS_SHELL'
                ? 11.4
                : scheme === 'QUARTERS_4' || scheme === 'COVER_6_HALF'
                  ? 9.8
                  : scheme === 'COVER_3_SKY' || scheme === 'COVER_3_MATCH' || scheme === 'NICKEL_COVER_3' || scheme === 'FIRE_ZONE_BLITZ'
                    ? 8.8
                    : 7.8;

    this.entities.push({
      x: Math.min(115 * this.YARD_PX, losX + safetyDepthYards * this.YARD_PX),
      y: clampFieldY(safetyStartY),
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: this.getSkillSpeed(s1?.attributes.speed || 84, 2.26, 1.02, effDefSpeedMult),
      team: 'DEFENSE',
      role: 'S',
      receiverIdx: 2,
      playerRef: s1,
      jerseyNumber: s1?.number || 32,
      animFrame: 0,
      facing: -1,
      hasBall: false,
      isTackled: false,
      isDiving: false,
      diveTimer: 0,
      knockdownTimer: 0,
      throwAnimTimer: 0,
      jukeCooldown: 0,
      hurdleCooldown: 0,
      stamina: s1?.attributes.stamina ?? 92,
      bodyType: 'AGILE',
      skinTone: s1?.portrait.skinTone ?? 1,
      hasVisor: s1?.equipment?.visor ?? true,
      hasHelmetStripe: s1?.equipment?.helmetStripe ?? true,
      hasGloves: s1?.equipment?.gloves ?? true,
      hasArmSleeves: s1?.equipment?.armSleeves ?? false,
      hasHighSocks: s1?.equipment?.socksStyle === 'HIGH',
      isBlitzing: safetyBlitz,
      coverZone: safetyBlitz ? 'BLITZ' : scheme === 'GOAL_LINE' ? 'BOX' : scheme === 'COVER_1_ROBBER' ? 'HOOK' : 'DEEP_MID',
      zoneAnchorY: clampFieldY(safetyStartY),
      shedBurstTimer: 0,
      shedCooldown: 0
    });

    // Apply Custom Pro Defense Designer overrides when User is on Defense!
    if (!this.isUserOffense() && this.customDefenseConfig) {
      const cfg = this.customDefenseConfig;
      const defenders = this.entities.filter(e => e.team === 'DEFENSE');
      defenders.forEach((def, slotIdx) => {
        if (def.role === 'CB') {
          if (cfg.coverageDepth === 'PRESS') {
            def.x = losX + 1.8 * this.YARD_PX;
          } else if (cfg.coverageDepth === 'CUSHION') {
            def.x = Math.max(def.x, losX + 5.0 * this.YARD_PX);
          }
          if (cfg.shadeDirection === 'INSIDE') {
            def.y = clampFieldY(def.y + (def.y < centerY ? 5 : -5));
          } else if (cfg.shadeDirection === 'OUTSIDE') {
            def.y = clampFieldY(def.y + (def.y < centerY ? -5 : 5));
          }
        }
        if (cfg.qbSpyEnabled && def.role === 'LB') {
          def.isBlitzing = false;
          def.coverZone = 'BOX';
          def.zoneAnchorY = centerY;
        }
        const customBlitz = cfg.blitzLanes.find(b => b.defenderSlotIndex === slotIdx);
        if (customBlitz) {
          def.isBlitzing = true;
          def.coverZone = 'BLITZ';
          def.targetX = Math.max(2 * this.YARD_PX, losX + customBlitz.targetDxFromLos);
          def.targetY = clampFieldY(customBlitz.targetY);
        }
        const customZone = cfg.zoneDrops.find(z => z.defenderSlotIndex === slotIdx);
        if (customZone) {
          def.isBlitzing = false;
          def.coverZone = 'DEEP_THIRD';
          def.targetX = Math.min(115 * this.YARD_PX, losX + customZone.dxFromLos);
          def.zoneAnchorY = clampFieldY(this.FIELD_TOP + customZone.yNorm * (this.FIELD_BOTTOM - this.FIELD_TOP));
        }
      });
    }

    const backfieldMinX = Math.min(...this.entities.map(e => e.x));
    const losFocus = losX - this.canvas.width * 0.30;
    const focusX = Math.min(losFocus, backfieldMinX - 3.2 * this.YARD_PX);
    const maxCamX = this.FIELD_WIDTH_YARDS * this.YARD_PX - this.canvas.width;
    this.cameraX = Math.max(0, Math.min(maxCamX, focusX));
  }

  private calculateRouteWaypoints(
    receiverIndex: number,
    losX: number,
    startY: number,
    startX = losX - 8
  ): { waypoints: { x: number; y: number }[]; extendX: number; extendY: number } {
    const play = this.state.selectedPlay;
    const maxEndX = 115 * this.YARD_PX;
    const clampX = (x: number) => Math.max(2 * this.YARD_PX, Math.min(maxEndX, x));
    const clampY = (y: number) => Math.max(this.FIELD_TOP + 20, Math.min(this.FIELD_BOTTOM - 20, y));

    if (play.customWaypoints && play.customWaypoints[receiverIndex]?.length) {
      const customPts = play.customWaypoints[receiverIndex].map((off: CustomRouteOffset) => ({
        x: clampX(startX + off.dx),
        y: clampY(startY + off.dy)
      }));
      const last = customPts[customPts.length - 1];
      const prev = customPts.length > 1 ? customPts[customPts.length - 2] : { x: startX, y: startY };
      const dx = last.x - prev.x;
      const dy = last.y - prev.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      return {
        waypoints: customPts,
        extendX: dx / len,
        extendY: dy / len
      };
    }

    const routeItem = play.routes.find(r => r.receiverIndex === receiverIndex);
    const routeType = routeItem ? routeItem.route : 'STREAK';

    const waypoints: { x: number; y: number }[] = [];
    const centerY = (this.FIELD_TOP + this.FIELD_BOTTOM) / 2;
    const isTop = startY < centerY;

    let extendX = 1;
    let extendY = 0;

    switch (routeType) {
      case 'SLANT':
        waypoints.push({ x: clampX(losX + 4.5 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 20 * this.YARD_PX), y: clampY(isTop ? startY + 70 : startY - 70) });
        waypoints.push({ x: clampX(losX + 38 * this.YARD_PX), y: clampY(isTop ? startY + 86 : startY - 86) });
        extendX = 0.96;
        extendY = isTop ? 0.18 : -0.18;
        break;
      case 'OUT': {
        const outY = clampY(isTop ? startY - 48 : startY + 48);
        waypoints.push({ x: clampX(losX + 7.5 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 11 * this.YARD_PX), y: outY });
        waypoints.push({ x: clampX(losX + 34 * this.YARD_PX), y: outY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'IN': {
        const inY = clampY(isTop ? startY + 72 : startY - 72);
        waypoints.push({ x: clampX(losX + 8.5 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 14 * this.YARD_PX), y: inY });
        waypoints.push({ x: clampX(losX + 35 * this.YARD_PX), y: clampY(inY + (isTop ? 20 : -20)) });
        extendX = 0.97;
        extendY = isTop ? 0.15 : -0.15;
        break;
      }
      case 'POST':
        waypoints.push({ x: clampX(losX + 9 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 32 * this.YARD_PX), y: centerY });
        waypoints.push({ x: clampX(losX + 48 * this.YARD_PX), y: clampY(centerY + (isTop ? 18 : -18)) });
        extendX = 0.98;
        extendY = 0;
        break;
      case 'CORNER': {
        const cornerY = isTop ? this.FIELD_TOP + 22 : this.FIELD_BOTTOM - 22;
        waypoints.push({ x: clampX(losX + 8.5 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 28 * this.YARD_PX), y: cornerY });
        waypoints.push({ x: clampX(losX + 44 * this.YARD_PX), y: cornerY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'CURL':
        waypoints.push({ x: clampX(losX + 11 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 9.2 * this.YARD_PX), y: clampY(startY + (isTop ? 10 : -10)) });
        waypoints.push({ x: clampX(losX + 34 * this.YARD_PX), y: clampY(startY + (isTop ? 34 : -34)) });
        extendX = 0.95;
        extendY = isTop ? 0.22 : -0.22;
        break;
      case 'HITCH':
        waypoints.push({ x: clampX(losX + 6 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 4.8 * this.YARD_PX), y: clampY(startY + (isTop ? 12 : -12)) });
        waypoints.push({ x: clampX(losX + 28 * this.YARD_PX), y: clampY(startY + (isTop ? 28 : -28)) });
        extendX = 0.98;
        extendY = isTop ? 0.14 : -0.14;
        break;
      case 'COMEBACK': {
        const sideY = clampY(isTop ? startY - 32 : startY + 32);
        waypoints.push({ x: clampX(losX + 14 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 11.5 * this.YARD_PX), y: sideY });
        waypoints.push({ x: clampX(losX + 36 * this.YARD_PX), y: sideY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'WHEEL': {
        const wheelY = isTop ? this.FIELD_TOP + 22 : this.FIELD_BOTTOM - 22;
        waypoints.push({ x: clampX(losX + 2.5 * this.YARD_PX), y: wheelY });
        waypoints.push({ x: clampX(losX + 18 * this.YARD_PX), y: wheelY });
        waypoints.push({ x: clampX(losX + 44 * this.YARD_PX), y: wheelY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'SEAM':
        waypoints.push({ x: clampX(losX + 6 * this.YARD_PX), y: clampY(startY + (isTop ? 18 : -18)) });
        waypoints.push({ x: clampX(losX + 44 * this.YARD_PX), y: clampY(startY + (isTop ? 18 : -18)) });
        extendX = 1;
        extendY = 0;
        break;
      case 'DRAG': {
        const dragTargetY = clampY(isTop ? centerY + 72 : centerY - 72);
        waypoints.push({ x: clampX(losX + 3.5 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 7.5 * this.YARD_PX), y: dragTargetY });
        waypoints.push({ x: clampX(losX + 28 * this.YARD_PX), y: clampY(dragTargetY + (isTop ? 14 : -14)) });
        extendX = 0.96;
        extendY = isTop ? 0.16 : -0.16;
        break;
      }
      case 'DIG': {
        const digY = clampY(isTop ? centerY + 48 : centerY - 48);
        waypoints.push({ x: clampX(losX + 12 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 14.5 * this.YARD_PX), y: digY });
        waypoints.push({ x: clampX(losX + 38 * this.YARD_PX), y: digY });
        extendX = 0.98;
        extendY = isTop ? 0.12 : -0.12;
        break;
      }
      case 'FADE': {
        const fadeY = isTop ? this.FIELD_TOP + 20 : this.FIELD_BOTTOM - 20;
        waypoints.push({ x: clampX(losX + 5 * this.YARD_PX), y: fadeY });
        waypoints.push({ x: clampX(losX + 48 * this.YARD_PX), y: fadeY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'FLAT': {
        const flatY = isTop ? this.FIELD_TOP + 22 : this.FIELD_BOTTOM - 22;
        waypoints.push({ x: clampX(losX + 2.8 * this.YARD_PX), y: flatY });
        waypoints.push({ x: clampX(losX + 9 * this.YARD_PX), y: flatY });
        waypoints.push({ x: clampX(losX + 32 * this.YARD_PX), y: flatY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'SCREEN': {
        const screenY = isTop ? this.FIELD_TOP + 22 : this.FIELD_BOTTOM - 22;
        waypoints.push({ x: clampX(losX - 0.6 * this.YARD_PX), y: clampY(startY + (isTop ? -10 : 10)) });
        waypoints.push({ x: clampX(losX + 1.5 * this.YARD_PX), y: screenY });
        waypoints.push({ x: clampX(losX + 28 * this.YARD_PX), y: screenY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'TEXAS': {
        const fakeOutY = clampY(startY + (isTop ? -26 : 26));
        const cutBackY = clampY(centerY + (isTop ? 28 : -28));
        waypoints.push({ x: clampX(losX + 4.5 * this.YARD_PX), y: fakeOutY });
        waypoints.push({ x: clampX(losX + 13 * this.YARD_PX), y: cutBackY });
        waypoints.push({ x: clampX(losX + 34 * this.YARD_PX), y: clampY(cutBackY + (isTop ? 20 : -20)) });
        extendX = 0.92;
        extendY = isTop ? 0.35 : -0.35;
        break;
      }
      case 'STREAK':
      default:
        waypoints.push({ x: clampX(losX + 48 * this.YARD_PX), y: startY });
        extendX = 1;
        extendY = 0;
        break;
    }

    return { waypoints, extendX, extendY };
  }

  private centerCamera() {
    let focusX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    let screenRatio = 0.30;
    let targetCamX = focusX - this.canvas.width * screenRatio;

    if (this.ball.isLooseFumble) {
      focusX = this.ball.x;
      screenRatio = 0.42;
      targetCamX = focusX - this.canvas.width * screenRatio;
    } else if (this.ball.isAirborne) {
      focusX = this.ball.isFieldGoal
        ? this.ball.x + 100
        : this.ball.x + (this.ball.targetX - this.ball.x) * 0.32;
      screenRatio = 0.32;
      targetCamX = focusX - this.canvas.width * screenRatio;
    } else if (this.ball.carrier) {
      const behindLos = this.ball.carrier.role === 'QB' && this.ball.carrier.x <= (10 + this.state.lineOfScrimmage) * this.YARD_PX + 12;
      const lookAhead = behindLos ? 4.8 * this.YARD_PX : 2.6 * this.YARD_PX;
      focusX = this.ball.carrier.x + lookAhead;
      screenRatio = behindLos ? 0.32 : 0.28;
      targetCamX = focusX - this.canvas.width * screenRatio;
      if (behindLos) {
        targetCamX = Math.min(targetCamX, this.ball.carrier.x - 3.2 * this.YARD_PX);
      }
    }

    this.cameraX += (targetCamX - this.cameraX) * 0.16;

    const maxCamX = this.FIELD_WIDTH_YARDS * this.YARD_PX - this.canvas.width;
    this.cameraX = Math.max(0, Math.min(maxCamX, this.cameraX));
  }

  private pickCpuPlay(): OffensivePlay {
    const down = this.state.down;
    const dist = this.state.distance;
    const los = this.state.lineOfScrimmage;
    const cpuIsHome = this.state.possession === 'HOME';
    const scoreDiff = cpuIsHome
      ? this.state.homeScore - this.state.awayScore
      : this.state.awayScore - this.state.homeScore;
    const lateTrailing = this.state.quarter >= 4 && scoreDiff < 0 && this.state.timeRemaining < 130;

    if (down === 4) {
      if (los >= 64 && (!lateTrailing || scoreDiff >= -3)) {
        return {
          id: 'special-fg',
          name: 'Field Goal Attempt',
          type: 'PASS',
          formation: 'SINGLEBACK',
          description: 'CPU lines up for a field goal.',
          routes: []
        };
      }
      if (!lateTrailing && !(los >= 97 && dist <= 2)) {
        return {
          id: 'special-punt',
          name: 'Punt',
          type: 'PASS',
          formation: 'SINGLEBACK',
          description: 'CPU punts deep.',
          routes: []
        };
      }
    }

    const runs = PLAYBOOK.filter(p => p.type === 'RUN');
    const passes = PLAYBOOK.filter(p => p.type === 'PASS');

    if (down >= 3 && dist >= 9 && passes.length > 0) {
      return passes[Math.floor(Math.random() * passes.length)];
    }
    if (dist <= 3 && runs.length > 0 && Math.random() < 0.65) {
      return runs[Math.floor(Math.random() * runs.length)];
    }
    if (lateTrailing && passes.length > 0 && Math.random() < 0.85) {
      return passes[Math.floor(Math.random() * passes.length)];
    }
    return PLAYBOOK[Math.floor(Math.random() * PLAYBOOK.length)];
  }

  // --- Coaching Utility Triggers: Skip Defense / Skip Offense / Simulate Game ---

  private clearActiveSimAndPlayTimers() {
    if (this.playTimeoutId) {
      clearTimeout(this.playTimeoutId);
      this.playTimeoutId = null;
    }
    if (this.simTimerId) {
      clearInterval(this.simTimerId);
      this.simTimerId = null;
    }
  }

  private simulateSinglePossessionToEnd(skipKind?: 'OFFENSE' | 'DEFENSE'): void {
    const startPoss = this.state.possession;
    const startQtr = this.state.quarter;
    const offTeam = this.getOffenseTeam();
    const defTeam = this.getDefenseTeam();

    if (!this.state.teamStats) {
      this.state.teamStats = { userYards: 0, cpuYards: 0, userFirstDowns: 0, cpuFirstDowns: 0, userTurnovers: 0, cpuTurnovers: 0 };
    }

    const pickActive = <T extends Player>(list: T[], fallback: T[]): T | undefined => {
      const pool = list.length > 0 ? list : fallback;
      if (pool.length === 0) return undefined;
      return pool[Math.floor(Math.random() * pool.length)];
    };

    const healthyOff = offTeam.roster.filter(p => !p.injuryStatus);
    const healthyDef = defTeam.roster.filter(p => !p.injuryStatus);

    const qb = healthyOff.find(p => p.position === 'QB' && !p.isBenched) || healthyOff.find(p => p.position === 'QB');
    const rbPool = healthyOff.filter(p => p.position === 'RB' && !p.isBenched);
    const rbFallback = healthyOff.filter(p => p.position === 'RB');
    const receiversPool = healthyOff.filter(p => (p.position === 'WR' || p.position === 'TE') && !p.isBenched);
    const receiversFallback = healthyOff.filter(p => p.position === 'WR' || p.position === 'TE');

    const tacklerPool = healthyDef.filter(p => !p.isBenched && ['DE', 'DT', 'LB', 'CB', 'S'].includes(p.position));
    const tacklerFallback = healthyDef.filter(p => ['DE', 'DT', 'LB', 'CB', 'S'].includes(p.position));
    const passRusherPool = healthyDef.filter(p => !p.isBenched && ['DE', 'DT', 'LB'].includes(p.position));
    const dbPool = healthyDef.filter(p => !p.isBenched && ['CB', 'S', 'LB'].includes(p.position));

    const offStarters = healthyOff.filter(p => !p.isBenched && ['QB', 'RB', 'WR', 'TE', 'OL', 'LT', 'LG', 'C', 'RG', 'RT'].includes(p.position));
    const defStarters = healthyDef.filter(p => !p.isBenched && ['DE', 'DT', 'LB', 'CB', 'S'].includes(p.position));
    const offAvg = offStarters.length > 0 ? offStarters.reduce((s, p) => s + p.overall, 0) / offStarters.length : 78;
    const defAvg = defStarters.length > 0 ? defStarters.reduce((s, p) => s + p.overall, 0) / defStarters.length : 78;
    const edge = Math.max(-14, Math.min(14, offAvg - defAvg));

    let curLos = this.state.lineOfScrimmage;
    let curDown = this.state.down;
    let curFd = this.state.firstDownLine;
    let driveYards = 0;
    let drivePlays = 0;
    let pointsScored = 0;
    let scoringTeamAbbr: string | undefined;
    let endedTitle = '';
    let endedDetail = '';
    const userStartedOnOff = startPoss === (this.state.isUserHome ? 'HOME' : 'AWAY');

    const creditTurnoverDefender = (isPass: boolean) => {
      const def = isPass
        ? pickActive(dbPool, tacklerFallback)
        : pickActive(tacklerPool, tacklerFallback);
      if (!def) return null;
      if (isPass) {
        def.seasonStats.interceptions += 1;
        def.careerStats.interceptions += 1;
      } else {
        def.seasonStats.forcedFumbles += 1;
        def.careerStats.forcedFumbles += 1;
        def.seasonStats.tackles += 1;
        def.careerStats.tackles += 1;
      }
      return def;
    };

    const resolveFourthDown = (forcedEnd: boolean) => {
      if (curLos >= 60) {
        const kicker = healthyOff.find(p => p.position === 'K' && !p.isBenched) || healthyOff.find(p => p.position === 'K');
        const fgYds = 100 - curLos + 17;
        const kickAccBonus = ((kicker?.attributes.kickAccuracy ?? 76) - 75) * 0.004;
        const baseOdds = fgYds <= 35 ? 0.91 : fgYds <= 46 ? 0.78 : fgYds <= 54 ? 0.60 : 0.36;
        const made = Math.random() < Math.max(0.2, Math.min(0.96, baseOdds + kickAccBonus));
        if (kicker) {
          kicker.seasonStats.fgAttempts += 1;
          kicker.careerStats.fgAttempts += 1;
        }
        if (made) {
          if (kicker) {
            kicker.seasonStats.fgMade += 1;
            kicker.careerStats.fgMade += 1;
          }
          if (startPoss === 'HOME') this.state.homeScore += 3;
          else this.state.awayScore += 3;
          pointsScored = 3;
          scoringTeamAbbr = offTeam.abbreviation;
          endedTitle = `${offTeam.abbreviation} ${fgYds}-YD FG GOOD (+3 PTS)`;
          endedDetail = `${drivePlays} plays · ${driveYards} yds · Kick good by ${kicker ? formatPlayerName(kicker) : 'K'}`;
          this.state.possession = startPoss === 'HOME' ? 'AWAY' : 'HOME';
          this.state.lineOfScrimmage = 25;
          this.state.firstDownLine = 35;
          this.state.down = 1;
          this.state.distance = 10;
        } else {
          endedTitle = `${offTeam.abbreviation} MISSED ${fgYds}-YD FG`;
          endedDetail = `${drivePlays} plays · ${driveYards} yds · ${defTeam.abbreviation} takes over`;
          this.state.possession = startPoss === 'HOME' ? 'AWAY' : 'HOME';
          this.state.lineOfScrimmage = Math.max(20, 100 - curLos);
          this.state.firstDownLine = Math.min(100, this.state.lineOfScrimmage + 10);
          this.state.down = 1;
          this.state.distance = 10;
        }
      } else {
        const punter = healthyOff.find(p => p.position === 'P' && !p.isBenched) || healthyOff.find(p => p.position === 'P');
        const puntNet = 37 + Math.floor(Math.random() * 14);
        if (punter) {
          punter.seasonStats.punts += 1;
          punter.careerStats.punts += 1;
          punter.seasonStats.puntYards += puntNet + 4;
          punter.careerStats.puntYards += puntNet + 4;
        }
        const oppStart = Math.max(12, Math.min(80, 100 - Math.min(92, curLos + puntNet)));
        endedTitle = forcedEnd
          ? `${offTeam.abbreviation} DROVE ${driveYards} YDS & PUNTED`
          : `${offTeam.abbreviation} PUNTED TO ${this.formatYardSpot(oppStart)}`;
        endedDetail = `${drivePlays} plays · ${driveYards} yds · ${defTeam.abbreviation} ball at ${this.formatYardSpot(oppStart)}`;
        this.state.possession = startPoss === 'HOME' ? 'AWAY' : 'HOME';
        this.state.lineOfScrimmage = oppStart;
        this.state.firstDownLine = Math.min(100, oppStart + 10);
        this.state.down = 1;
        this.state.distance = 10;
      }
    };

    const qScale = Math.max(0.2, (this.state.quarterLengthMin || 3) / 5);
    if (this.state.quarter >= 5 && this.state.overtimeState) {
      if (startPoss === 'HOME') this.state.overtimeState.homePossessed = true;
      else this.state.overtimeState.awayPossessed = true;
    }

    for (let snap = 0; snap < 16; snap++) {
      if (curDown === 4) {
        const kickClockCost = Math.max(2, Math.round(5 * qScale));
        this.state.timeRemaining = Math.max(0, this.state.timeRemaining - kickClockCost);
        resolveFourthDown(false);
        break;
      }

      drivePlays += 1;
      const isPass = Math.random() < (curDown >= 3 && curFd - curLos >= 6 ? 0.72 : 0.56);
      const roll = Math.random();

      if (roll < 0.042) {
        const toClockCost = Math.max(3, Math.round((8 + Math.random() * 8) * qScale));
        this.state.timeRemaining = Math.max(0, this.state.timeRemaining - toClockCost);
        // Interception or Fumble turnover
        if (userStartedOnOff) this.state.teamStats.userTurnovers += 1;
        else this.state.teamStats.cpuTurnovers += 1;

        if (isPass) {
          if (qb) {
            qb.seasonStats.passAttempts += 1;
            qb.careerStats.passAttempts += 1;
            qb.seasonStats.interceptionsThrown += 1;
            qb.careerStats.interceptionsThrown += 1;
          }
          const interceptor = creditTurnoverDefender(true);
          endedTitle = `${defTeam.abbreviation} INTERCEPTION!`;
          endedDetail = `${interceptor ? `${formatPlayerName(interceptor)} picked off ${qb ? formatPlayerName(qb) : 'QB'} · ` : ''}${defTeam.abbreviation} ball`;
        } else {
          const fumbler = pickActive(rbPool, rbFallback) || pickActive(receiversPool, receiversFallback);
          if (fumbler) {
            fumbler.seasonStats.fumbles += 1;
            fumbler.careerStats.fumbles += 1;
          }
          const forcer = creditTurnoverDefender(false);
          endedTitle = `${defTeam.abbreviation} FUMBLE RECOVERY!`;
          endedDetail = `${forcer ? `${formatPlayerName(forcer)} forced fumble · ` : ''}${defTeam.abbreviation} ball`;
        }
        const oppStart = Math.max(15, Math.min(85, 100 - curLos));
        this.state.possession = startPoss === 'HOME' ? 'AWAY' : 'HOME';
        this.state.lineOfScrimmage = oppStart;
        this.state.firstDownLine = Math.min(100, oppStart + 10);
        this.state.down = 1;
        this.state.distance = 10;
        break;
      }

      let gain = 0;
      let targetRec: Player | undefined;
      let rusher: Player | undefined;
      let isSack = false;
      let isIncomplete = false;

      if (isPass) {
        if (Math.random() < 0.07) {
          // Sack
          isSack = true;
          gain = -(3 + Math.floor(Math.random() * 6));
          if (qb) {
            qb.seasonStats.sacksTaken += 1;
            qb.careerStats.sacksTaken += 1;
          }
          const rusherDef = pickActive(passRusherPool, tacklerFallback);
          if (rusherDef) {
            rusherDef.seasonStats.sacks += 1;
            rusherDef.careerStats.sacks += 1;
            rusherDef.seasonStats.tackles += 1;
            rusherDef.careerStats.tackles += 1;
            rusherDef.seasonStats.tacklesForLoss += 1;
            rusherDef.careerStats.tacklesForLoss += 1;
          }
        } else {
          if (qb) {
            qb.seasonStats.passAttempts += 1;
            qb.careerStats.passAttempts += 1;
          }
          const rbTarget = Math.random() < 0.14 ? pickActive(rbPool, rbFallback) : undefined;
          targetRec = rbTarget || pickActive(receiversPool, receiversFallback);
          if (targetRec) {
            targetRec.seasonStats.targets += 1;
            targetRec.careerStats.targets += 1;
          }
          const compChance = Math.max(0.48, Math.min(0.78, 0.64 + edge * 0.008));
          if (Math.random() < compChance) {
            const explosivePass = Math.random() < 0.18 ? Math.round(12 + Math.random() * 20) : 0;
            gain = Math.max(2, Math.round(5 + Math.random() * 14 + edge * 0.25 + explosivePass));
            if (qb) {
              qb.seasonStats.passCompletions += 1;
              qb.careerStats.passCompletions += 1;
              qb.seasonStats.passYards += gain;
              qb.careerStats.passYards += gain;
            }
            if (targetRec) {
              targetRec.seasonStats.receptions += 1;
              targetRec.careerStats.receptions += 1;
              targetRec.seasonStats.recYards += gain;
              targetRec.careerStats.recYards += gain;
            }
          } else {
            gain = 0;
            isIncomplete = true;
          }
        }
      } else {
        rusher = pickActive(rbPool, rbFallback) || qb;
        const explosiveRun = Math.random() < 0.10 ? Math.round(8 + Math.random() * 16) : 0;
        gain = Math.round(1 + Math.random() * 8 + edge * 0.16 + explosiveRun);
        if (rusher) {
          rusher.seasonStats.rushCarries += 1;
          rusher.careerStats.rushCarries += 1;
          rusher.seasonStats.rushYards += gain;
          rusher.careerStats.rushYards += gain;
        }
      }

      const snapClockCost = isIncomplete
        ? Math.max(2, Math.round((4 + Math.random() * 4) * qScale))
        : Math.max(4, Math.round((10 + Math.random() * 13) * qScale));
      this.state.timeRemaining = Math.max(0, this.state.timeRemaining - snapClockCost);

      if (!isSack && gain !== 0) {
        const tackler = pickActive(tacklerPool, tacklerFallback);
        if (tackler) {
          tackler.seasonStats.tackles += 1;
          tackler.careerStats.tackles += 1;
          if (gain < 0) {
            tackler.seasonStats.tacklesForLoss += 1;
            tackler.careerStats.tacklesForLoss += 1;
          }
        }
      }

      const cappedGain = gain >= 0 ? Math.min(gain, 100 - curLos) : gain;
      const rawLosAfter = curLos + cappedGain;
      curLos = Math.max(1, rawLosAfter);
      driveYards += cappedGain;
      if (userStartedOnOff) {
        this.state.teamStats.userYards += cappedGain;
      } else {
        this.state.teamStats.cpuYards += cappedGain;
      }

      if (rawLosAfter <= 0) {
        // Real Safety in simulated drive!
        const defSide: 'HOME' | 'AWAY' = startPoss === 'HOME' ? 'AWAY' : 'HOME';
        if (defSide === 'HOME') this.state.homeScore += 2;
        else this.state.awayScore += 2;
        pointsScored = 2;
        scoringTeamAbbr = defTeam.abbreviation;
        endedTitle = `${defTeam.abbreviation} SAFETY! (+2 PTS)`;
        endedDetail = `${drivePlays} plays · ${offTeam.abbreviation} tackled in own endzone`;
        this.state.possession = defSide;
        this.state.lineOfScrimmage = 35;
        this.state.firstDownLine = 45;
        this.state.down = 1;
        this.state.distance = 10;
        break;
      }

      if (curLos >= 100) {
        const patGood = Math.random() < 0.96;
        const pts = patGood ? 7 : 6;
        if (startPoss === 'HOME') this.state.homeScore += pts;
        else this.state.awayScore += pts;
        pointsScored = pts;
        scoringTeamAbbr = offTeam.abbreviation;
        if (isPass && !isSack) {
          if (qb) { qb.seasonStats.passTds += 1; qb.careerStats.passTds += 1; }
          if (targetRec) { targetRec.seasonStats.recTds += 1; targetRec.careerStats.recTds += 1; }
        } else if (rusher) {
          rusher.seasonStats.rushTds += 1;
          rusher.careerStats.rushTds += 1;
        }
        const scorerName = isPass && targetRec
          ? formatPlayerName(targetRec)
          : rusher
            ? formatPlayerName(rusher)
            : offTeam.abbreviation;
        endedTitle = `${offTeam.abbreviation} TOUCHDOWN! (+${pts} PTS)`;
        endedDetail = `${drivePlays} plays, ${driveYards} yds · ${scorerName} TD${patGood ? ' + PAT' : ' (PAT missed)'}`;
        this.state.possession = startPoss === 'HOME' ? 'AWAY' : 'HOME';
        this.state.lineOfScrimmage = 25;
        this.state.firstDownLine = 35;
        this.state.down = 1;
        this.state.distance = 10;
        break;
      }

      if (curLos >= curFd) {
        curDown = 1;
        curFd = Math.min(100, curLos + 10);
        if (userStartedOnOff) this.state.teamStats.userFirstDowns += 1;
        else this.state.teamStats.cpuFirstDowns += 1;
      } else {
        curDown += 1;
      }

      if (curDown > 4) {
        const oppStart = Math.max(1, Math.min(99, 100 - curLos));
        endedTitle = `${defTeam.abbreviation} TURNOVER ON DOWNS!`;
        endedDetail = `${drivePlays} plays · ${driveYards} yds · ${defTeam.abbreviation} takes over at ${this.formatYardSpot(oppStart)}`;
        this.state.possession = startPoss === 'HOME' ? 'AWAY' : 'HOME';
        this.state.lineOfScrimmage = oppStart;
        this.state.firstDownLine = Math.min(100, oppStart + 10);
        this.state.down = 1;
        this.state.distance = 10;
        break;
      }

      if (this.state.timeRemaining <= 0) {
        this.state.lineOfScrimmage = curLos;
        this.state.down = Math.min(4, curDown);
        this.state.firstDownLine = curFd;
        this.state.distance = Math.max(1, curFd - curLos);
        if (!endedTitle) {
          endedTitle = `END OF Q${startQtr} · ${offTeam.abbreviation} +${driveYards} YDS`;
          endedDetail = `${drivePlays} plays simulated · Ball at ${this.formatYardSpot(curLos)}`;
        }
        break;
      }

      if (snap === 15) {
        resolveFourthDown(true);
      }
    }

    if (endedTitle) {
      this.state.lastPlayResultText = endedTitle;
    }

    if (skipKind) {
      this.state.skipDriveSummary = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        kind: skipKind,
        title: endedTitle || `${offTeam.abbreviation} DRIVE SIMULATED`,
        detail: endedDetail || `${drivePlays} plays · ${driveYards} yds`,
        plays: drivePlays,
        yards: driveYards,
        pointsScored,
        scoringTeamAbbr
      };
    }

    // Modern NFL Overtime check for simulated drives
    if (this.state.quarter >= 5 && this.state.overtimeState) {
      const ot = this.state.overtimeState;
      const bothPossessed = ot.homePossessed && ot.awayPossessed;
      const isSafetyEnd = pointsScored === 2;
      const isScoreTieBreak = (bothPossessed || isSafetyEnd) && this.state.homeScore !== this.state.awayScore;
      const shouldEndOt =
        isScoreTieBreak ||
        (this.state.timeRemaining <= 0 && !this.state.isPlayoff);

      if (shouldEndOt) {
        this.finalizeSimulatedGameOver();
        return;
      } else if (this.state.timeRemaining <= 0 && this.state.isPlayoff) {
        this.state.quarter += 1;
        this.state.overtimeState.period += 1;
        this.state.timeRemaining = this.state.quarterLengthMin * 60;
      }
      this.state.extraPointMode = null;
      this.state.phase = 'PRE_PLAY';
      return;
    }

    // Handle Quarter / Halftime / Game Over transitions cleanly
    if (this.state.timeRemaining <= 0) {
      if (startQtr === 2) {
        this.computeMatchLeaders();
        this.state.phase = 'HALFTIME';
        this.state.lastPlayResultText = endedTitle || 'HALFTIME!';
        return;
      } else if (startQtr >= 4) {
        if (this.state.homeScore === this.state.awayScore && startQtr === 4) {
          this.state.quarter = 5;
          this.state.timeRemaining = this.state.quarterLengthMin * 60;
          const otFirstPoss: 'HOME' | 'AWAY' = Math.random() < 0.5 ? 'HOME' : 'AWAY';
          this.state.possession = otFirstPoss;
          this.state.lineOfScrimmage = 25;
          this.state.firstDownLine = 35;
          this.state.down = 1;
          this.state.distance = 10;
          this.state.overtimeState = {
            period: 1,
            firstPossessor: otFirstPoss,
            homePossessed: false,
            awayPossessed: false,
            isPlayoff: Boolean(this.state.isPlayoff)
          };
          this.state.lastPlayResultText = endedTitle ? `${endedTitle} · OVERTIME!` : 'OVERTIME!';
        } else {
          this.finalizeSimulatedGameOver();
          return;
        }
      } else {
        this.state.quarter += 1;
        this.state.timeRemaining = this.state.quarterLengthMin * 60;
      }
    }

    this.state.extraPointMode = null;
    this.state.phase = 'PRE_PLAY';
  }

  private finalizeSimulatedGameOver() {
    for (const t of [this.state.homeTeam, this.state.awayTeam]) {
      const activePlayers = t.roster.filter(p => !p.isBenched && !p.injuryStatus);
      const gamePool = activePlayers.length >= 11 ? activePlayers : t.roster.filter(p => !p.injuryStatus);
      for (const p of gamePool.slice(0, 22)) {
        p.seasonStats.games += 1;
        p.careerStats.games += 1;
      }
    }
    this.computeMatchLeaders();
    this.state.phase = 'GAME_OVER';
    this.state.lastPlayResultText =
      this.state.homeScore === this.state.awayScore
        ? 'FINAL WHISTLE — TIE GAME!'
        : 'FINAL WHISTLE — GAME OVER!';
  }

  private resetTransientSkipState(): void {
    this.clearActiveSimAndPlayTimers();
    this.isPaused = false;
    this.isAiming = false;
    this.aimAtMaxRange = false;
    this.activePointerId = null;
    this.pointerMode = 'NONE';
    this.qbScrambling = false;
    this.handoffTimer = 0;
    this.playActionFreezeTimer = 0;
    this.tackleResolveTimer = 0;
    this.ball.isAirborne = false;
    this.ball.isLooseFumble = false;
    this.ball.isKick = false;
    this.ball.isFieldGoal = false;
    this.ball.isPunt = false;
    this.ball.isKickoff = false;
    this.kickPhaseState = null;
    this.replayPlayback = null;
    this.state.replayState = null;
    this.isDrawingCustomRoutes = false;
    this.state.isDrawingCustomRoutes = false;
    this.isDesigningDefense = false;
    this.state.isDesigningDefense = false;
    this.clockStoppedForStoppage = true;
    this.state.isClockStopped = true;
    this.state.pendingPenalty = null;
    this.pendingPlayOutcome = null;
    this.livePlayPenalty = null;
    this.secondaryLivePenalty = null;
    this.state.activePenaltyText = null;
    this.state.touchdownScorer = undefined;
  }

  private completePendingPostTouchdownPat(skipKind: 'OFFENSE' | 'DEFENSE'): void {
    const scoringTeam = this.getOffenseTeam();
    const kicker = scoringTeam.roster.find(p => p.position === 'K' && !p.isBenched) || scoringTeam.roster.find(p => p.position === 'K');
    const patOdds = kicker ? Math.min(0.99, Math.max(0.88, 0.90 + ((kicker.attributes.kickAccuracy ?? 76) - 65) * 0.0025)) : 0.96;
    const made = Math.random() < patOdds;
    if (made) {
      if (this.state.possession === 'HOME') this.state.homeScore += 1;
      else this.state.awayScore += 1;
    }
    this.state.possession = this.state.possession === 'HOME' ? 'AWAY' : 'HOME';
    this.state.lineOfScrimmage = 25;
    this.state.firstDownLine = 35;
    this.state.down = 1;
    this.state.distance = 10;
    this.state.extraPointMode = null;
    this.state.phase = 'PRE_PLAY';
    const title = made
      ? `${scoringTeam.abbreviation} EXTRA POINT GOOD (+1 PT)`
      : `${scoringTeam.abbreviation} EXTRA POINT MISSED`;
    this.state.lastPlayResultText = title;
    this.state.skipDriveSummary = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      kind: skipKind,
      title,
      detail: `Possession switched to ${this.getOffenseTeam().abbreviation} at OWN 25`,
      plays: 1,
      yards: 0,
      pointsScored: made ? 1 : 0,
      scoringTeamAbbr: made ? scoringTeam.abbreviation : undefined
    };
  }

  public skipDefensePlay(): boolean {
    if (this.isUserOffense()) return false;
    if (
      this.state.phase === 'HALFTIME' ||
      this.state.phase === 'GAME_OVER' ||
      this.state.phase === 'ENDING_CELEBRATION'
    ) {
      return false;
    }
    const wasPatPending =
      this.state.phase === 'EXTRA_POINT_CHOICE' ||
      (this.state.phase === 'TOUCHDOWN' && !this.state.extraPointMode);

    this.resetTransientSkipState();
    audio.playClick();

    if (wasPatPending) {
      this.completePendingPostTouchdownPat('DEFENSE');
    } else {
      this.simulateSinglePossessionToEnd('DEFENSE');
    }

    if (this.state.phase === 'PRE_PLAY') {
      this.applyDefensiveScheme(this.chooseDynamicDefensiveScheme(true));
      this.state.selectedPlay = this.isUserOffense() ? this.selectFreshOffensivePlay() : this.pickCpuPlay();
      this.setupEntities();
    }
    this.updateChallenges();
    this.emitState();
    return true;
  }

  public skipOffensePlay(): boolean {
    if (!this.isUserOffense()) return false;
    if (
      this.state.phase === 'HALFTIME' ||
      this.state.phase === 'GAME_OVER' ||
      this.state.phase === 'ENDING_CELEBRATION'
    ) {
      return false;
    }
    const wasPatPending =
      this.state.phase === 'EXTRA_POINT_CHOICE' ||
      (this.state.phase === 'TOUCHDOWN' && !this.state.extraPointMode);

    this.resetTransientSkipState();
    audio.playClick();

    if (wasPatPending) {
      this.completePendingPostTouchdownPat('OFFENSE');
    } else {
      this.simulateSinglePossessionToEnd('OFFENSE');
    }

    if (this.state.phase === 'PRE_PLAY') {
      this.applyDefensiveScheme(this.chooseDynamicDefensiveScheme(true));
      this.state.selectedPlay = this.isUserOffense() ? this.selectFreshOffensivePlay() : this.pickCpuPlay();
      this.setupEntities();
    }
    this.updateChallenges();
    this.emitState();
    return true;
  }

  public simulatePlay(): boolean {
    if (this.state.phase !== 'PRE_PLAY') return false;
    const usable = PLAYBOOK.filter(p => p.id !== 'special-fg' && p.id !== 'special-punt');
    const play = usable[Math.floor(Math.random() * usable.length)] || PLAYBOOK[0];
    audio.playSelect();
    this.isPaused = false;
    this.state.selectedPlay = play;
    this.setupEntities();
    this.state.rbRunArmed = true;
    this.state.lastPlayResultText = `SIMULATED · ${play.name.toUpperCase()}`;
    this.emitState();
    this.startPlay();
    return true;
  }

  public simulateWholeGame(): boolean {
    if (this.state.phase === 'GAME_OVER') return false;
    this.clearActiveSimAndPlayTimers();
    this.isPaused = false;
    this.ball.isAirborne = false;
    this.ball.isLooseFumble = false;
    this.tackleResolveTimer = 0;
    this.state.simulatingGame = true;
    this.state.lastPlayResultText = 'SIMULATING REMAINDER OF GAME...';
    this.emitState();
    this.simTimerId = window.setInterval(() => this.tickSimulatedPlay(), 85);
    return true;
  }

  private tickSimulatedPlay(): void {
    if (!this.state.simulatingGame) {
      if (this.simTimerId) {
        clearInterval(this.simTimerId);
        this.simTimerId = null;
      }
      return;
    }

    if (this.state.phase === 'GAME_OVER') {
      this.state.simulatingGame = false;
      this.clearActiveSimAndPlayTimers();
      this.emitState();
      return;
    }

    if (this.state.phase === 'ENDING_CELEBRATION') {
      this.finishEndGameCelebration();
      this.state.simulatingGame = false;
      this.clearActiveSimAndPlayTimers();
      this.emitState();
      return;
    }

    if (this.state.phase === 'COIN_FLIP') {
      const firstRec: 'HOME' | 'AWAY' = Math.random() < 0.5 ? 'HOME' : 'AWAY';
      if (this.state.coinFlip?.context === 'OVERTIME' && this.state.overtimeState) {
        this.state.overtimeState.firstPossessor = firstRec;
      } else {
        this.state.firstHalfReceiver = firstRec;
      }
      this.state.coinFlip = null;
      this.state.possession = firstRec;
      this.state.down = 1;
      this.state.distance = 10;
      this.state.lineOfScrimmage = 25;
      this.state.firstDownLine = 35;
      this.state.phase = 'PRE_PLAY';
    } else if (this.state.phase === 'HALFTIME') {
      const firstHalfRec = this.state.firstHalfReceiver ?? (this.state.isUserHome ? 'HOME' : 'AWAY');
      const secondHalfRec: 'HOME' | 'AWAY' = firstHalfRec === 'HOME' ? 'AWAY' : 'HOME';
      this.state.quarter = 3;
      this.state.timeRemaining = this.state.quarterLengthMin * 60;
      this.state.possession = secondHalfRec;
      this.state.down = 1;
      this.state.distance = 10;
      this.state.lineOfScrimmage = 25;
      this.state.firstDownLine = 35;
      this.state.phase = 'PRE_PLAY';
    } else if (this.state.phase === 'EXTRA_POINT_CHOICE') {
      const made = Math.random() < 0.96;
      if (made) {
        if (this.state.possession === 'HOME') this.state.homeScore += 1;
        else this.state.awayScore += 1;
      }
      this.state.possession = this.state.possession === 'HOME' ? 'AWAY' : 'HOME';
      this.state.lineOfScrimmage = 25;
      this.state.firstDownLine = 35;
      this.state.down = 1;
      this.state.distance = 10;
      this.state.extraPointMode = null;
      this.state.phase = 'PRE_PLAY';
    } else if (this.state.phase === 'PENALTY_CHOICE' && this.state.pendingPenalty) {
      this.resolvePenaltyDecision(true);
    }

    this.simulateSinglePossessionToEnd();

    const phaseAfterSim = this.state.phase as MatchState['phase'];
    if (phaseAfterSim === 'HALFTIME' && this.state.simulatingGame) {
      const firstHalfRec = this.state.firstHalfReceiver ?? (this.state.isUserHome ? 'HOME' : 'AWAY');
      const secondHalfRec: 'HOME' | 'AWAY' = firstHalfRec === 'HOME' ? 'AWAY' : 'HOME';
      this.state.quarter = 3;
      this.state.timeRemaining = this.state.quarterLengthMin * 60;
      this.state.possession = secondHalfRec;
      this.state.lineOfScrimmage = 25;
      this.state.firstDownLine = 35;
      this.state.down = 1;
      this.state.distance = 10;
      this.state.extraPointMode = null;
      this.state.phase = 'PRE_PLAY';
      this.setupEntities();
    } else if (phaseAfterSim === 'GAME_OVER') {
      this.state.simulatingGame = false;
      this.clearActiveSimAndPlayTimers();
    } else if (phaseAfterSim === 'PRE_PLAY') {
      this.setupEntities();
    }
    this.updateChallenges();
    this.emitState();
  }

  // User-directed ball return: when defending, allow the user to field & return a punt / kickoff
  public triggerUserKickReturn(): boolean {
    if (this.state.phase !== 'PLAY_ACTIVE') return false;
    if (this.isUserOffense()) return false;
    const ball = this.ball;
    if (!ball.isAirborne || ball.isFieldGoal) return false;
    if (!ball.isPunt && !ball.isKickoff) return false;

    const kind = ball.isPunt ? 'PUNT' : 'KICKOFF';
    const returnStartYard = Math.max(2, Math.min(82, Math.round(20 + Math.random() * 25)));
    audio.playCatch();
    this.setupLiveReturn(kind, returnStartYard);
    return true;
  }

  public startPlay(fromPointerDrag = false) {
    if (this.state.phase !== 'PRE_PLAY') return;
    if (
      this.isUserOffense() &&
      this.state.selectedPlay.type === 'RUN' &&
      !this.isDesignedQbRunPlay() &&
      this.state.selectedPlay.id !== 'special-fg' &&
      this.state.selectedPlay.id !== 'special-punt' &&
      !this.state.rbRunArmed
    ) {
      this.rbSnapHintPulse = 1.0;
      const rb = this.entities.find(e => e.role === 'RB');
      audio.playClick();
      if (rb) {
        this.addFloatingText(rb.x, rb.y - 30, 'PRESS RB FIRST!', '#facc15');
      }
      this.state.lastPlayResultText = 'RUN PLAY: PRESS THE RUNNING BACK BEFORE SNAP!';
      this.emitState();
      return;
    }
    this.state.rbRunArmed = false;
    this.rbSnapHintPulse = 0;
    this.wasOutOfBoundsThisPlay = false;
    if (this.replayPlayback?.active) {
      this.stopInstantReplay(false);
    }
    this.playReplayFrames = [];
    this.replayTickCounter = 0;
    this.isDrawingCustomRoutes = false;
    this.state.isDrawingCustomRoutes = false;
    this.isDesigningDefense = false;
    this.state.isDesigningDefense = false;
    this.clockStoppedForStoppage = false;
    this.state.isClockStopped = false;
    this.state.twoMinuteWarningBanner = null;
    this.playPassReceiver = null;
    this.state.challengeablePlay = null;
    this.state.activeCloseCallText = null;
    this.state.recentInjuryText = undefined;
    this.state.skipDriveSummary = null;
    this.closeCallForNextPrePlay = null;

    if (!this.isUserOffense()) {
      const savedPointerId = this.activePointerId;
      const savedPointerMode = this.pointerMode;
      const savedMoveVec = { ...this.gestureMoveVec };
      const savedSprint = this.gestureSprint;
      const savedStartedPre = this.startedInPrePlay;

      this.state.selectedPlay = this.pickCpuPlay();
      this.setupEntities();

      // Preserve user's active touch/drag gesture across snap setup!
      if (savedPointerId !== null) {
        this.activePointerId = savedPointerId;
        this.pointerMode = savedPointerMode === 'NONE' ? 'STEER_GESTURE' : savedPointerMode;
        this.gestureMoveVec = savedMoveVec;
        this.gestureSprint = savedSprint;
        this.startedInPrePlay = savedStartedPre;
        if (Math.hypot(savedMoveVec.x, savedMoveVec.y) > 0.05) {
          this.hasUserSteeredDefense = true;
        }
      }

      this.cpuRunPlay = this.state.selectedPlay.type === 'RUN';
      this.cpuThrowTimer = Math.round(58 + Math.random() * 58);
    } else if (this.state.selectedPlay.id !== 'special-fg' && this.state.selectedPlay.id !== 'special-punt') {
      // Track user play-calling tendencies for adaptive CPU defense
      const playKind: 'RUN' | 'PASS' = this.state.selectedPlay.type === 'RUN' ? 'RUN' : 'PASS';
      this.cpuMemory.recentPlays.push(playKind);
      if (this.cpuMemory.recentPlays.length > 6) {
        this.cpuMemory.recentPlays.shift();
      }
    }

    // Pre-Snap Dead-Ball False Start or Live Offside Free Play (attribute & discipline driven)
    if (
      this.state.selectedPlay.id !== 'special-fg' &&
      this.state.selectedPlay.id !== 'special-punt' &&
      !this.state.extraPointMode
    ) {
      const offTeam = this.getOffenseTeam();
      const defTeam = this.getDefenseTeam();
      const offHcBonus = this.getCoachBonus(offTeam, 'HEAD_COACH');
      const defHcBonus = this.getCoachBonus(defTeam, 'HEAD_COACH');
      const olEntities = this.entities.filter(e => ['LT', 'LG', 'C', 'RG', 'RT'].includes(e.role));
      const avgOlAwr = olEntities.length > 0
        ? olEntities.reduce((s, e) => s + (e.playerRef?.attributes.awareness ?? 75), 0) / olEntities.length
        : 75;
      const momVal = this.state.momentum?.value ?? 0;
      const rattledOffense = this.isUserOffense() ? momVal <= -25 : momVal >= 25;
      const baseFs = rattledOffense || (this.state.down >= 3 && this.state.lineOfScrimmage > 10) ? 0.004 : 0.002;
      const olAwrMod = avgOlAwr < 74 ? 0.002 : avgOlAwr >= 85 ? -0.001 : 0;
      const falseStartProb = Math.max(0.0015, Math.min(0.006, baseFs + olAwrMod - offHcBonus * 0.001));
      const baseOffside = this.entities.some(e => e.team === 'DEFENSE' && e.isBlitzing) ? 0.0045 : 0.0022;
      const offsideProb = Math.max(0.0015, Math.min(0.006, baseOffside - defHcBonus * 0.001));

      if (Math.random() < falseStartProb) {
        const offAbbr = offTeam.abbreviation;
        this.triggerPreSnapDeadBallPenalty({
          id: `pen-fs-${Date.now()}`,
          name: 'False Start',
          offendingSide: 'OFFENSE',
          offendingTeamAbbr: offAbbr,
          yards: 5,
          isDeadBall: true,
          description: `${offAbbr} lineman moved before the snap. 5-yard penalty, replay down.`
        });
        return;
      } else if (Math.random() < offsideProb) {
        const defAbbr = defTeam.abbreviation;
        const lj = this.referees.find(r => r.role === 'LINE_JUDGE') || this.referees[0];
        const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
        this.throwPenaltyFlag(lj?.x ?? losX, lj?.y ?? 140, losX + 12, 230, {
          id: `pen-offside-${Date.now()}`,
          name: 'Offside (Free Play)',
          offendingSide: 'DEFENSE',
          offendingTeamAbbr: defAbbr,
          yards: 5,
          description: `${defAbbr} crossed the neutral zone at the snap. Free play for the offense!`
        });
      } else if (Math.random() < 0.002) {
        // Illegal Motion: offensive player moving illegally at the snap
        const offAbbr = offTeam.abbreviation;
        const lj = this.referees.find(r => r.role === 'LINE_JUDGE') || this.referees[0];
        const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
        this.throwPenaltyFlag(lj?.x ?? losX, lj?.y ?? 140, losX + 12, 230, {
          id: `pen-im-${Date.now()}`,
          name: 'Illegal Motion',
          offendingSide: 'OFFENSE',
          offendingTeamAbbr: offAbbr,
          yards: 5,
          description: `${offAbbr} illegal motion at the snap. 5-yard penalty, replay down.`
        });
      }
    }

    if (this.state.down >= 3) {
      audio.playThirdDownChant();
    }

    if (this.state.selectedPlay.id === 'special-fg') {
      if (!this.isUserOffense()) {
        // CPU automatic realistic FG attempt
        const los = this.state.lineOfScrimmage;
        const distYards = 100 - los + 17;
        const offTeam = this.getOffenseTeam();
        const kicker = offTeam.roster.find(p => p.position === 'K');
        const kickPower = kicker?.attributes.kickPower || 76;
        const kickAcc = kicker?.attributes.kickAccuracy || 76;
        const stBonus = this.getCoachBonus(offTeam, 'SPECIAL_TEAMS');
        const maxDist = 40 + (kickPower / 100) * 26 + stBonus * 1.5;
        const accAdj = (kickAcc - 76) * 0.004;
        const makeChance = distYards <= 35 ? 0.94 + accAdj * 0.5 : distYards <= maxDist ? Math.max(0.42, Math.min(0.95, 0.86 - (distYards - 35) * 0.022 + accAdj)) : 0.12;
        const isGood = Math.random() < makeChance;
        if (kicker) {
          kicker.seasonStats.fgAttempts += 1;
          kicker.careerStats.fgAttempts += 1;
          if (isGood) {
            kicker.seasonStats.fgMade += 1;
            kicker.careerStats.fgMade += 1;
          }
        }
        audio.playFieldGoalKick();
        this.state.phase = 'PLAY_ACTIVE';
        if (isGood) {
          audio.playFieldGoalGood();
          if (this.state.possession === 'HOME') this.state.homeScore += 3;
          else this.state.awayScore += 3;
          this.state.lastPlayResultText = `CPU FIELD GOAL GOOD (${distYards} YDS)`;
        } else {
          audio.playWhistle();
          this.state.lastPlayResultText = `CPU FIELD GOAL MISSED (${distYards} YDS)`;
        }
        this.emitState();
        this.scheduleNext(() => this.switchPossession(isGood ? 25 : Math.max(20, los)), 1400);
        return;
      }
      this.configureKickMeterForTeam(this.getOffenseTeam());
      this.state.phase = 'KICK_METER';
      this.emitState();
      return;
    }

    if (this.state.selectedPlay.id === 'special-punt') {
      this.executePunt();
      return;
    }

    this.state.phase = 'PLAY_ACTIVE';
    this.state.playClock = 25;
    this.frameCount = 0;
    this.qbScrambling = false;
    this.handoffTimer = 0;
    this.handoffTargetRb = null;
    this.playActionFreezeTimer = 0;
    if (!this.state.extraPointMode) {
      this.markOtPossession(this.state.possession);
    }
    audio.playSnap();

    const playLower = this.state.selectedPlay.name.toLowerCase();
    const isPlayAction =
      Boolean(this.state.selectedPlay.isPlayAction) ||
      Boolean(this.state.selectedPlay.isQbBootleg) ||
      playLower.includes('action') ||
      this.state.selectedPlay.id.includes('pa');

    if (this.state.selectedPlay.type === 'RUN' && !this.state.selectedPlay.isQbBootleg) {
      this.qbArmStamina = Math.min(100, this.qbArmStamina + 8);
      const qb = this.entities.find(e => e.role === 'QB');
      const rb = this.entities.find(e => e.role === 'RB');
      if (qb && rb) {
        qb.stamina = this.qbArmStamina;
        qb.hasBall = true;
        rb.hasBall = false;
        this.ball.carrier = qb;
        this.handoffTimer = 9;
        this.handoffTargetRb = rb;
      }
    } else if (this.isDesignedQbRunPlay()) {
      this.qbArmStamina = Math.min(100, this.qbArmStamina + 4);
      const qb = this.entities.find(e => e.role === 'QB');
      if (qb) {
        qb.stamina = this.qbArmStamina;
        qb.hasBall = true;
        this.ball.carrier = qb;
        this.qbScrambling = true;
        this.autoDropbackTimer = 0;
        qb.vx = 2.0;
        qb.vy = this.state.selectedPlay.id.includes('sweep') ? (this.state.playFlipped ? -1.35 : 1.35) : 0;
      }
    } else if (this.isUserOffense() && !fromPointerDrag) {
      // Classic Retro Bowl 3-step auto dropback on PASS plays
      this.autoDropbackTimer = 26;
      if (isPlayAction) {
        this.playActionFreezeTimer = 22;
      }
    } else if (isPlayAction) {
      this.playActionFreezeTimer = 22;
    }

    this.emitState();
  }

  public callStandardTimeout(): boolean {
    if (this.state.phase === 'HALFTIME' || this.state.phase === 'GAME_OVER') return false;
    const isHome = this.state.isUserHome;
    const left = isHome ? this.state.homeTimeouts : this.state.awayTimeouts;
    if (left <= 0) return false;

    if (this.playTimeoutId) {
      clearTimeout(this.playTimeoutId);
      this.playTimeoutId = null;
    }

    if (isHome) this.state.homeTimeouts = left - 1;
    else this.state.awayTimeouts = left - 1;

    this.isDrawingCustomRoutes = false;
    this.state.isDrawingCustomRoutes = false;
    this.isDesigningDefense = false;
    this.state.isDesigningDefense = false;
    this.clockStoppedForStoppage = true;
    this.state.isClockStopped = true;
    this.isAiming = false;
    this.aimAtMaxRange = false;
    this.activePointerId = null;
    this.qbScrambling = false;
    this.handoffTimer = 0;
    this.handoffTargetRb = null;
    this.playActionFreezeTimer = 0;
    this.ball.isAirborne = false;
    this.ball.isLooseFumble = false;
    this.ball.fumbledBy = null;
    this.tackleResolveTimer = 0;
    this.qbArmStamina = 100;
    this.state.phase = 'PRE_PLAY';
    this.state.lastPlayResultText = 'TIMEOUT CALLED — CLOCK STOPPED & STAMINA RESTORED!';
    this.setupEntities();
    for (const ent of this.entities) {
      ent.stamina = 100;
    }
    this.setPaused(false);
    audio.playWhistle();
    this.emitState();
    return true;
  }

  public enterPlayTimeoutDrawMode(): boolean {
    if (this.state.phase === 'HALFTIME' || this.state.phase === 'GAME_OVER') return false;
    if (!this.isUserOffense()) return false;
    const isHome = this.state.isUserHome;
    const designsLeft = isHome
      ? (this.state.homeOffPlayDesignsLeft ?? this.state.homePlayTimeouts ?? 2)
      : (this.state.awayOffPlayDesignsLeft ?? this.state.awayPlayTimeouts ?? 2);
    if (designsLeft <= 0) return false;

    if (this.playTimeoutId) {
      clearTimeout(this.playTimeoutId);
      this.playTimeoutId = null;
    }

    if (isHome) {
      this.state.homeOffPlayDesignsLeft = designsLeft - 1;
      this.state.homePlayTimeouts = designsLeft - 1;
    } else {
      this.state.awayOffPlayDesignsLeft = designsLeft - 1;
      this.state.awayPlayTimeouts = designsLeft - 1;
    }

    this.clockStoppedForStoppage = true;
    this.state.isClockStopped = true;
    this.isAiming = false;
    this.activePointerId = null;
    this.ball.isAirborne = false;
    this.ball.isLooseFumble = false;
    this.ball.fumbledBy = null;
    this.tackleResolveTimer = 0;
    this.qbArmStamina = 100;
    this.state.phase = 'PRE_PLAY';
    this.setupEntities();

    this.drawnRoutes = {};
    this.customRouteUndoStack = [];
    this.drawingReceiverIdx = null;
    this.isDesigningDefense = false;
    this.state.isDesigningDefense = false;
    this.isDrawingCustomRoutes = true;
    this.state.isDrawingCustomRoutes = true;
    this.state.lastPlayResultText = `PRO PLAY DESIGNER (${designsLeft - 1} LEFT THIS QTR)`;
    this.setPaused(false);
    audio.playWhistle();
    this.emitState();
    return true;
  }

  public setDesignerFormation(formation: 'SHOTGUN' | 'I_FORMATION' | 'SINGLEBACK') {
    if (!this.isDrawingCustomRoutes || !this.isUserOffense()) return;
    audio.playClick();
    this.state.selectedPlay = {
      ...this.state.selectedPlay,
      formation
    };
    this.setupEntities(false);
    this.emitState();
  }

  public setDesignerMotion(motionTarget: 'NONE' | 'WR1' | 'WR2' | 'TE') {
    if (!this.isDrawingCustomRoutes || !this.isUserOffense()) return;
    audio.playClick();
    this.state.selectedPlay = {
      ...this.state.selectedPlay,
      motionTarget
    };
    this.setupEntities(false);
    this.emitState();
  }

  public toggleDesignerPlayAction() {
    if (!this.isDrawingCustomRoutes || !this.isUserOffense()) return;
    audio.playClick();
    this.state.selectedPlay = {
      ...this.state.selectedPlay,
      isPlayAction: !this.state.selectedPlay.isPlayAction
    };
    this.emitState();
  }

  public setDesignerReceiverRoute(receiverIdx: number, route: PlayRouteType) {
    if (!this.isDrawingCustomRoutes || !this.isUserOffense()) return;
    audio.playSelect();
    this.pushRouteUndoSnapshot();
    const nextDrawn = { ...this.drawnRoutes };
    delete nextDrawn[receiverIdx];
    this.drawnRoutes = nextDrawn;

    const existingCustom = this.state.selectedPlay.customWaypoints ? { ...this.state.selectedPlay.customWaypoints } : undefined;
    if (existingCustom) delete existingCustom[receiverIdx];

    const curRoutes = [...this.state.selectedPlay.routes];
    const hasRoute = curRoutes.some(r => r.receiverIndex === receiverIdx);
    this.state.selectedPlay = {
      ...this.state.selectedPlay,
      type: 'PASS',
      routes: hasRoute
        ? curRoutes.map(r => (r.receiverIndex === receiverIdx ? { ...r, route } : r))
        : [...curRoutes, { receiverIndex: receiverIdx, route }],
      customWaypoints: existingCustom
    };
    this.setupEntities(false);
    this.emitState();
  }

  private pushRouteUndoSnapshot() {
    const snap: Record<number, { x: number; y: number }[]> = {};
    for (const [k, pts] of Object.entries(this.drawnRoutes)) {
      snap[Number(k)] = pts.map(p => ({ ...p }));
    }
    this.customRouteUndoStack.push(snap);
    if (this.customRouteUndoStack.length > 15) this.customRouteUndoStack.shift();
  }

  public undoLastCustomRoute() {
    if (!this.isDrawingCustomRoutes) return;
    const prev = this.customRouteUndoStack.pop();
    if (!prev) {
      this.clearCustomRoutes();
      return;
    }
    this.drawnRoutes = prev;
    audio.playClick();
    this.emitState();
  }

  public clearCustomRoutes() {
    this.pushRouteUndoSnapshot();
    this.drawnRoutes = {};
    this.drawingReceiverIdx = null;
    this.emitState();
  }

  public commitCustomRoutes(autoSnap = false) {
    const customWaypoints: Record<number, CustomRouteOffset[]> = {};
    const receivers = this.entities.filter(e => e.team === 'OFFENSE' && e.receiverIdx !== undefined);

    for (const wr of receivers) {
      const idx = wr.receiverIdx!;
      const pts = this.drawnRoutes[idx];
      if (pts && pts.length >= 2) {
        customWaypoints[idx] = pts.slice(1).map(pt => ({
          dx: Math.round(pt.x - wr.x),
          dy: Math.round(pt.y - wr.y)
        }));
      }
    }

    const baseRoutes = this.state.selectedPlay.type === 'PASS' && this.state.selectedPlay.routes.length > 0
      ? this.state.selectedPlay.routes
      : [
          { receiverIndex: 0, route: 'STREAK' as const },
          { receiverIndex: 1, route: 'POST' as const },
          { receiverIndex: 2, route: 'OUT' as const }
        ];

    this.state.selectedPlay = {
      id: Object.keys(customWaypoints).length > 0 ? 'play-designer-custom' : this.state.selectedPlay.id,
      name: Object.keys(customWaypoints).length > 0
        ? (this.state.selectedPlay.isPlayAction ? 'Custom PA Concept' : 'Coach Designed Play')
        : this.state.selectedPlay.name,
      type: 'PASS',
      formation: this.state.selectedPlay.formation || 'SHOTGUN',
      motionTarget: this.state.selectedPlay.motionTarget,
      isPlayAction: this.state.selectedPlay.isPlayAction,
      isFlipped: this.state.selectedPlay.isFlipped,
      description: 'Custom coach-designed offensive play.',
      routes: baseRoutes.map(r => ({
        receiverIndex: r.receiverIndex,
        route: customWaypoints[r.receiverIndex] ? ('CUSTOM' as const) : r.route
      })),
      customWaypoints: Object.keys(customWaypoints).length > 0 ? customWaypoints : undefined
    };

    this.isDrawingCustomRoutes = false;
    this.state.isDrawingCustomRoutes = false;
    this.drawingReceiverIdx = null;
    this.drawnRoutes = {};
    this.customRouteUndoStack = [];
    this.setupEntities(false);
    this.state.lastPlayResultText = `${this.state.selectedPlay.name.toUpperCase()} SET — SNAP WHEN READY!`;
    audio.playSelect();
    this.emitState();

    if (autoSnap) {
      this.startPlay();
    }
  }

  public enterDefenseDesigner(): boolean {
    if (this.state.phase === 'HALFTIME' || this.state.phase === 'GAME_OVER') return false;
    if (this.isUserOffense()) return false;
    const isHome = this.state.isUserHome;
    const designsLeft = isHome
      ? (this.state.homeDefPlayDesignsLeft ?? 2)
      : (this.state.awayDefPlayDesignsLeft ?? 2);
    if (designsLeft <= 0) return false;

    if (this.playTimeoutId) {
      clearTimeout(this.playTimeoutId);
      this.playTimeoutId = null;
    }

    if (isHome) this.state.homeDefPlayDesignsLeft = designsLeft - 1;
    else this.state.awayDefPlayDesignsLeft = designsLeft - 1;

    this.clockStoppedForStoppage = true;
    this.state.isClockStopped = true;
    this.isAiming = false;
    this.activePointerId = null;
    this.tackleResolveTimer = 0;
    this.state.phase = 'PRE_PLAY';
    this.isDrawingCustomRoutes = false;
    this.state.isDrawingCustomRoutes = false;
    this.isDesigningDefense = true;
    this.state.isDesigningDefense = true;
    this.customDefenseUndoStack = [];
    this.customDefenseConfig = {
      ...this.customDefenseConfig,
      scheme: this.state.defensiveScheme || 'COVER_2_ZONE',
      blitzLanes: this.customDefenseConfig.blitzLanes.map(b => ({ ...b })),
      zoneDrops: this.customDefenseConfig.zoneDrops.map(z => ({ ...z }))
    };
    this.state.customDefenseConfig = {
      ...this.customDefenseConfig,
      blitzLanes: [...this.customDefenseConfig.blitzLanes],
      zoneDrops: [...this.customDefenseConfig.zoneDrops]
    };
    this.setupEntities(false);
    this.state.lastPlayResultText = `DEFENSE PLAY DESIGNER (${designsLeft - 1} LEFT THIS QTR)`;
    this.setPaused(false);
    audio.playWhistle();
    this.emitState();
    return true;
  }

  public setDefenseDesignerKind(kind: 'BLITZ' | 'ZONE') {
    this.defDrawKind = kind;
    audio.playClick();
    this.emitState();
  }

  private pushDefenseUndoSnapshot() {
    this.customDefenseUndoStack.push({
      ...this.customDefenseConfig,
      blitzLanes: this.customDefenseConfig.blitzLanes.map(b => ({ ...b })),
      zoneDrops: this.customDefenseConfig.zoneDrops.map(z => ({ ...z }))
    });
    if (this.customDefenseUndoStack.length > 15) this.customDefenseUndoStack.shift();
  }

  public updateDefenseDesignerConfig(patch: Partial<CustomDefenseSchemeConfig>) {
    if (!this.isDesigningDefense || this.isUserOffense()) return;
    this.pushDefenseUndoSnapshot();
    const nextConfig: CustomDefenseSchemeConfig = {
      ...this.customDefenseConfig,
      ...patch
    };
    this.customDefenseConfig = nextConfig;
    if (patch.scheme) {
      this.applyDefensiveScheme(patch.scheme);
    } else {
      this.state.customDefenseConfig = {
        ...nextConfig,
        blitzLanes: [...nextConfig.blitzLanes],
        zoneDrops: [...nextConfig.zoneDrops]
      };
    }
    this.setupEntities(false);
    audio.playClick();
    this.emitState();
  }

  public undoCustomDefense() {
    if (!this.isDesigningDefense) return;
    const prev = this.customDefenseUndoStack.pop();
    if (!prev) {
      this.clearCustomDefense();
      return;
    }
    this.customDefenseConfig = prev;
    this.applyDefensiveScheme(prev.scheme);
    this.setupEntities(false);
    audio.playClick();
    this.emitState();
  }

  public clearCustomDefense() {
    if (!this.isDesigningDefense) return;
    this.pushDefenseUndoSnapshot();
    this.customDefenseConfig = {
      ...this.customDefenseConfig,
      qbSpyEnabled: false,
      blitzLanes: [],
      zoneDrops: []
    };
    this.state.customDefenseConfig = { ...this.customDefenseConfig };
    this.setupEntities(false);
    audio.playClick();
    this.emitState();
  }

  public commitCustomDefense(autoSnap = false) {
    this.isDesigningDefense = false;
    this.state.isDesigningDefense = false;
    this.activeDefDesignSlot = null;
    this.customDefenseUndoStack = [];
    this.state.customDefenseConfig = {
      ...this.customDefenseConfig,
      blitzLanes: [...this.customDefenseConfig.blitzLanes],
      zoneDrops: [...this.customDefenseConfig.zoneDrops]
    };
    this.setupEntities(false);
    const meta = DEFENSIVE_SCHEMES.find(s => s.id === this.customDefenseConfig.scheme) || DEFENSIVE_SCHEMES[0];
    this.state.lastPlayResultText = `DEFENSE SET: ${meta.short} — READY TO SNAP!`;
    audio.playSelect();
    this.emitState();
    if (autoSnap) {
      this.startPlay();
    }
  }

  public chooseExtraPoint(mode: 'PAT' | 'TWO_PT') {
    if (this.state.phase !== 'EXTRA_POINT_CHOICE') return;
    audio.playSelect();
    this.state.extraPointMode = mode;

    if (mode === 'PAT') {
      this.state.lineOfScrimmage = 85;
      this.state.selectedPlay = {
        id: 'special-fg',
        name: 'Extra Point (PAT)',
        type: 'PASS',
        formation: 'SINGLEBACK',
        description: 'Kick extra point for 1 point.',
        routes: []
      };
      this.setupEntities();
      this.configureKickMeterForTeam(this.getOffenseTeam());
      this.state.phase = 'KICK_METER';
      this.emitState();
    } else {
      this.state.lineOfScrimmage = 98;
      this.state.firstDownLine = 100;
      this.state.down = 1;
      this.state.distance = 2;
      this.state.selectedPlay = PLAYBOOK[0];
      this.setupEntities();
      this.state.phase = 'PRE_PLAY';
      this.state.lastPlayResultText = '2-PT CONVERSION ATTEMPT AT 2-YD LINE!';
      this.emitState();
    }
  }

  public resumeFromHalftime() {
    if (this.state.phase !== 'HALFTIME') return;
    audio.playWhistle();
    this.state.quarter = 3;
    this.state.timeRemaining = this.state.quarterLengthMin * 60;
    this.clockStoppedForStoppage = true;
    this.state.isClockStopped = true;
    this.state.twoMinuteWarningBanner = null;
    this.state.homeTimeouts = 3;
    this.state.awayTimeouts = 3;
    this.state.homeOffPlayDesignsLeft = 2;
    this.state.awayOffPlayDesignsLeft = 2;
    this.state.homeDefPlayDesignsLeft = 2;
    this.state.awayDefPlayDesignsLeft = 2;
    this.state.homePlayTimeouts = 2;
    this.state.awayPlayTimeouts = 2;
    this.qbArmStamina = 100;
    const firstHalfRec = this.state.firstHalfReceiver ?? (this.state.isUserHome ? 'HOME' : 'AWAY');
    const receivingSide: 'HOME' | 'AWAY' = firstHalfRec === 'HOME' ? 'AWAY' : 'HOME';
    this.startKickoff(receivingSide, '3RD QUARTER KICKOFF!');
  }

  public handleKickMeterPress() {
    if (this.state.phase !== 'KICK_METER') return;

    if (this.kickStage === 'AIM') {
      this.kickAimValue = this.kickMeterValue;
      this.kickStage = 'POWER';
      this.kickMeterValue = 0.08;
      this.kickMeterDirection = 1;
      this.kickMeterSpeed = Math.min(0.052, this.kickMeterSpeed * 1.18);
      if (this.state.kickMeterState) {
        this.state.kickMeterState = {
          ...this.state.kickMeterState,
          stage: 'POWER',
          aimValue: this.kickAimValue
        };
      }
      audio.playClick();
      this.emitState();
      return;
    }

    this.kickPowerValue = this.kickMeterValue;
    audio.playFieldGoalKick();
    this.state.phase = 'PLAY_ACTIVE';
    this.state.kickMeterState = undefined;

    const sweetSpot = this.kickTargetCenter;
    const accuracyDelta = Math.abs(this.kickAimValue - sweetSpot);
    const los = this.state.lineOfScrimmage;
    const isPAT = this.state.extraPointMode === 'PAT';
    const distanceYards = isPAT ? 33 : 100 - los + 17;

    const offTeam = this.getOffenseTeam();
    const kicker = offTeam.roster.find(p => p.position === 'K');
    const kickPower = kicker?.attributes.kickPower || 75;
    const stBonus = this.getCoachBonus(offTeam, 'SPECIAL_TEAMS');

    const kickerEnt = this.entities.find(e => e.role === 'K');
    if (kickerEnt) {
      kickerEnt.kickAnimTimer = 22;
    }

    const env = this.getEnv();
    const windRangeAdj = env.windAlongX * (env.windSpeedMph / 25) * 6.5 - env.rainIntensity * 3.0;
    const windCrossPenalty = Math.max(0, (env.windSpeedMph - 8) / 17) * 0.04;
    const rawMaxDist = 40 + (kickPower / 100) * 30 + stBonus * 1.5 + windRangeAdj;
    const isOverdrive = this.kickPowerValue > 0.95;
    const powerScale =
      this.kickPowerValue < 0.76
        ? 0.54 + (this.kickPowerValue / 0.76) * 0.44
        : this.kickPowerValue <= 0.95
          ? 1.0 + ((this.kickPowerValue - 0.76) / 0.19) * 0.06
          : 1.08;
    const maxDistance = rawMaxDist * powerScale;
    const windCurveY = env.windDirection * (env.windSpeedMph / 25) * (isPAT ? 14 : 28);
    const overdrivePenalty = isOverdrive ? 0.045 : 0;
    const effectiveAccuracyThreshold = Math.max(0.065, this.getKickAccuracyThreshold(kicker, stBonus) - windCrossPenalty - overdrivePenalty);
    const isShort = distanceYards > maxDistance;
    const isAccurate = accuracyDelta < effectiveAccuracyThreshold;
    const isGood = !isShort && isAccurate;

    const losX = (10 + los) * this.YARD_PX;
    const targetX = this.FIELD_WIDTH_YARDS * this.YARD_PX - 14;
    const centerY = (this.FIELD_TOP + this.FIELD_BOTTOM) / 2;
    const missOffset = !isAccurate ? (this.kickAimValue > sweetSpot ? 62 : -62) : 0;
    const targetY = Math.max(
      this.FIELD_TOP + 12,
      Math.min(this.FIELD_BOTTOM - 12, centerY + windCurveY * (isAccurate ? 0.25 : 0.8) + missOffset)
    );

    this.ball.carrier = null;
    this.ball.startX = losX - 7 * this.YARD_PX;
    this.ball.startY = centerY;
    this.ball.x = this.ball.startX;
    this.ball.y = this.ball.startY;
    this.ball.z = 6;
    this.ball.isAirborne = true;
    this.ball.isFieldGoal = true;
    this.ball.isKick = true;
    this.ball.windCurveY = windCurveY * 0.48;
    this.ball.passType = 'LOB';
    this.ball.targetX = isShort ? targetX - Math.min(7 * this.YARD_PX, (distanceYards - maxDistance) * this.YARD_PX) : targetX;
    this.ball.targetY = targetY;
    this.ball.flightProgress = 0;
    this.ball.flightDuration = isPAT ? 54 : 66;
    this.ball.rotAngle = 0;
    this.ball.spiralPhase = 0;
    this.ball.wobbleAmp = 0;
    this.ball.deflected = false;
    this.ball.trailHistory = [];

    if (accuracyDelta < 0.045 && !isOverdrive && !isShort) {
      this.addFloatingText(this.ball.startX, centerY - 26, 'PERFECT KICK!', '#4ade80');
    } else if (isOverdrive && !isAccurate) {
      this.addFloatingText(this.ball.startX, centerY - 26, 'OVERDRIVEN — PULLED!', '#fb7185');
    } else if (isShort) {
      this.addFloatingText(this.ball.startX, centerY - 26, 'WEAK KICK — SHORT!', '#f59e0b');
    } else if (env.windSpeedMph >= 12) {
      this.addFloatingText(this.ball.startX, centerY - 26, `WIND ${env.windSpeedMph}MPH!`, '#38bdf8');
    }

    this.emitState();

    this.scheduleNext(() => {
      if (isGood) {
        audio.playFieldGoalGood();
        const pts = isPAT ? 1 : 3;
        this.state.lastPlayResultText = isPAT
          ? 'EXTRA POINT IS GOOD! (+1 PT)'
          : `FIELD GOAL IS GOOD! (${distanceYards} YDS)`;
        if (this.state.possession === 'HOME') this.state.homeScore += pts;
        else this.state.awayScore += pts;
        this.spawnCelebrationBurst(this.ball.x, this.ball.y);
        if (kicker && !isPAT) {
          kicker.seasonStats.fgMade += 1;
          kicker.seasonStats.fgAttempts += 1;
          kicker.careerStats.fgMade += 1;
          kicker.careerStats.fgAttempts += 1;
        }
      } else {
        audio.playWhistle();
        const missReason = isShort ? 'SHORT' : this.kickAimValue < sweetSpot ? 'WIDE LEFT' : 'WIDE RIGHT';
        this.state.lastPlayResultText = isPAT
          ? `EXTRA POINT MISSED (${missReason})!`
          : `FIELD GOAL NO GOOD (${missReason} · ${distanceYards} YDS)`;
        if (kicker && !isPAT) {
          kicker.seasonStats.fgAttempts += 1;
          kicker.careerStats.fgAttempts += 1;
        }
      }

      const prevMode = this.state.extraPointMode;
      const kickingSide = this.state.possession;
      this.state.extraPointMode = null;
      this.ball.windCurveY = 0;

      if (this.state.quarter >= 5 && this.state.overtimeState) {
        if (!prevMode) this.markOtPossession(kickingSide);
        if (this.checkOvertimeGameEnd(isGood ? 'SCORE' : 'POSSESSION_END', kickingSide)) {
          return;
        }
      }
      if (this.state.timeRemaining <= 0 && this.checkClockEnd()) {
        return;
      }
      if (isGood || isPAT) {
        const receivingSide: 'HOME' | 'AWAY' = kickingSide === 'HOME' ? 'AWAY' : 'HOME';
        this.startKickoff(receivingSide, 'KICKOFF RETURN!');
      } else {
        this.switchPossession(Math.max(20, los));
      }
    }, 1500);
  }

  public executePunt() {
    audio.playSnap();
    this.clockStoppedForStoppage = true;
    this.state.isClockStopped = true;
    this.state.phase = 'PLAY_ACTIVE';
    this.markOtPossession(this.state.possession);
    const offTeam = this.getOffenseTeam();
    const defTeam = this.getDefenseTeam();
    const env = this.getEnv();
    const punterPlayer = offTeam.roster.find(p => p.position === 'P') || offTeam.roster.find(p => p.position === 'K');
    const windPuntAdj = Math.round(env.windAlongX * (env.windSpeedMph / 25) * 7 - env.rainIntensity * 3);
    const puntYards = Math.round(40 + ((punterPlayer?.attributes.kickPower || 78) / 100) * 18 + windPuntAdj + (Math.random() * 6 - 3));

    if (punterPlayer) {
      punterPlayer.seasonStats.punts += 1;
      punterPlayer.careerStats.punts += 1;
      punterPlayer.seasonStats.puntYards += puntYards;
      punterPlayer.careerStats.puntYards += puntYards;
    }

    const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    const centerY = (this.FIELD_TOP + this.FIELD_BOTTOM) / 2;
    const punterX = Math.max(2 * this.YARD_PX, losX - 11 * this.YARD_PX);
    const landYardFromOff = Math.min(106, this.state.lineOfScrimmage + puntYards);
    const landX = (10 + landYardFromOff) * this.YARD_PX;
    const crossDrift = env.windDirection * (env.windSpeedMph / 25) * 24;
    const landY = Math.max(this.FIELD_TOP + 34, Math.min(this.FIELD_BOTTOM - 34, centerY + crossDrift + (Math.random() - 0.5) * 70));

    // Set up visible punt formation with actual punter & deep returner
    this.entities = this.entities.filter(e => ['LT', 'LG', 'C', 'RG', 'RT'].includes(e.role));
    this.entities.forEach(e => { e.hasBall = false; e.blockTimer = 110; });

    const punterEnt: GameEntity = {
      x: punterX,
      y: centerY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: 1.9,
      team: 'OFFENSE',
      role: 'P',
      playerRef: punterPlayer,
      jerseyNumber: punterPlayer?.number || 4,
      animFrame: 0,
      facing: 1,
      hasBall: true,
      isTackled: false,
      isDiving: false,
      diveTimer: 0,
      knockdownTimer: 0,
      throwAnimTimer: 0,
      kickAnimTimer: 0,
      jukeCooldown: 0,
      hurdleCooldown: 0,
      stamina: 100,
      bodyType: 'BALANCED',
      skinTone: punterPlayer?.portrait.skinTone ?? 1,
      hasVisor: false,
      hasHelmetStripe: true,
      hasGloves: false
    };
    this.entities.push(punterEnt);
    this.ball.carrier = punterEnt;
    this.ball.isAirborne = false;
    this.ball.isPunt = true;
    this.ball.isKickoff = false;
    this.ball.isKick = true;
    this.ball.isFieldGoal = false;

    const retPlayer = defTeam.roster.find(p => p.position === 'RB' || p.position === 'WR');
    const returnerEnt: GameEntity = {
      x: Math.min(115 * this.YARD_PX, landX),
      y: landY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: 2.35,
      team: 'DEFENSE',
      role: 'RB',
      playerRef: retPlayer,
      jerseyNumber: retPlayer?.number || 22,
      animFrame: 0,
      facing: -1,
      hasBall: false,
      isTackled: false,
      isDiving: false,
      diveTimer: 0,
      knockdownTimer: 0,
      throwAnimTimer: 0,
      jukeCooldown: 0,
      hurdleCooldown: 0,
      stamina: 100,
      bodyType: 'AGILE',
      skinTone: retPlayer?.portrait.skinTone ?? 2,
      hasVisor: true,
      hasHelmetStripe: true,
      hasGloves: true
    };
    this.entities.push(returnerEnt);
    this.activeDefender = returnerEnt;

    const receivingTeam: 'HOME' | 'AWAY' = this.state.possession === 'HOME' ? 'AWAY' : 'HOME';
    this.kickPhaseState = {
      active: true,
      kind: 'PUNT',
      prepTimer: 16,
      kicker: punterEnt,
      snapFromX: losX,
      landTargetX: landX,
      landTargetY: landY,
      kickYards: puntYards,
      receivingTeam
    };

    this.state.lastPlayResultText = `PUNT TEAM LINED UP...`;
    this.emitState();
  }

  public startKickoff(receivingTeam: 'HOME' | 'AWAY', bannerText = 'KICKOFF!', kickFromYard = 35) {
    if (this.playTimeoutId) {
      clearTimeout(this.playTimeoutId);
      this.playTimeoutId = null;
    }
    this.clockStoppedForStoppage = true;
    this.state.isClockStopped = true;
    this.state.possession = receivingTeam === 'HOME' ? 'AWAY' : 'HOME';
    this.state.down = 1;
    this.state.distance = 10;
    this.state.lineOfScrimmage = kickFromYard;
    this.state.firstDownLine = kickFromYard + 10;
    this.state.extraPointMode = null;
    this.state.isReturnPlay = false;
    this.state.phase = 'PLAY_ACTIVE';
    this.entities = [];
    this.ball.carrier = null;
    this.ball.isAirborne = false;
    this.ball.isLooseFumble = false;
    this.ball.fumbledBy = null;
    this.ball.isPunt = false;
    this.ball.isKickoff = true;
    this.ball.isKick = true;
    this.ball.isFieldGoal = false;

    const kickingTeam = this.getOffenseTeam();
    const recTeamObj = this.getDefenseTeam();
    const kickerPlayer = kickingTeam.roster.find(p => p.position === 'K');
    const env = this.getEnv();
    const centerY = (this.FIELD_TOP + this.FIELD_BOTTOM) / 2;
    const kickX = (10 + kickFromYard) * this.YARD_PX;
    const windKickAdj = Math.round(env.windAlongX * (env.windSpeedMph / 25) * 7 - env.rainIntensity * 3);
    const kickYards = Math.round(58 + ((kickerPlayer?.attributes.kickPower || 80) / 100) * 10 + windKickAdj + (Math.random() * 6 - 3));
    const landYard = Math.min(104, kickFromYard + kickYards);
    const landX = (10 + landYard) * this.YARD_PX;
    const kickCrossDrift = env.windDirection * (env.windSpeedMph / 25) * 28;
    const landY = Math.max(this.FIELD_TOP + 34, Math.min(this.FIELD_BOTTOM - 34, centerY + kickCrossDrift + (Math.random() - 0.5) * 60));

    const kickerEnt: GameEntity = {
      x: kickX - 4.5 * this.YARD_PX,
      y: centerY + 12,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: 2.0,
      team: 'OFFENSE',
      role: 'K',
      playerRef: kickerPlayer,
      jerseyNumber: kickerPlayer?.number || 3,
      animFrame: 0,
      facing: 1,
      hasBall: false,
      isTackled: false,
      isDiving: false,
      diveTimer: 0,
      knockdownTimer: 0,
      throwAnimTimer: 0,
      kickAnimTimer: 0,
      jukeCooldown: 0,
      hurdleCooldown: 0,
      stamina: 100,
      bodyType: 'BALANCED',
      skinTone: kickerPlayer?.portrait.skinTone ?? 1,
      hasVisor: false,
      hasHelmetStripe: true,
      hasGloves: false
    };
    this.entities.push(kickerEnt);

    // Add kicking coverage gunners along the 35
    [-110, -65, -24, 24, 65, 110].forEach((yOff, i) => {
      this.entities.push({
        x: kickX - 18,
        y: centerY + yOff,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: 2.25,
        team: 'OFFENSE',
        role: i % 2 === 0 ? 'LB' : 'CB',
        jerseyNumber: 40 + i * 3,
        animFrame: 0,
        facing: 1,
        hasBall: false,
        isTackled: false,
        isDiving: false,
        diveTimer: 0,
        knockdownTimer: 0,
        throwAnimTimer: 0,
        jukeCooldown: 0,
        hurdleCooldown: 0,
        stamina: 100,
        bodyType: 'POWER_BUILD',
        skinTone: i % 4,
        hasVisor: false,
        hasHelmetStripe: true,
        hasGloves: true
      });
    });

    const retPlayer = recTeamObj.roster.find(p => p.position === 'RB' || p.position === 'WR');
    const returnerEnt: GameEntity = {
      x: Math.min(114 * this.YARD_PX, landX),
      y: landY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: 2.45,
      team: 'DEFENSE',
      role: 'RB',
      playerRef: retPlayer,
      jerseyNumber: retPlayer?.number || 22,
      animFrame: 0,
      facing: -1,
      hasBall: false,
      isTackled: false,
      isDiving: false,
      diveTimer: 0,
      knockdownTimer: 0,
      throwAnimTimer: 0,
      jukeCooldown: 0,
      hurdleCooldown: 0,
      stamina: 100,
      bodyType: 'AGILE',
      skinTone: retPlayer?.portrait.skinTone ?? 2,
      hasVisor: true,
      hasHelmetStripe: true,
      hasGloves: true
    };
    this.entities.push(returnerEnt);
    this.activeDefender = returnerEnt;

    this.ball.x = kickX;
    this.ball.y = centerY;
    this.ball.z = 0;

    this.kickPhaseState = {
      active: true,
      kind: 'KICKOFF',
      prepTimer: 16,
      kicker: kickerEnt,
      snapFromX: kickX,
      landTargetX: landX,
      landTargetY: landY,
      kickYards,
      receivingTeam
    };

    this.state.lastPlayResultText = bannerText;
    this.emitState();
  }

  private setupLiveReturn(kind: 'PUNT' | 'KICKOFF', returnStartYard: number) {
    this.state.possession = this.state.possession === 'HOME' ? 'AWAY' : 'HOME';
    const clampedYard = Math.max(2, Math.min(82, returnStartYard));
    this.state.down = 1;
    this.state.distance = 10;
    this.state.lineOfScrimmage = clampedYard;
    this.state.firstDownLine = Math.min(100, clampedYard + 10);
    this.state.extraPointMode = null;
    this.state.isReturnPlay = true;
    this.state.returnType = kind;
    this.state.phase = 'PLAY_ACTIVE';
    this.playPassReceiver = null;
    this.kickPhaseState = null;
    this.ball.isAirborne = false;
    this.ball.isPunt = false;
    this.ball.isKickoff = false;
    this.ball.isKick = false;
    this.ball.z = 0;

    const retTeam = this.getOffenseTeam();
    const covTeam = this.getDefenseTeam();
    const retPool = retTeam.roster.filter(p => !p.isBenched && !p.injuryStatus);
    const covPool = covTeam.roster.filter(p => !p.isBenched && !p.injuryStatus);
    const returnerPlayer =
      retPool.find(p => p.position === 'RB') ||
      retPool.find(p => p.position === 'WR') ||
      retTeam.roster.find(p => p.position === 'RB');

    const losX = (10 + clampedYard) * this.YARD_PX;
    const centerY = (this.FIELD_TOP + this.FIELD_BOTTOM) / 2;
    const profile = this.getDifficultyProfile();

    this.entities = [];
    const returner: GameEntity = {
      x: losX,
      y: centerY,
      z: 0,
      vx: 1.8,
      vy: 0,
      vz: 0,
      speed: this.getSkillSpeed(returnerPlayer?.attributes.speed || 86, 2.26, 1.12, profile.offSpeedMult),
      team: 'OFFENSE',
      role: 'RB',
      playerRef: returnerPlayer,
      jerseyNumber: returnerPlayer?.number || 22,
      animFrame: 0,
      facing: 1,
      hasBall: true,
      isTackled: false,
      isDiving: false,
      diveTimer: 0,
      knockdownTimer: 0,
      throwAnimTimer: 0,
      jukeCooldown: 0,
      hurdleCooldown: 0,
      stamina: 100,
      bodyType: 'AGILE',
      skinTone: returnerPlayer?.portrait.skinTone ?? 2,
      hasVisor: true,
      hasHelmetStripe: true,
      hasGloves: true
    };
    this.entities.push(returner);
    this.ball.carrier = returner;
    this.ball.x = returner.x;
    this.ball.y = returner.y;

    // 4 Wedge blockers ahead of the returner
    [
      { xOff: 8 * this.YARD_PX, yOff: -48, role: 'TE' as const },
      { xOff: 10 * this.YARD_PX, yOff: 0, role: 'C' as const },
      { xOff: 8 * this.YARD_PX, yOff: 48, role: 'LT' as const },
      { xOff: 14 * this.YARD_PX, yOff: -18, role: 'LG' as const }
    ].forEach((b, i) => {
      this.entities.push({
        x: Math.min(108 * this.YARD_PX, losX + b.xOff),
        y: centerY + b.yOff,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: 1.75,
        team: 'OFFENSE',
        role: b.role,
        jerseyNumber: 55 + i * 4,
        animFrame: 0,
        facing: 1,
        hasBall: false,
        isTackled: false,
        isDiving: false,
        diveTimer: 0,
        knockdownTimer: 0,
        throwAnimTimer: 0,
        jukeCooldown: 0,
        hurdleCooldown: 0,
        stamina: 100,
        bodyType: 'POWER_BUILD',
        skinTone: i % 4,
        hasVisor: false,
        hasHelmetStripe: true,
        hasGloves: true,
        blockTimer: 160
      });
    });

    // 6 Coverage tacklers sprinting downfield toward returner
    const covOffsets = [
      { xOff: 22 * this.YARD_PX, yOff: -96 },
      { xOff: 19 * this.YARD_PX, yOff: -44 },
      { xOff: 21 * this.YARD_PX, yOff: -12 },
      { xOff: 21 * this.YARD_PX, yOff: 16 },
      { xOff: 19 * this.YARD_PX, yOff: 48 },
      { xOff: 23 * this.YARD_PX, yOff: 96 }
    ];
    covOffsets.forEach((c, idx) => {
      const covP = covPool[idx % Math.max(1, covPool.length)];
      const ent: GameEntity = {
        x: Math.min(114 * this.YARD_PX, losX + c.xOff),
        y: Math.max(this.FIELD_TOP + 18, Math.min(this.FIELD_BOTTOM - 18, centerY + c.yOff)),
        z: 0,
        vx: -1.4,
        vy: 0,
        vz: 0,
        speed: this.getSkillSpeed(covP?.attributes.speed || 82, 2.08, 0.96, profile.defSpeedMult),
        team: 'DEFENSE',
        role: idx === 2 ? 'LB' : 'CB',
        playerRef: covP,
        jerseyNumber: covP?.number || 30 + idx,
        animFrame: 0,
        facing: -1,
        hasBall: false,
        isTackled: false,
        isDiving: false,
        diveTimer: 0,
        knockdownTimer: 0,
        throwAnimTimer: 0,
        jukeCooldown: 0,
        hurdleCooldown: 0,
        stamina: 100,
        bodyType: 'AGILE',
        skinTone: covP?.portrait.skinTone ?? (idx % 4),
        hasVisor: false,
        hasHelmetStripe: true,
        hasGloves: true
      };
      this.entities.push(ent);
      if (idx === 2) this.activeDefender = ent;
    });

    audio.playCatch();
    this.state.lastPlayResultText = kind === 'PUNT' ? 'PUNT RETURN — RUN IT BACK!' : 'KICKOFF RETURN — GO!';
    this.addFloatingText(losX, centerY - 28, `${kind} CAUGHT!`, '#facc15');
    this.emitState();
  }

  public throwToReceiver(receiverIdx: number, passType?: 'BULLET' | 'NORMAL' | 'LOB') {
    const qb = this.entities.find(e => e.role === 'QB' && e.hasBall);
    const wr = this.entities.find(e => e.team === 'OFFENSE' && e.receiverIdx === receiverIdx);
    if (!qb || !wr || this.state.phase !== 'PLAY_ACTIVE') return;

    const resolvedType =
      passType ||
      (this.selectedPassTrajectory !== 'AUTO'
        ? this.selectedPassTrajectory === 'TOUCH'
          ? 'NORMAL'
          : this.selectedPassTrajectory
        : 'NORMAL');
    const dist = Math.hypot(wr.x - qb.x, wr.y - qb.y);
    const speedPx = resolvedType === 'BULLET' ? 12.8 : resolvedType === 'LOB' ? 8.8 : 10.8;
    const leadFrames = Math.max(8, Math.min(26, dist / speedPx));
    const leadX = Math.min(115 * this.YARD_PX, wr.x + wr.vx * leadFrames);
    const leadY = Math.max(this.FIELD_TOP + 16, Math.min(this.FIELD_BOTTOM - 16, wr.y + wr.vy * leadFrames));
    this.ball.intendedReceiver = wr;
    this.throwBall(leadX, leadY, resolvedType, wr);
  }

  private computePassSpreadRadius(qb: GameEntity, targetX: number, targetY: number): {
    spreadPx: number;
    accuracyPct: number;
    underPressure: boolean;
    onTheRun: boolean;
  } {
    if (this.state.selectedPlay.isAlwaysWorks) {
      return { spreadPx: 1.0, accuracyPct: 100, underPressure: false, onTheRun: false };
    }
    const accStat = qb.playerRef?.attributes.throwAccuracy ?? 76;
    const visionStat = qb.playerRef?.attributes.vision ?? 76;
    const dist = Math.hypot(targetX - qb.x, targetY - qb.y);
    const nearestRusher = Math.min(
      999,
      ...this.entities
        .filter(e => e.team === 'DEFENSE' && e.knockdownTimer === 0)
        .map(d => Math.hypot(d.x - qb.x, d.y - qb.y))
    );
    const underPressure = nearestRusher < 44;
    const onTheRun = Math.hypot(qb.vx, qb.vy) > 1.15;
    const lowArmStamina = this.qbArmStamina < 70;

    // Continuous accuracy + QB vision curve (tightened for crisp passing feel)
    const baseInaccuracy = Math.max(1.2, (99 - accStat) * 0.28);
    const visionNorm = (visionStat - 75) / 25;
    const visionMult = Math.max(0.82, Math.min(1.10, 1 - visionNorm * 0.12));
    const distScale = Math.min(1.40, Math.max(0.55, dist / 260));
    const pressurePenalty = Math.max(1.12, 1.48 - visionNorm * 0.20);
    const pressureMult = underPressure ? pressurePenalty : nearestRusher < 72 ? 1.12 : 1.0;
    const runMult = onTheRun ? 1.22 : 1.0;
    const staminaMult = lowArmStamina ? 1.15 : 1.0;
    const momVal = this.state.momentum?.value ?? 0;
    const momentumMult = this.isUserOffense() ? (momVal >= 45 ? 0.70 : momVal <= -45 ? 1.14 : 1.0) : 1.0;

    const spreadPx = Math.min(26, Math.max(2.0, baseInaccuracy * visionMult * distScale * pressureMult * runMult * staminaMult * momentumMult));
    const accuracyPct = Math.round(Math.max(58, Math.min(99, 102 - spreadPx * 1.25)));
    return { spreadPx, accuracyPct, underPressure, onTheRun };
  }

  public throwBall(
    targetX: number,
    targetY: number,
    passTypeOverride?: 'BULLET' | 'NORMAL' | 'LOB',
    intendedRec?: GameEntity | null
  ) {
    const qb = this.entities.find(e => e.role === 'QB' && e.hasBall);
    if (!qb || !this.ball.carrier) return;

    const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    if (qb.x > losX + 60) {
      this.addFloatingText(qb.x, qb.y - 24, 'PAST LOS!', '#fb7185');
      return;
    }
    if (qb.x > losX + 12 && !this.livePlayPenalty && !this.state.extraPointMode) {
      const offAbbr = this.getOffenseTeam().abbreviation;
      const lj = this.referees.find(r => r.role === 'LINE_JUDGE') || this.referees[0];
      this.throwPenaltyFlag(lj?.x ?? qb.x, lj?.y ?? this.FIELD_TOP + 12, qb.x, qb.y, {
        id: `pen-ifp-${Date.now()}`,
        name: 'Illegal Forward Pass',
        offendingSide: 'OFFENSE',
        offendingTeamAbbr: offAbbr,
        yards: 5,
        lossOfDown: true,
        description: `${offAbbr} QB threw from beyond the line of scrimmage. 5-yard penalty and loss of down.`
      });
    }

    qb.hasBall = false;
    qb.throwAnimTimer = 18;
    qb.facing = targetX >= qb.x ? 1 : -1;
    this.qbReleaseTimer = 1;

    // Enforce QB arm-strength throwing range cap
    const maxRangePx = this.getMaxThrowRangePx(qb);
    let clampedTargetX = Math.max(0, Math.min(this.FIELD_WIDTH_YARDS * this.YARD_PX - 12, targetX));
    let clampedTargetY = Math.max(this.FIELD_TOP + 10, Math.min(this.FIELD_BOTTOM - 10, targetY));
    const rawDx = clampedTargetX - qb.x;
    const rawDy = clampedTargetY - qb.y;
    const rawDist = Math.hypot(rawDx, rawDy);
    let hitMaxLimit = false;
    if (rawDist > maxRangePx && rawDist > 1) {
      hitMaxLimit = true;
      clampedTargetX = qb.x + (rawDx / rawDist) * maxRangePx;
      clampedTargetY = Math.max(this.FIELD_TOP + 10, Math.min(this.FIELD_BOTTOM - 10, qb.y + (rawDy / rawDist) * maxRangePx));
    }

    // Always resolve an intended catcher near the throw target
    let resolvedReceiver = intendedRec ?? this.aimLockedReceiver ?? null;
    if (!resolvedReceiver) {
      let bestDist = 520;
      for (const off of this.entities) {
        if (this.isEligiblePassCatcher(off)) {
          const leadX = off.x + off.vx * 10;
          const leadY = off.y + off.vy * 10;
          const d = Math.hypot(leadX - clampedTargetX, leadY - clampedTargetY);
          if (d < bestDist) {
            bestDist = d;
            resolvedReceiver = off;
          }
        }
      }
    }

    // Check Intentional Grounding if thrown from inside pocket under heavy rush well away from any receiver
    const centerY = (this.FIELD_TOP + this.FIELD_BOTTOM) / 2;
    const minEligibleDist = Math.min(
      999,
      ...this.entities.filter(e => this.isEligiblePassCatcher(e)).map(e => Math.hypot(e.x - clampedTargetX, e.y - clampedTargetY))
    );
    const nearestRusherAtThrow = Math.min(
      999,
      ...this.entities.filter(e => e.team === 'DEFENSE' && e.knockdownTimer === 0).map(d => Math.hypot(d.x - qb.x, d.y - qb.y))
    );
    if (
      !this.livePlayPenalty &&
      !this.state.extraPointMode &&
      Math.abs(qb.y - centerY) < 68 &&
      nearestRusherAtThrow < 48 &&
      minEligibleDist > 175 &&
      clampedTargetX <= losX + 18
    ) {
      const offAbbr = this.getOffenseTeam().abbreviation;
      const headRef = this.referees.find(r => r.role === 'REFEREE') || this.referees[0];
      const inOwnEndzone = qb.x <= 10 * this.YARD_PX;
      this.throwPenaltyFlag(headRef?.x ?? qb.x - 30, headRef?.y ?? qb.y, qb.x, qb.y, {
        id: `pen-ig-${Date.now()}`,
        name: 'Intentional Grounding',
        offendingSide: 'OFFENSE',
        offendingTeamAbbr: offAbbr,
        yards: 10,
        lossOfDown: true,
        isEndzoneSafety: inOwnEndzone,
        description: inOwnEndzone
          ? `${offAbbr} QB committed intentional grounding inside the own endzone — automatic SAFETY (+2 PTS)!`
          : `${offAbbr} QB threw the ball away in the pocket under pressure. 10-yard penalty and loss of down.`
      });
    }

    if (this.isUserOffense() && resolvedReceiver?.receiverIdx !== undefined) {
      this.cpuMemory.wrTargets[resolvedReceiver.receiverIdx] = (this.cpuMemory.wrTargets[resolvedReceiver.receiverIdx] || 0) + 1;
    }

    // True QB ThrowAccuracy Dispersion Physics (center-weighted circular scatter scaled continuously by spreadPx)
    const accStat = qb.playerRef?.attributes.throwAccuracy ?? 76;
    const spreadInfo = this.computePassSpreadRadius(qb, clampedTargetX, clampedTargetY);
    const angle = Math.random() * Math.PI * 2;
    const radialMag = ((Math.random() + Math.random()) * 0.5) * spreadInfo.spreadPx;
    const offsetX = Math.cos(angle) * radialMag;
    const offsetY = Math.sin(angle) * radialMag;
    clampedTargetX = Math.max(qb.x + 12, Math.min(this.FIELD_WIDTH_YARDS * this.YARD_PX - 12, clampedTargetX + offsetX));
    clampedTargetY = Math.max(this.FIELD_TOP + 10, Math.min(this.FIELD_BOTTOM - 10, clampedTargetY + offsetY));

    const quality: 'PINPOINT' | 'GOOD' | 'SCATTERED' =
      spreadInfo.spreadPx <= 11 && radialMag <= 9
        ? 'PINPOINT'
        : radialMag > 16
          ? 'SCATTERED'
          : 'GOOD';

    if (this.isUserOffense()) {
      this.userPassAttempts += 1;
      const label =
        quality === 'PINPOINT'
          ? 'PINPOINT DOT!'
          : spreadInfo.underPressure
            ? 'UNDER PRESSURE!'
            : quality === 'SCATTERED'
              ? 'SAIL WIDE!'
              : 'SOLID SPIRAL';
      this.state.throwFeedback = { label, accuracyPct: spreadInfo.accuracyPct, quality };
      if (quality === 'PINPOINT') {
        this.addFloatingText(qb.x, qb.y - 36, 'PINPOINT DOT!', '#22d3ee');
      } else if (spreadInfo.underPressure) {
        this.addFloatingText(qb.x, qb.y - 36, 'UNDER PRESSURE!', '#fb923c');
      } else if (spreadInfo.onTheRun) {
        this.addFloatingText(qb.x, qb.y - 36, 'THROW ON RUN', '#fde047');
      } else if (quality === 'SCATTERED') {
        this.addFloatingText(qb.x, qb.y - 36, 'OFF TARGET!', '#fb7185');
      }
    }

    audio.playThrow(quality === 'PINPOINT' ? 'PINPOINT' : quality === 'SCATTERED' ? 'WOBBLE' : 'NORMAL');

    // Wind & snow initial crosswind drift on deep throws
    const env = this.getEnv();
    if (env.windSpeedMph >= 10 && rawDist > 230) {
      const windMag = (env.windSpeedMph / 25) * 12;
      clampedTargetY = Math.max(
        this.FIELD_TOP + 12,
        Math.min(this.FIELD_BOTTOM - 12, clampedTargetY + env.windDirection * windMag * 0.45 + (Math.random() - 0.5) * windMag * 0.6)
      );
    }

    this.ball.carrier = null;
    this.ball.intendedReceiver = resolvedReceiver;
    this.ball.startX = qb.x;
    this.ball.startY = qb.y;
    this.ball.x = qb.x;
    this.ball.y = qb.y;
    this.ball.z = 12;
    this.ball.isAirborne = true;
    this.ball.isFieldGoal = false;
    this.ball.targetX = clampedTargetX;
    this.ball.targetY = clampedTargetY;
    this.ball.flightProgress = 0;
    this.ball.deflected = false;
    this.ball.trailHistory = [{ x: qb.x, y: qb.y, z: 12 }];

    const dist = Math.hypot(this.ball.targetX - qb.x, this.ball.targetY - qb.y);
    const distYards = dist / this.YARD_PX;
    if (passTypeOverride) {
      this.ball.passType = passTypeOverride;
    } else if (this.selectedPassTrajectory !== 'AUTO') {
      this.ball.passType = this.selectedPassTrajectory === 'TOUCH' ? 'NORMAL' : this.selectedPassTrajectory;
    } else {
      this.ball.passType = distYards < 12 ? 'BULLET' : distYards > 22 ? 'LOB' : 'NORMAL';
    }

    // Set true aerodynamic spiral RPM & wobble scaled inversely by throwAccuracy
    const throwVelX = this.ball.targetX - qb.x;
    const throwVelY = this.ball.targetY - qb.y;
    this.ball.rotAngle = Math.atan2(throwVelY, throwVelX);
    this.ball.spiralPhase = 0;
    const baseSpiral = this.ball.passType === 'BULLET' ? 0.58 : this.ball.passType === 'LOB' ? 0.35 : 0.46;
    this.ball.spiralRate = quality === 'PINPOINT' ? baseSpiral * 1.18 : baseSpiral;
    const backfootThrow = qb.vx < -0.9;
    const wetGripPenalty = env.rainIntensity * (this.state.ballStyle === 'SNOW_GRIP' ? 0.05 : 0.12);
    const wobbleBase =
      (spreadInfo.underPressure ? 0.24 : 0) +
      (spreadInfo.onTheRun || backfootThrow ? 0.14 : 0) +
      (accStat < 72 ? 0.12 : 0) +
      wetGripPenalty;
    const poiseReduction = Math.max(0.18, (104 - accStat) / 42);
    this.ball.wobbleAmp = this.state.selectedPlay.isAlwaysWorks || quality === 'PINPOINT' ? 0 : Math.min(0.45, wobbleBase * poiseReduction);

    const armDrain = distYards >= 36 ? 6 : distYards >= 20 ? 4 : 2;
    this.qbArmStamina = Math.max(55, this.qbArmStamina - armDrain);
    qb.stamina = this.qbArmStamina;

    if (hitMaxLimit) {
      this.addFloatingText(qb.x, qb.y - 26, `MAX ARM: ${Math.round(maxRangePx / this.YARD_PX)} YD`, '#f97316');
    }

    const throwAttr = qb.playerRef?.attributes.throwPower || 78;
    const armBoost = 0.88 + (throwAttr / 100) * 0.28;
    const rainDragFactor = 1 - env.rainIntensity * 0.055;
    const windSpeedAdj = 1 + env.windAlongX * (env.windSpeedMph / 25) * 0.05;
    const baseSpeed = (this.ball.passType === 'BULLET' ? 12.8 : this.ball.passType === 'LOB' ? 8.8 : 10.8) * armBoost * rainDragFactor * windSpeedAdj;
    this.ball.flightDuration = Math.max(15, Math.round(dist / baseSpeed));

    if (qb.playerRef) {
      qb.playerRef.seasonStats.passAttempts += 1;
      qb.playerRef.careerStats.passAttempts += 1;
    }
  }

  private markOtPossession(side: 'HOME' | 'AWAY') {
    if (this.state.quarter < 5 || !this.state.overtimeState) return;
    if (side === 'HOME') this.state.overtimeState.homePossessed = true;
    else this.state.overtimeState.awayPossessed = true;
  }

  private startOvertimePeriod(advancePeriod = false) {
    const nextPeriod = advancePeriod ? (this.state.overtimeState?.period ?? 1) + 1 : 1;
    this.state.quarter = 4 + nextPeriod;
    this.state.timeRemaining = this.state.quarterLengthMin * 60;
    this.clockStoppedForStoppage = true;
    this.state.isClockStopped = true;
    this.state.twoMinuteWarningBanner = null;
    this.state.homeTimeouts = 2;
    this.state.awayTimeouts = 2;
    this.state.homeOffPlayDesignsLeft = 2;
    this.state.awayOffPlayDesignsLeft = 2;
    this.state.homeDefPlayDesignsLeft = 2;
    this.state.awayDefPlayDesignsLeft = 2;
    this.state.homePlayTimeouts = 2;
    this.state.awayPlayTimeouts = 2;
    this.qbArmStamina = 100;
    if (!this.state.overtimeState || !advancePeriod) {
      this.state.overtimeState = {
        period: 1,
        firstPossessor: this.state.possession,
        homePossessed: false,
        awayPossessed: false,
        isPlayoff: Boolean(this.state.isPlayoff)
      };
      this.initCoinFlip('OVERTIME');
    } else {
      this.state.overtimeState.period = nextPeriod;
      this.state.lastPlayResultText = `OVERTIME PERIOD ${nextPeriod} — SUDDEN DEATH CONTINUES!`;
      this.state.phase = 'PRE_PLAY';
      this.setupEntities();
      this.emitState();
    }
  }

  private triggerEndGameCelebration(customHeadline?: string) {
    for (const t of [this.state.homeTeam, this.state.awayTeam]) {
      const activePlayers = t.roster.filter(p => !p.isBenched && !p.injuryStatus);
      const gamePool = activePlayers.length >= 11 ? activePlayers : t.roster.filter(p => !p.injuryStatus);
      for (const p of gamePool.slice(0, 22)) {
        p.seasonStats.games += 1;
        p.careerStats.games += 1;
      }
    }
    this.updateChallenges();
    this.computeMatchLeaders();
    this.state.phase = 'ENDING_CELEBRATION';
    this.endCelebrationTimer = 5.6;
    this.endCelebrationConfettiTick = 0;
    this.crowdExcitement = 1.0;

    const isTie = this.state.homeScore === this.state.awayScore;
    const winSide: 'HOME' | 'AWAY' = this.state.homeScore >= this.state.awayScore ? 'HOME' : 'AWAY';
    const winTeam = winSide === 'HOME' ? this.state.homeTeam : this.state.awayTeam;
    const winEntitySide: 'OFFENSE' | 'DEFENSE' = this.state.possession === winSide ? 'OFFENSE' : 'DEFENSE';
    const celMoves: ('BACKFLIP' | 'GRIDDY' | 'FLEX' | 'SKY_POINT' | 'TEAMMATE_CHEER')[] = ['BACKFLIP', 'GRIDDY', 'FLEX', 'SKY_POINT', 'TEAMMATE_CHEER'];
    this.entities.forEach((ent, i) => {
      ent.vx = 0;
      ent.vy = 0;
      if (isTie ? ent.role !== 'K' : ent.team === winEntitySide) {
        ent.celebrationType = celMoves[i % celMoves.length];
        ent.celebrationTimer = (i % 5) * 4;
        ent.celebrationPitch = 0;
        ent.celebrationTargetX = ent.x + (i % 2 === 0 ? 12 : -12);
        ent.celebrationTargetY = ent.y;
        if (ent.z === 0) {
          ent.vz = 3.2;
          ent.z = 1;
        }
      }
    });
    this.spawnCelebrationBurst(this.ball.x, this.ball.y);
    for (let f = 0; f < 14; f++) {
      this.cameraFlashes.push({
        x: this.cameraX + 30 + Math.random() * Math.max(200, this.canvas.width - 60),
        y: 10 + Math.random() * 24,
        life: 12 + Math.random() * 14,
        maxLife: 26
      });
    }
    this.state.lastPlayResultText = customHeadline
      ? customHeadline
      : isTie
        ? 'TIE GAME! FINAL WHISTLE!'
        : `${winTeam.city.toUpperCase()} WIN! FINAL CELEBRATION!`;
    audio.playTouchdownFanfare();
    this.emitState();
  }

  private checkOvertimeGameEnd(
    reason: 'SCORE' | 'POSSESSION_END',
    side: 'HOME' | 'AWAY',
    isSafety = false,
    isTdBeforePat = false
  ): boolean {
    if (this.state.quarter < 5 || !this.state.overtimeState) return false;
    const ot = this.state.overtimeState;
    const diff = this.state.homeScore - this.state.awayScore;

    if (isSafety && diff !== 0) {
      const winTeam = diff > 0 ? this.state.homeTeam : this.state.awayTeam;
      this.triggerEndGameCelebration(`OVERTIME WALK-OFF SAFETY! ${winTeam.city.toUpperCase()} WIN!`);
      return true;
    }

    if (!isSafety) {
      this.markOtPossession(side);
    }

    const bothPossessed = ot.homePossessed && ot.awayPossessed;
    if (!bothPossessed || diff === 0) return false;

    const sideLeads = (side === 'HOME' && diff > 0) || (side === 'AWAY' && diff < 0);
    if (reason === 'SCORE' && isTdBeforePat && !sideLeads) {
      // 2nd possessor scored a TD to pull within 1 — allow PAT / 2-PT attempt before deciding!
      return false;
    }

    const winTeam = diff > 0 ? this.state.homeTeam : this.state.awayTeam;
    this.triggerEndGameCelebration(`OVERTIME VICTORY! ${winTeam.city.toUpperCase()} WIN!`);
    return true;
  }

  private handleSafety(scoringSide: 'HOME' | 'AWAY', summary = 'SAFETY! +2 POINTS') {
    if (this.state.phase === 'ENDING_CELEBRATION' || this.state.phase === 'GAME_OVER') return;
    const victimSide: 'HOME' | 'AWAY' = scoringSide === 'HOME' ? 'AWAY' : 'HOME';
    if (scoringSide === 'HOME') this.state.homeScore += 2;
    else this.state.awayScore += 2;

    this.setRefSignal('SAFETY');
    const userScored = scoringSide === (this.state.isUserHome ? 'HOME' : 'AWAY');
    audio.playSack(userScored);
    audio.playWhistle();
    this.screenShake = Math.max(this.screenShake, 11);
    this.hitStopFrames = 3;
    this.crowdExcitement = 0.96;

    if (userScored) {
      this.userStopsAndTurnovers += 1;
      this.adjustMomentum(30, true);
    } else {
      this.adjustMomentum(-28, false);
    }

    this.state.phase = 'TACKLE';
    this.ball.isAirborne = false;
    this.isAiming = false;
    this.tackleResolveTimer = 0;
    this.state.extraPointMode = null;
    this.state.lastPlayResultText = `${summary} (+2 PTS)`;
    this.addFloatingText(10 * this.YARD_PX, 195, 'SAFETY! +2 PTS', '#facc15');
    this.updateChallenges();
    this.emitState();

    this.scheduleNext(() => {
      if (this.state.quarter >= 5 && this.state.overtimeState) {
        if (this.checkOvertimeGameEnd('SCORE', scoringSide, true)) return;
      }
      if (this.state.timeRemaining <= 0 && this.checkClockEnd()) return;
      this.state.possession = victimSide;
      this.startKickoff(scoringSide, 'SAFETY FREE KICK FROM 20!', 20);
    }, 1900);
  }

  private getPlayerSignatureCelebration(ent?: GameEntity | null): {
    move: 'SPIKE' | 'BACKFLIP' | 'GRIDDY' | 'FLEX' | 'SKY_POINT' | 'BOW_ARROW' | 'CROWN' | 'PEACE_SIGN';
    label: string;
  } {
    const signatureCatalog: Record<
      'SPIKE' | 'BACKFLIP' | 'GRIDDY' | 'FLEX' | 'SKY_POINT' | 'BOW_ARROW' | 'CROWN' | 'PEACE_SIGN',
      string
    > = {
      GRIDDY: 'THE GRIDDY',
      BOW_ARROW: 'BOW & ARROW',
      PEACE_SIGN: 'PEACE SIGN',
      CROWN: 'CROWN THE KING',
      SPIKE: 'MONSTER SPIKE',
      BACKFLIP: 'ENDZONE BACKFLIP',
      FLEX: 'HULK FLEX',
      SKY_POINT: 'SKY POINT'
    };

    const pos = ent?.playerRef?.position || ent?.role || 'WR';
    const num = ent?.jerseyNumber ?? 1;
    const lastNameLen = ent?.playerRef?.lastName?.length ?? 5;
    const seed = num + lastNameLen * 3;

    let pool: ('SPIKE' | 'BACKFLIP' | 'GRIDDY' | 'FLEX' | 'SKY_POINT' | 'BOW_ARROW' | 'CROWN' | 'PEACE_SIGN')[];
    if (pos === 'WR') {
      pool = ['GRIDDY', 'PEACE_SIGN', 'BACKFLIP', 'CROWN', 'BOW_ARROW'];
    } else if (pos === 'TE') {
      pool = ['SPIKE', 'FLEX', 'BOW_ARROW', 'CROWN'];
    } else if (pos === 'RB') {
      pool = ['BACKFLIP', 'GRIDDY', 'FLEX', 'PEACE_SIGN', 'CROWN'];
    } else {
      pool = ['SKY_POINT', 'CROWN', 'BOW_ARROW', 'FLEX', 'SPIKE'];
    }
    const move = pool[seed % pool.length];
    return { move, label: signatureCatalog[move] };
  }

  private scheduleNext(fn: () => void, ms: number) {
    if (this.playTimeoutId) clearTimeout(this.playTimeoutId);
    this.playTimeoutId = window.setTimeout(() => {
      this.playTimeoutId = null;
      fn();
    }, ms);
  }

  private switchPossession(startYard = 25) {
    if (this.state.quarter >= 5 && this.state.overtimeState) {
      const prevPoss = this.state.possession;
      if (this.checkOvertimeGameEnd('POSSESSION_END', prevPoss)) {
        return;
      }
    }
    this.clockStoppedForStoppage = true;
    this.state.isClockStopped = true;
    this.state.possession = this.state.possession === 'HOME' ? 'AWAY' : 'HOME';
    this.state.down = 1;
    this.state.distance = 10;
    this.state.lineOfScrimmage = startYard;
    this.state.firstDownLine = Math.min(100, startYard + 10);
    this.state.extraPointMode = null;
    this.applyDefensiveScheme(this.chooseDynamicDefensiveScheme(true));
    this.state.selectedPlay = this.selectFreshOffensivePlay(this.state.selectedPlay.id);
    this.playPassReceiver = null;
    this.qbArmStamina = 100;
    this.state.phase = 'PRE_PLAY';
    this.setupEntities();
    this.emitState();
  }

  private captureReplayFrame(): ReplayFrame {
    return {
      cameraX: this.cameraX,
      ball: {
        x: this.ball.x,
        y: this.ball.y,
        z: this.ball.z,
        rotAngle: this.ball.rotAngle,
        spiralPhase: this.ball.spiralPhase,
        isAirborne: this.ball.isAirborne,
        isFieldGoal: this.ball.isFieldGoal,
        isLooseFumble: Boolean(this.ball.isLooseFumble),
        passType: this.ball.passType,
        trailHistory: this.ball.trailHistory.map(pt => ({ ...pt }))
      },
      entities: this.entities.map(e => ({ ...e })),
      referees: this.referees.map(r => ({ ...r })),
      penaltyFlag: this.penaltyFlag ? { ...this.penaltyFlag } : null,
      spikedBall: this.spikedBall ? { ...this.spikedBall } : null
    };
  }

  private finalizePlayReplayBuffer(headline?: string) {
    if (this.playReplayFrames.length >= 8) {
      this.lastCompletedPlayFrames = this.playReplayFrames.slice(-260);
      if (headline) this.lastPlayReplayHeadline = headline;
      this.state.canShowReplay = true;
    }
  }

  public startInstantReplay(
    mode: 'INSTANT_REPLAY' | 'BOOTH_REVIEW',
    headline: string,
    speed = 0.65,
    loop = false,
    maxFrames = 95,
    onComplete?: () => void
  ): boolean {
    const source = this.playReplayFrames.length >= 8 ? this.playReplayFrames : this.lastCompletedPlayFrames;
    if (source.length < 8) {
      onComplete?.();
      return false;
    }
    const frames = source.length > maxFrames ? source.slice(-maxFrames) : source;
    this.replayPlayback = {
      active: true,
      mode,
      frames,
      cursor: 0,
      speed,
      headline,
      loop,
      onComplete
    };
    this.state.replayState = {
      active: true,
      mode,
      headline,
      speed,
      progressPct: 0
    };
    this.emitState();
    return true;
  }

  public stopInstantReplay(runCallback = true) {
    const cb = this.replayPlayback?.onComplete;
    this.replayPlayback = null;
    this.state.replayState = null;
    this.emitState();
    if (runCallback && cb) {
      cb();
    }
  }

  public toggleReplaySpeed() {
    if (!this.replayPlayback || !this.replayPlayback.active) return;
    const nextSpeed = this.replayPlayback.speed < 0.85 ? 1.0 : 0.5;
    this.replayPlayback.speed = nextSpeed;
    if (this.state.replayState) {
      this.state.replayState = {
        ...this.state.replayState,
        speed: nextSpeed
      };
    }
    audio.playClick();
    this.emitState();
  }

  public triggerManualReplay(): boolean {
    if (this.state.phase !== 'PRE_PLAY' || this.lastCompletedPlayFrames.length < 8) return false;
    if (this.replayPlayback?.active) {
      this.stopInstantReplay(false);
      return true;
    }
    audio.playClick();
    return this.startInstantReplay(
      'INSTANT_REPLAY',
      this.lastPlayReplayHeadline || 'PREVIOUS PLAY REPLAY',
      0.65,
      false,
      140
    );
  }

  public endPlay(
    result: 'TACKLE' | 'TOUCHDOWN' | 'INCOMPLETE' | 'INTERCEPTION' | 'FIRST_DOWN',
    yardsGained = 0
  ) {
    if (this.state.phase !== 'PLAY_ACTIVE') return;
    this.state.phase = result;
    this.ball.isAirborne = false;
    this.isAiming = false;
    this.activePointerId = null;
    this.secondaryActionPointer = null;
    this.pointerMode = 'NONE';
    this.gestureMoveVec = { x: 0, y: 0 };
    this.gestureSprint = false;
    this.virtualMove = { x: 0, y: 0 };
    this.virtualSprint = false;
    this.recentPointerTrail = [];
    this.tackleResolveTimer = 0;
    this.playReplayFrames.push(this.captureReplayFrame());
    this.finalizePlayReplayBuffer(
      result === 'TOUCHDOWN'
        ? 'TOUCHDOWN REPLAY'
        : result === 'INTERCEPTION'
          ? 'INTERCEPTION REPLAY'
          : yardsGained >= 15
            ? `BIG PLAY +${yardsGained} YDS`
            : 'PLAY REPLAY'
    );

    const isTwoPt = this.state.extraPointMode === 'TWO_PT';

    if (!this.state.teamStats) {
      this.state.teamStats = { userYards: 0, cpuYards: 0, userFirstDowns: 0, cpuFirstDowns: 0, userTurnovers: 0, cpuTurnovers: 0 };
    }
    const userOnOffense = this.isUserOffense();

    // Handle live Penalty Flag on the play before finalizing non-two-pt outcomes
    if (this.livePlayPenalty && !isTwoPt) {
      const pen = this.livePlayPenalty;
      this.livePlayPenalty = null;

      // Auto-decline defensive penalty if Offense scored a Touchdown anyway!
      if (result === 'TOUCHDOWN' && pen.offendingSide === 'DEFENSE') {
        this.secondaryLivePenalty = null;
        this.state.activePenaltyText = `${pen.name.toUpperCase()} DECLINED — TOUCHDOWN COUNTS!`;
        this.addFloatingText((10 + 98) * this.YARD_PX, 210, 'PENALTY DECLINED — TD!', '#4ade80');
      } else {
        const newSpotYard =
          result === 'INTERCEPTION'
            ? Math.max(15, Math.min(85, 100 - Math.round(this.ball.x / this.YARD_PX - 10)))
            : Math.max(1, Math.min(99, this.state.lineOfScrimmage + (result === 'INCOMPLETE' ? 0 : yardsGained)));

        this.pendingPlayOutcome = {
          result,
          yardsGained: result === 'INCOMPLETE' ? 0 : yardsGained,
          prevLos: this.state.lineOfScrimmage,
          prevDown: this.state.down,
          prevDistance: this.state.distance,
          prevFirstDownLine: this.state.firstDownLine,
          prevPossession: this.state.possession,
          newSpotYard,
          wasTwoPt: isTwoPt
        };

        const offendedIsUser =
          (pen.offendingSide === 'DEFENSE' && userOnOffense) ||
          (pen.offendingSide === 'OFFENSE' && !userOnOffense);

        const penaltyYds = pen.spotYardsFromLos ?? pen.yards;
        const acceptLos =
          pen.offendingSide === 'DEFENSE'
            ? Math.min(99, this.state.lineOfScrimmage + penaltyYds)
            : Math.max(1, this.state.lineOfScrimmage - penaltyYds);

        pen.acceptSummary =
          pen.offendingSide === 'DEFENSE'
            ? `${pen.autoFirstDown ? '1st & 10' : 'Replay down'} at ${this.formatYardSpot(acceptLos)} (+${acceptLos - this.state.lineOfScrimmage} yds)`
            : `${pen.lossOfDown ? 'Loss of down' : 'Replay down'} at ${this.formatYardSpot(acceptLos)} (-${this.state.lineOfScrimmage - acceptLos} yds)`;

        pen.declineSummary =
          result === 'TOUCHDOWN'
            ? 'Opponent Touchdown stands'
            : result === 'INTERCEPTION'
              ? 'Interception stands (turnover)'
              : result === 'INCOMPLETE'
                ? `Incomplete pass (${this.state.down + 1 > 4 ? 'Turnover on downs' : `${this.state.down + 1} & ${this.state.distance}`})`
                : `Play result (${yardsGained >= 0 ? `+${yardsGained}` : yardsGained} yds to ${this.formatYardSpot(newSpotYard)})`;

        if (offendedIsUser) {
          this.state.pendingPenalty = pen;
          this.state.phase = 'PENALTY_CHOICE';
          this.state.lastPlayResultText = `PENALTY: ${pen.name.toUpperCase()} (${pen.offendingTeamAbbr})`;
          this.emitState();
          return;
        } else {
          // CPU offended team decides Accept vs Decline intelligently
          this.state.lastPlayResultText = `FLAG: ${pen.name.toUpperCase()} ON ${pen.offendingTeamAbbr}`;
          this.emitState();
          const acceptByCpu = this.shouldCpuAcceptPenalty(pen, this.pendingPlayOutcome);
          this.scheduleNext(() => {
            this.state.pendingPenalty = pen;
            this.resolvePenaltyDecision(acceptByCpu);
          }, 1250);
          return;
        }
      }
    }

    if (result === 'TOUCHDOWN') {
      this.setRefSignal('TD');
      this.screenShake = 13;
      this.hitStopFrames = 3;
      this.crowdExcitement = 1.0;
      if (userOnOffense) {
        this.userTouchdowns += 1;
        this.adjustMomentum(35, true);
      } else {
        this.adjustMomentum(-30, false);
      }

      const scorer = this.ball.carrier || this.playPassReceiver;
      const rawScorerX = scorer ? scorer.x - this.cameraX : this.canvas.width * 0.78;
      const scorerScreenX = this.isFlippedSide() ? this.canvas.width - rawScorerX : rawScorerX;
      const scorerScreenY = scorer ? scorer.y : this.canvas.height * 0.5;
      const xPct = Math.max(10, Math.min(90, (scorerScreenX / Math.max(1, this.canvas.width)) * 100));
      const yPct = Math.max(18, Math.min(82, (scorerScreenY / Math.max(1, this.canvas.height)) * 100));
      const offColors = this.getOffenseTeam().colors;
      const tdYards = isTwoPt ? 2 : Math.max(1, 100 - this.state.lineOfScrimmage);

      const sigCelebration = this.getPlayerSignatureCelebration(scorer);
      const chosenMove = sigCelebration.move;

      if (scorer) {
        scorer.vx = 0;
        scorer.vy = 0;
        scorer.celebrationType = chosenMove;
        scorer.celebrationTimer = 0;
        scorer.celebrationPitch = 0;
        if (chosenMove !== 'BACKFLIP') {
          scorer.vz = 3.2;
          scorer.z = Math.max(1, scorer.z);
        }
        this.spawnCelebrationBurst(scorer.x, scorer.y);
        this.addFloatingText(scorer.x, scorer.y - 40, sigCelebration.label, '#facc15');

        // Two offensive teammates sprint over to join the endzone celebration
        const teammates = this.entities
          .filter(e => e.team === 'OFFENSE' && e !== scorer && !['LT', 'LG', 'C', 'RG', 'RT'].includes(e.role))
          .sort((a, b) => Math.hypot(a.x - scorer.x, a.y - scorer.y) - Math.hypot(b.x - scorer.x, b.y - scorer.y))
          .slice(0, 2);
        teammates.forEach((mate, idx) => {
          mate.celebrationType = 'TEAMMATE_CHEER';
          mate.celebrationTimer = 0;
          mate.celebrationTargetX = Math.max(10.5 * this.YARD_PX, Math.min(118 * this.YARD_PX, scorer.x + (idx === 0 ? -20 : 18)));
          mate.celebrationTargetY = Math.max(this.FIELD_TOP + 22, Math.min(this.FIELD_BOTTOM - 22, scorer.y + (idx === 0 ? -20 : 20)));
        });
      }

      // Trigger stadium grandstand camera flashes
      for (let f = 0; f < 10; f++) {
        this.cameraFlashes.push({
          x: this.cameraX + 40 + Math.random() * Math.max(200, this.canvas.width - 80),
          y: 12 + Math.random() * 26,
          life: 8 + Math.random() * 14,
          maxLife: 22
        });
      }

      this.state.touchdownScorer = {
        playerName: scorer?.playerRef ? formatPlayerName(scorer.playerRef) : scorer?.role || 'TD',
        jerseyNumber: scorer?.jerseyNumber ?? 88,
        position: scorer?.playerRef?.position || scorer?.role || 'WR',
        xPct,
        yPct,
        isTwoPt,
        yards: tdYards,
        celebrationMove: chosenMove,
        celebrationLabel: sigCelebration.label,
        teamColors: {
          primary: offColors.primary,
          secondary: offColors.secondary,
          accent: offColors.accent,
          text: offColors.text
        }
      };

      if (isTwoPt) {
        audio.playTouchdownFanfare();
        const isHome = this.state.possession === 'HOME';
        if (isHome) this.state.homeScore += 2;
        else this.state.awayScore += 2;
        this.state.lastPlayResultText = '2-POINT CONVERSION IS GOOD! (+2 PTS)';
        this.state.extraPointMode = null;
        this.updateChallenges();
        this.emitState();
        const scoringSide: 'HOME' | 'AWAY' = isHome ? 'HOME' : 'AWAY';
        const receivingSide: 'HOME' | 'AWAY' = scoringSide === 'HOME' ? 'AWAY' : 'HOME';
        this.scheduleNext(() => {
          if (this.state.quarter >= 5 && this.state.overtimeState) {
            if (this.checkOvertimeGameEnd('SCORE', scoringSide)) return;
          }
          if (this.state.timeRemaining <= 0 && this.checkClockEnd()) return;
          this.startKickoff(receivingSide, 'KICKOFF RETURN!');
        }, 2100);
        return;
      }

      audio.playTouchdownFanfare();
      const isHome = this.state.possession === 'HOME';
      if (isHome) this.state.homeScore += 6;
      else this.state.awayScore += 6;

      this.state.lastPlayResultText = 'TOUCHDOWN! +6 POINTS!';

      if (userOnOffense) this.state.teamStats.userYards += tdYards;
      else this.state.teamStats.cpuYards += tdYards;
      const qb = this.entities.find(e => e.role === 'QB');
      const isPassingTd = Boolean(this.playPassReceiver && this.ball.carrier === this.playPassReceiver);

      if (isPassingTd && this.playPassReceiver?.playerRef) {
        const rec = this.playPassReceiver.playerRef;
        rec.seasonStats.recTds += 1;
        rec.careerStats.recTds += 1;
        rec.seasonStats.recYards += tdYards;
        rec.careerStats.recYards += tdYards;
        if (qb?.playerRef) {
          qb.playerRef.seasonStats.passTds += 1;
          qb.playerRef.careerStats.passTds += 1;
          qb.playerRef.seasonStats.passYards += tdYards;
          qb.playerRef.careerStats.passYards += tdYards;
        }
      } else if (this.ball.carrier?.playerRef) {
        const runner = this.ball.carrier.playerRef;
        runner.seasonStats.rushTds += 1;
        runner.careerStats.rushTds += 1;
        runner.seasonStats.rushCarries += 1;
        runner.careerStats.rushCarries += 1;
        runner.seasonStats.rushYards += tdYards;
        runner.careerStats.rushYards += tdYards;
      }

      this.replayTickCounter = 0;
      this.updateChallenges();
      this.emitState();

      const proceedAfterTd = () => {
        const scoringSide: 'HOME' | 'AWAY' = isHome ? 'HOME' : 'AWAY';
        if (this.state.quarter >= 5 && this.state.overtimeState) {
          if (this.checkOvertimeGameEnd('SCORE', scoringSide, false, true)) return;
        }
        if (this.isUserOffense()) {
          this.state.phase = 'EXTRA_POINT_CHOICE';
          this.emitState();
        } else {
          if (isHome) this.state.homeScore += 1;
          else this.state.awayScore += 1;
          audio.playFieldGoalGood();
          this.state.lastPlayResultText = 'CPU EXTRA POINT GOOD (+1)';
          this.state.extraPointMode = null;
          if (this.state.quarter >= 5 && this.state.overtimeState) {
            if (this.checkOvertimeGameEnd('SCORE', scoringSide)) return;
          }
          if (this.state.timeRemaining <= 0 && this.checkClockEnd()) return;
          const receivingSide: 'HOME' | 'AWAY' = scoringSide === 'HOME' ? 'AWAY' : 'HOME';
          this.startKickoff(receivingSide, 'KICKOFF RETURN!');
        }
      };

      this.scheduleNext(() => {
        this.finalizePlayReplayBuffer(`TOUCHDOWN · ${tdYards} YDS`);
        this.startInstantReplay(
          'INSTANT_REPLAY',
          `TOUCHDOWN REPLAY · ${tdYards} YDS`,
          0.65,
          false,
          96,
          proceedAfterTd
        );
      }, 1500);
      return;
    }

    if (isTwoPt) {
      audio.playWhistle();
      this.state.lastPlayResultText = '2-POINT CONVERSION FAILED!';
      this.state.extraPointMode = null;
      this.emitState();
      const attemptSide: 'HOME' | 'AWAY' = this.state.possession;
      const receivingSide: 'HOME' | 'AWAY' = attemptSide === 'HOME' ? 'AWAY' : 'HOME';
      this.scheduleNext(() => {
        if (this.state.quarter >= 5 && this.state.overtimeState) {
          if (this.checkOvertimeGameEnd('POSSESSION_END', attemptSide)) return;
        }
        if (this.state.timeRemaining <= 0 && this.checkClockEnd()) return;
        this.startKickoff(receivingSide, 'KICKOFF RETURN!');
      }, 1700);
      return;
    }

    if (result === 'INTERCEPTION') {
      this.setRefSignal('FIRST_DOWN');
      if (userOnOffense) {
        this.state.teamStats.userTurnovers += 1;
        this.adjustMomentum(-36, false);
      } else {
        this.state.teamStats.cpuTurnovers += 1;
        this.userStopsAndTurnovers += 1;
        this.adjustMomentum(38, true);
      }
      audio.playInterception(!userOnOffense);
      this.screenShake = 11;
      this.hitStopFrames = 3;
      this.crowdExcitement = 0.92;
      this.state.lastPlayResultText = !userOnOffense ? 'PICKED OFF BY YOUR DEFENSE!' : 'INTERCEPTED BY THE DEFENSE!';
      this.addFloatingText(this.ball.x, this.ball.y - 24, 'INTERCEPTED!', !userOnOffense ? '#4ade80' : '#f43f5e');
      const qb = this.entities.find(e => e.role === 'QB');
      if (qb?.playerRef) {
        qb.playerRef.seasonStats.interceptionsThrown += 1;
        qb.playerRef.careerStats.interceptionsThrown += 1;
      }
      if (this.interceptorRef?.playerRef) {
        this.interceptorRef.playerRef.seasonStats.interceptions += 1;
        this.interceptorRef.playerRef.careerStats.interceptions += 1;
      }
      this.updateChallenges();
      this.emitState();
      const intYard = Math.max(15, Math.min(85, 100 - Math.round(this.ball.x / this.YARD_PX - 10)));
      this.scheduleNext(() => {
        this.startInstantReplay(
          'INSTANT_REPLAY',
          'TURNOVER REPLAY · INTERCEPTION',
          0.7,
          false,
          75,
          () => this.switchPossession(intYard)
        );
      }, 950);
      return;
    }

    if (result === 'INCOMPLETE') {
      this.setRefSignal('INCOMPLETE');
      audio.playIncomplete();
      audio.playWhistle();
      this.state.lastPlayResultText = 'INCOMPLETE PASS';
      this.addFloatingText(this.ball.targetX, this.ball.targetY - 20, 'INCOMPLETE', '#cbd5e1');
      this.advanceDown(0);
      return;
    }

    audio.playWhistle();
    if (userOnOffense) this.state.teamStats.userYards += yardsGained;
    else this.state.teamStats.cpuYards += yardsGained;

    // Credit rush or pass yardage accurately
    const qb = this.entities.find(e => e.role === 'QB');
    if (this.playPassReceiver && this.ball.carrier === this.playPassReceiver && this.playPassReceiver.playerRef) {
      this.playPassReceiver.playerRef.seasonStats.recYards += yardsGained;
      this.playPassReceiver.playerRef.careerStats.recYards += yardsGained;
      if (qb?.playerRef) {
        qb.playerRef.seasonStats.passYards += yardsGained;
        qb.playerRef.careerStats.passYards += yardsGained;
      }
    } else if (this.ball.carrier?.playerRef) {
      this.ball.carrier.playerRef.seasonStats.rushCarries += 1;
      this.ball.carrier.playerRef.careerStats.rushCarries += 1;
      this.ball.carrier.playerRef.seasonStats.rushYards += yardsGained;
      this.ball.carrier.playerRef.careerStats.rushYards += yardsGained;
      if (yardsGained < 0 && this.ball.carrier.role === 'QB') {
        this.ball.carrier.playerRef.seasonStats.sacksTaken += 1;
        this.ball.carrier.playerRef.careerStats.sacksTaken += 1;
      }
    }

    const isQbSack = yardsGained < 0 && this.ball.carrier?.role === 'QB';
    if (this.tacklerRef?.playerRef) {
      this.tacklerRef.playerRef.seasonStats.tackles += 1;
      this.tacklerRef.playerRef.careerStats.tackles += 1;
      if (yardsGained < 0) {
        this.tacklerRef.playerRef.seasonStats.tacklesForLoss += 1;
        this.tacklerRef.playerRef.careerStats.tacklesForLoss += 1;
        if (isQbSack) {
          this.tacklerRef.playerRef.seasonStats.sacks += 1;
          this.tacklerRef.playerRef.careerStats.sacks += 1;
        }
      }
    }
    if (isQbSack) {
      audio.playSack(!userOnOffense);
      this.hitStopFrames = 3;
      this.addFloatingText(this.ball.carrier?.x || this.ball.x, (this.ball.carrier?.y || this.ball.y) - 34, `SACK! -${Math.abs(yardsGained)} YDS`, !userOnOffense ? '#4ade80' : '#f43f5e');
      if (!userOnOffense) {
        this.adjustMomentum(24, true);
      } else {
        this.adjustMomentum(-20, false);
      }
    } else if (yardsGained < 0) {
      this.addFloatingText(this.ball.carrier?.x || this.ball.x, (this.ball.carrier?.y || this.ball.y) - 24, `LOSS ${Math.abs(yardsGained)} YDS`, '#fb7185');
      if (!userOnOffense) this.adjustMomentum(10, true);
    } else if (yardsGained >= 15) {
      this.addFloatingText(this.ball.carrier?.x || this.ball.x, (this.ball.carrier?.y || this.ball.y) - 24, `BIG PLAY +${yardsGained} YDS!`, '#4ade80');
      this.crowdExcitement = Math.min(1, this.crowdExcitement + 0.45);
      if (userOnOffense) {
        audio.playBigPlay();
        this.adjustMomentum(18, true);
      } else {
        audio.playCrowdGroan();
        this.adjustMomentum(-14, false);
      }
    } else if (yardsGained >= 10) {
      this.addFloatingText(this.ball.carrier?.x || this.ball.x, (this.ball.carrier?.y || this.ball.y) - 24, `+${yardsGained} YDS!`, '#4ade80');
      this.crowdExcitement = Math.min(1, this.crowdExcitement + 0.35);
      if (userOnOffense) this.adjustMomentum(8, true);
    }
    this.updateChallenges();
    if (result === 'TACKLE' && !isTwoPt && !this.state.extraPointMode && this.state.lineOfScrimmage + yardsGained <= 0) {
      this.handleSafety(
        this.state.possession === 'HOME' ? 'AWAY' : 'HOME',
        isQbSack ? 'SACK IN THE ENDZONE — SAFETY!' : 'TACKLED IN THE ENDZONE — SAFETY!'
      );
      return;
    }
    this.advanceDown(yardsGained);
  }

  private advanceDown(yardsGained: number) {
    const prevLos = this.state.lineOfScrimmage;
    const prevDown = this.state.down;
    const prevDist = this.state.distance;
    const prevFdLine = this.state.firstDownLine;
    const prevPoss = this.state.possession;

    const newLine = Math.max(1, Math.min(99, prevLos + yardsGained));
    const yardsAdvanced = newLine - prevLos;
    this.state.lineOfScrimmage = newLine;

    // Detect close spots near First Down marker or Goal Line (1-yard line!)
    const exactSpotYard = this.ball.carrier ? (this.ball.carrier.x / this.YARD_PX - 10) : newLine;
    const distFromFd = Math.abs(exactSpotYard - prevFdLine);
    const isTightMeasure = prevDown >= 3 ? distFromFd <= 1.25 : distFromFd <= 0.65;
    const isShortAtGoal = newLine === 99 && yardsGained > 0 && exactSpotYard >= 98.4;

    if (isTightMeasure && prevFdLine < 100 && yardsGained > 0) {
      const gainedFd = newLine >= prevFdLine;
      this.chainMeasurement = {
        x: (10 + newLine) * this.YARD_PX,
        firstDownX: (10 + prevFdLine) * this.YARD_PX,
        active: true,
        isFirstDown: gainedFd,
        timer: 95
      };
      audio.playChainMeasure();
      this.state.activeCloseCallText = gainedFd
        ? 'CHAIN GANG MEASURE: FIRST DOWN BY INCHES!'
        : 'CHAIN GANG MEASURE: SHORT BY INCHES!';
      this.addFloatingText((10 + newLine) * this.YARD_PX, 185, gainedFd ? 'MEASUREMENT: 1ST DOWN!' : 'MEASUREMENT: SHORT!', '#f97316');

      if (!gainedFd && !this.closeCallForNextPrePlay) {
        this.closeCallForNextPrePlay = {
          id: `chal-spot-${Date.now()}`,
          title: 'Challenge Spot / First Down',
          rulingOnField: `Ruled ${this.formatYardSpot(newLine)} (just short of ${this.formatYardSpot(prevFdLine)})`,
          challengeTarget: 'SPOT_FIRST_DOWN',
          benefitedUser: !this.isUserOffense(),
          prevLos,
          prevDown,
          prevDistance: prevDist,
          prevFirstDownLine: prevFdLine,
          prevPossession: prevPoss,
          spotYard: newLine,
          overturnedYard: prevFdLine
        };
      }
    } else if (isShortAtGoal && !this.closeCallForNextPrePlay) {
      this.state.activeCloseCallText = 'CLOSE CALL: STOPPED AT THE 1-YARD LINE!';
      this.addFloatingText((10 + 99) * this.YARD_PX, 190, 'STOPPED AT THE 1!', '#facc15');
      this.closeCallForNextPrePlay = {
        id: `chal-td-${Date.now()}`,
        title: 'Challenge Goal Line TD',
        rulingOnField: 'Runner ruled down at the 1-yard line (No TD)',
        challengeTarget: 'GOAL_LINE_TD',
        benefitedUser: !this.isUserOffense(),
        prevLos,
        prevDown,
        prevDistance: prevDist,
        prevFirstDownLine: prevFdLine,
        prevPossession: prevPoss,
        spotYard: 99,
        overturnedYard: 100
      };
    }

    if (this.state.isReturnPlay) {
      const rType = this.state.returnType || 'KICKOFF';
      this.state.isReturnPlay = false;
      this.state.returnType = undefined;
      this.setRefSignal('FIRST_DOWN');
      audio.playFirstDown();
      this.state.down = 1;
      this.state.distance = Math.min(10, 100 - newLine);
      this.state.firstDownLine = Math.min(100, newLine + 10);
      this.state.lastPlayResultText = `${rType} RETURNED TO ${this.formatYardSpot(newLine)} · 1ST & 10!`;
      this.addFloatingText((10 + newLine) * this.YARD_PX, 210, '1ST & 10!', '#facc15');
    } else if (newLine >= this.state.firstDownLine) {
      if (!this.state.teamStats) {
        this.state.teamStats = { userYards: 0, cpuYards: 0, userFirstDowns: 0, cpuFirstDowns: 0, userTurnovers: 0, cpuTurnovers: 0 };
      }
      if (this.isUserOffense()) {
        this.state.teamStats.userFirstDowns += 1;
        this.adjustMomentum(8, true);
      } else {
        this.state.teamStats.cpuFirstDowns += 1;
      }
      this.setRefSignal('FIRST_DOWN');
      audio.playFirstDown();
      this.crowdExcitement = Math.min(1, this.crowdExcitement + 0.35);
      const fdCarrier = this.entities.find(e => e.hasBall);
      if (fdCarrier) {
        fdCarrier.celebrationType = 'SKY_POINT';
        fdCarrier.celebrationTimer = 0;
      }
      this.state.down = 1;
      this.state.distance = Math.min(10, 100 - newLine);
      this.state.firstDownLine = Math.min(100, newLine + 10);
      this.state.lastPlayResultText = `FIRST DOWN! (+${yardsAdvanced} YARDS)`;
      this.addFloatingText((10 + newLine) * this.YARD_PX, 210, 'FIRST DOWN!', '#facc15');
    } else {
      if (this.state.down >= 4) {
        this.state.down = 4;
        this.state.distance = Math.max(1, this.state.distance - yardsAdvanced);
        audio.playWhistle();
        if (!this.isUserOffense()) {
          this.userStopsAndTurnovers += 1;
          this.adjustMomentum(28, true);
          audio.triggerCrowdRoar(0.85);
          this.updateChallenges();
        } else {
          audio.playCrowdGroan();
          this.adjustMomentum(-24, false);
        }
        this.state.lastPlayResultText = 'TURNOVER ON DOWNS!';
        this.emitState();
        this.scheduleNext(() => {
          if (this.state.timeRemaining <= 0 && this.checkClockEnd()) return;
          this.switchPossession(Math.max(1, Math.min(99, 100 - newLine)));
        }, 1600);
        return;
      }

      this.state.down += 1;
      this.state.distance = Math.max(1, this.state.distance - yardsAdvanced);
      this.state.lastPlayResultText =
        yardsAdvanced > 0
          ? `GAIN OF ${yardsAdvanced} YARDS`
          : yardsAdvanced < 0
            ? `SACK / LOSS OF ${Math.abs(yardsAdvanced)} YARDS`
            : 'NO GAIN ON THE PLAY';
    }

    // Competitive CPU hurry-up offense when trailing late in Q4
    const cpuIsHome = this.state.possession === 'HOME';
    const cpuTrailingLate =
      !this.isUserOffense() &&
      this.state.quarter >= 4 &&
      this.state.timeRemaining < 130 &&
      (cpuIsHome ? this.state.homeScore < this.state.awayScore : this.state.awayScore < this.state.homeScore);

    const wasIncomplete = this.state.phase === 'INCOMPLETE';
    const isStoppedClock = wasIncomplete || this.wasOutOfBoundsThisPlay || Boolean(this.state.twoMinuteWarningBanner);
    this.clockStoppedForStoppage = isStoppedClock;
    this.state.isClockStopped = isStoppedClock;

    // Live clock ticks between snaps unless stopped by OOB, Incomplete, Timeout, or Two-Minute Warning!
    if (!isStoppedClock && this.state.timeRemaining > 0) {
      const minorBurn = cpuTrailingLate ? 1 : 2;
      for (let i = 0; i < minorBurn; i++) {
        this.tickGameClockSecond();
      }
    }
    if (this.checkClockEnd()) return;

    // Attach challengeable play ONLY if User can meaningfully benefit from overturning it
    const pendingChallenge =
      this.closeCallForNextPrePlay && !this.closeCallForNextPrePlay.benefitedUser
        ? this.closeCallForNextPrePlay
        : null;

    const goToPrePlay = () => {
      this.state.phase = 'PRE_PLAY';
      this.applyDefensiveScheme(this.chooseDynamicDefensiveScheme(true));
      if (this.isUserOffense() && this.state.extraPointMode !== 'TWO_PT') {
        this.state.selectedPlay = this.selectFreshOffensivePlay(this.state.selectedPlay.id);
      }
      this.setupEntities();
      this.state.challengeablePlay = pendingChallenge;
      this.closeCallForNextPrePlay = null;
      this.emitState();
    };

    this.emitState();
    if (yardsAdvanced >= 18 && !this.chainMeasurement && !cpuTrailingLate) {
      this.scheduleNext(() => {
        this.startInstantReplay(
          'INSTANT_REPLAY',
          `BIG PLAY REPLAY · +${yardsAdvanced} YDS`,
          0.72,
          false,
          78,
          goToPrePlay
        );
      }, 850);
    } else {
      this.scheduleNext(goToPrePlay, cpuTrailingLate ? 650 : this.chainMeasurement ? 1550 : 1080);
    }
  }

  private tickGameClockSecond(): boolean {
    if (this.state.extraPointMode === 'TWO_PT' || this.state.extraPointMode === 'PAT') {
      return false;
    }
    if (this.state.timeRemaining <= 0) return false;
    this.state.timeRemaining = Math.max(0, this.state.timeRemaining - 1);

    const warnAt = this.state.quarterLengthMin >= 3 ? 120 : this.state.quarterLengthMin === 2 ? 60 : 30;
    const hitQ2Warn = this.state.quarter === 2 && !this.twoMinuteWarnedQ2 && this.state.timeRemaining <= warnAt;
    const hitQ4Warn = this.state.quarter === 4 && !this.twoMinuteWarnedQ4 && this.state.timeRemaining <= warnAt;

    if (hitQ2Warn || hitQ4Warn) {
      if (hitQ2Warn) this.twoMinuteWarnedQ2 = true;
      if (hitQ4Warn) this.twoMinuteWarnedQ4 = true;
      this.state.timeRemaining = warnAt;
      this.clockStoppedForStoppage = true;
      this.state.isClockStopped = true;
      const banner = warnAt === 120 ? 'TWO-MINUTE WARNING' : `${warnAt}S WARNING`;
      this.state.twoMinuteWarningBanner = banner;
      this.state.lastPlayResultText = `${banner} — CLOCK STOPPED!`;
      audio.playWhistle();
      this.addFloatingText(this.ball.x || (10 + this.state.lineOfScrimmage) * this.YARD_PX, 190, banner, '#facc15');
      this.emitState();
      return true;
    }
    return false;
  }

  private checkClockEnd(): boolean {
    // Clock has run out — end the quarter/game only once the live play & any PAT/2PT or penalty decision have fully resolved.
    if (
      this.state.phase === 'PLAY_ACTIVE' ||
      this.state.phase === 'TOUCHDOWN' ||
      this.state.phase === 'EXTRA_POINT_CHOICE' ||
      this.state.phase === 'KICK_METER' ||
      this.state.phase === 'PENALTY_CHOICE' ||
      this.state.phase === 'CHALLENGE_REVIEW' ||
      this.state.extraPointMode === 'PAT' ||
      this.state.extraPointMode === 'TWO_PT' ||
      this.tackleResolveTimer > 0
    ) {
      return false;
    }
    if (this.state.timeRemaining > 0) return false;

    this.clockStoppedForStoppage = true;
    this.state.isClockStopped = true;
    this.state.twoMinuteWarningBanner = null;

    if (this.state.quarter === 2) {
      this.computeMatchLeaders();
      this.state.phase = 'HALFTIME';
      this.state.lastPlayResultText = 'HALFTIME!';
      this.emitState();
      return true;
    } else if (this.state.quarter >= 4) {
      if (this.state.homeScore === this.state.awayScore) {
        if (this.state.quarter === 4) {
          this.startOvertimePeriod(false);
          return true;
        }
        if (this.state.isPlayoff || this.state.overtimeState?.isPlayoff) {
          this.startOvertimePeriod(true);
          return true;
        }
      }
      this.triggerEndGameCelebration();
      return true;
    } else {
      this.state.quarter += 1;
      this.state.timeRemaining = this.state.quarterLengthMin * 60;
      this.state.homeOffPlayDesignsLeft = 2;
      this.state.awayOffPlayDesignsLeft = 2;
      this.state.homeDefPlayDesignsLeft = 2;
      this.state.awayDefPlayDesignsLeft = 2;
      this.state.homePlayTimeouts = 2;
      this.state.awayPlayTimeouts = 2;
      this.state.lastPlayResultText = `START OF QUARTER ${this.state.quarter}`;
      return false;
    }
  }

  private updateVerticalPhysics(entity: GameEntity, dtScale = 1) {
    if (entity.z > 0 || entity.vz !== 0) {
      entity.z += entity.vz * dtScale;
      entity.vz -= 0.42 * dtScale;
      if (entity.z <= 0) {
        entity.z = 0;
        entity.vz = 0;
        entity.isHurdling = false;
      }
    }
  }

  // --- GAMEPLAY UPDATE LOOP ---
  public update(dt: number) {
    if (this.isPaused) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const rawDtScale = Math.min(2.2, Math.max(0.25, safeDt * 60));
    const dtScale = rawDtScale * Math.max(0.75, Math.min(1.35, this.state.gameSpeed ?? 1.0));

    if (this.replayPlayback?.active) {
      const pb = this.replayPlayback;
      pb.cursor += pb.speed * rawDtScale;
      if (pb.cursor >= pb.frames.length - 1) {
        if (pb.loop) {
          pb.cursor = 0;
        } else {
          this.stopInstantReplay(true);
          return;
        }
      }
      const pct = Math.round((pb.cursor / Math.max(1, pb.frames.length - 1)) * 100);
      if (this.state.replayState && Math.abs(this.state.replayState.progressPct - pct) >= 4) {
        this.state.replayState = {
          ...this.state.replayState,
          progressPct: pct
        };
        this.onStateUpdate?.({ ...this.state });
      }
      return;
    }

    this.crowdPulse += safeDt * (2 + this.crowdExcitement * 7);
    this.crowdExcitement = Math.max(0.25, this.crowdExcitement - safeDt * 0.08);
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - safeDt * 28);
    if (this.pumpFakeCooldown > 0) this.pumpFakeCooldown = Math.max(0, this.pumpFakeCooldown - dtScale);

    if (this.hitStopFrames > 0) {
      this.hitStopFrames = Math.max(0, this.hitStopFrames - rawDtScale);
      return;
    }
    this.frameCount += dtScale;

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dtScale;
      pt.y += pt.vy * dtScale;
      pt.vy += 0.12 * dtScale;
      pt.life -= dtScale;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 0.7 * dtScale;
      ft.life -= dtScale;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    if (this.state.phase === 'KICK_METER') {
      this.kickMeterValue += this.kickMeterSpeed * this.kickMeterDirection * rawDtScale;
      if (this.kickMeterValue >= 1) {
        this.kickMeterValue = 1;
        this.kickMeterDirection = -1;
      } else if (this.kickMeterValue <= 0) {
        this.kickMeterValue = 0;
        this.kickMeterDirection = 1;
      }
    }

    this.updateEnvironment(safeDt);

    for (let i = this.cameraFlashes.length - 1; i >= 0; i--) {
      this.cameraFlashes[i].life -= rawDtScale;
      if (this.cameraFlashes[i].life <= 0) this.cameraFlashes.splice(i, 1);
    }

    if (this.spikedBall && this.spikedBall.active) {
      this.spikedBall.x += this.spikedBall.vx * dtScale;
      this.spikedBall.y += this.spikedBall.vy * dtScale;
      this.spikedBall.z += this.spikedBall.vz * dtScale;
      this.spikedBall.vz -= 0.46 * dtScale;
      this.spikedBall.rot += 0.34 * dtScale;
      if (this.spikedBall.z <= 0) {
        this.spikedBall.z = 0;
        if (Math.abs(this.spikedBall.vz) > 1.2) {
          this.spikedBall.vz = Math.abs(this.spikedBall.vz) * 0.56;
          this.spikedBall.vx *= Math.pow(0.85, dtScale);
          this.spikedBall.vy *= Math.pow(0.85, dtScale);
          this.spawnTurfBurst(this.spikedBall.x, this.spikedBall.y, '#facc15');
        } else {
          this.spikedBall.vz = 0;
          this.spikedBall.vx *= Math.pow(0.8, dtScale);
          this.spikedBall.vy *= Math.pow(0.8, dtScale);
        }
      }
    }

    // Advance micro-celebrations (First Down fist pump / TD choreography)
    for (const ent of this.entities) {
      if (!ent.celebrationType) continue;
      const prevT = Math.floor(ent.celebrationTimer || 0);
      ent.celebrationTimer = (ent.celebrationTimer || 0) + dtScale;
      const t = Math.floor(ent.celebrationTimer);

      if (this.state.phase === 'TOUCHDOWN' || this.state.phase === 'ENDING_CELEBRATION') {
        if (ent.celebrationType === 'BACKFLIP') {
          if (prevT < 6 && t >= 6 && ent.z === 0) {
            ent.vz = 6.4;
            ent.z = 1;
          }
          if (t >= 6 && t <= 38) {
            ent.celebrationPitch = -((ent.celebrationTimer - 6) / 32) * Math.PI * 2;
          } else {
            ent.celebrationPitch = 0;
          }
          if (prevT < 40 && t >= 40) {
            this.spawnTurfBurst(ent.x, ent.y + 8, '#facc15');
          }
        } else if (ent.celebrationType === 'SPIKE') {
          if (prevT < 16 && t >= 16) {
            ent.hasBall = false;
            this.screenShake = Math.max(this.screenShake, 7);
            this.spikedBall = {
              x: ent.x + ent.facing * 10,
              y: ent.y + 4,
              z: 16,
              vx: ent.facing * 1.4,
              vy: (Math.random() - 0.5) * 1.0,
              vz: -7.2,
              rot: 0.4,
              active: true
            };
            this.spawnTurfBurst(ent.x + ent.facing * 10, ent.y + 6, '#facc15');
            this.addFloatingText(ent.x, ent.y - 34, 'SPIKE!', '#facc15');
          } else if (t > 24 && Math.floor(t / 18) > Math.floor(prevT / 18) && ent.z === 0) {
            ent.vz = 3.2;
            ent.z = 1;
          }
        } else if (ent.celebrationType === 'GRIDDY') {
          ent.x = Math.min(118.5 * this.YARD_PX, Math.max(10.5 * this.YARD_PX, ent.x + Math.cos(ent.celebrationTimer * 0.24) * 1.05 * dtScale));
          ent.y = Math.max(this.FIELD_TOP + 16, Math.min(this.FIELD_BOTTOM - 16, ent.y + Math.sin(ent.celebrationTimer * 0.34) * 0.75 * dtScale));
          ent.animFrame += 0.34 * dtScale;
        } else if (ent.celebrationType === 'FLEX' || ent.celebrationType === 'SKY_POINT' || ent.celebrationType === 'CROWN' || ent.celebrationType === 'PEACE_SIGN' || ent.celebrationType === 'BOW_ARROW') {
          if (Math.floor((t - 8) / 24) > Math.floor((prevT - 8) / 24) && t >= 8 && ent.z === 0) {
            ent.vz = 2.6;
            ent.z = 1;
          }
          if (Math.floor(t / 18) > Math.floor(prevT / 18)) {
            this.spawnTurfBurst(ent.x, ent.y - 12, '#facc15');
          }
        } else if (ent.celebrationType === 'TEAMMATE_CHEER') {
          const tx = ent.celebrationTargetX ?? ent.x;
          const ty = ent.celebrationTargetY ?? ent.y;
          const dx = tx - ent.x;
          const dy = ty - ent.y;
          const d = Math.hypot(dx, dy);
          if (d > 8) {
            ent.x += (dx / d) * 3.1 * dtScale;
            ent.y += (dy / d) * 3.1 * dtScale;
            ent.facing = dx >= 0 ? 1 : -1;
            ent.animFrame += 0.24 * dtScale;
          } else if (ent.z === 0 && Math.floor(t / 16) > Math.floor(prevT / 16)) {
            ent.vz = 3.6;
            ent.z = 1;
          }
        }
      }
    }

    if (this.state.phase === 'TOUCHDOWN' || this.state.phase === 'ENDING_CELEBRATION') {
      if (Math.random() < 0.28 * dtScale) {
        this.cameraFlashes.push({
          x: this.cameraX + 30 + Math.random() * Math.max(200, this.canvas.width - 60),
          y: 12 + Math.random() * 20,
          life: 10 + Math.random() * 10,
          maxLife: 20
        });
      }
      for (const ent of this.entities) {
        this.updateVerticalPhysics(ent, dtScale);
      }
      this.centerCamera();
      if (this.state.phase === 'TOUCHDOWN') {
        if (this.replayTickCounter < 48 && this.replayTickCounter % 2 === 0 && this.playReplayFrames.length < 280) {
          this.playReplayFrames.push(this.captureReplayFrame());
        }
        this.replayTickCounter++;
      } else {
        this.endCelebrationTimer -= safeDt;
        this.endCelebrationConfettiTick += safeDt;
        if (this.endCelebrationConfettiTick >= 0.42) {
          this.endCelebrationConfettiTick = 0;
          this.spawnCelebrationBurst(
            this.cameraX + 60 + Math.random() * Math.max(180, this.canvas.width - 120),
            this.FIELD_TOP + 35 + Math.random() * 180
          );
        }
        if (this.endCelebrationTimer <= 0) {
          this.finishEndGameCelebration();
          return;
        }
      }
    }

    this.updateRefereesAndFlags(safeDt, dtScale);

    // Live Game Clock during Pre-Play (clock runs unless stopped by out of bounds, incomplete, timeout, 2-min warning, score, or penalty)
    if (
      this.state.phase === 'PRE_PLAY' &&
      !this.clockStoppedForStoppage &&
      !this.isDrawingCustomRoutes &&
      !this.isDesigningDefense &&
      this.state.extraPointMode !== 'PAT' &&
      this.state.extraPointMode !== 'TWO_PT' &&
      !this.state.pendingPenalty &&
      !this.state.activeChallengeReview
    ) {
      this.clockAccumulator += safeDt;
      if (this.clockAccumulator >= 1) {
        this.clockAccumulator -= 1;
        this.tickGameClockSecond();
        if (!this.checkClockEnd()) {
          this.onStateUpdate?.({ ...this.state });
        } else {
          return;
        }
      }
    }

    // Pre-play Play Clock countdown when user is on offense (Delay of Game at 0!)
    if (
      this.state.phase === 'PRE_PLAY' &&
      this.isUserOffense() &&
      !this.isDrawingCustomRoutes &&
      !this.isDesigningDefense &&
      this.state.extraPointMode !== 'PAT' &&
      !this.state.pendingPenalty
    ) {
      this.prePlayClockAcc += safeDt;
      if (this.prePlayClockAcc >= 1) {
        this.prePlayClockAcc -= 1;
        this.state.playClock = Math.max(0, (this.state.playClock ?? 25) - 1);
        if (this.state.playClock <= 0) {
          const offAbbr = this.getOffenseTeam().abbreviation;
          this.triggerPreSnapDeadBallPenalty({
            id: `pen-dog-${Date.now()}`,
            name: 'Delay of Game',
            offendingSide: 'OFFENSE',
            offendingTeamAbbr: offAbbr,
            yards: 5,
            isDeadBall: true,
            description: `${offAbbr} let the 25-second play clock expire before snapping the ball.`
          });
          return;
        }
        this.onStateUpdate?.({ ...this.state });
      }
    }

    if (this.state.phase !== 'PLAY_ACTIVE') return;

    if (this.replayTickCounter % 2 === 0 && this.playReplayFrames.length < 260) {
      this.playReplayFrames.push(this.captureReplayFrame());
    }
    this.replayTickCounter++;

    if (this.qbReleaseTimer > 0 && this.qbReleaseTimer < 60) {
      this.qbReleaseTimer += dtScale;
    }

    // Live tackle tumble resolution (~0.32s kinetic tackle slide before whistle)
    if (this.tackleResolveTimer > 0) {
      this.tackleResolveTimer = Math.max(0, this.tackleResolveTimer - dtScale);
      const damp = Math.pow(0.85, dtScale);
      const carrier = this.entities.find(e => e.hasBall);
      if (carrier) {
        carrier.x += carrier.vx * dtScale;
        carrier.y += carrier.vy * dtScale;
        carrier.vx *= damp;
        carrier.vy *= damp;
        this.updateVerticalPhysics(carrier, dtScale);
      }
      if (this.tacklerRef) {
        this.tacklerRef.x += this.tacklerRef.vx * dtScale;
        this.tacklerRef.y += this.tacklerRef.vy * dtScale;
        this.tacklerRef.vx *= damp;
        this.tacklerRef.vy *= damp;
        this.updateVerticalPhysics(this.tacklerRef, dtScale);
      }
      if (this.tackleResolveTimer <= 0) {
        this.tackleResolveTimer = 0;
        this.endPlay('TACKLE', this.pendingTackleYards);
      }
      return;
    }

    // Live Clock (never ends the quarter while ball is in flight, loose fumble, or conversion attempt)
    this.clockAccumulator += safeDt;
    if (this.clockAccumulator >= 1) {
      this.clockAccumulator -= 1;
      this.tickGameClockSecond();
    }

    if (this.ball.isLooseFumble) {
      this.updateLooseFumbleBall(dtScale);
      this.centerCamera();
      return;
    }

    if (this.isAiming) {
      this.aimHoldTime += safeDt;
      this.recomputePullBackTarget();
    }

    if (this.playActionFreezeTimer > 0) {
      this.playActionFreezeTimer = Math.max(0, this.playActionFreezeTimer - dtScale);
    }

    // Realistic QB-to-RB handoff mesh animation before RB bursts into the run lane
    if (this.handoffTimer > 0) {
      this.handoffTimer = Math.max(0, this.handoffTimer - dtScale);
      const qbEnt = this.entities.find(e => e.role === 'QB');
      const rbEnt = this.handoffTargetRb;
      if (qbEnt && rbEnt) {
        const laneY = this.state.selectedPlay.isRunLeft ? -1.4 : this.state.selectedPlay.isRunInside ? 0 : 1.4;
        qbEnt.vx = -0.55;
        qbEnt.vy = laneY * 0.35;
        rbEnt.vx = 1.65;
        rbEnt.vy = laneY * 0.65;
        rbEnt.animFrame += 0.16 * dtScale;
        if (this.handoffTimer <= 0) {
          this.handoffTimer = 0;
          qbEnt.hasBall = false;
          rbEnt.hasBall = true;
          this.ball.carrier = rbEnt;
          this.handoffTargetRb = null;
        }
      } else {
        this.handoffTimer = 0;
        this.handoffTargetRb = null;
      }
    }

    // Special Teams Punt / Kickoff Run-up & Launch Phase
    if (this.kickPhaseState && this.kickPhaseState.active) {
      const kp = this.kickPhaseState;
      const kicker = kp.kicker;
      if (kicker && (kicker.kickAnimTimer || 0) > 0) {
        kicker.kickAnimTimer = Math.max(0, (kicker.kickAnimTimer || 0) - dtScale);
      }
      if (kp.prepTimer > 0) {
        kp.prepTimer = Math.max(0, kp.prepTimer - dtScale);
        if (kicker) {
          if (kp.kind === 'KICKOFF') {
            kicker.x += 2.2 * dtScale;
            kicker.animFrame += 0.24 * dtScale;
          } else {
            kicker.x += 1.1 * dtScale;
            kicker.animFrame += 0.16 * dtScale;
          }
        }
        if (kp.prepTimer <= 0 && kicker) {
          audio.playFieldGoalKick();
          kicker.hasBall = false;
          kicker.kickAnimTimer = 22;
          this.ball.carrier = null;
          this.ball.startX = kicker.x + 8;
          this.ball.startY = kicker.y;
          this.ball.x = this.ball.startX;
          this.ball.y = this.ball.startY;
          this.ball.z = 8;
          this.ball.isAirborne = true;
          this.ball.isKick = true;
          this.ball.isFieldGoal = false;
          this.ball.isPunt = kp.kind === 'PUNT';
          this.ball.isKickoff = kp.kind === 'KICKOFF';
          this.ball.passType = 'LOB';
          this.ball.targetX = kp.landTargetX;
          this.ball.targetY = kp.landTargetY;
          this.ball.flightProgress = 0;
          this.ball.flightDuration = kp.kind === 'PUNT' ? 76 : 82;
          this.ball.rotAngle = 0;
          this.ball.spiralPhase = 0;
          this.ball.wobbleAmp = 0.08;
          this.ball.deflected = false;
          this.ball.trailHistory = [];
          this.state.lastPlayResultText =
            kp.kind === 'PUNT' ? `BOOMING ${kp.kickYards}-YARD PUNT!` : `DEEP KICKOFF (${kp.kickYards} YDS)!`;
          this.addFloatingText(kicker.x, kicker.y - 28, kp.kind === 'PUNT' ? `${kp.kickYards} YD PUNT!` : 'KICKOFF!', '#38bdf8');
          this.emitState();
        } else {
          this.centerCamera();
          return;
        }
      }
      // During punt/kickoff flight, gunners sprint downfield toward target
      for (const ent of this.entities) {
        if (ent.team === 'OFFENSE' && ent !== kicker && !['LT', 'LG', 'C', 'RG', 'RT'].includes(ent.role)) {
          ent.x += 2.3 * dtScale;
          ent.animFrame += 0.22 * dtScale;
        }
      }
    }

    // 1. Update Ball Flight (True Parabolic Spiral + Mid-Flight Line/Coverage Interception & Deflection Physics)
    if (this.ball.isAirborne) {
      this.ball.flightProgress += dtScale;
      const t = Math.min(1, this.ball.flightProgress / Math.max(1, this.ball.flightDuration));

      const peakZ = this.ball.isPunt || this.ball.isKickoff
        ? 136
        : this.ball.isFieldGoal
          ? 100
          : this.ball.passType === 'LOB'
            ? 88
            : this.ball.passType === 'BULLET'
              ? 26
              : 54;
      this.ball.z = Math.sin(t * Math.PI) * peakZ;

      // Continuous aerodynamic wind drift in flight proportional to ball height & hangtime
      const env = this.getEnv();
      if (env.windSpeedMph >= 7 && t > 0.1 && t < 0.96) {
        const loftFactor = Math.min(1.3, this.ball.z / 58);
        const crossDrift = env.windDirection * (env.windSpeedMph / 25) * 0.34 * loftFactor * dtScale;
        const axialDrift = env.windAlongX * (env.windSpeedMph / 25) * 0.22 * loftFactor * dtScale;
        this.ball.targetY = Math.max(this.FIELD_TOP + 6, Math.min(this.FIELD_BOTTOM - 6, this.ball.targetY + crossDrift));
        if (!this.ball.isFieldGoal && !this.ball.isPunt && !this.ball.isKickoff) {
          this.ball.targetX = Math.max(this.ball.startX + 12, Math.min(this.FIELD_WIDTH_YARDS * this.YARD_PX - 10, this.ball.targetX + axialDrift));
        }
      }

      const fgCurveOffsetY =
        this.ball.isFieldGoal && this.ball.windCurveY
          ? Math.sin(t * Math.PI) * this.ball.windCurveY
          : 0;
      this.ball.x = this.ball.startX + (this.ball.targetX - this.ball.startX) * t;
      this.ball.y = this.ball.startY + (this.ball.targetY - this.ball.startY) * t + fgCurveOffsetY;

      this.ball.trailHistory.push({ x: this.ball.x, y: this.ball.y, z: this.ball.z });
      if (this.ball.trailHistory.length > 9) {
        this.ball.trailHistory.shift();
      }

      if (this.ball.isFieldGoal || this.ball.isKickoff) {
        // Kicked footballs tumble end-over-end
        this.ball.rotAngle += 0.28 * dtScale;
      } else {
        // Thrown footballs / punts spiral along parabolic tangent
        const dX = this.ball.targetX - this.ball.startX;
        const dY = this.ball.targetY - this.ball.startY;
        const dZdt = Math.PI * peakZ * Math.cos(t * Math.PI);
        const tangentAngle = Math.atan2(dY - dZdt, Math.max(10, dX));
        this.ball.spiralPhase = (this.ball.spiralPhase + this.ball.spiralRate * dtScale) % (Math.PI * 2);
        const wobble = this.ball.wobbleAmp > 0.01 ? Math.sin(this.ball.spiralPhase * 0.45) * this.ball.wobbleAmp : 0;
        this.ball.rotAngle = tangentAngle + wobble;
      }

      // Resolve Punt or Kickoff landing -> Touchback or Live Return!
      if ((this.ball.isPunt || this.ball.isKickoff) && t >= 1) {
        const wasPunt = Boolean(this.ball.isPunt);
        const landYard = Math.round(this.ball.targetX / this.YARD_PX - 10);
        this.ball.isAirborne = false;
        this.ball.z = 0;
        this.kickPhaseState = null;
        if (landYard >= 100) {
          audio.playWhistle();
          const tbSpot = wasPunt ? 20 : 25;
          this.state.lastPlayResultText = `TOUCHBACK — BALL PLACED AT ${tbSpot}-YD LINE`;
          this.addFloatingText(110 * this.YARD_PX, 210, 'TOUCHBACK!', '#38bdf8');
          this.emitState();
          this.scheduleNext(() => this.switchPossession(tbSpot), 900);
        } else {
          const retYard = Math.max(2, Math.min(82, 100 - landYard));
          this.setupLiveReturn(wasPunt ? 'PUNT' : 'KICKOFF', retYard);
        }
        return;
      }

      // Mid-flight defensive bat-down at line or undercut pick in throwing lane
      if (!this.ball.isFieldGoal && !this.ball.isPunt && !this.ball.isKickoff && !this.ball.deflected && t >= 0.14 && t <= 0.84) {
        if (t <= 0.34 && this.ball.z <= 17) {
          for (const dl of this.entities) {
            if (dl.team === 'DEFENSE' && ['LE', 'DT1', 'DT2', 'RE'].includes(dl.role) && dl.knockdownTimer === 0) {
              if (Math.hypot(dl.x - this.ball.x, dl.y - this.ball.y) < 13) {
                this.ball.deflected = true;
                const jumpStat = dl.playerRef?.attributes.jumping ?? 74;
                const batChance = Math.max(0.18, Math.min(0.45, 0.24 + (jumpStat - 74) * 0.006));
                if (Math.random() < batChance) {
                  dl.vz = 4.2;
                  dl.z = 1;
                  audio.playIncomplete();
                  this.spawnTurfBurst(this.ball.x, this.ball.y, '#38bdf8');
                  this.addFloatingText(this.ball.x, this.ball.y - 26, 'BATTED AT LINE!', '#38bdf8');
                  this.endPlay('INCOMPLETE');
                  return;
                }
              }
            }
          }
        } else if (t > 0.34 && t <= 0.84 && this.ball.z <= 28) {
          for (const def of this.entities) {
            if (def.team === 'DEFENSE' && !['LE', 'DT1', 'DT2', 'RE'].includes(def.role) && def.knockdownTimer === 0) {
              const isUserTimingJump = def === this.activeDefender && (def.z > 0 || def.isDiving);
              const reachZ = 21 + (def.z > 0 ? 13 : 0);
              const laneRadius = isUserTimingJump ? 19.5 : 13.5;
              if (this.ball.z <= reachZ && Math.hypot(def.x - this.ball.x, def.y - this.ball.y) < laneRadius) {
                this.ball.deflected = true;
                const cov = def.playerRef?.attributes.coverage ?? 78;
                const awr = def.playerRef?.attributes.awareness ?? 78;
                const cth = def.playerRef?.attributes.catching ?? 70;
                const playChance = Math.max(
                  0.30,
                  Math.min(0.86, 0.42 + ((cov + awr) / 2 - 78) * 0.01 + (isUserTimingJump ? 0.20 : 0))
                );
                if (Math.random() < playChance) {
                  def.vz = Math.max(def.vz, 4.4);
                  def.z = Math.max(def.z, 1);
                  const pickChance = Math.min(0.75, 0.32 + Math.max(0, (cov - 78) * 0.008) + Math.max(0, (cth - 65) * 0.004) + (isUserTimingJump ? 0.18 : 0));
                  if (Math.random() < pickChance) {
                    this.interceptorRef = def;
                    this.endPlay('INTERCEPTION');
                    return;
                  }
                  audio.playIncomplete();
                  this.spawnTurfBurst(this.ball.x, this.ball.y, '#38bdf8');
                  this.addFloatingText(this.ball.x, this.ball.y - 26, 'TIPPED IN LANE!', '#38bdf8');
                  this.endPlay('INCOMPLETE');
                  return;
                }
              }
            }
          }
        }
      }

      if (t > 0.72 && !this.ball.isFieldGoal) {
        for (const ent of this.entities) {
          if (this.isEligiblePassCatcher(ent) || ent.role === 'CB' || ent.role === 'S') {
            const distToSpot = Math.hypot(ent.x - this.ball.targetX, ent.y - this.ball.targetY);
            if (ent.z === 0 && distToSpot < 46) {
              ent.vz = 5.0;
              ent.z = 1;
            } else if (
              t >= 0.84 &&
              this.isEligiblePassCatcher(ent) &&
              ent === this.ball.intendedReceiver &&
              distToSpot >= 26 &&
              distToSpot <= 74 &&
              !ent.isDiving &&
              ent.z === 0
            ) {
              const dx = this.ball.targetX - ent.x;
              const dy = this.ball.targetY - ent.y;
              const d = Math.max(1, Math.hypot(dx, dy));
              ent.isDiving = true;
              ent.diveTimer = 14;
              ent.vx = (dx / d) * (ent.speed * 1.65);
              ent.vy = (dy / d) * (ent.speed * 1.65);
              ent.vz = 2.4;
              ent.z = 1;
              ent.facing = dx >= 0 ? 1 : -1;
            }
          }
        }
      }

      // Tight catch-in-stride ONLY at very late flight (t >= 0.86) when receiver is cleanly open
      if (t >= 0.86 && t < 1 && !this.ball.isFieldGoal && !this.ball.isPunt && !this.ball.isKickoff) {
        const fogEnv = this.getEnv();
        const neonBonus = this.state.ballStyle === 'NEON_NIGHT' ? 4 : 0;
        let catchCandidate: GameEntity | null = null;
        let bestDist = fogEnv.fogDensity >= 0.45 ? 23 + neonBonus : 28;
        for (const off of this.entities) {
          if (this.isEligiblePassCatcher(off) && this.ball.z <= off.z + 18) {
            const d = Math.hypot(off.x - this.ball.x, off.y - this.ball.y);
            if (d < bestDist) {
              bestDist = d;
              catchCandidate = off;
            }
          }
        }
        if (catchCandidate) {
          const nearDef = this.entities.find(
            d => d.team === 'DEFENSE' && Math.hypot(d.x - this.ball.x, d.y - this.ball.y) < 28
          );
          if (!nearDef) {
            this.ball.z = 0;
            this.resolvePassLanding();
            return;
          }
        }
      }

      if (t >= 1 && !this.ball.isFieldGoal && !this.ball.isPunt && !this.ball.isKickoff) {
        this.ball.z = 0;
        this.resolvePassLanding();
        return;
      }
    }

    // 2. Smart CPU Offense Quarterback AI (Reads coverage, dumps to RB, or scrambles when lanes open)
    if (!this.isUserOffense() && !this.cpuRunPlay && !this.ball.isAirborne) {
      const cpuQb = this.entities.find(e => e.role === 'QB' && e.hasBall);
      if (cpuQb) {
        this.cpuThrowTimer -= dtScale;
        const defenders = this.entities.filter(d => d.team === 'DEFENSE' && d.knockdownTimer === 0);
        const nearestRusherDist = Math.min(
          999,
          ...defenders.map(d => Math.hypot(d.x - cpuQb.x, d.y - cpuQb.y))
        );

        if (this.cpuThrowTimer > 42 && nearestRusherDist > 58) {
          cpuQb.vx += (-0.55 - cpuQb.vx) * Math.min(1, 0.25 * dtScale);
          cpuQb.animFrame += 0.1 * dtScale;
        }

        if (this.cpuThrowTimer <= 0 || (nearestRusherDist < 48 && this.cpuThrowTimer < 72)) {
          const targets = this.entities.filter(e => this.isEligiblePassCatcher(e));
          let bestPick: GameEntity | null = null;
          let bestScore = -999;

          for (const wr of targets) {
            const closestDef = Math.min(999, ...defenders.map(d => Math.hypot(d.x - wr.x, d.y - wr.y)));
            const distFromQb = Math.hypot(wr.x - cpuQb.x, wr.y - cpuQb.y);
            const inRangeBonus = distFromQb <= this.getMaxThrowRangePx(cpuQb) ? 42 : -130;
            const score = closestDef + (wr.x - cpuQb.x) * 0.12 + inRangeBonus + (Math.random() * 14 - 7);
            if (score > bestScore) {
              bestScore = score;
              bestPick = wr;
            }
          }

          // Smart QB scramble check if everyone is blanketed and middle rushing lane is open!
          const mobStat = cpuQb.playerRef?.attributes.mobility ?? 72;
          const frontLaneBlocked = defenders.some(d => d.x > cpuQb.x - 4 && d.x < cpuQb.x + 85 && Math.abs(d.y - cpuQb.y) < 34);
          if ((!bestPick || bestScore < 48) && mobStat >= 74 && !frontLaneBlocked && nearestRusherDist > 34) {
            this.cpuRunPlay = true;
            this.addFloatingText(cpuQb.x, cpuQb.y - 26, 'QB SCRAMBLE!', '#f97316');
          } else if (bestPick) {
            const leadX = Math.min(115 * this.YARD_PX, bestPick.x + bestPick.vx * 13);
            const leadY = Math.max(this.FIELD_TOP + 16, Math.min(this.FIELD_BOTTOM - 16, bestPick.y + bestPick.vy * 13));
            this.throwBall(leadX, leadY, undefined, bestPick);
          }
        }
      }
    }

    // 3. Offensive Line & TE Blocking (Protects against BOTH AI rushers AND User Defender!)
    const profile = this.getDifficultyProfile();
    const qb = this.entities.find(e => e.role === 'QB');
    const carrier = this.entities.find(e => e.hasBall);
    const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    const centerY = (this.FIELD_TOP + this.FIELD_BOTTOM) / 2;
    const isRunPlay = this.state.selectedPlay.type === 'RUN';

    const activeBlockers = this.entities.filter(
      e =>
        ['LT', 'LG', 'C', 'RG', 'RT'].includes(e.role) ||
        ((e.role === 'TE' || e.role === 'WR') && isRunPlay && (e.blockTimer || 0) > 0)
    );
    const allDefenders = this.entities.filter(e => e.team === 'DEFENSE');

    for (const blk of activeBlockers) {
      if (blk.knockdownTimer > 0) {
        blk.knockdownTimer = Math.max(0, blk.knockdownTimer - dtScale);
        blk.vx *= Math.pow(0.8, dtScale);
        blk.vy *= Math.pow(0.8, dtScale);
        blk.x += blk.vx * dtScale;
        blk.y += blk.vy * dtScale;
        continue;
      }

      blk.isBlocked = false;
      if ((blk.blockTimer || 0) > 0) {
        let threat: GameEntity | null = null;
        let bestScore = blk.role === 'WR' ? 88 : 58;
        for (const def of allDefenders) {
          if (def.knockdownTimer > 0 || (def.shedBurstTimer || 0) > 0) continue;
          const d = Math.hypot(def.x - blk.x, def.y - blk.y);
          const alreadyBlockedBias = def.isBlocked && def.blockTarget !== blk ? 18 : 0;
          const assignedBonus = def.blockTarget === blk ? -10 : 0;
          const score = d + alreadyBlockedBias + assignedBonus;
          if (d < bestScore && score < bestScore + 12) {
            bestScore = score;
            threat = def;
          }
        }

        if (threat && (!this.ball.isAirborne || isRunPlay)) {
          const desiredX = threat.x - 15.5;
          const desiredY = threat.y;
          blk.vx += ((desiredX - blk.x) * 0.25 - blk.vx) * Math.min(1, 0.42 * dtScale);
          blk.vy += ((desiredY - blk.y) * 0.25 - blk.vy) * Math.min(1, 0.42 * dtScale);
          const maxBlkSpd = blk.role === 'WR' || blk.role === 'TE' ? 1.85 : 1.48;
          blk.vx = Math.max(-maxBlkSpd, Math.min(maxBlkSpd, blk.vx));
          blk.vy = Math.max(-maxBlkSpd, Math.min(maxBlkSpd, blk.vy));
          blk.x += blk.vx * dtScale;
          blk.y += blk.vy * dtScale;
          blk.facing = 1;
          blk.animFrame += 0.14 * dtScale;

          const threatDistNow = Math.hypot(threat.x - blk.x, threat.y - blk.y);
          if (threatDistNow < 23) {
            const wasBlocked = threat.isBlocked;
            threat.isBlocked = true;
            if (!wasBlocked && threat === this.activeDefender) {
              if (!this.holdingCheckedThisPlay && !this.livePlayPenalty && !this.state.extraPointMode) {
                this.holdingCheckedThisPlay = true;
                const rushAttr = isRunPlay
                  ? (threat.playerRef?.attributes.runDefense || 78)
                  : (threat.playerRef?.attributes.passRush || 78);
                const blkAttrCheck = isRunPlay
                  ? (blk.playerRef?.attributes.runBlock || 76)
                  : (blk.playerRef?.attributes.passBlock || 76);
                const holdOdds = Math.max(0.005, 0.009 + Math.max(0, (rushAttr - blkAttrCheck) * 0.0012));
                if (Math.random() < holdOdds) {
                  threat.heldSlowTimer = 28;
                  threat.vx *= 0.2;
                  threat.vy *= 0.2;
                  blk.blockTimer = Math.max(blk.blockTimer || 0, 24);
                  const offAbbr = this.getOffenseTeam().abbreviation;
                  const ump = this.referees.find(r => r.role === 'UMPIRE') || this.referees[0];
                  this.throwPenaltyFlag(ump?.x ?? blk.x, ump?.y ?? blk.y - 25, blk.x, blk.y, {
                    id: `pen-hold-${Date.now()}`,
                    name: 'Offensive Holding',
                    offendingSide: 'OFFENSE',
                    offendingTeamAbbr: offAbbr,
                    yards: 10,
                    description: `${offAbbr} #${blk.jerseyNumber} grabbed #${threat.jerseyNumber} in the trench.`
                  });
                }
              }
              if (Math.random() < 0.45) {
                this.addFloatingText(blk.x, blk.y - 22, 'BLOCKED!', '#f59e0b');
              }
            }
            const pushAngleY = threat.y - blk.y;
            const sep = Math.max(1, Math.hypot(threat.x - blk.x, pushAngleY));
            const minPadDist = 15.8;
            if (sep < minPadDist) {
              const targetPushX = blk.x + ((threat.x - blk.x) / sep) * minPadDist;
              const targetPushY = blk.y + (pushAngleY / sep) * minPadDist;
              threat.x += (targetPushX - threat.x) * 0.46;
              threat.y += (targetPushY - threat.y) * 0.46;
            }
            const blkAttr = isRunPlay
              ? (blk.playerRef?.attributes.runBlock || 76)
              : (blk.playerRef?.attributes.passBlock || 76);
            const holdStrength = 0.28 + (blkAttr / 100) * 0.32;
            threat.vx *= Math.pow(1 - holdStrength, dtScale);
            threat.vy *= Math.pow(0.68, dtScale);
            threat.x += 0.30 * dtScale * (isRunPlay ? 1 : profile.olBlockBonusSec >= 0 ? 1 : 0.6);
          }
        } else if (isRunPlay) {
          const laneShift = this.state.selectedPlay.isRunLeft ? -0.45 : this.state.selectedPlay.isRunInside ? 0 : 0.45;
          blk.vx = blk.role === 'WR' ? 0.95 : 0.56;
          blk.vy = laneShift;
          blk.x += blk.vx * dtScale;
          blk.y += blk.vy * dtScale;
          blk.animFrame += 0.14 * dtScale;
        } else if (qb && !this.ball.isAirborne && qb.hasBall) {
          blk.vx = -0.12 * profile.passRushFactor;
          blk.x += blk.vx * dtScale;
        }

        blk.blockTimer = Math.max(0, (blk.blockTimer || 0) - dtScale);
        blk.animFrame += 0.1 * dtScale;
      }
    }

    // 4. Defensive AI (Scheme-Aware Zones, Natural Pursuit, Realistic Airborne Reaction & User Control)
    const flightRatio = this.ball.isAirborne
      ? this.ball.flightProgress / Math.max(1, this.ball.flightDuration)
      : 0;
    const intendedWrIdx = this.ball.intendedReceiver?.receiverIdx;
    const activeScheme = this.state.defensiveScheme || 'COVER_2_ZONE';

    for (const def of allDefenders) {
      if (def.jukeCooldown > 0) def.jukeCooldown = Math.max(0, def.jukeCooldown - dtScale);
      if (def.hurdleCooldown > 0) def.hurdleCooldown = Math.max(0, def.hurdleCooldown - dtScale);
      if ((def.shedBurstTimer || 0) > 0) def.shedBurstTimer = Math.max(0, (def.shedBurstTimer || 0) - dtScale);
      if ((def.shedCooldown || 0) > 0) def.shedCooldown = Math.max(0, (def.shedCooldown || 0) - dtScale);
      if ((def.heldSlowTimer || 0) > 0) def.heldSlowTimer = Math.max(0, (def.heldSlowTimer || 0) - dtScale);
      if ((def.downfieldBlockCd || 0) > 0) def.downfieldBlockCd = Math.max(0, (def.downfieldBlockCd || 0) - dtScale);

      if (def.knockdownTimer > 0) {
        def.knockdownTimer = Math.max(0, def.knockdownTimer - dtScale);
        def.vx *= Math.pow(0.82, dtScale);
        def.vy *= Math.pow(0.82, dtScale);
        def.x += def.vx * dtScale;
        def.y += def.vy * dtScale;
        this.updateVerticalPhysics(def, dtScale);
        continue;
      }
      if (def.diveTimer > 0) {
        def.diveTimer = Math.max(0, def.diveTimer - dtScale);
        if (def.isHitSticking) {
          const liveTarget = this.ball.carrier || this.entities.find(e => e.hasBall) || this.handoffTargetRb;
          if (liveTarget) {
            const dx = liveTarget.x - def.x;
            const dy = liveTarget.y - def.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 4 && dist < 140) {
              const spd = Math.max(3.8, Math.hypot(def.vx, def.vy));
              const steer = Math.min(1, 0.22 * dtScale);
              def.vx += ((dx / dist) * spd - def.vx) * steer;
              def.vy += ((dy / dist) * spd - def.vy) * steer;
              def.facing = dx >= 0 ? 1 : -1;
            }
          }
        }
        if (def.diveTimer <= 0) {
          def.diveTimer = 0;
          def.isDiving = false;
          def.isHitSticking = false;
          def.knockdownTimer = 14;
        }
        def.x += def.vx * dtScale;
        def.y += def.vy * dtScale;
        def.vx *= Math.pow(0.94, dtScale);
        def.vy *= Math.pow(0.94, dtScale);
        this.updateVerticalPhysics(def, dtScale);
        continue;
      }

      if (def.pumpFakeBiteTimer && def.pumpFakeBiteTimer > 0) {
        def.pumpFakeBiteTimer = Math.max(0, def.pumpFakeBiteTimer - dtScale);
        def.vx *= Math.pow(0.62, dtScale);
        def.vy *= Math.pow(0.62, dtScale);
        def.x += def.vx * dtScale;
        def.y += def.vy * dtScale;
        def.animFrame += 0.08 * dtScale;
        this.updateVerticalPhysics(def, dtScale);
        continue;
      }

      this.updateVerticalPhysics(def, dtScale);

      // User controls active defender when on defense (plus real two-way penalty checks!)
      if (!this.isUserOffense() && def === this.activeDefender) {
        const activelySteering = this.handleUserDefenderMovement(def, dtScale);
        if ((def.heldSlowTimer || 0) > 0) {
          def.vx *= 0.45;
          def.vy *= 0.45;
        }
        def.x += def.vx * dtScale;
        def.y += def.vy * dtScale;
        def.y = Math.max(this.FIELD_TOP + 8, Math.min(this.FIELD_BOTTOM - 8, def.y));
        if (!activelySteering) {
          def.vx *= Math.pow(0.84, dtScale);
          def.vy *= Math.pow(0.84, dtScale);
        }
        def.isBlocked = false;

        // Only auto-engage QB if the user hasn't taken manual drag/stick control on this play
        if (!activelySteering && !this.hasUserSteeredDefense && this.activePointerId === null && !this.livePlayPenalty && !this.state.extraPointMode && this.state.phase === 'PLAY_ACTIVE') {
          const qbNow = this.entities.find(e => e.role === 'QB');
          const carrierNow = this.entities.find(e => e.hasBall);
          const qbHasBallNow = Boolean(qbNow && qbNow.hasBall);
          const engageX = this.ball.isAirborne ? this.ball.targetX : qbHasBallNow ? qbNow!.x : carrierNow?.x ?? def.x;
          const engageY = this.ball.isAirborne ? this.ball.targetY : qbHasBallNow ? qbNow!.y : carrierNow?.y ?? def.y;
          const engageDist = Math.hypot(engageX - def.x, engageY - def.y);
          const isAttackerRole = ['LB', 'LE', 'DT1', 'DT2', 'RE'].includes(def.role);
          const isBlitzRole = Boolean(def.isBlitzing);
          const shouldEngage = (isAttackerRole || isBlitzRole || this.ball.isAirborne) && engageDist > 5;
          if (shouldEngage && !def.isDiving && def.knockdownTimer === 0) {
            const engageSpeed = Math.max(def.speed * 0.95, 2.1) * (engageDist < 14 ? engageDist / 14 : 1);
            const steer = Math.min(1, 0.45 * dtScale);
            def.vx += (((engageX - def.x) / engageDist) * engageSpeed - def.vx) * steer;
            def.vy += (((engageY - def.y) / engageDist) * engageSpeed - def.vy) * steer;
            if (Math.abs(engageX - def.x) > 4) {
              def.facing = engageX >= def.x ? 1 : -1;
            }
            def.animFrame += 0.16 * dtScale;
          }
        }

        this.checkUserDefenderPenalties(def, qb, losX, isRunPlay, flightRatio);
        continue;
      }

      def.isBlocked = false;
      const isDLine = ['LE', 'DT1', 'DT2', 'RE'].includes(def.role);

      if (this.ball.isAirborne) {
        const distToTarget = Math.hypot(this.ball.targetX - def.x, this.ball.targetY - def.y);
        const isCoveringTarget =
          !isDLine &&
          this.ball.flightProgress > 3 &&
          (def.receiverIdx === intendedWrIdx || def.role === 'S' || def.role === 'LB' || distToTarget < 240);

        if (isCoveringTarget && distToTarget > 5) {
          const dx = this.ball.targetX - def.x;
          const dy = this.ball.targetY - def.y;
          const covRating = def.playerRef?.attributes.coverage || 78;
          const awrRating = def.playerRef?.attributes.awareness || 78;
          const reactMult = Math.min(
            1.22,
            (1.03 + ((covRating + awrRating) / 200) * 0.16) * Math.min(1.08, profile.coverageTightness)
          );
          const arriveScale = distToTarget < 14 ? distToTarget / 14 : 1;
          const targetVx = (dx / distToTarget) * def.speed * reactMult * arriveScale;
          const targetVy = (dy / distToTarget) * def.speed * reactMult * arriveScale;
          const lerpRate = Math.min(1, (flightRatio > 0.30 ? 0.44 : 0.30) * dtScale);
          def.vx += (targetVx - def.vx) * lerpRate;
          def.vy += (targetVy - def.vy) * lerpRate;
          if (Math.abs(dx) > 4) def.facing = dx >= 0 ? 1 : -1;
          def.animFrame += 0.21 * dtScale;
        } else {
          def.vx *= Math.pow(0.72, dtScale);
          def.vy *= Math.pow(0.72, dtScale);
        }
      } else if (
        carrier &&
        (carrier.role !== 'QB' || carrier.x > losX - 6 || this.qbScrambling || this.isDesignedQbRunPlay()) &&
        !(isDLine && def.blockTarget && (def.blockTarget.blockTimer || 0) > 0 && !(def.shedBurstTimer && def.shedBurstTimer > 0) && Math.hypot(carrier.x - def.x, carrier.y - def.y) > 22)
      ) {
        const distToCarrier = Math.hypot(carrier.x - def.x, carrier.y - def.y);
        const leadFrames = Math.min(12, distToCarrier / 11);
        const aimX = carrier.x + carrier.vx * leadFrames;
        const aimY = carrier.y + carrier.vy * leadFrames;
        const dx = aimX - def.x;
        const dy = aimY - def.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 4) {
          const isCatchUpChase = carrier.x > def.x && distToCarrier > 42;
          const pursuitBoost = isDLine ? 0.96 : (def.role === 'CB' || def.role === 'S') ? (isCatchUpChase ? 1.13 : 1.09) : (isCatchUpChase ? 1.09 : 1.05);
          const tvx = (dx / dist) * def.speed * pursuitBoost;
          const tvy = (dy / dist) * def.speed * pursuitBoost;
          const blockDamp = def.isBlocked ? 0.16 : 0.44;
          def.vx += (tvx - def.vx) * Math.min(1, blockDamp * dtScale);
          def.vy += (tvy - def.vy) * Math.min(1, blockDamp * dtScale);
          if (Math.abs(dx) > 4) def.facing = dx >= 0 ? 1 : -1;
          def.animFrame += 0.23 * dtScale;

          if (!def.isBlocked && dist < 38 && dist > 16 && Math.random() < 0.075 * dtScale && def.z === 0) {
            this.executeDefenderDive(def);
          }
        }
      } else if (isDLine && def.blockTarget) {
        const blk = def.blockTarget;
        if (blk.blockTimer && blk.blockTimer > 0 && def.shedTimer !== undefined) {
          def.shedTimer -= dtScale;
          if (def.shedTimer <= 0) {
            const dlBase = isRunPlay ? (def.playerRef?.attributes.runDefense || 78) : (def.playerRef?.attributes.passRush || 78);
            const blkBase = isRunPlay ? (blk.playerRef?.attributes.runBlock || 75) : (blk.playerRef?.attributes.passBlock || 75);
            const dlStr = def.playerRef?.attributes.strength || 78;
            const blkStr = blk.playerRef?.attributes.strength || 75;
            const rushStat = dlBase * 0.78 + dlStr * 0.22;
            const blkStat = blkBase * 0.78 + blkStr * 0.22;
            const shedProb = Math.max(0.22, Math.min(0.62, (0.31 + (rushStat - blkStat) * 0.007) * profile.passRushFactor));
            if (Math.random() < shedProb) {
              const offHcBonus = this.getCoachBonus(this.getOffenseTeam(), 'HEAD_COACH');
              const holdOdds = Math.max(0.006, 0.010 + Math.max(0, (rushStat - blkStat) * 0.0012) - offHcBonus * 0.003);
              if (!this.holdingCheckedThisPlay && !this.livePlayPenalty && Math.random() < holdOdds) {
                this.holdingCheckedThisPlay = true;
                def.heldSlowTimer = 28;
                def.vx *= 0.2;
                def.vy *= 0.2;
                blk.blockTimer = Math.max(blk.blockTimer || 0, 24);
                const offAbbr = this.getOffenseTeam().abbreviation;
                const ump = this.referees.find(r => r.role === 'UMPIRE') || this.referees[0];
                this.throwPenaltyFlag(ump?.x ?? blk.x, ump?.y ?? blk.y - 25, blk.x, blk.y, {
                  id: `pen-hold-${Date.now()}`,
                  name: 'Offensive Holding',
                  offendingSide: 'OFFENSE',
                  offendingTeamAbbr: offAbbr,
                  yards: 10,
                  description: `${offAbbr} #${blk.jerseyNumber} grabbed the defender's jersey in the trench.`
                });
              } else {
                this.holdingCheckedThisPlay = true;
                blk.blockTimer = 0;
                this.addFloatingText(def.x, def.y - 24, 'SHED!', '#fb7185');
              }
            } else {
              def.shedTimer = 18;
            }
          }
        }

        if (blk.blockTimer && blk.blockTimer > 0) {
          const swimJostle = Math.sin(this.frameCount * 0.26 + def.y * 0.14) * 2.2;
          const targetVx = (blk.x + 14.5 - def.x) * 0.26 - 0.28;
          const targetVy = (blk.y + swimJostle - def.y) * 0.24;
          def.vx += (targetVx - def.vx) * Math.min(1, 0.45 * dtScale);
          def.vy += (targetVy - def.vy) * Math.min(1, 0.45 * dtScale);
          def.facing = -1;
          def.animFrame += 0.24 * dtScale;
        } else if (qb) {
          const dx = qb.x - def.x;
          const dy = qb.y - def.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 3) {
            const rushSpeed = def.speed * (0.94 + 0.06 * profile.passRushFactor);
            def.vx += ((dx / dist) * rushSpeed - def.vx) * Math.min(1, 0.35 * dtScale);
            def.vy += ((dy / dist) * rushSpeed - def.vy) * Math.min(1, 0.35 * dtScale);
            if (Math.abs(dx) > 4) def.facing = dx >= 0 ? 1 : -1;
            def.animFrame += 0.21 * dtScale;
            if (dist < 36 && dist > 18 && Math.random() < 0.05 * dtScale && def.z === 0) {
              this.executeDefenderDive(def);
            }
          }
          if (
            this.qbReleaseTimer >= 18 &&
            this.qbReleaseTimer <= 52 &&
            !qb.hasBall &&
            dist < 19 &&
            !this.rtpCheckedThisPlay &&
            !this.livePlayPenalty &&
            Math.random() < (def.isDiving ? 0.14 : 0.025)
          ) {
            this.rtpCheckedThisPlay = true;
            const defAbbr = this.getDefenseTeam().abbreviation;
            const headRef = this.referees.find(r => r.role === 'REFEREE') || this.referees[0];
            this.qbReleaseTimer = 0;
            this.screenShake = Math.max(this.screenShake, 8);
            this.throwPenaltyFlag(headRef?.x ?? qb.x - 40, headRef?.y ?? qb.y, qb.x, qb.y, {
              id: `pen-rtp-${Date.now()}`,
              name: 'Roughing the Passer',
              offendingSide: 'DEFENSE',
              offendingTeamAbbr: defAbbr,
              yards: 15,
              autoFirstDown: true,
              description: `Late hit on the quarterback by ${defAbbr} #${def.jerseyNumber}. 15-yard penalty and automatic first down.`
            });
          }
        }
      } else if (def.isBlitzing && qb) {
        const rushTx = def.targetX ?? qb.x;
        const rushTy = def.targetY ?? qb.y;
        const useCustomPoint = def.targetX !== undefined && def.x > losX - 6 && Math.hypot(rushTx - def.x, rushTy - def.y) > 14;
        const aimX = useCustomPoint ? rushTx : qb.x;
        const aimY = useCustomPoint ? rushTy : qb.y;
        const dx = aimX - def.x;
        const dy = aimY - def.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 4) {
          def.vx += ((dx / dist) * def.speed * 0.99 - def.vx) * Math.min(1, 0.36 * dtScale);
          def.vy += ((dy / dist) * def.speed * 0.99 - def.vy) * Math.min(1, 0.36 * dtScale);
          if (Math.abs(dx) > 4) def.facing = dx >= 0 ? 1 : -1;
          def.animFrame += 0.21 * dtScale;
          if (!useCustomPoint && dist < 36 && dist > 18 && Math.random() < 0.05 * dtScale && def.z === 0) {
            this.executeDefenderDive(def);
          }
        }
      } else if (def.targetX !== undefined && !this.ball.isAirborne && (!qb || qb.x <= losX + 4)) {
        const dropX = def.targetX;
        const dropY = def.zoneAnchorY ?? def.y;
        const dx = dropX - def.x;
        const dy = dropY - def.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 5) {
          const arriveScale = dist < 16 ? Math.max(0.28, dist / 16) : 1;
          def.vx += ((dx / dist) * def.speed * 0.95 * arriveScale - def.vx) * Math.min(1, 0.32 * dtScale);
          def.vy += ((dy / dist) * def.speed * 0.95 * arriveScale - def.vy) * Math.min(1, 0.32 * dtScale);
          def.facing = -1;
          def.animFrame += 0.18 * dtScale;
        } else {
          def.vx *= Math.pow(0.65, dtScale);
          def.vy *= Math.pow(0.65, dtScale);
        }
      } else if (def.role === 'CB' || def.role === 'S') {
        const targetWr = this.entities.find(e => e.team === 'OFFENSE' && e.receiverIdx === def.receiverIdx);
        if (targetWr) {
          const covRating = def.playerRef?.attributes.coverage || 78;
          const awrRating = def.playerRef?.attributes.awareness || 78;
          const wrRouteSkill = targetWr.playerRef?.attributes.routeRunning || 76;
          const envFog = this.getEnv().fogDensity;
          const fogVisLag = envFog >= 0.42 && Math.hypot(def.x - this.ball.x, def.y - this.ball.y) > 155 ? 2 : 0;
          if (def.prevWrVy !== undefined && Math.abs(targetWr.vy - def.prevWrVy) > 1.35 && (def.reactionLagTimer || 0) <= 0) {
            const rawLag = 10 - Math.round((awrRating - 72) * 0.14) + Math.round((wrRouteSkill - 75) * 0.1) + fogVisLag;
            def.reactionLagTimer = Math.max(3, Math.min(14, rawLag));
          }
          def.prevWrVy = targetWr.vy;
          if ((def.reactionLagTimer || 0) > 0) {
            def.reactionLagTimer = Math.max(0, (def.reactionLagTimer || 0) - dtScale);
          }

          // Scheme-driven depth & leverage (Man press vs Soft Zone Third/Flat/Deep Shell)
          let goalX = targetWr.x + targetWr.vx * 3 + Math.max(10, 23 - profile.coverageTightness * 10);
          let goalY = targetWr.y + targetWr.vy * 3;
          if (def.role === 'CB') {
            if (def.coverZone === 'FLAT') {
              goalX = Math.min(targetWr.x + 18, losX + 6.5 * this.YARD_PX);
              goalY = (targetWr.y + (def.zoneAnchorY ?? targetWr.y)) * 0.5;
            } else if (def.coverZone === 'DEEP_THIRD') {
              const cushion = activeScheme === 'PREVENT_DEEP' ? 54 : activeScheme === 'DIME_PASS_SHELL' ? 42 : 30;
              goalX = Math.max(targetWr.x + cushion, losX + (activeScheme === 'PREVENT_DEEP' ? 16 : 11.5) * this.YARD_PX);
              goalY = activeScheme === 'COVER_3_MATCH'
                ? targetWr.y * 0.84 + centerY * 0.16
                : targetWr.y * 0.72 + centerY * 0.28;
            } else if (activeScheme === 'COVER_1_PRESS' || activeScheme === 'COVER_1_ROBBER' || activeScheme === 'COVER_2_MAN' || activeScheme === 'ZERO_BLITZ') {
              goalX = targetWr.x + targetWr.vx * 2 + 8;
            }
          } else if (def.role === 'S') {
            if (activeScheme === 'COVER_1_ROBBER') {
              const slantThreat = this.entities
                .filter(e => e.team === 'OFFENSE' && e.receiverIdx !== undefined)
                .sort((a, b) => Math.abs(a.y - centerY) - Math.abs(b.y - centerY))[0];
              goalX = Math.max(losX + 6.2 * this.YARD_PX, (slantThreat?.x ?? losX + 7 * this.YARD_PX) + 12);
              goalY = (slantThreat?.y ?? centerY) * 0.7 + centerY * 0.3;
            } else if (activeScheme === 'QUARTERS_4' || activeScheme === 'COVER_3_SKY' || activeScheme === 'COVER_3_MATCH' || activeScheme === 'NICKEL_COVER_3' || activeScheme === 'FIRE_ZONE_BLITZ' || activeScheme === 'DIME_PASS_SHELL' || activeScheme === 'PREVENT_DEEP') {
              const deepThreat = this.entities
                .filter(e => e.team === 'OFFENSE' && e.receiverIdx !== undefined)
                .sort((a, b) => b.x - a.x)[0];
              const cushion = activeScheme === 'PREVENT_DEEP' ? 62 : activeScheme === 'DIME_PASS_SHELL' ? 46 : 34;
              goalX = Math.max((deepThreat?.x ?? targetWr.x) + cushion, losX + (activeScheme === 'PREVENT_DEEP' ? 18 : 12.5) * this.YARD_PX);
              goalY = (deepThreat?.y ?? centerY) * 0.6 + centerY * 0.4;
            } else if (activeScheme === 'COVER_2_ZONE' || activeScheme === 'COVER_2_MAN' || activeScheme === 'TAMPA_2' || activeScheme === 'COVER_6_HALF') {
              const deepSide = (def.zoneAnchorY ?? centerY) < centerY ? centerY - 56 : centerY + 56;
              goalX = Math.max(targetWr.x + 36, losX + 12 * this.YARD_PX);
              goalY = deepSide * 0.65 + targetWr.y * 0.35;
            }
          }

          const dx = goalX - def.x;
          const dy = goalY - def.y;
          const dist = Math.hypot(dx, dy);

          if (
            !isRunPlay &&
            !this.ball.isAirborne &&
            !this.defHoldCheckedThisPlay &&
            !this.livePlayPenalty &&
            !this.state.extraPointMode &&
            targetWr.x > losX + 18 &&
            dist < 22 &&
            ((def.reactionLagTimer || 0) >= 7 || wrRouteSkill - covRating >= 6)
          ) {
            this.defHoldCheckedThisPlay = true;
            const defHcBonus = this.getCoachBonus(this.getDefenseTeam(), 'HEAD_COACH');
            const holdProb = Math.max(0.007, 0.014 + Math.max(0, (wrRouteSkill - covRating) * 0.0014) - defHcBonus * 0.003);
            if (Math.random() < holdProb) {
              targetWr.heldSlowTimer = 30;
              targetWr.vx *= 0.25;
              targetWr.vy *= 0.25;
              def.vx *= 0.42;
              this.addFloatingText(targetWr.x, targetWr.y - 20, 'HELD!', '#f59e0b');
              const defAbbr = this.getDefenseTeam().abbreviation;
              const lj = this.referees.find(r => r.role === 'LINE_JUDGE') || this.referees[0];
              this.throwPenaltyFlag(lj?.x ?? def.x + 20, lj?.y ?? def.y, def.x, def.y, {
                id: `pen-dhold-${Date.now()}`,
                name: 'Defensive Holding',
                offendingSide: 'DEFENSE',
                offendingTeamAbbr: defAbbr,
                yards: 5,
                autoFirstDown: true,
                description: `${defAbbr} #${def.jerseyNumber} held #${targetWr.jerseyNumber} past 5 yards. 5-yard penalty & automatic first down.`
              });
            }
          }

          if (dist > 4) {
            const miracleSlow = this.state.selectedPlay.isAlwaysWorks ? 0.72 : 1.0;
            const arriveScale = dist < 16 ? Math.max(0.25, dist / 16) : 1;
            const covSpeed = def.speed * miracleSlow * arriveScale * Math.min(1.06, (0.94 + (covRating / 100) * 0.08) * profile.coverageTightness);
            const turfGrip = this.getEnv().turfGrip;
            const defAgi = def.playerRef?.attributes.agility || 78;
            const agiLerp = Math.min(
              1,
              (((def.reactionLagTimer || 0) > 0
                ? 0.14
                : 0.28 + ((awrRating * 0.5 + defAgi * 0.5) / 100) * 0.20) * (0.75 + turfGrip * 0.25)) * dtScale
            );
            def.vx += ((dx / dist) * covSpeed - def.vx) * agiLerp;
            def.vy += ((dy / dist) * covSpeed - def.vy) * agiLerp;
            if (Math.abs(dx) > 4) def.facing = dx >= 0 ? 1 : -1;
            def.animFrame += 0.20 * dtScale;
          } else {
            def.vx *= Math.pow(0.65, dtScale);
            def.vy *= Math.pow(0.65, dtScale);
          }
        }
      } else if (qb) {
        if (this.playActionFreezeTimer > 0 && def.role === 'LB') {
          def.vx += (-0.95 - def.vx) * Math.min(1, 0.32 * dtScale);
          def.vy *= Math.pow(0.75, dtScale);
          def.facing = -1;
          def.animFrame += 0.14 * dtScale;
        } else if (def.coverZone === 'DEEP_MID') {
          // Tampa 2 LB carries deep middle seam!
          const dropX = Math.min(115 * this.YARD_PX, losX + 11.5 * this.YARD_PX);
          const dx = dropX - def.x;
          const dy = centerY - def.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 6) {
            const arriveScale = dist < 16 ? Math.max(0.28, dist / 16) : 1;
            def.vx += ((dx / dist) * def.speed * 0.92 * arriveScale - def.vx) * Math.min(1, 0.30 * dtScale);
            def.vy += ((dy / dist) * def.speed * 0.92 * arriveScale - def.vy) * Math.min(1, 0.30 * dtScale);
            def.facing = -1;
            def.animFrame += 0.18 * dtScale;
          } else {
            def.vx *= Math.pow(0.65, dtScale);
            def.vy *= Math.pow(0.65, dtScale);
          }
        } else {
          const creepDepth = this.frameCount > 65 ? 24 : 56;
          const spyX = Math.max(qb.x + creepDepth, losX + (def.coverZone === 'BOX' ? 12 : 22));
          const dx = spyX - def.x;
          const dy = (qb.y + Math.sin(this.frameCount * 0.12) * 14) - def.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 4) {
            const arriveScale = dist < 14 ? Math.max(0.38, dist / 14) : 1;
            def.vx += ((dx / dist) * def.speed * 0.92 * arriveScale - def.vx) * Math.min(1, 0.34 * dtScale);
            def.vy += ((dy / dist) * def.speed * 0.92 * arriveScale - def.vy) * Math.min(1, 0.34 * dtScale);
            def.facing = -1;
            def.animFrame += 0.20 * dtScale;
          } else {
            def.vx += (-0.35 - def.vx) * Math.min(1, 0.28 * dtScale);
            def.vy += (Math.sin(this.frameCount * 0.18) * 0.95 - def.vy) * Math.min(1, 0.28 * dtScale);
            def.animFrame += 0.18 * dtScale;
          }
        }
      }

      if ((def.heldSlowTimer || 0) > 0) {
        def.vx *= 0.44;
        def.vy *= 0.44;
      }
      def.x += def.vx * dtScale;
      def.y += def.vy * dtScale;
      def.vx *= Math.pow(0.91, dtScale);
      def.vy *= Math.pow(0.91, dtScale);
      if (Math.abs(def.vx) < 0.05) def.vx = 0;
      if (Math.abs(def.vy) < 0.05) def.vy = 0;
    }

    // 5. Offensive Receivers & Ball Carrier
    for (const entity of this.entities.filter(e => e.team === 'OFFENSE')) {
      if (entity.jukeCooldown > 0) entity.jukeCooldown = Math.max(0, entity.jukeCooldown - dtScale);
      if ((entity.jukeBurstTimer || 0) > 0) entity.jukeBurstTimer = Math.max(0, (entity.jukeBurstTimer || 0) - dtScale);
      if ((entity.heldSlowTimer || 0) > 0) entity.heldSlowTimer = Math.max(0, (entity.heldSlowTimer || 0) - dtScale);
      if ((entity.snapReleaseTimer || 0) > 0) entity.snapReleaseTimer = Math.max(0, (entity.snapReleaseTimer || 0) - dtScale);
      if (entity.hurdleCooldown > 0) entity.hurdleCooldown = Math.max(0, entity.hurdleCooldown - dtScale);
      if (entity.throwAnimTimer > 0) entity.throwAnimTimer = Math.max(0, entity.throwAnimTimer - dtScale);
      if ((entity.stiffArmCooldown || 0) > 0) entity.stiffArmCooldown = Math.max(0, (entity.stiffArmCooldown || 0) - dtScale);
      if ((entity.stiffArmTimer || 0) > 0) entity.stiffArmTimer = Math.max(0, (entity.stiffArmTimer || 0) - dtScale);
      if (entity.knockdownTimer > 0) entity.knockdownTimer = Math.max(0, entity.knockdownTimer - dtScale);
      if (entity.diveTimer > 0) {
        entity.diveTimer = Math.max(0, entity.diveTimer - dtScale);
        if (entity.diveTimer <= 0) {
          entity.diveTimer = 0;
          entity.isDiving = false;
          if (entity.hasBall && entity.isSliding) {
            entity.isSliding = false;
            entity.vx = 0;
            entity.vy = 0;
            const slideYard = Math.min(99, Math.round(entity.x / this.YARD_PX - 10));
            this.addFloatingText(entity.x, entity.y - 24, 'SLIDE DOWN', '#7dd3fc');
            this.endPlay('TACKLE', slideYard - this.state.lineOfScrimmage);
            return;
          }
          entity.isSliding = false;
        }
      }

      this.updateVerticalPhysics(entity, dtScale);

      const teIsRunBlocking = (entity.role === 'TE' || entity.role === 'WR') && isRunPlay && (entity.blockTimer || 0) > 0;

      if (entity.routeWaypoints && !entity.hasBall && !this.ball.isAirborne && !teIsRunBlocking) {
        const curTarget = entity.routeWaypoints[entity.routeProgress || 0];
        if (curTarget) {
          const dx = curTarget.x - entity.x;
          const dy = curTarget.y - entity.y;
          const dist = Math.hypot(dx, dy);
          const rrStat = entity.playerRef?.attributes.routeRunning ?? 76;
          const agiStat = entity.playerRef?.attributes.agility ?? 78;
          const releaseBoost = (entity.snapReleaseTimer || 0) > 0 ? 1.14 : 1.0;
          const routeSpeedBoost = (0.93 + Math.max(0, (rrStat - 60) / 39) * 0.16) * releaseBoost;

          if (dist > 8) {
            const grip = this.getEnv().turfGrip;
            const tvx = (dx / dist) * entity.speed * routeSpeedBoost * (0.92 + grip * 0.08);
            const tvy = (dy / dist) * entity.speed * routeSpeedBoost * (0.92 + grip * 0.08);
            const cutLerp = Math.min(1, (0.46 + (agiStat / 100) * 0.36) * (0.76 + grip * 0.24) * dtScale);
            entity.vx += (tvx - entity.vx) * cutLerp;
            entity.vy += (tvy - entity.vy) * cutLerp;
            if (Math.abs(dx) > 4) entity.facing = dx >= 0 ? 1 : -1;
            entity.animFrame += 0.22 * dtScale;
          } else if ((entity.routeProgress || 0) < entity.routeWaypoints.length - 1) {
            entity.routeProgress = (entity.routeProgress || 0) + 1;
            const nxt = entity.routeWaypoints[entity.routeProgress];
            const bdx = nxt.x - entity.x;
            const bdy = nxt.y - entity.y;
            const bd = Math.max(1, Math.hypot(bdx, bdy));
            const breakBurst = 1.25 + Math.max(0, (rrStat - 68) / 31) * 1.45;
            entity.vx = (bdx / bd) * (entity.speed * routeSpeedBoost + breakBurst * 0.45);
            entity.vy = (bdy / bd) * (entity.speed * routeSpeedBoost + breakBurst * 0.72);
            entity.jukeBurstTimer = 7;
            entity.jukeVisualDir = bdy >= 0 ? 1 : -1;
          } else {
            const maxExtendX = 117 * this.YARD_PX;
            if (entity.x < maxExtendX) {
              const ex = entity.extendDirX ?? 1;
              let ey = entity.extendDirY ?? 0;
              if (entity.y < this.FIELD_TOP + 26 && ey < 0) ey = Math.abs(ey);
              if (entity.y > this.FIELD_BOTTOM - 26 && ey > 0) ey = -Math.abs(ey);
              entity.vx += (ex * entity.speed * routeSpeedBoost * 0.96 - entity.vx) * Math.min(1, 0.38 * dtScale);
              entity.vy += (ey * entity.speed * routeSpeedBoost * 0.96 - entity.vy) * Math.min(1, 0.38 * dtScale);
              entity.facing = 1;
              entity.animFrame += 0.19 * dtScale;
            } else {
              entity.vx *= Math.pow(0.8, dtScale);
              entity.vy = (entity.y < centerY ? 1 : -1) * entity.speed * 0.55;
              entity.animFrame += 0.14 * dtScale;
            }
          }
        }
      } else if (this.isEligiblePassCatcher(entity) && this.ball.isAirborne) {
        const dx = this.ball.targetX - entity.x;
        const dy = this.ball.targetY - entity.y;
        const dist = Math.hypot(dx, dy);
        const isIntended = this.ball.intendedReceiver === entity;
        if (dist > 5 && (isIntended || dist < 210 || (!this.ball.intendedReceiver && dist < 320))) {
          const skillBonus = ((entity.playerRef?.attributes.catching || 75) + (entity.playerRef?.attributes.routeRunning || 75)) / 400;
          const arriveScale = dist < 14 ? Math.max(0.28, dist / 14) : 1;
          const trackMult = (isIntended ? 1.18 + skillBonus * 0.14 : 1.06 + skillBonus * 0.08) * arriveScale;
          entity.vx += ((dx / dist) * entity.speed * trackMult - entity.vx) * Math.min(1, 0.48 * dtScale);
          entity.vy += ((dy / dist) * entity.speed * trackMult - entity.vy) * Math.min(1, 0.48 * dtScale);
          if (Math.abs(dx) > 4) entity.facing = dx >= 0 ? 1 : -1;
          entity.animFrame += 0.22 * dtScale;
        }
      }

      let carrierActivelySteering = false;
      if (entity.hasBall) {
        if (this.isUserOffense()) {
          carrierActivelySteering = this.handleUserBallCarrierMovement(entity, dtScale);
        } else if (entity.role !== 'QB' || this.cpuRunPlay) {
          carrierActivelySteering = true;
          let steerY = 0;
          if (this.cpuRunPlay && entity.x < losX + 55) {
            steerY = this.state.selectedPlay.isRunLeft ? -1.4 : this.state.selectedPlay.isRunInside ? 0 : 1.4;
          } else {
            const nearestThreat = allDefenders
              .filter(d => d.knockdownTimer === 0 && d.x > entity.x - 10 && Math.hypot(d.x - entity.x, d.y - entity.y) < 75)
              .sort((a, b) => Math.hypot(a.x - entity.x, a.y - entity.y) - Math.hypot(b.x - entity.x, b.y - entity.y))[0];
            if (nearestThreat) {
              steerY = nearestThreat.y > entity.y ? -1.8 : 1.8;
            }
          }
          entity.vx += (entity.speed * 0.86 - entity.vx) * Math.min(1, 0.28 * dtScale);
          entity.vy += (steerY - entity.vy) * Math.min(1, 0.22 * dtScale);
          entity.facing = 1;
          entity.animFrame += 0.17 * dtScale;
        }

        const carrierYard = entity.x / this.YARD_PX - 10;
        if (carrierYard >= 100) {
          this.endPlay('TOUCHDOWN');
          return;
        }

        if (entity.y <= this.FIELD_TOP + 6 || entity.y >= this.FIELD_BOTTOM - 6) {
          this.wasOutOfBoundsThisPlay = true;
          const yardsGained = Math.round(carrierYard) - this.state.lineOfScrimmage;
          this.endPlay('TACKLE', yardsGained);
          return;
        }
      }

      if ((entity.heldSlowTimer || 0) > 0) {
        entity.vx *= 0.45;
        entity.vy *= 0.45;
      }
      entity.x += entity.vx * dtScale;
      entity.y += entity.vy * dtScale;
      entity.y = Math.max(this.FIELD_TOP + 4, Math.min(this.FIELD_BOTTOM - 4, entity.y));
      if (!carrierActivelySteering && (!entity.routeWaypoints || entity.hasBall || this.ball.isAirborne)) {
        const damp = Math.pow(0.85, dtScale);
        entity.vx *= damp;
        entity.vy *= damp;
      }
      if (Math.abs(entity.vx) < 0.05) entity.vx = 0;
      if (Math.abs(entity.vy) < 0.05) entity.vy = 0;
    }

    // 5b. Downfield Lead / Seal Blocking (~1/3 engagement rate slowing pursuing defenders)
    const activeCarrier = this.entities.find(e => e.hasBall);
    if (activeCarrier && !activeCarrier.isTackled && !this.ball.isAirborne) {
      const potentialLeadBlockers = this.entities.filter(
        e => e.team === 'OFFENSE' && e !== activeCarrier && e.knockdownTimer === 0 && !e.isDiving
      );
      for (const def of allDefenders) {
        if (def.knockdownTimer > 0 || (def.downfieldBlockCd || 0) > 0) continue;
        const distToCarrier = Math.hypot(def.x - activeCarrier.x, def.y - activeCarrier.y);
        if (distToCarrier > 115) continue;
        const helper = potentialLeadBlockers.find(
          blk => Math.hypot(blk.x - def.x, blk.y - def.y) < 30 && blk.x >= def.x - 16
        );
        if (helper) {
          def.downfieldBlockCd = 32;
          if (Math.random() < 0.34) {
            def.vx *= 0.32;
            def.vy *= 0.36;
            def.x -= 4;
            helper.animFrame += 0.35;
            this.spawnTurfBurst(helper.x + 6, helper.y, '#4ade80');
            if (Math.random() < 0.55) {
              this.addFloatingText(helper.x, helper.y - 22, 'LEAD BLOCK!', '#4ade80');
            }
          }
        }
      }
    }

    // 6. Real Tackling, Hurdling & Hit-Stick Physics
    if (activeCarrier && !activeCarrier.isTackled) {
      for (const def of allDefenders) {
        if (def.knockdownTimer > 0) continue;

        const defTackleStat = def.playerRef?.attributes.tackling ?? 76;
        const baseTackleRad = 16.5 + ((defTackleStat - 72) / 100) * 4.5;
        const tackleRadius = def.isDiving ? baseTackleRad + 6.5 : baseTackleRad;
        const dist = Math.hypot(def.x - activeCarrier.x, def.y - activeCarrier.y);
        if (dist < tackleRadius) {
          if (activeCarrier.isSliding) {
            if (def.isDiving && activeCarrier.diveTimer < 16 && !this.livePlayPenalty && !this.state.extraPointMode) {
              const defAbbr = this.getDefenseTeam().abbreviation;
              const headRef = this.referees.find(r => r.role === 'REFEREE') || this.referees[0];
              this.screenShake = Math.max(this.screenShake, 8);
              this.throwPenaltyFlag(headRef?.x ?? activeCarrier.x - 35, headRef?.y ?? activeCarrier.y, activeCarrier.x, activeCarrier.y, {
                id: `pen-ur-${Date.now()}`,
                name: 'Unnecessary Roughness',
                offendingSide: 'DEFENSE',
                offendingTeamAbbr: defAbbr,
                yards: 15,
                autoFirstDown: true,
                description: `Late diving hit on sliding QB by ${defAbbr} #${def.jerseyNumber}. 15-yard penalty & automatic first down.`
              });
            }
            activeCarrier.isTackled = true;
            activeCarrier.isSliding = false;
            activeCarrier.isDiving = false;
            activeCarrier.diveTimer = 0;
            this.tacklerRef = def;
            this.tackleResolveTimer = 8;
            const slideSpotYard = Math.min(99, Math.round(activeCarrier.x / this.YARD_PX - 10));
            this.pendingTackleYards = slideSpotYard - this.state.lineOfScrimmage;
            audio.playWhistle();
            this.addFloatingText(activeCarrier.x, activeCarrier.y - 26, 'QB PROTECTED!', '#7dd3fc');
            return;
          }

          if (activeCarrier.isHurdling && activeCarrier.z > 4 && def.z < 6) {
            const jmpStat = activeCarrier.playerRef?.attributes.jumping ?? 76;
            const agiHurdle = activeCarrier.playerRef?.attributes.agility ?? 78;
            const peakBonus = activeCarrier.z >= 7 && activeCarrier.z <= 13 ? 0.14 : -0.10;
            const diveBonus = def.isDiving ? 0.22 : -0.05;
            const clearProb = Math.max(
              0.14,
              Math.min(0.66, 0.26 + ((jmpStat + agiHurdle) / 2 - 74) * 0.009 - (defTackleStat - 76) * 0.008 + peakBonus + diveBonus)
            );
            if (Math.random() < clearProb) {
              def.knockdownTimer = 24;
              def.isDiving = false;
              def.vx = -2.6;
              audio.playStiffArm();
              this.spawnTurfBurst(def.x, def.y + 8, '#facc15');
              this.addFloatingText(activeCarrier.x, activeCarrier.y - 32, 'HURDLED!', '#facc15');
              continue;
            }
            // Failed hurdle: defender catches runner's legs mid-air!
            def.isDiving = true;
          }

          const gpBonus = this.isUserOffense() && this.state.gameplan === 'GROUND_POUND' ? 0.05 : 0;
          const tckEdge = Math.max(-0.08, Math.min(0.08, (defTackleStat - 76) * 0.0035));
          const strStat = activeCarrier.playerRef?.attributes.strength ?? 75;
          const defStrStat = def.playerRef?.attributes.strength ?? 76;
          const strDiffBonus = Math.max(-0.05, Math.min(0.07, (strStat - defStrStat) * 0.0025));
          const stiffArmActive = (activeCarrier.stiffArmTimer || 0) > 0;
          const rawBreak =
            (def.isDiving
              ? 0.04
              : activeCarrier.role === 'RB'
                ? (strStat / 100) * 0.25 + strDiffBonus
                : activeCarrier.jukeCooldown > 22
                  ? 0.25
                  : 0.04 + Math.max(0, strDiffBonus)) +
            gpBonus -
            tckEdge +
            (stiffArmActive ? 0.52 + Math.max(0, (strStat - defStrStat) * 0.005) : 0);
          const breakChance = Math.max(0.02, Math.min(stiffArmActive ? 0.80 : 0.34, rawBreak));

          if (Math.random() < breakChance) {
            audio.playStiffArm();
            def.knockdownTimer = 28;
            def.vx = -5.5;
            def.vy = (Math.random() > 0.5 ? 1 : -1) * 4.5;
            this.screenShake = 6;
            this.hitStopFrames = 2;
            this.spawnTurfBurst(activeCarrier.x, activeCarrier.y, '#f59e0b');
            this.addFloatingText(activeCarrier.x, activeCarrier.y - 24, 'STIFF ARM!', '#fbbf24');
            continue;
          }

          const carryStat = activeCarrier.playerRef?.attributes.carrying ?? 78;
          const env = this.getEnv();
          const wetFumbleMult = 1 + env.rainIntensity * (this.state.ballStyle === 'SNOW_GRIP' ? 0.15 : 0.44);
          let triggerFumble = false;

          if (def.isHitSticking) {
            audio.playBigHit();
            this.screenShake = 16;
            this.hitStopFrames = 4;
            this.addFloatingText(
              activeCarrier.x,
              activeCarrier.y - 28,
              'HIT-STICK CRUNCH!',
              '#ef4444'
            );
            activeCarrier.vx = def.vx * 0.65;
            activeCarrier.vy = def.vy * 0.65;
            activeCarrier.vz = 2.4;
            activeCarrier.z = Math.max(activeCarrier.z, 1);
            activeCarrier.isHurdling = false;
            const defTackle = def.playerRef?.attributes.tackling ?? 80;
            const hitStickFumbleChance = Math.max(0.05, Math.min(0.13, 0.08 + (defTackle - carryStat) * 0.0025)) * wetFumbleMult;
            triggerFumble = !this.fumbleOccurredThisPlay && this.state.lineOfScrimmage > 5 && Math.random() < hitStickFumbleChance;
          } else if (def.isDiving || (activeCarrier.isHurdling && activeCarrier.z > 4)) {
            audio.playBigHit();
            this.screenShake = 11;
            this.hitStopFrames = 3;
            this.addFloatingText(
              activeCarrier.x,
              activeCarrier.y - 26,
              activeCarrier.isHurdling ? 'CLIPPED MID-AIR!' : 'BIG HIT!',
              '#f43f5e'
            );
            activeCarrier.vx = def.vx * 0.55;
            activeCarrier.vy = def.vy * 0.55;
            activeCarrier.vz = 2.1;
            activeCarrier.z = Math.max(activeCarrier.z, 1);
            activeCarrier.isHurdling = false;
            const fumbleChance = (activeCarrier.stamina < 35 ? 0.055 : 0.022) * Math.max(0.35, 1.25 - carryStat / 100) * wetFumbleMult;
            triggerFumble = !this.fumbleOccurredThisPlay && this.state.lineOfScrimmage > 5 && Math.random() < fumbleChance;
          } else {
            audio.playTackle();
            this.screenShake = 6;
            const fallForwardBoost = 0.42 + Math.max(0, (strStat - 68) / 100) * 0.45 + (activeCarrier.role === 'RB' ? 0.12 : 0);
            activeCarrier.vx = Math.max(0.75, activeCarrier.vx * fallForwardBoost);
            activeCarrier.vy *= 0.45;
            if (carryStat < 74 || activeCarrier.stamina < 25 || env.rainIntensity > 0.4) {
              const stripChance = 0.009 * Math.max(0.4, 1.22 - carryStat / 100) * wetFumbleMult;
              triggerFumble = !this.fumbleOccurredThisPlay && this.state.lineOfScrimmage > 5 && Math.random() < stripChance;
            }
          }

          if (triggerFumble) {
            this.fumbleOccurredThisPlay = true;
            if (activeCarrier.playerRef) {
              activeCarrier.playerRef.seasonStats.fumbles += 1;
              activeCarrier.playerRef.careerStats.fumbles += 1;
            }
            if (def.playerRef) {
              def.playerRef.seasonStats.forcedFumbles += 1;
              def.playerRef.careerStats.forcedFumbles += 1;
            }

            this.maybeTriggerInjury(activeCarrier, true);
            audio.playBigHit();
            audio.playWhistle();
            activeCarrier.hasBall = false;
            activeCarrier.isTackled = false;
            activeCarrier.isDiving = false;
            activeCarrier.knockdownTimer = 38;
            activeCarrier.vx = -1.6;
            def.knockdownTimer = 20;

            this.ball.carrier = null;
            this.ball.isAirborne = false;
            this.ball.isLooseFumble = true;
            this.ball.fumbledBy = activeCarrier;
            this.ball.fumbleGraceTimer = 22;
            this.ball.x = activeCarrier.x;
            this.ball.y = activeCarrier.y;
            this.ball.z = 12;
            this.ball.vx = 1.4 + (Math.random() - 0.5) * 2.4;
            this.ball.vy = (Math.random() - 0.5) * 3.8;
            this.ball.vz = 4.2;
            this.ball.rotAngle = Math.random() * Math.PI * 2;
            this.state.lastPlayResultText = 'FUMBLE! BALL IS LOOSE ON THE TURF!';
            this.addFloatingText(activeCarrier.x, activeCarrier.y - 38, 'FUMBLE! LOOSE BALL!', '#facc15');
            this.spawnTurfBurst(activeCarrier.x, activeCarrier.y, '#facc15');
            this.emitState();
            return;
          }

          const facemaskProb = def.isDiving ? 0.007 : defTackleStat < 78 ? 0.003 : 0.0012;
          if (!this.livePlayPenalty && Math.random() < facemaskProb) {
            const defAbbr = this.getDefenseTeam().abbreviation;
            const headRef = this.referees.find(r => r.role === 'REFEREE') || this.referees[0];
            this.throwPenaltyFlag(headRef?.x ?? activeCarrier.x - 45, headRef?.y ?? activeCarrier.y, activeCarrier.x, activeCarrier.y, {
              id: `pen-fm-${Date.now()}`,
              name: 'Facemask (15 Yds)',
              offendingSide: 'DEFENSE',
              offendingTeamAbbr: defAbbr,
              yards: 15,
              autoFirstDown: true,
              description: `${defAbbr} #${def.jerseyNumber} grabbed the runner's facemask on the tackle. 15 yards & automatic first down.`
            });
          }

          this.maybeTriggerInjury(activeCarrier, def.isDiving);
          this.spawnTurfBurst(activeCarrier.x, activeCarrier.y, this.getFieldSplashColor());
          activeCarrier.isTackled = true;
          activeCarrier.isDiving = true;
          this.tacklerRef = def;
          this.tackleResolveTimer = 18;
          const projectedYard = (activeCarrier.x + activeCarrier.vx * 4) / this.YARD_PX - 10;
          this.pendingTackleYards = Math.round(projectedYard - this.state.lineOfScrimmage);
          return;
        }
      }
    }

    this.centerCamera();
  }

  private maybeTriggerInjury(target: GameEntity, isBigHit: boolean) {
    const player = target.playerRef;
    if (!player || player.injuryStatus) return;

    const ownerTeam = target.team === 'OFFENSE' ? this.getOffenseTeam() : this.getDefenseTeam();
    const healthyCount = ownerTeam.roster.filter(p => !p.injuryStatus).length;
    if (healthyCount <= 14) return;

    const medLevel = ownerTeam.facilities?.medical ?? 2;
    const staminaAttr = player.attributes.stamina ?? 76;
    const strengthAttr = player.attributes.strength ?? 76;
    const protection = (staminaAttr * 0.6 + strengthAttr * 0.4) / 100;

    // Realistic injury odds: higher on Big Hits and when carrier stamina is depleted
    let chance = isBigHit ? 0.032 : 0.006;
    if (target.stamina < 35) chance *= 1.6;
    chance *= Math.max(0.45, 1.18 - medLevel * 0.12);
    chance *= Math.max(0.55, 1.28 - protection * 0.55);

    if (Math.random() < chance) {
      const types = isBigHit
        ? ['Shoulder Stinger', 'Rib Contusion', 'Ankle Sprain', 'Knee Bruise']
        : ['Hamstring Pull', 'Ankle Sprain', 'Turf Toe'];
      const injuryType = types[Math.floor(Math.random() * types.length)];
      const rawWeeks = isBigHit ? 2 + Math.floor(Math.random() * 4) : 1 + Math.floor(Math.random() * 2);
      const medReduce = medLevel >= 5 ? 1 : 0;
      const weeks = Math.max(1, rawWeeks - medReduce);
      player.injuryStatus = { type: injuryType, weeksRemaining: weeks };

      const formattedName = formatPlayerName(player);
      const alertText = `${ownerTeam.abbreviation} INJURY: ${player.position} #${player.number} ${formattedName} (${injuryType} · ${weeks} WK${weeks > 1 ? 'S' : ''})`;
      this.state.recentInjuryText = alertText;
      this.addFloatingText(target.x, target.y - 38, `INJURY: #${player.number} ${formattedName} (${weeks}W)`, '#fb7185');
      this.onPlayerInjured?.(ownerTeam.id, player.id, injuryType, weeks);
    }
  }

  private updateLooseFumbleBall(dtScale: number): boolean {
    if (!this.ball.isLooseFumble) return false;

    this.ball.x = Math.max(2 * this.YARD_PX, Math.min(118 * this.YARD_PX, this.ball.x + this.ball.vx * dtScale));
    this.ball.y = Math.max(this.FIELD_TOP + 8, Math.min(this.FIELD_BOTTOM - 8, this.ball.y + this.ball.vy * dtScale));
    this.ball.z += this.ball.vz * dtScale;
    this.ball.vz -= 0.46 * dtScale;

    if (this.ball.z <= 0) {
      this.ball.z = 0;
      if (Math.abs(this.ball.vz) > 1.1) {
        this.ball.vz = Math.abs(this.ball.vz) * 0.52;
        this.ball.rotAngle += (Math.random() - 0.5) * 0.9;
        this.spawnTurfBurst(this.ball.x, this.ball.y, '#facc15');
      } else {
        this.ball.vz = 0;
      }
      this.ball.vx *= Math.pow(0.86, dtScale);
      this.ball.vy *= Math.pow(0.86, dtScale);
    } else {
      this.ball.rotAngle += 0.28 * dtScale;
    }

    if ((this.ball.fumbleGraceTimer || 0) > 0) {
      this.ball.fumbleGraceTimer = Math.max(0, (this.ball.fumbleGraceTimer || 0) - dtScale);
    }

    for (const ent of this.entities) {
      if (ent.knockdownTimer > 0) {
        ent.knockdownTimer = Math.max(0, ent.knockdownTimer - dtScale);
        this.updateVerticalPhysics(ent, dtScale);
        continue;
      }
      this.updateVerticalPhysics(ent, dtScale);

      if (!this.isUserOffense() && ent === this.activeDefender) {
        if (this.handleUserDefenderMovement(ent, dtScale)) {
          ent.x = Math.max(2 * this.YARD_PX, Math.min(118 * this.YARD_PX, ent.x + ent.vx * dtScale));
          ent.y = Math.max(this.FIELD_TOP + 8, Math.min(this.FIELD_BOTTOM - 8, ent.y + ent.vy * dtScale));
          continue;
        }
      }

      const dx = this.ball.x - ent.x;
      const dy = this.ball.y - ent.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const scrambleSpeed = ent.speed * 1.06;
      ent.vx = (dx / dist) * scrambleSpeed;
      ent.vy = (dy / dist) * scrambleSpeed;
      ent.x = Math.max(2 * this.YARD_PX, Math.min(118 * this.YARD_PX, ent.x + ent.vx * dtScale));
      ent.y = Math.max(this.FIELD_TOP + 8, Math.min(this.FIELD_BOTTOM - 8, ent.y + ent.vy * dtScale));
      ent.facing = dx >= 0 ? 1 : -1;
      ent.animFrame += 0.24 * dtScale;
    }

    if ((this.ball.fumbleGraceTimer || 0) <= 0 && this.ball.z <= 12) {
      const contenders = this.entities
        .filter(e => e.knockdownTimer <= 0 && e !== this.ball.fumbledBy)
        .map(e => ({ ent: e, d: Math.hypot(e.x - this.ball.x, e.y - this.ball.y) }))
        .filter(item => item.d <= 18)
        .sort((a, b) => a.d - b.d);

      if (contenders.length > 0) {
        const winner = contenders[0].ent;
        this.ball.isLooseFumble = false;
        this.ball.fumbledBy = null;
        this.ball.z = 0;

        if (winner.team === 'OFFENSE') {
          winner.hasBall = true;
          winner.knockdownTimer = 0;
          winner.isDiving = false;
          winner.diveTimer = 0;
          winner.vx = Math.max(winner.vx, 2.0);
          winner.vy *= 0.4;
          for (const d of this.entities) {
            if (d.team === 'DEFENSE' && Math.hypot(d.x - winner.x, d.y - winner.y) < 34) {
              d.isDiving = false;
              d.isHitSticking = false;
              d.diveTimer = 0;
              d.knockdownTimer = Math.max(d.knockdownTimer, 22);
              d.vx = -2.2;
            }
          }
          this.ball.carrier = winner;
          this.ball.x = winner.x;
          this.ball.y = winner.y;
          audio.playCatch();
          this.state.lastPlayResultText = 'OFFENSE RECOVERED THE FUMBLE! PLAY LIVES!';
          this.addFloatingText(winner.x, winner.y - 28, 'OFFENSE RECOVERS!', '#4ade80');
          this.emitState();
          return false;
        }

        if (!this.state.teamStats) {
          this.state.teamStats = { userYards: 0, cpuYards: 0, userFirstDowns: 0, cpuFirstDowns: 0, userTurnovers: 0, cpuTurnovers: 0 };
        }
        if (this.isUserOffense()) {
          this.state.teamStats.userTurnovers += 1;
          this.adjustMomentum(-36, false);
        } else {
          this.state.teamStats.cpuTurnovers += 1;
          this.userStopsAndTurnovers += 1;
          this.adjustMomentum(36, true);
        }

        audio.playInterception(!this.isUserOffense());
        this.state.phase = 'TURNOVER';
        this.state.lastPlayResultText = 'FUMBLE! DEFENSE RECOVERED THE BALL!';
        this.addFloatingText(winner.x, winner.y - 34, 'DEFENSE RECOVERS!', '#f43f5e');
        this.playReplayFrames.push(this.captureReplayFrame());
        this.finalizePlayReplayBuffer('FUMBLE RECOVERY REPLAY');
        this.updateChallenges();
        this.emitState();
        const fumbleYard = Math.max(10, Math.min(90, 100 - Math.round(winner.x / this.YARD_PX - 10)));
        this.scheduleNext(() => {
          this.startInstantReplay(
            'INSTANT_REPLAY',
            'TURNOVER REPLAY · FUMBLE RECOVERY',
            0.7,
            false,
            72,
            () => this.switchPossession(fumbleYard)
          );
        }, 850);
        return true;
      }
    }

    return true;
  }

  private handleUserBallCarrierMovement(carrier: GameEntity, dtScale = 1): boolean {
    const flipSign = this.isFlippedSide() ? -1 : 1;
    const moveX = (this.virtualMove.x + this.keyMove.x) * flipSign + this.gestureMoveVec.x;
    const moveY = this.virtualMove.y + this.gestureMoveVec.y + this.keyMove.y;

    const profile = this.getDifficultyProfile();
    const isSprinting = this.virtualSprint || this.gestureSprint || this.keySprint;
    const staStat = carrier.playerRef?.attributes.stamina ?? 78;
    const sprintDrain = Math.max(0.54, 0.96 - (staStat / 100) * 0.36) * dtScale;
    const runDrain = Math.max(0.24, 0.46 - (staStat / 100) * 0.18) * dtScale;

    const env = this.getEnv();
    const grip = env.turfGrip;
    const agilityStat = carrier.playerRef?.attributes.agility ?? 78;
    const weatherSpeedMult = 1 - (1 - grip) * Math.max(0.15, 0.36 - (agilityStat / 100) * 0.18);

    const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    const isQb = carrier.role === 'QB';
    if (isQb && (moveX > 0.35 || carrier.x > losX + 6)) {
      this.qbScrambling = true;
      this.isQbRollingOut = false;
    }

    const shouldAutoRunForward =
      !carrier.isDiving &&
      (
        !isQb ||
        this.qbScrambling ||
        carrier.x > losX + 6 ||
        (this.state.selectedPlay.isQbBootleg && this.autoDropbackTimer <= 0 && !this.isAiming)
      );

    const isActivelyRunning = !carrier.isDiving && (shouldAutoRunForward || this.isQbRollingOut || Math.hypot(moveX, moveY) > 0.12);

    if (isActivelyRunning) {
      if (isSprinting && carrier.stamina > 10) {
        carrier.stamina = Math.max(0, carrier.stamina - sprintDrain);
        if (grip < 0.88 && Math.random() < 0.14 * dtScale) {
          this.spawnTurfBurst(carrier.x, carrier.y + 9, this.getFieldSplashColor());
        }
      } else {
        carrier.stamina = Math.max(0, carrier.stamina - runDrain);
      }
      if (carrier.stamina < 18 && !this.lowStaminaWarned) {
        this.lowStaminaWarned = true;
        this.addFloatingText(carrier.x, carrier.y - 28, 'TIRED!', '#fb923c');
      }
    } else if (isQb && !this.qbScrambling && carrier.x <= losX + 6 && !this.isAiming) {
      carrier.stamina = Math.min(100, carrier.stamina + 0.08 * dtScale);
    }

    const fatigueMult = 0.62 + 0.38 * Math.pow(Math.max(0, carrier.stamina) / 100, 0.88);
    let currentSpeed = carrier.speed * weatherSpeedMult * fatigueMult;
    if (carrier.role === 'RB') {
      currentSpeed *= 1.07;
    }
    if (isSprinting && carrier.stamina > 10) {
      currentSpeed *= profile.sprintMult;
    }

    const cutResp = Math.min(1, (0.30 + (agilityStat / 100) * 0.38) * (0.68 + grip * 0.32) * dtScale);

    if (Math.hypot(moveX, moveY) > 0.08 && !carrier.isDiving) {
      this.autoDropbackTimer = 0;
      const effX = shouldAutoRunForward && moveX >= -0.35 ? Math.max(0.72, moveX) : moveX;
      const len = Math.max(1, Math.hypot(effX, moveY));
      const tvx = (effX / len) * currentSpeed;
      const tvy = (moveY / len) * currentSpeed;
      carrier.vx += (tvx - carrier.vx) * cutResp;
      carrier.vy += (tvy - carrier.vy) * cutResp;
      carrier.facing = effX >= -0.05 ? 1 : -1;
      carrier.animFrame += (isSprinting ? 0.25 : 0.19) * dtScale;
      return true;
    }

    if (isQb && this.isQbRollingOut && !this.qbScrambling && carrier.x <= losX + 6 && !this.isAiming && !carrier.isDiving) {
      const targetOutY = this.qbRollOutDir * currentSpeed * 0.88;
      const atEdge = (this.qbRollOutDir < 0 && carrier.y <= this.FIELD_TOP + 26) || (this.qbRollOutDir > 0 && carrier.y >= this.FIELD_BOTTOM - 26);
      if (atEdge) {
        this.isQbRollingOut = false;
      } else {
        carrier.vx += (currentSpeed * 0.22 - carrier.vx) * Math.min(1, 0.32 * dtScale);
        carrier.vy += (targetOutY - carrier.vy) * Math.min(1, 0.38 * dtScale);
        carrier.facing = 1;
        carrier.animFrame += 0.21 * dtScale;
        return true;
      }
    }

    if (shouldAutoRunForward) {
      const isRunPlay = this.state.selectedPlay.type === 'RUN' && !this.state.selectedPlay.isQbBootleg;
      let laneSteerY = 0;
      if (carrier.role === 'RB' && isRunPlay && carrier.x < losX + 20) {
        laneSteerY = this.state.selectedPlay.isRunLeft ? -0.3 : this.state.selectedPlay.isRunInside ? 0 : 0.3;
      }
      const len = Math.max(1, Math.hypot(1, laneSteerY));
      const tvx = (1 / len) * currentSpeed;
      const tvy = (laneSteerY / len) * currentSpeed;
      const autoLerp = Math.min(1, 0.44 * (0.72 + grip * 0.28) * dtScale);
      carrier.vx += (tvx - carrier.vx) * autoLerp;
      carrier.vy += (tvy - carrier.vy) * autoLerp;
      carrier.facing = 1;
      carrier.animFrame += (isSprinting ? 0.24 : 0.19) * dtScale;
      return true;
    }

    if (isQb && this.autoDropbackTimer > 0 && !this.isAiming) {
      this.autoDropbackTimer = Math.max(0, this.autoDropbackTimer - dtScale);
      carrier.vx = -1.45;
      carrier.vy = this.state.selectedPlay.isQbBootleg ? 0.85 : 0;
      carrier.facing = 1;
      carrier.animFrame += 0.15 * dtScale;
      return true;
    }
    return false;
  }

  private handleUserDefenderMovement(def: GameEntity, dtScale = 1): boolean {
    const flipSign = this.isFlippedSide() ? -1 : 1;
    const moveX = (this.virtualMove.x + this.keyMove.x) * flipSign + this.gestureMoveVec.x;
    const moveY = this.virtualMove.y + this.gestureMoveVec.y + this.keyMove.y;

    const isSprinting = this.virtualSprint || this.gestureSprint || this.keySprint;
    const staStat = def.playerRef?.attributes.stamina ?? 80;
    const drainRate = Math.max(0.24, 0.56 - (staStat / 100) * 0.24) * dtScale;
    const recoverRate = (0.14 + (staStat / 100) * 0.15) * dtScale;
    const grip = this.getEnv().turfGrip;

    let currentSpeed = def.speed * 1.1 * (0.94 + grip * 0.06);
    if (isSprinting && def.stamina > 4) {
      currentSpeed *= 1.15;
      def.stamina = Math.max(0, def.stamina - drainRate);
    } else if (!isSprinting) {
      def.stamina = Math.min(100, def.stamina + recoverRate);
    }

    if (Math.hypot(moveX, moveY) > 0.06 && !def.isDiving) {
      this.hasUserSteeredDefense = true;
      const len = Math.max(1, Math.hypot(moveX, moveY));
      const tvx = (moveX / len) * currentSpeed;
      const tvy = (moveY / len) * currentSpeed;
      const defAgi = def.playerRef?.attributes.agility ?? 78;
      const cutResp = Math.min(1, (0.34 + (defAgi / 100) * 0.38) * (0.68 + grip * 0.32) * dtScale);
      def.vx += (tvx - def.vx) * cutResp;
      def.vy += (tvy - def.vy) * cutResp;
      def.facing = moveX >= 0 ? 1 : -1;
      def.animFrame += (isSprinting ? 0.24 : 0.19) * dtScale;
      return true;
    }
    return false;
  }

  private checkUserDefenderPenalties(
    def: GameEntity,
    qb: GameEntity | undefined,
    losX: number,
    isRunPlay: boolean,
    flightRatio: number
  ) {
    if (this.livePlayPenalty || this.state.extraPointMode) return;

    // 1. Roughing the Passer on user defender if hitting QB well after ball release
    if (qb && !qb.hasBall && !this.rtpCheckedThisPlay && this.qbReleaseTimer >= 18 && this.qbReleaseTimer <= 52) {
      const distToQb = Math.hypot(qb.x - def.x, qb.y - def.y);
      if (distToQb < 19 && (def.isDiving || Math.hypot(def.vx, def.vy) > 1.75)) {
        this.rtpCheckedThisPlay = true;
        if (Math.random() < (def.isDiving ? 0.16 : 0.035)) {
          const defAbbr = this.getDefenseTeam().abbreviation;
          const headRef = this.referees.find(r => r.role === 'REFEREE') || this.referees[0];
          this.qbReleaseTimer = 0;
          this.screenShake = Math.max(this.screenShake, 8);
          this.throwPenaltyFlag(headRef?.x ?? qb.x - 40, headRef?.y ?? qb.y, qb.x, qb.y, {
            id: `pen-rtp-${Date.now()}`,
            name: 'Roughing the Passer',
            offendingSide: 'DEFENSE',
            offendingTeamAbbr: defAbbr,
            yards: 15,
            autoFirstDown: true,
            description: `Late hit on the quarterback by ${defAbbr} #${def.jerseyNumber}. 15-yard penalty and automatic first down.`
          });
          return;
        }
      }
    }

    // 2. Defensive Pass Interference when colliding downfield early during pass flight
    if (
      !isRunPlay &&
      this.ball.isAirborne &&
      !this.ball.isFieldGoal &&
      flightRatio > 0.18 &&
      flightRatio < 0.72 &&
      !this.defHoldCheckedThisPlay
    ) {
      for (const wr of this.entities) {
        if (!this.isEligiblePassCatcher(wr) || wr.x <= losX + 18) continue;
        const d = Math.hypot(wr.x - def.x, wr.y - def.y);
        if (d < 17 && (def.isDiving || Math.hypot(def.vx, def.vy) > 1.35)) {
          this.defHoldCheckedThisPlay = true;
          if (Math.random() < (def.isDiving ? 0.15 : 0.055)) {
            const defAbbr = this.getDefenseTeam().abbreviation;
            const bj = this.referees.find(r => r.role === 'UMPIRE') || this.referees[0];
            const spotLos = Math.max(this.state.lineOfScrimmage + 2, Math.min(99, Math.round(wr.x / this.YARD_PX - 10)));
            const dpiYds = Math.max(5, spotLos - this.state.lineOfScrimmage);
            this.throwPenaltyFlag(bj?.x ?? def.x + 25, bj?.y ?? def.y, wr.x, wr.y, {
              id: `pen-dpi-${Date.now()}`,
              name: 'Defensive Pass Interference',
              offendingSide: 'DEFENSE',
              offendingTeamAbbr: defAbbr,
              yards: dpiYds,
              spotYardsFromLos: dpiYds,
              autoFirstDown: true,
              description: `${defAbbr} #${def.jerseyNumber} interfered with #${wr.jerseyNumber} before the ball arrived. Spot foul & automatic first down.`
            });
          }
          return;
        }
      }
    }
  }

  private completeReception(receiver: GameEntity) {
    // Realistic Sideline Awareness / Toe-Tap Check near the boundaries
    const nearTopOob = this.ball.targetY <= this.FIELD_TOP + 13 || receiver.y <= this.FIELD_TOP + 10;
    const nearBotOob = this.ball.targetY >= this.FIELD_BOTTOM - 13 || receiver.y >= this.FIELD_BOTTOM - 10;
    if (nearTopOob || nearBotOob) {
      const rr = receiver.playerRef?.attributes.routeRunning ?? 75;
      const awr = receiver.playerRef?.attributes.awareness ?? 75;
      const lateralDrift = Math.abs(receiver.vy);
      const toeTapProb = Math.max(0.28, Math.min(0.88, 0.56 + ((rr + awr) / 2 - 76) * 0.011 - lateralDrift * 0.07));
      const catchYard = Math.max(1, Math.min(99, Math.round(receiver.x / this.YARD_PX - 10)));
      const recLabel = receiver.playerRef ? `#${receiver.jerseyNumber} ${formatPlayerName(receiver.playerRef)}` : `${receiver.role} #${receiver.jerseyNumber}`;
      if (Math.random() > toeTapProb) {
        if (receiver.playerRef) {
          receiver.playerRef.seasonStats.targets += 1;
          receiver.playerRef.careerStats.targets += 1;
        }
        this.closeCallForNextPrePlay = {
          id: `chal-oob-${Date.now()}`,
          title: 'Challenge Sideline Catch',
          rulingOnField: `Incomplete — ${recLabel} ruled out of bounds at ${this.formatYardSpot(catchYard)}`,
          challengeTarget: 'SIDELINE_CATCH',
          benefitedUser: !this.isUserOffense(),
          prevLos: this.state.lineOfScrimmage,
          prevDown: this.state.down,
          prevDistance: this.state.distance,
          prevFirstDownLine: this.state.firstDownLine,
          prevPossession: this.state.possession,
          spotYard: this.state.lineOfScrimmage,
          overturnedYard: catchYard,
          receiverName: recLabel
        };
        this.state.activeCloseCallText = `CLOSE CALL: ${recLabel} RULED OUT OF BOUNDS AT SIDELINE`;
        audio.playIncomplete();
        this.spawnTurfBurst(receiver.x, receiver.y, '#94a3b8');
        this.addFloatingText(receiver.x, receiver.y - 26, 'OUT OF BOUNDS!', '#94a3b8');
        this.endPlay('INCOMPLETE');
        return;
      }
      this.state.activeCloseCallText = `CLOSE CALL: ${recLabel} DRAGGED BOTH FEET IN BOUNDS!`;
      receiver.y = Math.max(this.FIELD_TOP + 12, Math.min(this.FIELD_BOTTOM - 12, receiver.y));
      receiver.vy = 0;
    }

    this.ball.isAirborne = false;
    this.ball.z = 0;
    this.ball.intendedReceiver = null;
    this.playPassReceiver = receiver;
    audio.playCatch();
    receiver.hasBall = true;
    receiver.isDiving = false;
    receiver.diveTimer = 0;
    receiver.vx = Math.max(receiver.vx * 0.72, 1.4);
    receiver.vy = receiver.vy * 0.65;
    this.ball.carrier = receiver;
    this.spawnTurfBurst(receiver.x, receiver.y, '#facc15');
    this.addFloatingText(
      receiver.x,
      receiver.y - 26,
      nearTopOob || nearBotOob ? 'TOE-TAP!' : receiver.z > 4 ? 'JUMP CATCH!' : 'CAUGHT!',
      '#facc15'
    );

    if (receiver.playerRef) {
      receiver.playerRef.seasonStats.receptions += 1;
      receiver.playerRef.careerStats.receptions += 1;
      receiver.playerRef.seasonStats.targets += 1;
      receiver.playerRef.careerStats.targets += 1;
    }
    const qb = this.entities.find(e => e.role === 'QB');
    if (qb?.playerRef) {
      qb.playerRef.seasonStats.passCompletions += 1;
      qb.playerRef.careerStats.passCompletions += 1;
    }
    if (this.isUserOffense()) {
      this.userCompletions += 1;
      this.adjustMomentum(6, true);
    }
  }

  private resolvePassLanding() {
    this.ball.isAirborne = false;
    const targetRef = this.ball.intendedReceiver;
    this.ball.intendedReceiver = null;
    let closestReceiver: GameEntity | null = null;
    let minRecDist = 999;

    for (const off of this.entities.filter(e => this.isEligiblePassCatcher(e))) {
      const d = Math.hypot(off.x - this.ball.targetX, off.y - this.ball.targetY);
      if (d < minRecDist) {
        minRecDist = d;
        closestReceiver = off;
      }
    }

    let closestDefender: GameEntity | null = null;
    let minDefDist = 999;
    for (const def of this.entities.filter(e => e.team === 'DEFENSE')) {
      const d = Math.hypot(def.x - this.ball.targetX, def.y - this.ball.targetY);
      if (d < minDefDist) {
        minDefDist = d;
        closestDefender = def;
      }
    }

    // Defensive Pass Interference: defender makes contact with an eligible receiver while the ball is in the air
    const intendedRec = targetRef;
    if (
      intendedRec &&
      closestDefender &&
      closestDefender !== intendedRec &&
      !this.livePlayPenalty
    ) {
      const recDefDist = Math.hypot(intendedRec.x - closestDefender.x, intendedRec.y - closestDefender.y);
      const defToBall = Math.hypot(closestDefender.x - this.ball.targetX, closestDefender.y - this.ball.targetY);
      const recToBall = Math.hypot(intendedRec.x - this.ball.targetX, intendedRec.y - this.ball.targetY);
      // Contact with receiver, and defender not making a clean play on the ball itself
      if (recDefDist < 24 && defToBall > recToBall + 14 && Math.random() < 0.055) {
        const defAbbr = this.getDefenseTeam().abbreviation;
        const headRef = this.referees.find(r => r.role === 'REFEREE') || this.referees[0];
        this.throwPenaltyFlag(headRef?.x ?? intendedRec.x - 30, headRef?.y ?? intendedRec.y, intendedRec.x, intendedRec.y, {
          id: `pen-dpi-${Date.now()}`,
          name: 'Defensive Pass Interference',
          offendingSide: 'DEFENSE',
          offendingTeamAbbr: defAbbr,
          yards: 15,
          autoFirstDown: true,
          spotYardsFromLos: 15,
          description: `${defAbbr} #${closestDefender.jerseyNumber} interfered with #${intendedRec.jerseyNumber} downfield. 15-yard penalty & automatic first down.`
        });
        this.endPlay('INCOMPLETE');
        return;
      }
    }

    if (this.state.selectedPlay.isAlwaysWorks && (targetRef || closestReceiver)) {
      this.completeReception(targetRef || closestReceiver!);
      return;
    }

    const cthStat = closestReceiver?.playerRef?.attributes.catching ?? 76;
    const recJumpAttr = closestReceiver?.playerRef?.attributes.jumping ?? 76;
    const defJumpAttr = closestDefender?.playerRef?.attributes.jumping ?? 76;
    const covStat = closestDefender?.playerRef?.attributes.coverage ?? 78;

    const defCatchAttr = closestDefender?.playerRef?.attributes.catching ?? 70;
    const recAirBonus = closestReceiver && (closestReceiver.z > 4 || closestReceiver.isDiving)
      ? 9 + Math.round((recJumpAttr - 70) * 0.22)
      : 0;
    const defJumpBonus = closestDefender && (closestDefender.z > 4 || closestDefender.isDiving)
      ? 10 + Math.round((defJumpAttr - 70) * 0.24)
      : 0;

    // True physical arm catch reach (~1.15 - 1.7 yards depending on catching & dive/jump, never 2.5 yards!)
    const catchReach = 32 + Math.max(0, Math.round((cthStat - 72) * 0.28)) + recAirBonus;

    const isUserDefending = !this.isUserOffense();
    const isUserActiveContester = Boolean(isUserDefending && closestDefender && closestDefender === this.activeDefender);
    const isBallHawk = Boolean(closestDefender?.isBallHawking);
    const userTimedPlay =
      isUserActiveContester &&
      closestDefender &&
      (closestDefender.z > 0 ||
        closestDefender.isDiving ||
        closestDefender.isBallHawking ||
        Math.hypot(closestDefender.vx, closestDefender.vy) > 1.4);
    const userSkillReach = isBallHawk
      ? 18 + Math.max(0, Math.round((covStat - 74) * 0.35))
      : userTimedPlay
        ? 10 + Math.max(0, Math.round((covStat - 74) * 0.22))
        : isUserActiveContester
          ? 4
          : 0;

    // 1. Clear interception when defender undercuts/beats receiver cleanly to the ball
    if (
      closestDefender &&
      minDefDist < (isBallHawk ? 40 : 28) + defJumpBonus + userSkillReach &&
      (!closestReceiver || minDefDist + (isBallHawk ? 10 : userTimedPlay ? 5 : 8) < minRecDist + (userTimedPlay ? 6 : 0))
    ) {
      if (targetRef?.playerRef) {
        targetRef.playerRef.seasonStats.targets += 1;
        targetRef.playerRef.careerStats.targets += 1;
      }
      this.interceptorRef = closestDefender;
      this.addFloatingText(closestDefender.x, closestDefender.y - 32, 'INTERCEPTION! 🎯', '#38bdf8');
      this.endPlay('INTERCEPTION');
      return;
    }

    // 2. Receiver is within physical catching reach
    if (closestReceiver && minRecDist <= catchReach) {
      const isContested = Boolean(closestDefender && minDefDist < 30 + defJumpBonus + Math.round(userSkillReach * 0.6));

      if (isContested && closestDefender) {
        // Defender breaks up or contests catch based on coverage vs receiver catching + pass lob hangtime + timed user leap
        const lobPenalty = this.ball.passType === 'LOB' ? 0.09 : 0;
        const userLeapBonus = userTimedPlay ? 0.16 : 0;
        const pbuChance = Math.max(0.22, Math.min(0.80, 0.36 + (covStat - cthStat) * 0.011 + lobPenalty + userLeapBonus));

        if (Math.random() < pbuChance) {
          if (targetRef?.playerRef) {
            targetRef.playerRef.seasonStats.targets += 1;
            targetRef.playerRef.careerStats.targets += 1;
          }
          // Defensive Pass Interference check on overly tight contact preventing catch
          if (
            !this.livePlayPenalty &&
            !this.state.extraPointMode &&
            minDefDist < 23 &&
            Math.random() < (covStat < cthStat ? 0.045 : 0.022)
          ) {
            const defAbbr = this.getDefenseTeam().abbreviation;
            const bj = this.referees.find(r => r.role === 'UMPIRE') || this.referees[0];
            const spotLos = Math.max(this.state.lineOfScrimmage + 2, Math.min(99, Math.round(this.ball.targetX / this.YARD_PX - 10)));
            const dpiYds = Math.max(5, spotLos - this.state.lineOfScrimmage);
            this.throwPenaltyFlag(bj?.x ?? closestDefender.x + 25, bj?.y ?? closestDefender.y, closestDefender.x, closestDefender.y, {
              id: `pen-dpi-${Date.now()}`,
              name: 'Defensive Pass Interference',
              offendingSide: 'DEFENSE',
              offendingTeamAbbr: defAbbr,
              yards: dpiYds,
              spotYardsFromLos: dpiYds,
              autoFirstDown: true,
              description: `${defAbbr} #${closestDefender.jerseyNumber} interfered downfield before the ball arrived. Spot foul & automatic first down.`
            });
            this.endPlay('INCOMPLETE');
            return;
          }

          // Tipped interception when defender blankets receiver or user times a Ball-Hawk jump
          const qbEnt = this.entities.find(e => e.role === 'QB');
          const qbVision = qbEnt?.playerRef?.attributes.vision ?? 76;
          const visionIntCut = Math.max(0, (qbVision - 75) * 0.003);
          const pickRollBonus = (isBallHawk ? 0.44 : userTimedPlay ? 0.20 : 0) + Math.max(0, (defCatchAttr - 70) * 0.004);
          if (
            minDefDist < (isBallHawk ? 36 : userTimedPlay ? 26 : 19) &&
            Math.random() < Math.max(0.08, Math.min(0.75, (isBallHawk ? 0.48 : 0.20) + pickRollBonus - visionIntCut))
          ) {
            this.interceptorRef = closestDefender;
            this.addFloatingText(closestDefender.x, closestDefender.y - 32, 'BALL-HAWK PICK! 🦅', '#38bdf8');
            this.endPlay('INTERCEPTION');
            return;
          }
          this.spawnTurfBurst(this.ball.targetX, this.ball.targetY, '#38bdf8');
          this.addFloatingText(
            this.ball.targetX,
            this.ball.targetY - 26,
            minDefDist < 18 ? 'SWAT! PBU' : 'JARRED LOOSE!',
            '#38bdf8'
          );
          this.endPlay('INCOMPLETE');
          return;
        }
      }

      // Realistic Catch Security vs Drops
      const env = this.getEnv();
      const stretchRatio = Math.max(0, (minRecDist - 14) / Math.max(12, catchReach - 14));
      const gripMitigation = this.state.ballStyle === 'SNOW_GRIP' ? 0.5 : 1.0;
      const weatherDropPen =
        (env.rainIntensity * 0.075 + (env.fieldCondition === 'FROZEN' ? 0.055 : 0)) * gripMitigation;
      const bulletDropPen = this.ball.passType === 'BULLET' && minRecDist > 16 ? 0.045 : 0;
      const contestedPen = isContested ? 0.14 : 0;
      const skillSafety = (cthStat - 75) * 0.0045;

      const rawDropChance = 0.03 + stretchRatio * 0.19 + weatherDropPen + bulletDropPen + contestedPen - skillSafety;
      const dropChance = Math.max(0.015, Math.min(0.45, rawDropChance));

      if (Math.random() < dropChance) {
        if (targetRef?.playerRef) {
          targetRef.playerRef.seasonStats.targets += 1;
          targetRef.playerRef.careerStats.targets += 1;
        }
        if (closestReceiver.playerRef) {
          closestReceiver.playerRef.seasonStats.drops += 1;
          closestReceiver.playerRef.careerStats.drops += 1;
        }
        audio.playIncomplete();
        this.spawnTurfBurst(closestReceiver.x, closestReceiver.y, '#fb923c');
        this.addFloatingText(closestReceiver.x, closestReceiver.y - 26, 'DROPPED!', '#fb923c');
        this.endPlay('INCOMPLETE');
        return;
      }

      this.completeReception(closestReceiver);
      return;
    }

    // 3. Ball thrown off target out of receiver reach
    if (closestDefender && minDefDist < 32 + defJumpBonus) {
      if (targetRef?.playerRef) {
        targetRef.playerRef.seasonStats.targets += 1;
        targetRef.playerRef.careerStats.targets += 1;
      }
      this.interceptorRef = closestDefender;
      this.endPlay('INTERCEPTION');
      return;
    }

    if (targetRef?.playerRef) {
      targetRef.playerRef.seasonStats.targets += 1;
      targetRef.playerRef.careerStats.targets += 1;
    }
    if (closestReceiver && minRecDist <= 74) {
      this.addFloatingText(this.ball.targetX, this.ball.targetY - 22, 'OUT OF REACH', '#94a3b8');
    }
    this.endPlay('INCOMPLETE');
  }

  private recomputePullBackTarget() {
    const qb = this.entities.find(e => e.role === 'QB');
    if (!qb) return;

    const rawPullX = Math.max(0, this.aimAnchorX - this.aimDragX);
    const rawPullY = this.aimAnchorY - this.aimDragY;

    const sensX = Math.max(4.4, this.canvas.width / 170);
    const sensY = 2.75;
    let throwDistX = Math.max(16, rawPullX * sensX);
    let throwDistY = rawPullY * sensY;

    const maxRangePx = this.getMaxThrowRangePx(qb);
    const rawDist = Math.hypot(throwDistX, throwDistY);
    if (rawDist > maxRangePx && rawDist > 1) {
      const scale = maxRangePx / rawDist;
      throwDistX *= scale;
      throwDistY *= scale;
      this.aimAtMaxRange = true;
      this.aimDragX = this.aimAnchorX - throwDistX / sensX;
      this.aimDragY = this.aimAnchorY - throwDistY / sensY;
    } else {
      this.aimAtMaxRange = false;
    }

    this.aimTargetX = Math.max(qb.x + 14, Math.min(this.FIELD_WIDTH_YARDS * this.YARD_PX - 12, qb.x + throwDistX));
    this.aimTargetY = Math.max(this.FIELD_TOP + 12, Math.min(this.FIELD_BOTTOM - 12, qb.y + throwDistY));

    // High-accuracy QBs enjoy wider route-lead snap recognition & subtle stride leading
    const accStat = qb.playerRef?.attributes.throwAccuracy ?? 76;
    const lockRadius = 34 + Math.max(0, (accStat - 68) * 0.48);
    let best: GameEntity | null = null;
    let bestDist = lockRadius;
    for (const off of this.entities.filter(e => this.isEligiblePassCatcher(e))) {
      const leadX = off.x + off.vx * 12;
      const leadY = off.y + off.vy * 12;
      const d = Math.hypot(leadX - this.aimTargetX, leadY - this.aimTargetY);
      if (d < bestDist) {
        bestDist = d;
        best = off;
      }
    }
    this.aimLockedReceiver = best;
    if (best && accStat >= 84) {
      const leadX = Math.max(qb.x + 14, Math.min(this.FIELD_WIDTH_YARDS * this.YARD_PX - 12, best.x + best.vx * 12));
      const leadY = Math.max(this.FIELD_TOP + 12, Math.min(this.FIELD_BOTTOM - 12, best.y + best.vy * 12));
      const assistBlend = Math.min(0.45, (accStat - 80) * 0.022);
      this.aimTargetX += (leadX - this.aimTargetX) * assistBlend;
      this.aimTargetY += (leadY - this.aimTargetY) * assistBlend;
    }
  }

  private spawnTurfBurst(x: number, y: number, color: string) {
    for (let i = 0; i < 8; i++) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 4,
        vy: -Math.random() * 3 - 0.5,
        life: 18 + Math.random() * 10,
        maxLife: 28,
        color,
        size: 3
      });
    }
  }

  private spawnCelebrationBurst(x: number, y: number) {
    const colors = ['#facc15', '#38bdf8', '#4ade80', '#f43f5e', '#ffffff'];
    for (let i = 0; i < 28; i++) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 7,
        vy: -Math.random() * 6 - 1,
        life: 35 + Math.random() * 20,
        maxLife: 55,
        color: colors[i % colors.length],
        size: 4
      });
    }
  }

  private addFloatingText(x: number, y: number, text: string, color: string) {
    this.floatingTexts.push({ x, y, text, color, life: 55, maxLife: 55 });
  }

  private updateEnvironment(safeDt: number) {
    const env = this.getEnv();
    this.envElapsed += safeDt;
    const isDome = this.state.stadiumType === 'MODERN_DOME';

    // Dynamic atmospheric oscillation during active matches
    if (this.state.weather === 'RAIN') {
      const squallWave = 0.74 + Math.sin(this.envElapsed * 0.22) * 0.18 + Math.cos(this.envElapsed * 0.09) * 0.08;
      env.rainIntensity = Math.max(0.48, Math.min(1, squallWave));
      env.fogDensity = Math.max(0.20, Math.min(0.46, 0.22 + env.rainIntensity * 0.21));
      env.windSpeedMph = Math.round(Math.max(8, Math.min(24, 13 + Math.sin(this.envElapsed * 0.28) * 5 + env.rainIntensity * 3)));

      // Outdoor grass wears into muddy conditions later in rainstorms
      if (this.state.quarter >= 3 && this.state.stadiumType !== 'MODERN_DOME' && env.rainIntensity > 0.78) {
        env.fieldCondition = 'MUDDY';
        env.turfGrip = 0.79;
      } else {
        env.fieldCondition = this.state.stadiumType === 'SMALL_TOWN' ? 'MUDDY' : 'WET_SLIPPERY';
        env.turfGrip = env.fieldCondition === 'MUDDY' ? 0.80 : 0.84;
      }

      if (env.lightningFlash > 0) {
        env.lightningFlash = Math.max(0, env.lightningFlash - safeDt * 2.8);
      }
      this.nextLightningTimer -= safeDt;
      if (this.nextLightningTimer <= 0) {
        if (env.rainIntensity > 0.76) {
          env.lightningFlash = 0.85;
        }
        this.nextLightningTimer = 8 + Math.random() * 14;
      }
    } else if (this.state.weather === 'FOG') {
      const fogWave = 0.65 + Math.sin(this.envElapsed * 0.17) * 0.14 + Math.cos(this.envElapsed * 0.07) * 0.05;
      env.fogDensity = Math.max(0.48, Math.min(0.84, fogWave));
      env.windSpeedMph = Math.round(Math.max(2, 4 + Math.sin(this.envElapsed * 0.2) * 2));
    } else if (this.state.weather === 'SNOW' || (this.state.stadiumType === 'SNOW_COLISEUM' && (this.state.weather === 'CLEAR' || this.state.weather === 'CLOUDY'))) {
      env.fogDensity = Math.max(0.24, Math.min(0.54, 0.34 + Math.sin(this.envElapsed * 0.18) * 0.12));
      env.windSpeedMph = Math.round(Math.max(6, 12 + Math.sin(this.envElapsed * 0.25) * 4));
    } else if (this.state.weather === 'WINDY') {
      env.windSpeedMph = Math.round(Math.max(14, Math.min(25, 19 + Math.sin(this.envElapsed * 0.34) * 5)));
    } else if (!isDome && (this.state.weather === 'CLOUDY' || this.state.weather === 'NIGHT')) {
      const baseFog = this.state.weather === 'NIGHT' ? 0.17 : this.state.stadiumType === 'SMALL_TOWN' ? 0.24 : 0.14;
      env.fogDensity = Math.max(0.08, Math.min(0.32, baseFog + Math.sin(this.envElapsed * 0.15) * 0.06));
      env.windSpeedMph = Math.round(Math.max(2, 6 + Math.sin(this.envElapsed * 0.21) * 3));
    }

    env.visibilityPct = Math.round(Math.max(38, Math.min(100, 100 - env.fogDensity * 66 - env.rainIntensity * 14)));

    // Track ball focus in viewport percentage for atmospheric fog spotlight
    const focusScreenX = Math.max(0, Math.min(this.canvas.width, this.ball.x - this.cameraX));
    const focusScreenY = Math.max(0, Math.min(this.canvas.height, this.ball.y - this.ball.z));
    env.ballFocusPctX = Number(((focusScreenX / Math.max(1, this.canvas.width)) * 100).toFixed(1));
    env.ballFocusPctY = Number(((focusScreenY / Math.max(1, this.canvas.height)) * 100).toFixed(1));

    // Update precipitation / wind streaks
    const windShift = (env.windSpeedMph / 18) * env.windDirection;
    const isRain = this.state.weather === 'RAIN';
    const isWindy = this.state.weather === 'WINDY';

    for (const p of this.weatherParticles) {
      if (isRain) {
        const intensityScale = 0.78 + env.rainIntensity * 0.35;
        p.y += p.speed * intensityScale;
        p.x += windShift * (p.layer === 1 ? 3.8 : 2.6);
        if (p.y > this.FIELD_TOP + 20 && p.y < this.FIELD_BOTTOM && Math.random() < 0.065 * env.rainIntensity && this.rainSplashes.length < 48) {
          this.rainSplashes.push({
            x: this.cameraX + (p.x % Math.max(1, this.canvas.width)),
            y: p.y,
            radius: 1.5,
            maxRadius: 6 + Math.random() * 5,
            alpha: 0.42 * env.rainIntensity
          });
        }
      } else if (isWindy) {
        p.x += env.windDirection * p.speed;
        p.y += Math.sin(this.envElapsed * 3 + p.driftOffset) * 0.8 + 0.4;
      } else {
        p.y += p.speed;
        p.x += Math.sin(this.envElapsed * 2.2 + p.driftOffset) * 0.7 + windShift * 1.1;
      }

      if (p.y > this.canvas.height + 12) {
        p.y = -12;
        p.x = Math.random() * (this.canvas.width + 240);
      }
      if (p.x < -80) p.x = this.canvas.width + 40;
      if (p.x > this.canvas.width + 260) p.x = -40;
    }

    // Update rain splashes on turf
    for (let i = this.rainSplashes.length - 1; i >= 0; i--) {
      const sp = this.rainSplashes[i];
      sp.radius += 0.45;
      sp.alpha -= 0.032;
      if (sp.alpha <= 0 || sp.radius >= sp.maxRadius) {
        this.rainSplashes.splice(i, 1);
      }
    }

    // Update drifting fog banks
    for (const bank of this.fogBanks) {
      const windDrift = env.windDirection * (0.25 + (env.windSpeedMph / 25) * 0.9);
      bank.x += bank.speed * (windDrift >= 0 ? 1 : -1) + windDrift * 0.35;
      if (bank.x > this.canvas.width + bank.width * 0.7) {
        bank.x = -bank.width * 0.7;
      } else if (bank.x < -bank.width * 0.7) {
        bank.x = this.canvas.width + bank.width * 0.7;
      }
    }
  }

  // --- RENDERING ENGINE ---
  public render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    const pb = this.replayPlayback?.active ? this.replayPlayback : null;
    if (pb && pb.frames.length > 0) {
      const frame = pb.frames[Math.min(pb.frames.length - 1, Math.max(0, Math.floor(pb.cursor)))];
      const origCameraX = this.cameraX;
      const origEntities = this.entities;
      const origReferees = this.referees;
      const origPenaltyFlag = this.penaltyFlag;
      const origSpikedBall = this.spikedBall;
      const origBall = {
        x: this.ball.x,
        y: this.ball.y,
        z: this.ball.z,
        rotAngle: this.ball.rotAngle,
        spiralPhase: this.ball.spiralPhase,
        isAirborne: this.ball.isAirborne,
        isFieldGoal: this.ball.isFieldGoal,
        isLooseFumble: this.ball.isLooseFumble,
        passType: this.ball.passType,
        trailHistory: this.ball.trailHistory
      };

      try {
        this.cameraX = frame.cameraX;
        this.entities = frame.entities;
        this.referees = frame.referees;
        this.penaltyFlag = frame.penaltyFlag;
        this.spikedBall = frame.spikedBall;
        this.ball.x = frame.ball.x;
        this.ball.y = frame.ball.y;
        this.ball.z = frame.ball.z;
        this.ball.rotAngle = frame.ball.rotAngle;
        this.ball.spiralPhase = frame.ball.spiralPhase;
        this.ball.isAirborne = frame.ball.isAirborne;
        this.ball.isFieldGoal = frame.ball.isFieldGoal;
        this.ball.isLooseFumble = frame.ball.isLooseFumble;
        this.ball.passType = frame.ball.passType;
        this.ball.trailHistory = frame.ball.trailHistory;

        const flipView = this.isFlippedSide();
        ctx.save();
        ctx.save();
        if (flipView) {
          ctx.translate(this.canvas.width, 0);
          ctx.scale(-1, 1);
        }
        ctx.translate(-this.cameraX, 0);
        this.drawStadiumAndField();
        this.drawFlagsAndChains();
        this.drawReferees();
        const sortedReplayEntities = [...this.entities].sort((a, b) => a.y - b.y);
        for (const entity of sortedReplayEntities) {
          this.drawPlayerSprite(entity);
        }
        this.drawFootball();
        ctx.restore();

        this.drawWeather();
        this.drawReplayOverlay(pb);
        ctx.restore();
      } finally {
        this.cameraX = origCameraX;
        this.entities = origEntities;
        this.referees = origReferees;
        this.penaltyFlag = origPenaltyFlag;
        this.spikedBall = origSpikedBall;
        this.ball.x = origBall.x;
        this.ball.y = origBall.y;
        this.ball.z = origBall.z;
        this.ball.rotAngle = origBall.rotAngle;
        this.ball.spiralPhase = origBall.spiralPhase;
        this.ball.isAirborne = origBall.isAirborne;
        this.ball.isFieldGoal = origBall.isFieldGoal;
        this.ball.isLooseFumble = origBall.isLooseFumble;
        this.ball.passType = origBall.passType;
        this.ball.trailHistory = origBall.trailHistory;
      }
      return;
    }

    const flipView = this.isFlippedSide();
    ctx.save();
    if (this.screenShake > 0) {
      const sx = (Math.random() - 0.5) * this.screenShake;
      const sy = (Math.random() - 0.5) * this.screenShake;
      ctx.translate(sx, sy);
    }

    ctx.save();
    if (flipView) {
      ctx.translate(this.canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.translate(-this.cameraX, 0);

    this.drawStadiumAndField();

    if (this.isDrawingCustomRoutes && this.isUserOffense()) {
      this.drawCustomRouteCanvasOverlay();
    } else if (this.isDesigningDefense && !this.isUserOffense()) {
      this.drawDefenseDesignerOverlay(true);
    } else if (this.state.phase === 'PRE_PLAY' && this.isUserOffense()) {
      this.drawRoutePreviews();
      this.drawPrePlayRbRunCue();
    } else if (this.state.phase === 'PRE_PLAY' && !this.isUserOffense()) {
      this.drawDefenseDesignerOverlay(false);
    }

    if (this.state.phase === 'PLAY_ACTIVE' && this.isUserOffense() && this.ball.carrier?.role === 'QB') {
      const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
      if (this.ball.carrier.x <= losX + 18) {
        this.drawPassingReticleAndHotkeys();
      }
    } else if (
      this.state.phase === 'PLAY_ACTIVE' &&
      !this.isUserOffense() &&
      this.ball.isAirborne &&
      !this.ball.isFieldGoal &&
      !this.ball.isPunt &&
      !this.ball.isKickoff
    ) {
      this.drawDefensePassTargetIndicator();
    }

    this.drawFlagsAndChains();
    this.drawReferees();

    const sortedEntities = [...this.entities].sort((a, b) => a.y - b.y);
    for (const entity of sortedEntities) {
      this.drawPlayerSprite(entity);
    }

    this.drawFootball();
    this.drawParticlesAndText();

    ctx.restore();

    this.drawWeather();

    if (this.state.phase === 'KICK_METER') {
      this.drawKickMeter();
    }

    this.drawBroadcastHUD();
    this.drawOnFieldPlayClock();

    ctx.restore();
  }

  private drawReplayOverlay(pb: NonNullable<FootballGameEngine['replayPlayback']>) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const isBooth = pb.mode === 'BOOTH_REVIEW';

    ctx.save();
    // Broadcast vignette + subtle scanline frame
    ctx.strokeStyle = isBooth ? 'rgba(244, 63, 94, 0.72)' : 'rgba(250, 204, 21, 0.72)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    // Subtle film tint
    ctx.fillStyle = isBooth ? 'rgba(15, 23, 42, 0.14)' : 'rgba(7, 11, 20, 0.08)';
    ctx.fillRect(0, 0, w, h);

    // Top-left broadcast tape tag
    const tagW = Math.min(340, w - 32);
    ctx.fillStyle = 'rgba(7, 11, 20, 0.9)';
    ctx.fillRect(14, 14, tagW, 30);
    ctx.strokeStyle = isBooth ? '#f43f5e' : '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, tagW, 30);

    ctx.fillStyle = isBooth ? '#fb7185' : '#facc15';
    ctx.font = 'bold 9px "Press Start 2P", monospace';
    ctx.textAlign = 'left';
    const speedText = `${pb.speed < 0.85 ? pb.speed.toFixed(2).replace(/0$/, '') : '1.0'}X`;
    ctx.fillText(`${isBooth ? 'BOOTH REVIEW' : 'INSTANT REPLAY'} · ${speedText}`, 24, 33);

    // Bottom progress bar
    const progress = pb.cursor / Math.max(1, pb.frames.length - 1);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.fillRect(14, h - 14, w - 28, 4);
    ctx.fillStyle = isBooth ? '#f43f5e' : '#facc15';
    ctx.fillRect(14, h - 14, (w - 28) * Math.min(1, Math.max(0, progress)), 4);
    ctx.restore();
  }

  private formatYardSpot(yard: number): string {
    if (yard === 50) return '50';
    return yard < 50 ? `OWN ${yard}` : `OPP ${100 - yard}`;
  }

  private setRefSignal(sig: 'NONE' | 'PENALTY' | 'TD' | 'FIRST_DOWN' | 'INCOMPLETE' | 'REVIEW' | 'SAFETY') {
    const headRef = this.referees.find(r => r.role === 'REFEREE') || this.referees[0];
    if (headRef) {
      headRef.signal = sig;
      headRef.signalTimer = 110;
    }
    if (sig === 'TD' || sig === 'FIRST_DOWN') {
      const bj = this.referees.find(r => r.role === 'UMPIRE');
      if (bj) {
        bj.signal = sig;
        bj.signalTimer = 110;
      }
    }
  }

  private drawDefensePassTargetIndicator() {
    const ctx = this.ctx;
    const tx = this.ball.targetX;
    const ty = this.ball.targetY;
    const pulse = 1 + Math.sin(performance.now() * 0.015) * 0.14;

    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(this.ball.x, this.ball.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.beginPath();
    ctx.ellipse(tx, ty, 24 * pulse, 13 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(tx, ty, 24 * pulse, 13 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (this.activeDefender && Math.hypot(this.activeDefender.x - tx, this.activeDefender.y - ty) < 175) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
      ctx.fillRect(tx - 34, ty - 28, 68, 13);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.strokeRect(tx - 34, ty - 28, 68, 13);
      ctx.fillStyle = '#7dd3fc';
      ctx.font = 'bold 7px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.save();
      ctx.translate(tx, ty - 19);
      if (this.isFlippedSide()) ctx.scale(-1, 1);
      ctx.fillText('PICK / LEAP', 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  private throwPenaltyFlag(
    originX: number,
    originY: number,
    targetX: number,
    targetY: number,
    penalty: PenaltyInfo
  ) {
    if (!penalty.isDeadBall && this.state.phase !== 'PLAY_ACTIVE') return;
    // Two penalties can legally land on the same play — queue the second one instead of overwriting or stacking a third
    if (this.livePlayPenalty) {
      if (this.secondaryLivePenalty) return;
      this.secondaryLivePenalty = penalty;
    } else {
      this.livePlayPenalty = penalty;
    }
    const offendedIsUser =
      (penalty.offendingSide === 'DEFENSE' && this.isUserOffense()) ||
      (penalty.offendingSide === 'OFFENSE' && !this.isUserOffense());
    const sideLabel = offendedIsUser ? `ON ${penalty.offendingTeamAbbr} (OPPONENT)` : `ON ${penalty.offendingTeamAbbr} (YOUR TEAM)`;
    this.state.activePenaltyText = `FLAG ${sideLabel} · ${penalty.name.toUpperCase()}`;
    this.setRefSignal('PENALTY');
    audio.playPenaltyFlag();
    this.addFloatingText(targetX, targetY - 34, `FLAG! ${penalty.name.toUpperCase()}`, '#facc15');
    this.penaltyFlag = {
      x: originX,
      y: originY,
      z: 18,
      vx: (targetX - originX) / 22,
      vy: (targetY - originY) / 22,
      vz: 4.5,
      active: true
    };
  }

  private triggerPreSnapDeadBallPenalty(penalty: PenaltyInfo) {
    if (this.playTimeoutId) {
      clearTimeout(this.playTimeoutId);
      this.playTimeoutId = null;
    }
    const offAbbr = penalty.offendingTeamAbbr;
    const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    const headRef = this.referees.find(r => r.role === 'REFEREE') || this.referees[0];
    this.throwPenaltyFlag(headRef?.x ?? losX - 50, headRef?.y ?? 200, losX, 230, penalty);
    this.livePlayPenalty = null;

    const newLos = Math.max(1, this.state.lineOfScrimmage - penalty.yards);
    const backedUp = this.state.lineOfScrimmage - newLos;
    this.state.lineOfScrimmage = newLos;
    this.state.distance = Math.min(100 - newLos, this.state.distance + backedUp);
    this.state.firstDownLine = Math.min(100, newLos + this.state.distance);
    this.state.playClock = 25;
    this.state.phase = 'TACKLE';
    this.state.lastPlayResultText = `PENALTY: ${penalty.name.toUpperCase()} (${offAbbr}) · -${backedUp} YDS`;
    this.emitState();

    this.scheduleNext(() => {
      this.state.activePenaltyText = null;
      this.state.phase = 'PRE_PLAY';
      this.setupEntities();
      this.emitState();
    }, 1550);
  }

  private shouldCpuAcceptPenalty(
    pen: PenaltyInfo,
    outcome: NonNullable<FootballGameEngine['pendingPlayOutcome']>
  ): boolean {
    if (outcome.result === 'TOUCHDOWN' && pen.offendingSide === 'OFFENSE') return true;
    if (outcome.result === 'INTERCEPTION' && pen.offendingSide === 'OFFENSE') return false;
    if (pen.offendingSide === 'DEFENSE') {
      // CPU Offense deciding whether to accept defensive foul or keep play
      if (outcome.yardsGained >= pen.yards && (outcome.newSpotYard >= outcome.prevFirstDownLine || !pen.autoFirstDown)) {
        return false;
      }
      return true;
    } else {
      // CPU Defense deciding whether to accept offensive foul (push back) or keep sack/stop/loss
      if (outcome.result === 'INCOMPLETE' && outcome.prevDown === 4) return false;
      if (outcome.yardsGained <= -pen.yards) return false;
      return true;
    }
  }

  public resolvePenaltyDecision(accept: boolean) {
    const pen = this.state.pendingPenalty;
    const outcome = this.pendingPlayOutcome;
    if (!pen || !outcome) return;

    if (this.playTimeoutId) {
      clearTimeout(this.playTimeoutId);
      this.playTimeoutId = null;
    }

    const queuedSecondPenalty = this.secondaryLivePenalty;
    this.secondaryLivePenalty = null;
    this.state.pendingPenalty = null;
    this.state.activePenaltyText = null;
    this.pendingPlayOutcome = null;
    audio.playWhistle();

    // Offsetting fouls on opposite sides replay the down from the previous line of scrimmage
    if (queuedSecondPenalty && queuedSecondPenalty.offendingSide !== pen.offendingSide) {
      this.livePlayPenalty = null;
      this.state.lineOfScrimmage = outcome.prevLos;
      this.state.down = outcome.prevDown;
      this.state.distance = outcome.prevDistance;
      this.state.firstDownLine = outcome.prevFirstDownLine;
      this.state.possession = outcome.prevPossession;
      this.state.lastPlayResultText = `OFFSETTING PENALTIES (${pen.name.toUpperCase()} & ${queuedSecondPenalty.name.toUpperCase()}) — REPLAY ${outcome.prevDown}`;
      this.state.phase = 'PRE_PLAY';
      this.setupEntities();
      this.emitState();
      return;
    }

    if (!accept) {
      if (queuedSecondPenalty) {
        // First penalty was declined — present or resolve the second penalty on the same team cleanly
        const userOnOffense = this.isUserOffense();
        const secondOffendedIsUser =
          (queuedSecondPenalty.offendingSide === 'DEFENSE' && userOnOffense) ||
          (queuedSecondPenalty.offendingSide === 'OFFENSE' && !userOnOffense);
        this.pendingPlayOutcome = outcome;
        if (secondOffendedIsUser) {
          this.state.pendingPenalty = queuedSecondPenalty;
          this.state.phase = 'PENALTY_CHOICE';
          this.state.lastPlayResultText = `2ND PENALTY: ${queuedSecondPenalty.name.toUpperCase()} (${queuedSecondPenalty.offendingTeamAbbr})`;
          this.emitState();
          return;
        } else {
          const acceptSecond = this.shouldCpuAcceptPenalty(queuedSecondPenalty, outcome);
          this.state.pendingPenalty = queuedSecondPenalty;
          this.resolvePenaltyDecision(acceptSecond);
          return;
        }
      }
      this.state.lastPlayResultText = `${pen.name.toUpperCase()} DECLINED`;
      this.livePlayPenalty = null;
      this.state.extraPointMode = outcome.wasTwoPt ? 'TWO_PT' : null;
      this.state.phase = 'PLAY_ACTIVE';
      this.endPlay(outcome.result, outcome.yardsGained);
      return;
    }

    // Apply accepted penalty from previous Line of Scrimmage
    this.state.lineOfScrimmage = outcome.prevLos;
    this.state.down = outcome.prevDown;
    this.state.distance = outcome.prevDistance;
    this.state.firstDownLine = outcome.prevFirstDownLine;
    this.state.possession = outcome.prevPossession;

    if (pen.offendingSide === 'DEFENSE') {
      const gained = pen.spotYardsFromLos ?? pen.yards;
      const nextLos = Math.min(99, outcome.prevLos + gained);
      const actualGain = nextLos - outcome.prevLos;
      this.state.lineOfScrimmage = nextLos;

      if (pen.autoFirstDown || nextLos >= outcome.prevFirstDownLine) {
        this.state.down = 1;
        this.state.distance = Math.min(10, 100 - nextLos);
        this.state.firstDownLine = Math.min(100, nextLos + 10);
        audio.playFirstDown();
      } else {
        this.state.distance = Math.max(1, outcome.prevDistance - actualGain);
      }
      this.state.lastPlayResultText = `PENALTY ACCEPTED: ${pen.name.toUpperCase()} (+${actualGain} YDS${pen.autoFirstDown ? ' · 1ST DOWN' : ''})`;
    } else {
      if (pen.isEndzoneSafety) {
        this.livePlayPenalty = null;
        this.handleSafety(
          outcome.prevPossession === 'HOME' ? 'AWAY' : 'HOME',
          'INTENTIONAL GROUNDING IN ENDZONE — SAFETY!'
        );
        return;
      }
      const nextLos = Math.max(1, outcome.prevLos - pen.yards);
      const actualLoss = outcome.prevLos - nextLos;
      this.state.lineOfScrimmage = nextLos;
      if (pen.lossOfDown) {
        if (outcome.prevDown >= 4) {
          this.state.down = 4;
          this.livePlayPenalty = null;
          this.state.lastPlayResultText = 'PENALTY TURNOVER ON DOWNS!';
          this.emitState();
          this.scheduleNext(() => {
            if (this.state.timeRemaining <= 0 && this.checkClockEnd()) return;
            this.switchPossession(Math.max(1, Math.min(99, 100 - nextLos)));
          }, 1500);
          return;
        }
        this.state.down = outcome.prevDown + 1;
      }
      this.state.distance = Math.min(100 - nextLos, outcome.prevDistance + actualLoss);
      this.state.firstDownLine = Math.min(100, nextLos + this.state.distance);
      this.state.lastPlayResultText = `PENALTY ACCEPTED: ${pen.name.toUpperCase()} (-${actualLoss} YDS${pen.lossOfDown ? ' · LOSS OF DOWN' : ''})`;
    }

    this.livePlayPenalty = null;
    this.state.phase = 'PRE_PLAY';
    if (pen.offendingSide === 'OFFENSE' && this.state.timeRemaining <= 0 && this.checkClockEnd()) {
      return;
    }
    this.setupEntities();
    this.emitState();
  }

  public throwChallengeFlag(): boolean {
    const ch = this.state.challengeablePlay;
    if (this.state.phase !== 'PRE_PLAY' || !ch) return false;
    const challengesLeft = this.state.userChallengesLeft ?? 2;
    const userTimeouts = this.state.isUserHome ? this.state.homeTimeouts : this.state.awayTimeouts;
    if (challengesLeft <= 0 || userTimeouts <= 0) return false;

    if (this.playTimeoutId) {
      clearTimeout(this.playTimeoutId);
      this.playTimeoutId = null;
    }

    audio.playChallengeHorn();
    this.setRefSignal('REVIEW');
    const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    this.challengeRedFlag = {
      x: losX - 60,
      y: this.FIELD_BOTTOM - 8,
      z: 22,
      vx: 2.2,
      vy: -5.4,
      vz: 4.8,
      active: true
    };
    this.addFloatingText(losX, 200, 'RED CHALLENGE FLAG!', '#f43f5e');

    this.state.phase = 'CHALLENGE_REVIEW';
    this.state.activeChallengeReview = {
      disputedText: ch.rulingOnField,
      stage: 'REVIEWING',
      overturned: false,
      summary: 'Referee at the replay monitor — Official Booth Review underway...'
    };
    this.state.lastPlayResultText = 'COACH CHALLENGE — BOOTH REVIEW UNDERWAY';
    this.startInstantReplay(
      'BOOTH_REVIEW',
      `BOOTH REVIEW · ${ch.title.toUpperCase()}`,
      0.45,
      true,
      80
    );
    this.emitState();

    this.scheduleNext(() => {
      const overturnChance =
        ch.challengeTarget === 'SIDELINE_CATCH'
          ? 0.62
          : ch.challengeTarget === 'GOAL_LINE_TD'
            ? 0.56
            : 0.58;
      const overturned = Math.random() < overturnChance;

      if (overturned) {
        audio.playReviewVerdict(true);
        this.adjustMomentum(15, true);
        if (ch.challengeTarget === 'GOAL_LINE_TD') {
          this.setRefSignal('TD');
          const isUserHome = this.state.isUserHome;
          if (isUserHome) this.state.homeScore += 6;
          else this.state.awayScore += 6;
          this.userTouchdowns += 1;
          this.updateChallenges();
          this.state.activeChallengeReview = {
            disputedText: ch.rulingOnField,
            stage: 'VERDICT',
            overturned: true,
            summary: 'AFTER REVIEW: THE RUNNER BROKE THE PLANE — TOUCHDOWN!'
          };
          this.state.lastPlayResultText = 'CHALLENGE WON — TOUCHDOWN AWARDED!';
          this.state.challengeablePlay = null;
          this.emitState();
          this.scheduleNext(() => {
            this.stopInstantReplay(false);
            this.state.activeChallengeReview = null;
            this.state.phase = 'EXTRA_POINT_CHOICE';
            this.emitState();
          }, 1900);
          return;
        }

        // Sideline catch or spot overturned to Catch / First Down!
        const nextLos = Math.max(1, Math.min(99, ch.overturnedYard));
        this.state.lineOfScrimmage = nextLos;
        if (nextLos >= ch.prevFirstDownLine || ch.challengeTarget === 'SPOT_FIRST_DOWN') {
          this.state.down = 1;
          this.state.distance = Math.min(10, 100 - nextLos);
          this.state.firstDownLine = Math.min(100, nextLos + 10);
          this.setRefSignal('FIRST_DOWN');
        } else {
          this.state.down = ch.prevDown + 1;
          this.state.distance = Math.max(1, ch.prevFirstDownLine - nextLos);
          this.state.firstDownLine = ch.prevFirstDownLine;
        }
        this.state.activeChallengeReview = {
          disputedText: ch.rulingOnField,
          stage: 'VERDICT',
          overturned: true,
          summary:
            ch.challengeTarget === 'SIDELINE_CATCH'
              ? `AFTER REVIEW: ${ch.receiverName || 'RECEIVER'} DRAGGED BOTH FEET IN BOUNDS AT ${this.formatYardSpot(nextLos)} — CATCH STANDS!`
              : `AFTER REVIEW: BALL SPOTTED AT ${this.formatYardSpot(nextLos)} — FIRST DOWN!`
        };
        this.state.lastPlayResultText = 'RULING OVERTURNED — CHALLENGE WON!';
      } else {
        audio.playReviewVerdict(false);
        this.state.userChallengesLeft = Math.max(0, challengesLeft - 1);
        if (this.state.isUserHome) this.state.homeTimeouts = Math.max(0, this.state.homeTimeouts - 1);
        else this.state.awayTimeouts = Math.max(0, this.state.awayTimeouts - 1);
        this.state.activeChallengeReview = {
          disputedText: ch.rulingOnField,
          stage: 'VERDICT',
          overturned: false,
          summary: 'AFTER REVIEW: THE RULING ON THE FIELD STANDS. TIMEOUT CHARGED.'
        };
        this.state.lastPlayResultText = 'CALL STANDS — CHARGED TIMEOUT';
      }

      this.state.challengeablePlay = null;
      this.emitState();

      this.scheduleNext(() => {
        this.stopInstantReplay(false);
        this.state.activeChallengeReview = null;
        this.state.phase = 'PRE_PLAY';
        this.setupEntities();
        this.emitState();
      }, 1900);
    }, 2200);

    return true;
  }

  private updateRefereesAndFlags(safeDt: number, dtScale = 1) {
    const ballX = this.ball.x || (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    for (const ref of this.referees) {
      if (ref.signalTimer > 0) {
        ref.signalTimer = Math.max(0, ref.signalTimer - dtScale);
        if (ref.signalTimer <= 0) {
          ref.signalTimer = 0;
          ref.signal = 'NONE';
        }
      }
      if (this.state.phase === 'PLAY_ACTIVE') {
        if (ref.role === 'REFEREE') {
          const targetX = Math.max(3 * this.YARD_PX, ballX - 8.2 * this.YARD_PX);
          ref.x += (targetX - ref.x) * Math.min(1, 0.04 * dtScale);
          ref.facing = 1;
          ref.animFrame += safeDt * 5;
        } else if (ref.role === 'UMPIRE') {
          const targetX = Math.min(116 * this.YARD_PX, ballX + 12 * this.YARD_PX);
          ref.x += (targetX - ref.x) * Math.min(1, 0.05 * dtScale);
          ref.facing = -1;
          ref.animFrame += safeDt * 6;
        } else {
          ref.x += (ballX - ref.x) * Math.min(1, 0.08 * dtScale);
          ref.facing = 1;
          ref.animFrame += safeDt * 7;
        }
      }
    }

    const stepFlag = (flag: { x: number; y: number; z: number; vx: number; vy: number; vz: number; active: boolean } | null) => {
      if (!flag || !flag.active) return;
      if (flag.z > 0 || flag.vz !== 0) {
        flag.x += flag.vx * dtScale;
        flag.y += flag.vy * dtScale;
        flag.z += flag.vz * dtScale;
        flag.vz -= 0.45 * dtScale;
        if (flag.z <= 0) {
          flag.z = 0;
          flag.vx = 0;
          flag.vy = 0;
          flag.vz = 0;
        }
      }
    };
    stepFlag(this.penaltyFlag);
    stepFlag(this.challengeRedFlag);

    if (this.chainMeasurement && this.chainMeasurement.active) {
      this.chainMeasurement.timer -= dtScale;
      if (this.chainMeasurement.timer <= 0) {
        this.chainMeasurement.active = false;
      }
    }
  }

  private drawFlagsAndChains() {
    const ctx = this.ctx;

    if (this.chainMeasurement && this.chainMeasurement.active) {
      const cm = this.chainMeasurement;
      const top = this.FIELD_TOP + 12;
      const bot = this.FIELD_BOTTOM - 12;
      const midY = (top + bot) / 2;
      const startX = cm.firstDownX - 280;
      const endX = cm.firstDownX;

      ctx.save();
      // Orange 10-yard Chain stretched across turf
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(startX, midY);
      ctx.lineTo(endX, midY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Chain Measurement Poles at ends
      for (const px of [startX, endX]) {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(px - 3, midY - 24, 6, 26);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(px - 2, midY - 23, 4, 24);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(px - 4, midY - 26, 8, 5);
      }

      // Spotlight laser drop on ball spot vs first-down line
      ctx.strokeStyle = cm.isFirstDown ? '#4ade80' : '#f43f5e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cm.x, midY - 38);
      ctx.lineTo(cm.x, midY + 38);
      ctx.stroke();
      ctx.restore();
    }

    const drawClothFlag = (
      flag: { x: number; y: number; z: number; active: boolean } | null,
      fill: string,
      glow: string,
      label: string
    ) => {
      if (!flag || !flag.active) return;
      ctx.save();
      const pulse = 1 + Math.sin(performance.now() * 0.012) * 0.18;
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.beginPath();
      ctx.ellipse(flag.x, flag.y + 5, 8, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();

      const fy = flag.y - flag.z;
      ctx.strokeStyle = glow;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(flag.x, fy + 2, 15 * pulse, 7 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(flag.x - 7, fy - 6);
      ctx.lineTo(flag.x + 8, fy - 3);
      ctx.lineTo(flag.x + 5, fy + 6);
      ctx.lineTo(flag.x - 6, fy + 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = 'rgba(9, 13, 22, 0.9)';
      ctx.fillRect(flag.x - 20, fy - 20, 40, 11);
      ctx.fillStyle = fill;
      ctx.font = 'bold 7px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, flag.x, fy - 11);
      ctx.restore();
    };

    drawClothFlag(this.penaltyFlag, '#facc15', 'rgba(250, 204, 21, 0.85)', 'FLAG');
    drawClothFlag(this.challengeRedFlag, '#ef4444', 'rgba(239, 68, 68, 0.85)', 'REVIEW');
  }

  private drawReferees() {
    const ctx = this.ctx;
    for (const ref of this.referees) {
      const x = Math.round(ref.x);
      const y = Math.round(ref.y);
      const dir = ref.facing;
      const stride = Math.sin(ref.animFrame) * 2.4;

      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.36)';
      ctx.beginPath();
      ctx.ellipse(x, y + 11, 6.7, 3.0, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(x, y);
      ctx.scale(0.84, 0.84);

      // Black Referee Pants
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(-2.5, 0);
      ctx.lineTo(-2.5 + stride, 11.5);
      ctx.moveTo(2.5, 0);
      ctx.lineTo(2.5 - stride, 11.5);
      ctx.stroke();

      // White Cleats
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-4 + stride, 11, 4.5, 2.2);
      ctx.fillRect(1 - stride, 11, 4.5, 2.2);

      // Black & White Striped Referee Shirt
      ctx.fillStyle = '#090d16';
      ctx.fillRect(-6.5, -13, 13, 14);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-5.5, -12, 11, 12);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-4.5, -12, 2, 12);
      ctx.fillRect(-0.5, -12, 2, 12);
      ctx.fillRect(3.5, -12, 2, 12);

      // Head & Referee Cap (White cap for Head Referee, Black cap for Umpire/Line Judge)
      ctx.fillStyle = '#e0a97b';
      ctx.beginPath();
      ctx.arc(0, -16, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ref.role === 'REFEREE' ? '#f8fafc' : '#0f172a';
      ctx.fillRect(-4.5, -20.5, 9, 4.2);
      ctx.fillRect(dir === 1 ? 0 : -6.5, -18, 6.5, 1.8);

      // Referee Arm Signals!
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (ref.signal === 'TD' || ref.signal === 'PENALTY') {
        ctx.moveTo(-5, -10);
        ctx.lineTo(-8, -22);
        ctx.moveTo(5, -10);
        ctx.lineTo(8, -22);
      } else if (ref.signal === 'INCOMPLETE') {
        const wave = Math.sin(this.envElapsed * 14) * 5;
        ctx.moveTo(-5, -10);
        ctx.lineTo(-12, -13 + wave);
        ctx.moveTo(5, -10);
        ctx.lineTo(12, -13 - wave);
      } else if (ref.signal === 'FIRST_DOWN') {
        ctx.moveTo(5, -10);
        ctx.lineTo(16, -12);
      } else if (ref.signal === 'REVIEW') {
        ctx.moveTo(-5, -10);
        ctx.lineTo(-2, -18);
        ctx.lineTo(2, -18);
        ctx.lineTo(5, -10);
      } else if (ref.signal === 'SAFETY') {
        ctx.moveTo(-5, -10);
        ctx.lineTo(-2, -23);
        ctx.moveTo(5, -10);
        ctx.lineTo(2, -23);
        ctx.moveTo(-3, -23);
        ctx.lineTo(3, -23);
      } else {
        ctx.moveTo(dir * 5, -10);
        ctx.lineTo(dir * 7, -3);
      }
      ctx.stroke();

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.restore();
    }
  }

  private buildStaticField(
    canvas: HTMLCanvasElement,
    homeTeam: Team,
    awayTeam: Team,
    flipView: boolean,
    isSnow: boolean,
    isWetTurf: boolean
  ) {
    const sctx = canvas.getContext('2d');
    if (!sctx) return;
    const totalW = this.FIELD_WIDTH_YARDS * this.YARD_PX;
    const top = this.FIELD_TOP;
    const bottom = this.FIELD_BOTTOM;
    const fieldH = bottom - top;
    const midY = top + fieldH / 2;

    sctx.fillStyle = '#0f172a';
    sctx.fillRect(0, 0, totalW, top);

    sctx.fillStyle = '#1e293b';
    sctx.fillRect(0, Math.max(0, top - 14), totalW, 14);
    sctx.fillStyle = '#334155';
    sctx.fillRect(0, Math.max(0, top - 7), totalW, 7);

    sctx.fillStyle = homeTeam.colors.primary;
    sctx.fillRect(0, Math.max(0, top - 7), totalW, 7);
    sctx.fillStyle = homeTeam.colors.accent;
    sctx.fillRect(0, Math.max(0, top - 2), totalW, 2);

    sctx.fillStyle = '#090d16';
    sctx.fillRect(0, bottom, totalW, this.FIELD_HEIGHT_PX - bottom);
    sctx.fillStyle = homeTeam.colors.primary;
    sctx.fillRect(0, bottom, totalW, 5);
    sctx.fillStyle = homeTeam.colors.accent;
    sctx.fillRect(0, bottom + 5, totalW, 2);

    const grass1 = isSnow ? '#dbeafe' : isWetTurf ? '#175427' : '#1f6e33';
    const grass2 = isSnow ? '#cbd5e1' : isWetTurf ? '#124620' : '#195d2b';

    for (let yrd = 0; yrd < this.FIELD_WIDTH_YARDS; yrd += 5) {
      const isAlt = (yrd / 5) % 2 === 0;
      sctx.fillStyle = isAlt ? grass1 : grass2;
      sctx.fillRect(yrd * this.YARD_PX, top, 5 * this.YARD_PX, fieldH);
    }

    sctx.fillStyle = isSnow ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.05)';
    for (let gx = 0; gx < totalW; gx += 28) {
      sctx.fillRect(gx + 6, top + ((gx * 3) % (fieldH - 30)) + 12, 3, 2);
      sctx.fillRect(gx + 18, top + ((gx * 7) % (fieldH - 30)) + 12, 2, 2);
    }

    // Endzones
    sctx.fillStyle = awayTeam.colors.primary;
    sctx.fillRect(0, top, 10 * this.YARD_PX, fieldH);
    sctx.fillStyle = awayTeam.colors.accent;
    sctx.fillRect(0, top, 10, fieldH);
    sctx.save();
    sctx.translate(5 * this.YARD_PX, top + fieldH / 2);
    if (flipView) sctx.scale(-1, 1);
    sctx.rotate(-Math.PI / 2);
    sctx.fillStyle = awayTeam.colors.text;
    sctx.font = 'bold 26px "Chakra Petch", sans-serif';
    sctx.textAlign = 'center';
    sctx.fillText(awayTeam.name.toUpperCase(), 0, 9);
    sctx.restore();

    sctx.fillStyle = homeTeam.colors.primary;
    sctx.fillRect(110 * this.YARD_PX, top, 10 * this.YARD_PX, fieldH);
    sctx.fillStyle = homeTeam.colors.accent;
    sctx.fillRect(totalW - 10, top, 10, fieldH);
    sctx.save();
    sctx.translate(115 * this.YARD_PX, top + fieldH / 2);
    if (flipView) sctx.scale(-1, 1);
    sctx.rotate(Math.PI / 2);
    sctx.fillStyle = homeTeam.colors.text;
    sctx.font = 'bold 26px "Chakra Petch", sans-serif';
    sctx.textAlign = 'center';
    sctx.fillText(homeTeam.name.toUpperCase(), 0, 9);
    sctx.restore();

    // Midfield Crest
    const midX = 60 * this.YARD_PX;
    sctx.fillStyle = homeTeam.colors.primary;
    sctx.beginPath();
    sctx.arc(midX, midY, 26, 0, Math.PI * 2);
    sctx.fill();
    sctx.strokeStyle = homeTeam.colors.accent;
    sctx.lineWidth = 3;
    sctx.stroke();
    sctx.fillStyle = homeTeam.colors.text;
    sctx.font = 'bold 13px "Press Start 2P", monospace';
    sctx.textAlign = 'center';
    sctx.save();
    sctx.translate(midX, midY + 5);
    if (flipView) sctx.scale(-1, 1);
    sctx.fillText(homeTeam.abbreviation, 0, 0);
    sctx.restore();

    sctx.lineWidth = 2;
    for (let yrd = 10; yrd <= 110; yrd++) {
      const x = yrd * this.YARD_PX;
      const isFiveYard = yrd % 5 === 0;
      const isTenYard = yrd % 10 === 0;

      if (isFiveYard) {
        sctx.strokeStyle = isSnow ? 'rgba(15, 23, 42, 0.45)' : 'rgba(255, 255, 255, 0.8)';
        sctx.beginPath();
        sctx.moveTo(x, top);
        sctx.lineTo(x, bottom);
        sctx.stroke();

        if (isTenYard && yrd > 10 && yrd < 110) {
          const num = yrd <= 60 ? yrd - 10 : 110 - yrd;
          sctx.fillStyle = isSnow ? 'rgba(15, 23, 42, 0.55)' : 'rgba(255, 255, 255, 0.8)';
          sctx.font = 'bold 14px "Press Start 2P", monospace';
          sctx.textAlign = 'center';
          sctx.save();
          sctx.translate(x, top + 34);
          if (flipView) sctx.scale(-1, 1);
          sctx.fillText(`${num}`, 0, 0);
          sctx.restore();
          sctx.save();
          sctx.translate(x, bottom - 20);
          if (flipView) sctx.scale(-1, 1);
          sctx.fillText(`${num}`, 0, 0);
          sctx.restore();
        }
      } else {
        sctx.strokeStyle = isSnow ? 'rgba(15, 23, 42, 0.25)' : 'rgba(255, 255, 255, 0.42)';
        sctx.beginPath();
        sctx.moveTo(x, top + fieldH * 0.36);
        sctx.lineTo(x, top + fieldH * 0.36 + 6);
        sctx.moveTo(x, top + fieldH * 0.64);
        sctx.lineTo(x, top + fieldH * 0.64 - 6);
        sctx.stroke();
      }
    }

    sctx.strokeStyle = '#ffffff';
    sctx.lineWidth = 4;
    sctx.strokeRect(2, top, totalW - 4, fieldH);

    sctx.fillStyle = '#f97316';
    [10 * this.YARD_PX, 110 * this.YARD_PX].forEach(px => {
      sctx.fillRect(px - 3, top - 4, 6, 8);
      sctx.fillRect(px - 3, bottom - 4, 6, 8);
    });

    const drawGoalpostStatic = (postX: number, dir: 1 | -1) => {
      const topPostY = midY - 28;
      const botPostY = midY + 28;
      const crossX = postX + dir * 10;

      sctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      sctx.fillRect(postX - 2, midY - 2, 16, 5);
      sctx.fillRect(crossX - 1, topPostY + 3, 5, botPostY - topPostY);

      sctx.fillStyle = '#0f172a';
      sctx.fillRect(postX - 5, midY - 6, 10, 12);
      sctx.fillStyle = homeTeam.colors.primary;
      sctx.fillRect(postX - 3, midY - 4, 6, 8);

      sctx.strokeStyle = '#090d16';
      sctx.lineWidth = 6;
      sctx.beginPath();
      sctx.moveTo(postX, midY);
      sctx.lineTo(crossX, midY);
      sctx.stroke();

      sctx.strokeStyle = '#facc15';
      sctx.lineWidth = 4;
      sctx.beginPath();
      sctx.moveTo(postX, midY);
      sctx.lineTo(crossX, midY);
      sctx.stroke();

      sctx.strokeStyle = '#090d16';
      sctx.lineWidth = 6.5;
      sctx.lineCap = 'round';
      sctx.beginPath();
      sctx.moveTo(crossX, topPostY);
      sctx.lineTo(crossX, botPostY);
      sctx.moveTo(crossX, topPostY);
      sctx.lineTo(crossX - dir * 12, topPostY - 38);
      sctx.moveTo(crossX, botPostY);
      sctx.lineTo(crossX - dir * 12, botPostY - 38);
      sctx.stroke();

      sctx.strokeStyle = '#facc15';
      sctx.lineWidth = 4;
      sctx.beginPath();
      sctx.moveTo(crossX, topPostY);
      sctx.lineTo(crossX, botPostY);
      sctx.moveTo(crossX, topPostY);
      sctx.lineTo(crossX - dir * 12, topPostY - 38);
      sctx.moveTo(crossX, botPostY);
      sctx.lineTo(crossX - dir * 12, botPostY - 38);
      sctx.stroke();
    };

    drawGoalpostStatic(14, 1);
    drawGoalpostStatic(totalW - 14, -1);
  }

  private drawStadiumAndField() {
    const ctx = this.ctx;
    const totalW = this.FIELD_WIDTH_YARDS * this.YARD_PX;
    const top = this.FIELD_TOP;
    const bottom = this.FIELD_BOTTOM;
    const fieldH = bottom - top;
    const homeTeam = this.state.homeTeam;
    const awayTeam = this.state.awayTeam;
    const flipView = this.isFlippedSide();
    const env = this.getEnv();
    const isSnow = this.state.stadiumType === 'SNOW_COLISEUM' || env.fieldCondition === 'FROZEN';
    const isWetTurf = env.fieldCondition === 'WET_SLIPPERY' || env.fieldCondition === 'MUDDY';

    const fieldKey = `${totalW}_${this.FIELD_HEIGHT_PX}_${homeTeam.id}_${awayTeam.id}_${this.state.stadiumType}_${flipView}_${isSnow}_${isWetTurf}_${homeTeam.colors.primary}_${awayTeam.colors.primary}`;
    if (!this.staticFieldCanvas || this.staticFieldKey !== fieldKey) {
      if (!this.staticFieldCanvas) {
        this.staticFieldCanvas = document.createElement('canvas');
      }
      this.staticFieldCanvas.width = totalW;
      this.staticFieldCanvas.height = this.FIELD_HEIGHT_PX;
      this.buildStaticField(this.staticFieldCanvas, homeTeam, awayTeam, flipView, isSnow, isWetTurf);
      this.staticFieldKey = fieldKey;
    }

    const startX = Math.max(0, Math.floor(this.cameraX) - 20);
    const sliceW = Math.min(totalW - startX, this.canvas.width + 40);
    ctx.drawImage(this.staticFieldCanvas, startX, 0, sliceW, this.FIELD_HEIGHT_PX, startX, 0, sliceW, this.FIELD_HEIGHT_PX);

    // 16-Bit Pixel LED Stadium Fascia Ribbon (Repeating Matchup / Hype Ticker)
    const ribbonText =
      this.state.phase === 'TOUCHDOWN'
        ? '*** TOUCHDOWN! ***'
        : this.state.phase === 'INTERCEPTION'
          ? '*** INTERCEPTED! ***'
          : this.state.isRivalry && this.state.rivalryTitle
            ? `${awayTeam.abbreviation} @ ${homeTeam.abbreviation} · ${this.state.rivalryTitle.toUpperCase()}`
            : `${awayTeam.abbreviation} @ ${homeTeam.abbreviation} · ${homeTeam.stadiumName.toUpperCase()}`;

    const ribbonBlink = Math.floor(this.crowdPulse * 1.4) % 2 === 0;
    ctx.font = 'bold 6px "Press Start 2P", monospace';
    ctx.textAlign = 'left';
    const tickerStep = 320;
    const firstTick = Math.floor(this.cameraX / tickerStep) * tickerStep;
    for (let tx = firstTick; tx < this.cameraX + this.canvas.width + tickerStep; tx += tickerStep) {
      ctx.fillStyle = '#070b14';
      ctx.fillRect(tx + 8, top - 7, tickerStep - 24, 6);
      ctx.fillStyle = this.state.phase === 'TOUCHDOWN' ? (ribbonBlink ? '#facc15' : '#4ade80') : '#fbbf24';
      ctx.save();
      ctx.translate(tx + (flipView ? tickerStep - 20 : 14), top - 2);
      if (flipView) ctx.scale(-1, 1);
      ctx.fillText(ribbonText, 0, 0);
      ctx.restore();
    }

    const startFanX = Math.floor(this.cameraX / 12) * 12;
    const endFanX = startFanX + this.canvas.width + 24;
    const crowdColors = [
      homeTeam.colors.primary,
      homeTeam.colors.accent,
      '#f8fafc',
      '#fbbf24',
      awayTeam.colors.primary,
      '#94a3b8'
    ];
    for (let fx = startFanX; fx < endFanX; fx += 12) {
      for (let row = 0; row < 2; row++) {
        const seed = (fx * 13 + row * 7) % 17;
        const jump = Math.sin(this.crowdPulse + seed) > (1.0 - this.crowdExcitement * 0.85) ? 2.5 : 0;
        const fy = top - 34 + row * 11 - jump;
        ctx.fillStyle = crowdColors[(fx / 12 + row) % crowdColors.length];
        ctx.fillRect(fx, fy, 7, 6);
        ctx.fillStyle = SKIN_PALETTE[seed % SKIN_PALETTE.length];
        ctx.fillRect(fx + 1, fy - 3.5, 5, 3.5);
      }
    }

    // Grandstand Camera Flashbulbs on big plays / Touchdowns
    for (const fl of this.cameraFlashes) {
      const a = Math.max(0, fl.life / fl.maxLife);
      ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(fl.x, fl.y, 4.5 * a + 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle sideline bench crew silhouettes tucked cleanly along lower edge trim
    for (let bx = startFanX - (startFanX % 220); bx < endFanX + 180; bx += 220) {
      if (bx < 14 * this.YARD_PX || bx > 106 * this.YARD_PX) continue;
      ctx.fillStyle = '#334155';
      ctx.fillRect(bx, bottom + 10, 48, 4);
      const isHomeSide = bx >= 60 * this.YARD_PX;
      const benchColor = isHomeSide ? homeTeam.colors.primary : awayTeam.colors.primary;
      const accentColor = isHomeSide ? homeTeam.colors.accent : awayTeam.colors.accent;
      for (let p = 0; p < 5; p++) {
        const sx = bx + 5 + p * 9;
        const cheerBob = this.state.phase === 'TOUCHDOWN' || this.state.phase === 'ENDING_CELEBRATION' ? Math.abs(Math.sin(this.crowdPulse * 1.5 + p)) * 2.5 : 0;
        ctx.fillStyle = benchColor;
        ctx.fillRect(sx, bottom + 8 - cheerBob, 5, 6);
        ctx.fillStyle = accentColor;
        ctx.fillRect(sx + 1, bottom + 6 - cheerBob, 3, 2.5);
      }
    }

    // Dynamic field condition surface patches (wet puddles, muddy hash wear, rain impact rings)
    if (isWetTurf) {
      for (const patch of this.turfPatches) {
        if (patch.x < startFanX - 60 || patch.x > endFanX + 60) continue;
        if (patch.kind === 'MUD' && env.fieldCondition === 'MUDDY') {
          ctx.fillStyle = 'rgba(92, 56, 24, 0.38)';
          ctx.beginPath();
          ctx.ellipse(patch.x, patch.y, patch.rx * 1.15, patch.ry * 1.15, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(125, 211, 252, ${(0.12 + env.rainIntensity * 0.14).toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(patch.x, patch.y, patch.rx, patch.ry, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      for (const sp of this.rainSplashes) {
        ctx.strokeStyle = `rgba(186, 230, 253, ${Math.max(0, sp.alpha).toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, sp.radius, sp.radius * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Dynamic Orange Wind Ribbons at upright tips reacting to live wind speed & direction
    const envWind = this.getEnv();
    const ribbonLen = 4 + Math.round((envWind.windSpeedMph / 25) * 9);
    const ribbonTiltY = envWind.windDirection * Math.round((envWind.windSpeedMph / 25) * 6);
    const flutter = Math.sin(this.envElapsed * (6 + envWind.windSpeedMph * 0.4)) * (envWind.windSpeedMph > 6 ? 2.5 : 0.8);
    const midY = top + fieldH / 2;
    const topPostY = midY - 28;
    const botPostY = midY + 28;

    const drawGoalpostRibbons = (postX: number, dir: 1 | -1) => {
      const crossX = postX + dir * 10;
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(crossX - dir * 12, topPostY - 38);
      ctx.lineTo(crossX - dir * 12 + envWind.windAlongX * ribbonLen, topPostY - 38 + ribbonTiltY + flutter);
      ctx.moveTo(crossX - dir * 12, botPostY - 38);
      ctx.lineTo(crossX - dir * 12 + envWind.windAlongX * ribbonLen, botPostY - 38 + ribbonTiltY - flutter);
      ctx.stroke();
    };

    drawGoalpostRibbons(14, 1);
    drawGoalpostRibbons(totalW - 14, -1);

    const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(losX, top);
    ctx.lineTo(losX, bottom);
    ctx.stroke();

    const fdX = (10 + this.state.firstDownLine) * this.YARD_PX;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fdX, top);
    ctx.lineTo(fdX, bottom);
    ctx.stroke();

    ctx.fillStyle = '#f97316';
    ctx.fillRect(fdX - 7, top - 12, 14, 12);
    ctx.fillStyle = '#090d16';
    ctx.font = 'bold 8px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.save();
    ctx.translate(fdX, top - 3);
    if (flipView) ctx.scale(-1, 1);
    ctx.fillText(`${this.state.down}`, 0, 0);
    ctx.restore();
  }

  private drawCustomRouteCanvasOverlay() {
    const ctx = this.ctx;
    ctx.save();

    // Subtle field spotlight overlay during Play A Timeout drawing
    ctx.fillStyle = 'rgba(2, 6, 23, 0.24)';
    ctx.fillRect(this.cameraX, this.FIELD_TOP, this.canvas.width, this.FIELD_BOTTOM - this.FIELD_TOP);

    const receivers = this.entities.filter(e => e.team === 'OFFENSE' && e.receiverIdx !== undefined);

    for (const wr of receivers) {
      const idx = wr.receiverIdx!;
      const drawn = this.drawnRoutes[idx];
      const isDrawingThis = this.drawingReceiverIdx === idx;

      // Draw current/default route lightly if not yet redrawn
      if (!drawn && wr.routeWaypoints) {
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(wr.x, wr.y);
        for (const wp of wr.routeWaypoints) ctx.lineTo(wp.x, wp.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Draw user's hand-drawn route path
      if (drawn && drawn.length >= 2) {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(drawn[0].x, drawn[0].y);
        for (let i = 1; i < drawn.length; i++) {
          ctx.lineTo(drawn[i].x, drawn[i].y);
        }
        ctx.stroke();

        const tip = drawn[drawn.length - 1];
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Receiver interactive drag handle ring & [1] [2] [3] tag
      ctx.strokeStyle = drawn ? '#4ade80' : isDrawingThis ? '#38bdf8' : '#facc15';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(wr.x, wr.y, 20, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#090d16';
      ctx.fillRect(wr.x - 10, wr.y - 38, 20, 15);
      ctx.strokeStyle = drawn ? '#4ade80' : '#facc15';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(wr.x - 10, wr.y - 38, 20, 15);
      ctx.fillStyle = drawn ? '#4ade80' : '#facc15';
      ctx.font = 'bold 9px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${idx + 1}`, wr.x, wr.y - 27);
    }

    ctx.restore();
  }

  private drawDefenseDesignerOverlay(interactive: boolean) {
    const ctx = this.ctx;
    const cfg = this.customDefenseConfig;
    const defenders = this.entities.filter(e => e.team === 'DEFENSE');

    ctx.save();
    if (interactive) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.28)';
      ctx.fillRect(this.cameraX, this.FIELD_TOP, this.canvas.width, this.FIELD_BOTTOM - this.FIELD_TOP);
    }

    const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    defenders.forEach((def, slotIdx) => {
      const blitz = cfg.blitzLanes.find(b => b.defenderSlotIndex === slotIdx);
      const zone = cfg.zoneDrops.find(z => z.defenderSlotIndex === slotIdx);

      if (blitz) {
        const tx = losX + blitz.targetDxFromLos;
        const ty = blitz.targetY;
        ctx.strokeStyle = interactive ? '#fb7185' : 'rgba(251, 113, 133, 0.72)';
        ctx.lineWidth = interactive ? 3.5 : 2.5;
        ctx.beginPath();
        ctx.moveTo(def.x, def.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();

        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(tx, ty, 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (zone) {
        const zx = losX + zone.dxFromLos;
        const zy = this.FIELD_TOP + zone.yNorm * (this.FIELD_BOTTOM - this.FIELD_TOP);
        ctx.strokeStyle = interactive ? '#22d3ee' : 'rgba(34, 211, 238, 0.65)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(def.x, def.y);
        ctx.lineTo(zx, zy);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = interactive ? 'rgba(34, 211, 238, 0.24)' : 'rgba(34, 211, 238, 0.14)';
        ctx.beginPath();
        ctx.arc(zx, zy, zone.radiusPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      } else if (interactive && def.role === 'LB' && cfg.qbSpyEnabled) {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(def.x, def.y, 18, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (interactive) {
        const isActive = this.activeDefDesignSlot === slotIdx;
        ctx.strokeStyle = blitz ? '#fb7185' : zone ? '#22d3ee' : isActive ? '#38bdf8' : 'rgba(248, 250, 252, 0.55)';
        ctx.lineWidth = isActive ? 2.5 : 1.6;
        ctx.beginPath();
        ctx.arc(def.x, def.y, 16, 0, Math.PI * 2);
        ctx.stroke();
      }
    });

    ctx.restore();
  }

  private drawRoutePreviews() {
    const ctx = this.ctx;
    const fogDensity = this.getEnv().fogDensity;
    ctx.save();
    ctx.globalAlpha = fogDensity >= 0.45 ? Math.max(0.42, 1 - (fogDensity - 0.35) * 0.85) : 1;
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);

    for (const entity of this.entities) {
      if (entity.team === 'OFFENSE' && entity.routeWaypoints) {
        ctx.strokeStyle = this.state.selectedPlay.customWaypoints?.[entity.receiverIdx ?? -1] ? '#4ade80' : '#facc15';
        ctx.beginPath();
        ctx.moveTo(entity.x, entity.y);
        for (const wp of entity.routeWaypoints) {
          ctx.lineTo(wp.x, wp.y);
        }
        ctx.stroke();

        const last = entity.routeWaypoints[entity.routeWaypoints.length - 1];
        if (last) {
          ctx.fillStyle = this.state.selectedPlay.customWaypoints?.[entity.receiverIdx ?? -1] ? '#4ade80' : '#facc15';
          ctx.beginPath();
          ctx.arc(last.x, last.y, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  private drawPrePlayRbRunCue() {
    if (
      this.state.phase !== 'PRE_PLAY' ||
      !this.isUserOffense() ||
      this.state.selectedPlay.type !== 'RUN' ||
      this.isDesignedQbRunPlay() ||
      this.isDrawingCustomRoutes
    ) {
      return;
    }
    const rb = this.entities.find(e => e.role === 'RB');
    if (!rb) return;
    if (this.rbSnapHintPulse > 0) {
      this.rbSnapHintPulse = Math.max(0, this.rbSnapHintPulse - 0.025);
    }

    const ctx = this.ctx;
    const isArmed = Boolean(this.state.rbRunArmed);
    const pulse = 1 + Math.sin(performance.now() * 0.01) * 0.14 + this.rbSnapHintPulse * 0.25;
    const ringColor = isArmed ? '#4ade80' : '#facc15';
    const laneY = this.state.selectedPlay.isRunLeft ? -26 : this.state.selectedPlay.isRunInside ? 0 : 26;

    ctx.save();
    // Run lane direction arrow preview from RB
    ctx.strokeStyle = isArmed ? 'rgba(74, 222, 128, 0.75)' : 'rgba(250, 204, 21, 0.45)';
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(rb.x, rb.y);
    ctx.lineTo(rb.x + 88, rb.y + laneY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Glowing RB pre-snap ring
    ctx.fillStyle = isArmed ? 'rgba(74, 222, 128, 0.2)' : 'rgba(250, 204, 21, 0.16)';
    ctx.beginPath();
    ctx.ellipse(rb.x, rb.y + 8, 22 * pulse, 11 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = ringColor;
    ctx.lineWidth = isArmed ? 2.5 : 2.2;
    ctx.beginPath();
    ctx.ellipse(rb.x, rb.y + 8, 22 * pulse, 11 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    const badgeText = isArmed ? 'RB SET · TAP SNAP' : 'TAP RB FIRST';
    const badgeW = isArmed ? 112 : 96;
    ctx.fillStyle = 'rgba(7, 11, 20, 0.92)';
    ctx.fillRect(rb.x - badgeW / 2, rb.y - 42, badgeW, 14);
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(rb.x - badgeW / 2, rb.y - 42, badgeW, 14);

    ctx.fillStyle = ringColor;
    ctx.font = 'bold 7px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.save();
    ctx.translate(rb.x, rb.y - 32);
    if (this.isFlippedSide()) ctx.scale(-1, 1);
    ctx.fillText(badgeText, 0, 0);
    ctx.restore();
    ctx.restore();
  }

  private drawPassingReticleAndHotkeys() {
    const ctx = this.ctx;

    // Receiver quick-pass [1] [2] [3] badges + Target Lock ring
    for (const entity of this.entities) {
      if (entity.team === 'OFFENSE' && entity.receiverIdx !== undefined) {
        const isLocked = this.isAiming && this.aimLockedReceiver === entity;
        if (isLocked) {
          ctx.strokeStyle = '#4ade80';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(entity.x, entity.y + 13, 18, 8, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        const keyNum = entity.receiverIdx + 1;
        ctx.fillStyle = isLocked ? '#14532d' : 'rgba(15, 23, 42, 0.9)';
        ctx.fillRect(entity.x - 9, entity.y - 36 - entity.z, 18, 14);
        ctx.strokeStyle = isLocked ? '#4ade80' : '#facc15';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(entity.x - 9, entity.y - 36 - entity.z, 18, 14);
        ctx.fillStyle = isLocked ? '#4ade80' : '#facc15';
        ctx.font = 'bold 9px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        ctx.save();
        ctx.translate(entity.x, entity.y - 25 - entity.z);
        if (this.isFlippedSide()) ctx.scale(-1, 1);
        ctx.fillText(`${keyNum}`, 0, 0);
        ctx.restore();
      }
    }

    // Active Pull-Back Slingshot Aiming Arc & Tension Line + QB Max Arm Arc
    if (this.isAiming) {
      const qb = this.entities.find(e => e.role === 'QB');
      if (qb) {
        const maxRangePx = this.getMaxThrowRangePx(qb);
        const maxYards = Math.round(maxRangePx / this.YARD_PX);

        if (this.state.showPassGuide !== false) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(this.cameraX, this.FIELD_TOP, this.canvas.width, this.FIELD_BOTTOM - this.FIELD_TOP);
          ctx.clip();
          ctx.strokeStyle = this.aimAtMaxRange ? 'rgba(249, 115, 22, 0.55)' : 'rgba(251, 191, 36, 0.28)';
          ctx.lineWidth = this.aimAtMaxRange ? 2.5 : 1.8;
          ctx.setLineDash([7, 7]);
          ctx.beginPath();
          ctx.arc(qb.x, qb.y, maxRangePx, -0.78, 0.78);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        const pullWorldX = this.cameraX + this.aimAnchorX;
        const dragWorldX = this.cameraX + this.aimDragX;
        const pullDist = Math.hypot(this.aimAnchorX - this.aimDragX, this.aimAnchorY - this.aimDragY);

        // Draw pull-back slingshot tension line from anchor backward (clamped at QB throwing limit!)
        if (pullDist > 6) {
          ctx.strokeStyle = this.aimAtMaxRange ? 'rgba(249, 115, 22, 0.85)' : 'rgba(248, 250, 252, 0.5)';
          ctx.lineWidth = this.aimAtMaxRange ? 2.5 : 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(pullWorldX, this.aimAnchorY);
          ctx.lineTo(dragWorldX, this.aimDragY);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = this.aimAtMaxRange ? '#f97316' : '#ffffff';
          ctx.beginPath();
          ctx.arc(dragWorldX, this.aimDragY, this.aimAtMaxRange ? 7.5 : 6, 0, Math.PI * 2);
          ctx.fill();

          if (this.aimAtMaxRange) {
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(dragWorldX, this.aimDragY, 11, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        const distYards = Math.round(Math.hypot(this.aimTargetX - qb.x, this.aimTargetY - qb.y) / this.YARD_PX);
        const passLabel = distYards < 12 ? 'BULLET' : distYards > 22 ? 'LOB' : 'PASS';
        const spreadInfo = this.computePassSpreadRadius(qb, this.aimTargetX, this.aimTargetY);
        const isPinpointZone = spreadInfo.spreadPx <= 11;
        const isWideZone = spreadInfo.spreadPx > 22;
        const arcColor = this.aimAtMaxRange
          ? '#f97316'
          : isWideZone
            ? '#fb7185'
            : this.aimLockedReceiver && isPinpointZone
              ? '#22d3ee'
              : this.aimLockedReceiver
                ? '#4ade80'
                : distYards < 12
                  ? '#38bdf8'
                  : '#facc15';

        // Parabolic Trajectory Preview Dots from QB to Downfield Target (attenuated by fog visibility!)
        if (this.state.showPassGuide !== false) {
          const fogDensity = this.getEnv().fogDensity;
          const steps = 11;
          const peakH = distYards > 22 ? 56 : distYards < 12 ? 18 : 34;
          ctx.save();
          for (let i = 1; i < steps; i++) {
            const t = i / steps;
            const ax = qb.x + (this.aimTargetX - qb.x) * t;
            const ay = qb.y + (this.aimTargetY - qb.y) * t - Math.sin(t * Math.PI) * peakH;
            const distFromQbYds = Math.hypot(ax - qb.x, ay - qb.y) / this.YARD_PX;
            const fogFade = fogDensity > 0.28 && distFromQbYds > 14
              ? Math.max(0.22, 1 - (fogDensity - 0.2) * ((distFromQbYds - 14) / 22))
              : 1;
            ctx.globalAlpha = fogFade;
            ctx.fillStyle = arcColor;
            ctx.beginPath();
            ctx.arc(ax, ay, 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // Accuracy Scatter Zone Ring scaled live to QB throwAccuracy, pressure & distance
        ctx.save();
        ctx.strokeStyle = isPinpointZone ? '#22d3ee' : isWideZone ? '#fb7185' : arcColor;
        ctx.fillStyle = isPinpointZone
          ? 'rgba(34, 211, 238, 0.14)'
          : isWideZone
            ? 'rgba(251, 113, 133, 0.14)'
            : 'rgba(250, 204, 21, 0.11)';
        ctx.lineWidth = isPinpointZone ? 2.6 : 2;
        if (isWideZone) ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(this.aimTargetX, this.aimTargetY, Math.max(10, spreadInfo.spreadPx), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Inner center precision crosshair
        ctx.strokeStyle = arcColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(this.aimTargetX - 10, this.aimTargetY);
        ctx.lineTo(this.aimTargetX + 10, this.aimTargetY);
        ctx.moveTo(this.aimTargetX, this.aimTargetY - 10);
        ctx.lineTo(this.aimTargetX, this.aimTargetY + 10);
        ctx.stroke();

        ctx.fillStyle = '#090d16';
        ctx.fillRect(this.aimTargetX - 58, this.aimTargetY - 38, 116, 16);
        ctx.fillStyle = arcColor;
        ctx.font = 'bold 8px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        const label = this.aimAtMaxRange
          ? `LIMIT ${maxYards} YD`
          : `${distYards}YD · ${spreadInfo.accuracyPct}% ${isPinpointZone ? 'DOT' : passLabel}`;
        ctx.save();
        ctx.translate(this.aimTargetX, this.aimTargetY - 26);
        if (this.isFlippedSide()) ctx.scale(-1, 1);
        ctx.fillText(label, 0, 0);
        ctx.restore();
      }
    }
  }

  // --- ATHLETIC 16-BIT FOOTBALL PLAYER SPRITE (SCULPTED PADS, ARTICULATED LIMBS, HELMET & POSES) ---
  private drawPlayerSprite(entity: GameEntity) {
    const ctx = this.ctx;
    const isOff = entity.team === 'OFFENSE';
    const colors = isOff ? this.getOffenseTeam().colors : this.getDefenseTeam().colors;

    const x = entity.x;
    const y = entity.y;
    const zOffset = entity.z;
    const dir = entity.facing;

    let shoulderW = 17;
    let waistW = 11.5;
    let torsoH = 14.5;
    let legW = 4.6;

    if (entity.bodyType === 'HEAVY_LINEMAN') {
      shoulderW = 22;
      waistW = 16.5;
      torsoH = 15.5;
      legW = 5.6;
    } else if (entity.bodyType === 'POWER_BUILD') {
      shoulderW = 19;
      waistW = 13.5;
      torsoH = 14.5;
      legW = 5.1;
    } else if (entity.bodyType === 'TALL_LEAN') {
      shoulderW = 16;
      waistW = 10.5;
      torsoH = 16.5;
      legW = 4.3;
    } else if (entity.bodyType === 'AGILE') {
      shoulderW = 16;
      waistW = 10.5;
      torsoH = 13.5;
      legW = 4.3;
    }

    const skinColor = SKIN_PALETTE[entity.skinTone % SKIN_PALETTE.length] || SKIN_PALETTE[1];
    const isUserControlled =
      (this.isUserOffense() && entity.hasBall) ||
      (!this.isUserOffense() && entity === this.activeDefender);
    const isMoving = Math.hypot(entity.vx, entity.vy) > 0.55;

    // Ground Shadow (shrinks dynamically with jump height)
    const shadowScale = Math.max(0.5, 1 - zOffset * 0.015);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(x, y + 12, shoulderW * 0.49 * shadowScale, 3.8 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Active User Player Ring + Always-Visible Live Carrier Stamina Bar
    if (isUserControlled) {
      ctx.strokeStyle = this.isUserOffense() ? '#facc15' : '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y + 12, shoulderW * 0.66, 5.2, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (entity.stamina < 99 || entity.hasBall) {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(x - 12, y - torsoH - 22 - zOffset, 24, 4);
        ctx.fillStyle = entity.stamina > 55 ? '#4ade80' : entity.stamina > 25 ? '#facc15' : '#f43f5e';
        ctx.fillRect(x - 11, y - torsoH - 21 - zOffset, Math.round(22 * (Math.max(0, entity.stamina) / 100)), 2.2);
      }

      // Quarterback throw indicator — keeps the QB clearly visible while winding up to throw
      if (entity.role === 'QB' && entity.throwAnimTimer > 0) {
        const thProg = Math.min(1, (18 - entity.throwAnimTimer) / 18);
        const pulse = Math.sin(thProg * Math.PI) * 0.6 + 0.4;
        ctx.strokeStyle = `rgba(251, 191, 36, ${0.5 + pulse * 0.5})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(x, y + 9, shoulderW * 0.82, 7.6, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 8px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('QB', x, y - torsoH - 26 - zOffset);
      }
    }

    ctx.save();
    ctx.translate(x, entity.isSliding ? y + 4 : y - zOffset);
    ctx.scale(0.86, 0.86);

    const velMag = Math.hypot(entity.vx, entity.vy);
    if (entity.celebrationPitch) {
      ctx.rotate(entity.celebrationPitch);
    } else if (entity.knockdownTimer > 0) {
      ctx.rotate(dir * -1.05);
    } else if (entity.isSliding) {
      ctx.rotate(dir * -0.92);
    } else if (entity.isHurdling && zOffset > 2) {
      ctx.rotate(dir * 0.22);
    } else if (entity.isDiving) {
      ctx.rotate(dir * 0.78);
    } else if ((entity.jukeBurstTimer || 0) > 0) {
      ctx.rotate((entity.jukeVisualDir || 1) * 0.34 * ((entity.jukeBurstTimer || 0) / 14));
    } else if (entity.throwAnimTimer > 0) {
      const thProg = Math.min(1, (18 - entity.throwAnimTimer) / 18);
      ctx.rotate(dir * (thProg < 0.35 ? -0.14 : thProg < 0.7 ? 0.16 : 0.08));
    } else if (isMoving && zOffset === 0) {
      ctx.rotate(dir * Math.min(0.14, 0.04 + velMag * 0.028));
    }

    const phase = entity.animFrame;
    const celType = entity.celebrationType;
    const celT = entity.celebrationTimer || 0;
    const griddyWave = celType === 'GRIDDY' ? Math.sin(celT * 0.45) : 0;

    const isHurtlePose = Boolean(entity.isHurdling && zOffset > 2);
    const isSlidePose = Boolean(entity.isSliding);
    const isKickPose = Boolean((entity.kickAnimTimer || 0) > 8);
    const strideA = isSlidePose
      ? dir * 9.5
      : isHurtlePose
        ? dir * 8.5
        : celType === 'GRIDDY'
          ? griddyWave * 4.5
          : zOffset > 4
            ? -3
            : isMoving
              ? Math.sin(phase) * 4.6
              : -1.5;
    const strideB = isKickPose
      ? dir * 10.5
      : isSlidePose
        ? -dir * 3.5
        : isHurtlePose
          ? -dir * 4.5
          : celType === 'GRIDDY'
            ? -griddyWave * 4.5
            : zOffset > 4
              ? 3
              : isMoving
                ? -Math.sin(phase) * 4.6
                : 1.5;
    const kneeLiftA = isSlidePose
      ? 2
      : isHurtlePose
        ? 6.8
        : celType === 'GRIDDY'
          ? Math.max(0, griddyWave) * 4.5
          : zOffset > 4
            ? 3
            : isMoving
              ? Math.max(0, -Math.cos(phase)) * 2.8
              : 0;
    const kneeLiftB = isKickPose
      ? 8.5
      : isSlidePose
        ? 5.5
        : isHurtlePose
          ? 5.2
          : celType === 'GRIDDY'
            ? Math.max(0, -griddyWave) * 4.5
            : zOffset > 4
              ? 2
              : isMoving
                ? Math.max(0, Math.cos(phase)) * 2.8
                : 0;

    // 1. Back Arm (partially behind torso for depth + celebration poses)
    const backArmRaised =
      celType === 'TEAMMATE_CHEER' ||
      celType === 'FLEX' ||
      celType === 'CROWN' ||
      (celType === 'SPIKE' && celT < 15) ||
      (celType === 'GRIDDY' && griddyWave < 0);
    const backArmSwing =
      celType === 'BOW_ARROW'
        ? 11
        : backArmRaised
          ? -10
          : entity.role === 'QB' && this.isAiming && entity.hasBall
            ? -7
            : entity.throwAnimTimer > 0
              ? 6
              : zOffset > 4
                ? -8
                : -strideA * 1.1;

    ctx.lineCap = 'round';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(-dir * (shoulderW * 0.4), -torsoH + 4);
    ctx.lineTo(
      -dir * (shoulderW * 0.48) - backArmSwing * 0.55,
      backArmRaised ? -torsoH - 6 : -torsoH + 9 + Math.min(2, backArmSwing * 0.35)
    );
    ctx.stroke();

    ctx.strokeStyle = entity.hasArmSleeves ? colors.primary : skinColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-dir * (shoulderW * 0.4), -torsoH + 4);
    ctx.lineTo(
      -dir * (shoulderW * 0.48) - backArmSwing * 0.55,
      backArmRaised ? -torsoH - 6 : -torsoH + 9 + Math.min(2, backArmSwing * 0.35)
    );
    ctx.stroke();

    // 2. Articulated Athletic Legs (Fuller Thighs + Pants + High/Standard Team Socks + Cleats)
    const drawLeg = (hipX: number, footOffset: number, lift: number) => {
      const kneeX = hipX + footOffset * 0.5 + dir * 1.2;
      const kneeY = 6.2 - lift * 0.6;
      const footX = hipX + footOffset;
      const footY = 13.2 - lift;
      const sockStartX = entity.hasHighSocks ? (hipX + kneeX) * 0.5 : kneeX;
      const sockStartY = entity.hasHighSocks ? kneeY * 0.52 : kneeY;

      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = legW + 2.2;
      ctx.beginPath();
      ctx.moveTo(hipX, 0);
      ctx.lineTo(kneeX, kneeY);
      ctx.lineTo(footX, footY);
      ctx.stroke();

      // Athletic Thighs / Football Pants + Accent Pants Stripe
      ctx.strokeStyle = colors.pants;
      ctx.lineWidth = legW + 0.8;
      ctx.beginPath();
      ctx.moveTo(hipX, 0);
      ctx.lineTo(sockStartX, sockStartY);
      ctx.stroke();

      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(hipX + dir * 0.9, 0.6);
      ctx.lineTo(sockStartX + dir * 0.9, sockStartY - 0.5);
      ctx.stroke();

      // Team Socks (knee or mid-thigh -> ankle)
      ctx.strokeStyle = entity.hasHighSocks ? colors.primary : colors.socks;
      ctx.lineWidth = Math.max(2.9, legW - 0.5);
      ctx.beginPath();
      ctx.moveTo(sockStartX, sockStartY);
      ctx.lineTo(footX, footY);
      ctx.stroke();

      if (entity.hasHighSocks) {
        ctx.fillStyle = colors.accent;
        ctx.fillRect(sockStartX - 2.2, sockStartY - 1, 4.4, 1.8);
      }

      // Athletic Football Cleat
      ctx.fillStyle = '#090d16';
      ctx.fillRect(footX - 2.5, footY - 1, 6.2, 3.6);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(footX - 1.5, footY - 0.5, 4.2, 2);
      ctx.fillStyle = colors.accent;
      ctx.fillRect(footX + dir * 0.8, footY - 0.5, 1.5, 1.5);
    };

    drawLeg(-waistW * 0.24, strideA, kneeLiftA);
    drawLeg(waistW * 0.24, strideB, kneeLiftB);

    // 3. Tapered Athletic Torso & Sculpted Shoulder Pads
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.moveTo(-shoulderW / 2 - 1.6, -torsoH + 2);
    ctx.quadraticCurveTo(0, -torsoH - 2, shoulderW / 2 + 1.6, -torsoH + 2);
    ctx.lineTo(waistW / 2 + 1.6, 2.2);
    ctx.lineTo(-waistW / 2 - 1.6, 2.2);
    ctx.closePath();
    ctx.fill();

    // Jersey Body
    ctx.fillStyle = colors.jersey;
    ctx.beginPath();
    ctx.moveTo(-shoulderW / 2, -torsoH + 2.5);
    ctx.quadraticCurveTo(0, -torsoH - 0.8, shoulderW / 2, -torsoH + 2.5);
    ctx.lineTo(waistW / 2, 1.2);
    ctx.lineTo(-waistW / 2, 1.2);
    ctx.closePath();
    ctx.fill();

    // Subtle Jersey Chest Shading & V-Collar
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(-waistW * 0.36, -torsoH + 5, waistW * 0.72, torsoH * 0.45);
    ctx.fillStyle = colors.primary;
    ctx.beginPath();
    ctx.moveTo(-shoulderW / 2 - 0.5, -torsoH + 2.5);
    ctx.quadraticCurveTo(0, -torsoH - 0.8, shoulderW / 2 + 0.5, -torsoH + 2.5);
    ctx.lineTo(shoulderW / 2 - 1.2, -torsoH + 6);
    ctx.lineTo(-shoulderW / 2 + 1.2, -torsoH + 6);
    ctx.closePath();
    ctx.fill();

    // V-Neck Collar Trim
    ctx.fillStyle = colors.accent;
    ctx.beginPath();
    ctx.moveTo(-3.2, -torsoH + 1.5);
    ctx.lineTo(0, -torsoH + 4.8);
    ctx.lineTo(3.2, -torsoH + 1.5);
    ctx.closePath();
    ctx.fill();

    // Shoulder Cap Stripes & Waist Belt
    ctx.fillStyle = colors.accent;
    ctx.fillRect(-shoulderW / 2 - 0.5, -torsoH + 2.5, 2.8, 3.8);
    ctx.fillRect(shoulderW / 2 - 2.3, -torsoH + 2.5, 2.8, 3.8);
    ctx.fillRect(-waistW / 2, 0.2, waistW, 1.6);

    // Crisp Jersey Number with subtle shadow
    ctx.save();
    if (this.isFlippedSide()) ctx.scale(-1, 1);
    ctx.font = 'bold 8px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(`${entity.jerseyNumber % 100}`, 0.7, -2.2);
    ctx.fillStyle = colors.text;
    ctx.fillText(`${entity.jerseyNumber % 100}`, 0, -2.9);
    ctx.restore();

    // 4. Proportional Football Helmet & Facemask (clean athlete silhouette, no bobblehead)
    const headY = -torsoH - 3.2;
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.ellipse(0, headY, 5.8, 5.3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = colors.helmet;
    ctx.beginPath();
    ctx.ellipse(0, headY, 4.9, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Center Helmet Stripe + Gloss Specular Highlight
    if (entity.hasHelmetStripe) {
      ctx.fillStyle = colors.accent;
      ctx.fillRect(-1.0, headY - 4.3, 2.0, 4.0);
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.40)';
    ctx.beginPath();
    ctx.ellipse(-dir * 1.5, headY - 2.0, 1.8, 0.9, -0.3 * dir, 0, Math.PI * 2);
    ctx.fill();

    // Ear Hole Detail
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-dir * 1.3 - 0.8, headY - 0.4, 1.6, 1.6);

    // Tinted Visor or Skin Eye Slit
    if (entity.hasVisor) {
      ctx.fillStyle = '#020617';
      ctx.fillRect(dir === 1 ? 1.2 : -4.2, headY - 1.3, 3.0, 2.0);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.fillRect(dir === 1 ? 1.6 : -3.6, headY - 1.0, 1.8, 0.7);
    } else {
      ctx.fillStyle = skinColor;
      ctx.fillRect(dir === 1 ? 1.6 : -3.8, headY - 1.1, 2.0, 1.8);
    }

    // Metallic Cage Facemask
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(dir * 2.0, headY - 1.9);
    ctx.lineTo(dir * 5.4, headY - 1.0);
    ctx.lineTo(dir * 4.9, headY + 2.2);
    ctx.lineTo(dir * 1.8, headY + 2.3);
    ctx.moveTo(dir * 2.3, headY + 0.5);
    ctx.lineTo(dir * 5.2, headY + 0.5);
    ctx.stroke();

    // 5. Front Arm + Gloves + Tucked Football (supports choreographed celebration poses!)
    const frontArmSwing =
      entity.role === 'QB' && this.isAiming && entity.hasBall
        ? -6.5
        : entity.throwAnimTimer > 0
          ? 7
          : zOffset > 4
            ? -8
            : strideA * 1.1;

    const shoulderX = dir * (shoulderW * 0.38);
    const shoulderY = -torsoH + 4;
    let elbowX = shoulderX + dir * 2.2 + frontArmSwing * 0.4;
    let elbowY = shoulderY + (zOffset > 4 ? -4 : 4.2);
    let handX = entity.hasBall ? dir * (waistW * 0.52 + 2.5) : elbowX + dir * 2.2 + frontArmSwing * 0.25;
    let handY = entity.hasBall ? -torsoH * 0.35 : elbowY + (zOffset > 4 ? -3.5 : 2.2);

    if ((entity.stiffArmTimer || 0) > 0) {
      // Classic straight-arm stiff-arm thrust forward
      elbowX = shoulderX + dir * 7.5;
      elbowY = shoulderY + 0.5;
      handX = shoulderX + dir * 13.8;
      handY = shoulderY - 0.5;
    } else if (entity.throwAnimTimer > 0) {
      const thProg = Math.min(1, (18 - entity.throwAnimTimer) / 18);
      if (thProg < 0.35) {
        // Windup cocked back behind ear
        elbowX = shoulderX - dir * 3.5;
        elbowY = shoulderY - 3;
        handX = shoulderX - dir * 5.5;
        handY = headY - 4;
      } else if (thProg < 0.68) {
        // High release forward whip
        elbowX = shoulderX + dir * 4.5;
        elbowY = shoulderY - 5;
        handX = shoulderX + dir * 8.5;
        handY = headY - 5;
      } else {
        // Natural follow-through across torso
        elbowX = shoulderX + dir * 5;
        elbowY = shoulderY + 3;
        handX = shoulderX + dir * 7.5;
        handY = 3;
      }
    } else if (celType === 'SPIKE') {
      if (celT < 16) {
        elbowX = shoulderX + dir * 3;
        elbowY = shoulderY - 5;
        handX = dir * 2;
        handY = headY - 10;
      } else {
        elbowX = shoulderX + dir * 5;
        elbowY = shoulderY + 4;
        handX = shoulderX + dir * 8;
        handY = 6;
      }
    } else if (celType === 'SKY_POINT' || celType === 'TEAMMATE_CHEER') {
      elbowX = shoulderX + dir * 3.5;
      elbowY = shoulderY - 4;
      handX = shoulderX + dir * 5;
      handY = headY - 9;
    } else if (celType === 'PEACE_SIGN') {
      elbowX = shoulderX + dir * 4.5;
      elbowY = shoulderY - 5;
      handX = shoulderX + dir * 6.5;
      handY = headY - 9;
    } else if (celType === 'CROWN') {
      elbowX = shoulderX + dir * 4.5;
      elbowY = shoulderY - 6;
      handX = dir * 2.5;
      handY = headY - 7;
    } else if (celType === 'BOW_ARROW') {
      elbowX = shoulderX + dir * 7.5;
      elbowY = shoulderY - 1;
      handX = shoulderX + dir * 13.5;
      handY = shoulderY - 2;
    } else if (celType === 'FLEX') {
      elbowX = shoulderX + dir * 6;
      elbowY = shoulderY - 1;
      handX = shoulderX + dir * 3;
      handY = shoulderY - 8;
    } else if (celType === 'GRIDDY') {
      elbowX = shoulderX + dir * 4;
      elbowY = shoulderY - griddyWave * 4;
      handX = elbowX + dir * 3;
      handY = elbowY - 3 - griddyWave * 3;
    }

    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(elbowX, elbowY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Jersey Sleeve (shoulder -> elbow)
    ctx.strokeStyle = colors.jersey;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(elbowX, elbowY);
    ctx.stroke();

    // Forearm (elbow -> hand) + Compression Arm Sleeves if equipped
    ctx.strokeStyle = entity.hasArmSleeves ? colors.primary : skinColor;
    ctx.lineWidth = entity.hasArmSleeves ? 2.8 : 2.4;
    ctx.beginPath();
    ctx.moveTo(elbowX, elbowY);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    if (entity.hasArmSleeves) {
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo((elbowX + handX) * 0.5 - dir * 0.6, (elbowY + handY) * 0.5 - 0.6);
      ctx.lineTo((elbowX + handX) * 0.5 + dir * 0.6, (elbowY + handY) * 0.5 + 0.6);
      ctx.stroke();
    }

    // Receiver / Lineman Gloves
    if (entity.hasGloves) {
      ctx.fillStyle = colors.accent;
      ctx.beginPath();
      ctx.arc(handX, handY, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Iconic Signature Celebration Visual Props (Bow & Arrow, Peace Sign V-Fingers, Royal Crown)
    if (celType === 'BOW_ARROW') {
      ctx.save();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(handX - dir * 1, handY, 5.5, dir === 1 ? -1.1 : Math.PI - 1.1, dir === 1 ? 1.1 : Math.PI + 1.1);
      ctx.stroke();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(shoulderX - dir * 7, shoulderY - 1.5);
      ctx.lineTo(handX + dir * 5.5, handY - 0.5);
      ctx.stroke();
      ctx.restore();
    } else if (celType === 'PEACE_SIGN') {
      ctx.save();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.lineTo(handX - dir * 2.2, handY - 4.2);
      ctx.moveTo(handX, handY);
      ctx.lineTo(handX + dir * 2.2, handY - 4.2);
      ctx.stroke();
      ctx.restore();
    } else if (celType === 'CROWN') {
      ctx.save();
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-4.5, headY - 5);
      ctx.lineTo(-4.5, headY - 9.5);
      ctx.lineTo(-2, headY - 7);
      ctx.lineTo(0, headY - 10.5);
      ctx.lineTo(2, headY - 7);
      ctx.lineTo(4.5, headY - 9.5);
      ctx.lineTo(4.5, headY - 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Carried Football (Custom Ball Style + Crisp Laces)
    if (entity.hasBall) {
      const palette = this.getBallPalette();
      ctx.save();
      ctx.translate(dir * (waistW * 0.56 + 2), -torsoH * 0.42);
      ctx.rotate(0.28 * dir);
      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.2, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = palette.body;
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.3, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      if (palette.stripe) {
        ctx.fillStyle = palette.stripe;
        ctx.fillRect(-2.4, -3.5, 4.8, 1.2);
        ctx.fillRect(-2.4, 2.3, 4.8, 1.2);
      }
      ctx.fillStyle = palette.laces;
      ctx.fillRect(-0.7, -2.5, 1.4, 5);
      ctx.restore();
    }

    // 6. Clean Retro Player Name Tag (shown for active user, ball carrier, QB & skill threats so trench stays clean)
    const showNameTag =
      isUserControlled ||
      entity.hasBall ||
      entity.role === 'QB' ||
      entity.role === 'RB' ||
      entity.receiverIdx !== undefined;
    if (showNameTag) {
      const rawName = entity.playerRef
        ? formatPlayerName(entity.playerRef).toUpperCase()
        : `${entity.role} #${entity.jerseyNumber}`;
      const displayName = rawName.length > 14 ? rawName.slice(0, 13) + '.' : rawName;

      ctx.save();
      if (this.isFlippedSide()) ctx.scale(-1, 1);
      ctx.font = 'bold 7.5px "Chakra Petch", sans-serif';
      const textW = ctx.measureText(displayName).width;
      const tagW = textW + 6;
      const tagH = 9.5;
      const tagY = headY - 10.5;
      const tagX = -tagW / 2;

      ctx.fillStyle = isUserControlled
        ? 'rgba(2, 6, 23, 0.94)'
        : 'rgba(2, 6, 23, 0.78)';
      ctx.fillRect(tagX, tagY, tagW, tagH);

      ctx.strokeStyle = isUserControlled
        ? (this.isUserOffense() ? '#facc15' : '#38bdf8')
        : isOff
          ? 'rgba(251, 191, 36, 0.55)'
          : 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(tagX, tagY, tagW, tagH);

      ctx.fillStyle = isUserControlled
        ? (this.isUserOffense() ? '#fde047' : '#7dd3fc')
        : '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(displayName, 0, tagY + tagH / 2 + 0.5);
      ctx.restore();
    }

    ctx.restore();
  }

  private getBallPalette(): { body: string; outline: string; laces: string; stripe?: string } {
    switch (this.state.ballStyle) {
      case 'RETRO_STRIPE':
        return { body: '#7c2d12', outline: '#fde68a', laces: '#ffffff', stripe: '#ffffff' };
      case 'NEON_NIGHT':
        return { body: '#0f172a', outline: '#38bdf8', laces: '#38bdf8', stripe: '#facc15' };
      case 'CHAMPIONSHIP_GOLD':
        return { body: '#ca8a04', outline: '#fef08a', laces: '#ffffff', stripe: '#090d16' };
      case 'SNOW_GRIP':
        return { body: '#e2e8f0', outline: '#0f172a', laces: '#ea580c', stripe: '#0284c7' };
      case 'CLASSIC':
      default:
        return { body: '#92400e', outline: '#fef3c7', laces: '#ffffff' };
    }
  }

  private drawFootball() {
    if (this.spikedBall && this.spikedBall.active) {
      const ctx = this.ctx;
      const palette = this.getBallPalette();
      const sb = this.spikedBall;
      const sh = Math.max(0.45, 1 - sb.z / 120);
      ctx.fillStyle = `rgba(0, 0, 0, ${(0.35 * sh).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(sb.x, sb.y + 8, 7 * sh, 3 * sh, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(sb.x, sb.y - sb.z);
      ctx.rotate(sb.rot);
      ctx.fillStyle = palette.body;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.5, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = palette.laces;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-3.2, 0);
      ctx.lineTo(3.2, 0);
      ctx.stroke();
      ctx.strokeStyle = palette.outline;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.5, 4.8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (this.ball.isLooseFumble) {
      const ctx = this.ctx;
      const palette = this.getBallPalette();
      const pulse = 0.55 + Math.sin(this.envElapsed * 14) * 0.45;
      const sh = Math.max(0.45, 1 - this.ball.z / 80);

      // Pulsing amber spotlight ring around the loose ball on the turf
      ctx.strokeStyle = `rgba(250, 204, 21, ${(0.45 + pulse * 0.5).toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(this.ball.x, this.ball.y + 4, 15 + pulse * 3, 7 + pulse * 1.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `rgba(0, 0, 0, ${(0.4 * sh).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(this.ball.x, this.ball.y + 6, 7.5 * sh, 3.2 * sh, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(this.ball.x, this.ball.y - this.ball.z);
      ctx.rotate(this.ball.rotAngle);
      ctx.fillStyle = palette.body;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.8, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = palette.laces;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-3.4, 0);
      ctx.lineTo(3.4, 0);
      ctx.stroke();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.8, 4.8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(this.ball.x, this.ball.y - 16 - this.ball.z);
      if (this.isFlippedSide()) ctx.scale(-1, 1);
      ctx.font = 'bold 7px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#090d16';
      ctx.fillRect(-34, -9, 68, 11);
      ctx.fillStyle = '#facc15';
      ctx.fillText('LOOSE BALL!', 0, -1);
      ctx.restore();
      return;
    }

    if (!this.ball.isAirborne) return;
    const ctx = this.ctx;
    const palette = this.getBallPalette();

    // Subtle aerodynamic flight trail behind fast spirals
    if (!this.ball.isFieldGoal && this.ball.trailHistory.length > 1) {
      ctx.save();
      for (let i = 1; i < this.ball.trailHistory.length; i++) {
        const p0 = this.ball.trailHistory[i - 1];
        const p1 = this.ball.trailHistory[i];
        const alpha = (i / this.ball.trailHistory.length) * (this.ball.passType === 'BULLET' ? 0.36 : 0.2);
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
        ctx.lineWidth = (i / this.ball.trailHistory.length) * 2.4;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y - p0.z);
        ctx.lineTo(p1.x, p1.y - p1.z);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Dynamic height-scaled turf shadow
    const shadowScale = Math.max(0.45, 1 - this.ball.z / 170);
    ctx.fillStyle = `rgba(0, 0, 0, ${(0.38 * shadowScale).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(this.ball.x, this.ball.y + 8, 7.5 * shadowScale, 3.2 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle size pulse at peak arc height for authentic broadcast depth
    const zScale = 1 + Math.min(0.28, this.ball.z / 260);

    ctx.save();
    ctx.translate(this.ball.x, this.ball.y - this.ball.z);
    ctx.scale(zScale, zScale);
    ctx.rotate(this.ball.rotAngle);

    // Prolate Football Body (+X is the nose pointing along the flight trajectory)
    ctx.fillStyle = palette.body;
    ctx.beginPath();
    ctx.ellipse(0, 0, 9.2, 5.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle lower-edge shading & upper specular highlight along the pigskin
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(-10, 1.4, 20, 5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath();
    ctx.ellipse(-0.5, -2.1, 6.2, 1.4, 0, 0, Math.PI * 2);
    ctx.fill();

    if (palette.stripe) {
      ctx.fillStyle = palette.stripe;
      ctx.fillRect(-6.2, -5.2, 1.7, 10.4);
      ctx.fillRect(4.5, -5.2, 1.7, 10.4);
    }

    // Rotating 3D Spiral Laces (sweeps across the longitudinal axis as spiralPhase spins!)
    const spinCos = Math.cos(this.ball.spiralPhase);
    const spinSin = Math.sin(this.ball.spiralPhase);
    if (this.ball.isFieldGoal) {
      ctx.strokeStyle = palette.laces;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-3.8, 0);
      ctx.lineTo(3.8, 0);
      ctx.stroke();
    } else if (spinCos > -0.3) {
      const laceY = spinSin * 3.5;
      const laceAlpha = Math.max(0.25, Math.min(1, (spinCos + 0.3) / 1.1));
      ctx.globalAlpha = laceAlpha;
      ctx.strokeStyle = palette.laces;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-3.6, laceY);
      ctx.lineTo(3.6, laceY);
      for (let lx = -2.4; lx <= 2.4; lx += 1.6) {
        ctx.moveTo(lx, laceY - 1.3 * Math.max(0.4, Math.abs(spinCos)));
        ctx.lineTo(lx, laceY + 1.3 * Math.max(0.4, Math.abs(spinCos)));
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.ellipse(0, 0, 9.2, 5.1, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private drawParticlesAndText() {
    const ctx = this.ctx;
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    const flipView = this.isFlippedSide();
    for (const ft of this.floatingTexts) {
      ctx.globalAlpha = Math.max(0, Math.min(1, (ft.life / ft.maxLife) * 1.4));
      ctx.font = 'bold 10px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.save();
      ctx.translate(ft.x, ft.y);
      if (flipView) ctx.scale(-1, 1);
      ctx.fillStyle = '#090d16';
      ctx.fillText(ft.text, 1, 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  private drawWeather() {
    const ctx = this.ctx;
    const env = this.getEnv();
    const windLeanX = env.windAlongX * 4 + env.windDirection * 2.5 * (env.windSpeedMph / 18);

    if (this.state.weather === 'RAIN') {
      const intensity = env.rainIntensity;
      // Subtle dusk stadium contrast without dimming turf clarity
      ctx.fillStyle = `rgba(15, 23, 42, ${(0.06 + intensity * 0.04).toFixed(2)})`;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

      // Crisp wind-driven rain streaks
      for (const p of this.weatherParticles) {
        ctx.strokeStyle =
          p.layer === 1
            ? `rgba(224, 242, 254, ${(0.58 + intensity * 0.24).toFixed(2)})`
            : `rgba(148, 197, 233, ${(0.34 + intensity * 0.2).toFixed(2)})`;
        ctx.lineWidth = p.layer === 1 ? 1.8 : 1.1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + windLeanX, p.y + p.size * (0.85 + intensity * 0.3));
        ctx.stroke();
      }

      if (env.lightningFlash > 0.02) {
        ctx.fillStyle = `rgba(224, 242, 254, ${(env.lightningFlash * 0.2).toFixed(3)})`;
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      }
    } else if (this.state.weather === 'SNOW' || this.state.stadiumType === 'SNOW_COLISEUM') {
      for (const p of this.weatherParticles) {
        ctx.fillStyle = p.layer === 1 ? 'rgba(255, 255, 255, 0.92)' : 'rgba(226, 232, 240, 0.65)';
        ctx.fillRect(p.x, p.y, p.size, p.size);
      }
    } else if (this.state.weather === 'WINDY' || this.state.weather === 'FOG') {
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
      ctx.lineWidth = 1.2;
      for (const p of this.weatherParticles) {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + (env.windAlongX !== 0 ? Math.sign(env.windAlongX) : env.windDirection) * p.size, p.y + env.windDirection * 2);
        ctx.stroke();
      }
    }

    if (this.state.weather === 'NIGHT' || this.state.weather === 'RAIN') {
      const weatherKey = `${this.canvas.width}_${this.canvas.height}_${this.state.weather}`;
      if (!this.weatherCacheCanvas || this.weatherCacheKey !== weatherKey) {
        if (!this.weatherCacheCanvas) {
          this.weatherCacheCanvas = document.createElement('canvas');
        }
        this.weatherCacheCanvas.width = this.canvas.width;
        this.weatherCacheCanvas.height = this.canvas.height;
        const wctx = this.weatherCacheCanvas.getContext('2d');
        if (wctx) {
          wctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
          const beamPositions = [0.18, 0.5, 0.82];
          for (const bxRatio of beamPositions) {
            const bx = this.canvas.width * bxRatio;
            const beamGrad = wctx.createLinearGradient(bx, 0, bx, this.FIELD_BOTTOM);
            beamGrad.addColorStop(0, 'rgba(248, 250, 252, 0.10)');
            beamGrad.addColorStop(1, 'rgba(248, 250, 252, 0)');
            wctx.fillStyle = beamGrad;
            wctx.beginPath();
            wctx.moveTo(bx - 16, 0);
            wctx.lineTo(bx + 16, 0);
            wctx.lineTo(bx + 125, this.FIELD_BOTTOM);
            wctx.lineTo(bx - 125, this.FIELD_BOTTOM);
            wctx.closePath();
            wctx.fill();
          }

          if (this.state.weather === 'NIGHT') {
            const grad = wctx.createRadialGradient(
              this.canvas.width / 2,
              this.canvas.height / 2,
              240,
              this.canvas.width / 2,
              this.canvas.height / 2,
              640
            );
            grad.addColorStop(0, 'rgba(0, 0, 20, 0)');
            grad.addColorStop(1, 'rgba(2, 6, 23, 0.34)');
            wctx.fillStyle = grad;
            wctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
          }
        }
        this.weatherCacheKey = weatherKey;
      }
      ctx.drawImage(this.weatherCacheCanvas, 0, 0);
    }
  }

  private drawKickMeter() {
    const ctx = this.ctx;
    const w = 184;
    const h = 20;
    const x = (this.canvas.width - w) / 2;
    const y = this.canvas.height - 68;
    const env = this.getEnv();
    const isPAT = this.state.extraPointMode === 'PAT';
    const distanceYards = isPAT ? 33 : 100 - this.state.lineOfScrimmage + 17;
    const windText = `${env.windSpeedMph} MPH ${env.windAlongX >= 0.25 ? 'TAIL' : env.windAlongX <= -0.25 ? 'HEAD' : 'CROSS'} ${env.windDirection > 0 ? '↓' : '↑'}`;

    ctx.fillStyle = 'rgba(9, 13, 22, 0.94)';
    ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
    ctx.strokeStyle = this.kickStage === 'AIM' ? '#38bdf8' : '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 6, y - 6, w + 12, h + 12);

    const offTeam = this.getOffenseTeam();
    const kicker = offTeam.roster.find(p => p.position === 'K');
    const stBonus = this.getCoachBonus(offTeam, 'SPECIAL_TEAMS');
    const windCrossPenalty = Math.max(0, (env.windSpeedMph - 8) / 17) * 0.04;
    const thresh = Math.max(0.065, this.getKickAccuracyThreshold(kicker, stBonus) - windCrossPenalty);

    if (this.kickStage === 'AIM') {
      const yellowSpan = Math.min(0.68, Math.max(0.32, thresh * 2.2));
      const c = this.kickTargetCenter;
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#eab308';
      const yL = Math.max(0, c - yellowSpan / 2);
      const yR = Math.min(1, c + yellowSpan / 2);
      ctx.fillRect(x + w * yL, y, w * (yR - yL), h);
      ctx.fillStyle = '#22c55e';
      const gL = Math.max(0, c - thresh);
      const gR = Math.min(1, c + thresh);
      ctx.fillRect(x + w * gL, y, w * (gR - gL), h);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(x + w * c - 1, y, 2, h);
    } else {
      // Stage 2: Power Zone (0..0.76 short ramp, 0.76..0.95 sweet spot, 0.95..1.0 overdrive!)
      ctx.fillStyle = '#b45309';
      ctx.fillRect(x, y, w * 0.76, h);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(x + w * 0.76, y, w * 0.19, h);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(x + w * 0.95, y, w * 0.05, h);
    }

    const needleX = x + this.kickMeterValue * w;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(needleX - 2.5, y - 5, 5, h + 10);

    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 8px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${isPAT ? '33 YD PAT' : `${distanceYards} YD FG`} · ${windText}`, this.canvas.width / 2, y - 24);

    ctx.fillStyle = this.kickStage === 'AIM' ? '#7dd3fc' : '#ffffff';
    ctx.font = 'bold 8.5px "Press Start 2P", monospace';
    ctx.fillText(this.kickStage === 'AIM' ? '1/2 TAP TO LOCK AIM' : '2/2 TAP FOR POWER', this.canvas.width / 2, y - 11);
  }

  private drawBroadcastHUD() {
    const ctx = this.ctx;
    const w = this.canvas.width;

    if (this.state.lastPlayResultText && this.state.phase !== 'PLAY_ACTIVE' && this.state.phase !== 'KICK_METER') {
      const boxW = Math.min(w - 24, 500);
      const boxH = 28;
      const bx = (w - boxW) / 2;
      const hasPlayClock =
        this.state.phase === 'PRE_PLAY' &&
        this.isUserOffense() &&
        !this.isDrawingCustomRoutes &&
        !this.isDesigningDefense &&
        this.state.extraPointMode !== 'PAT' &&
        !this.state.pendingPenalty;
      const by = hasPlayClock ? this.FIELD_BOTTOM - 64 : this.FIELD_BOTTOM - 36;

      ctx.fillStyle = 'rgba(7, 11, 20, 0.92)';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = this.state.phase === 'TOUCHDOWN' ? '#4ade80' : '#facc15';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, boxW, boxH);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9.5px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(this.state.lastPlayResultText, w / 2, by + 18);
    }
  }

  private drawOnFieldPlayClock() {
    if (
      this.state.phase !== 'PRE_PLAY' ||
      !this.isUserOffense() ||
      this.isDrawingCustomRoutes ||
      this.isDesigningDefense ||
      this.state.extraPointMode === 'PAT' ||
      this.state.pendingPenalty
    ) {
      return;
    }

    const ctx = this.ctx;
    const w = this.canvas.width;
    const sec = Math.max(0, Math.min(25, Math.round(this.state.playClock ?? 25)));
    const pct = sec / 25;
    const isCritical = sec <= 5;
    const isWarning = sec <= 10 && !isCritical;
    const pulse = isCritical ? 0.55 + Math.abs(Math.sin(this.envElapsed * 9)) * 0.45 : 1;

    const boxW = 224;
    const boxH = 24;
    const bx = (w - boxW) / 2;
    const by = this.FIELD_BOTTOM - 30;

    ctx.save();
    ctx.fillStyle = isCritical ? 'rgba(69, 10, 10, 0.94)' : 'rgba(7, 11, 20, 0.90)';
    ctx.fillRect(bx, by, boxW, boxH);

    ctx.strokeStyle = isCritical
      ? `rgba(244, 63, 94, ${pulse.toFixed(2)})`
      : isWarning
        ? '#f59e0b'
        : '#38bdf8';
    ctx.lineWidth = isCritical ? 2 : 1.5;
    ctx.strokeRect(bx, by, boxW, boxH);

    // Progress meter along bottom edge of badge
    ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
    ctx.fillRect(bx + 6, by + boxH - 5, boxW - 12, 3);
    ctx.fillStyle = isCritical ? '#f43f5e' : isWarning ? '#f59e0b' : '#22c55e';
    ctx.fillRect(bx + 6, by + boxH - 5, Math.max(0, (boxW - 12) * pct), 3);

    ctx.fillStyle = isCritical ? '#fecdd3' : isWarning ? '#fde68a' : '#e0f2fe';
    ctx.font = 'bold 8.5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    const label = isCritical || isWarning
      ? `DELAY OF GAME: ${String(sec).padStart(2, '0')}S`
      : `PLAY CLOCK: ${String(sec).padStart(2, '0')}S`;
    ctx.fillText(label, w / 2, by + 13);
    ctx.restore();
  }

  private getCanvasLocalCoords(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / Math.max(1, rect.width);
    const scaleY = this.canvas.height / Math.max(1, rect.height);
    const rawX = (e.clientX - rect.left) * scaleX;
    return {
      x: this.isFlippedSide() ? this.canvas.width - rawX : rawX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  private handlePointerDown(e: PointerEvent) {
    if (this.isPaused) return;
    if (this.activePointerId !== null) {
      if (this.state.phase === 'PLAY_ACTIVE' && !this.secondaryActionPointer && e.pointerId !== this.activePointerId) {
        const secPos = this.getCanvasLocalCoords(e);
        const now = performance.now();
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore unsupported capture
        }
        this.secondaryActionPointer = {
          id: e.pointerId,
          startX: secPos.x,
          startY: secPos.y,
          startTime: now,
          movedMax: 0,
          prevX: secPos.x,
          prevY: secPos.y,
          prevDirX: 0,
          prevDirY: 0,
          wiggleCount: 0,
          lastWiggleAt: 0,
          consumed: false,
          trail: [{ x: secPos.x, y: secPos.y, t: now }]
        };
      }
      return;
    }

    const pos = this.getCanvasLocalCoords(e);

    // Custom Route Drawing Mode (Offense Pro Play Designer)
    if (this.isDrawingCustomRoutes && this.state.phase === 'PRE_PLAY' && this.isUserOffense()) {
      const worldX = this.cameraX + pos.x;
      const worldY = Math.max(this.FIELD_TOP + 16, Math.min(this.FIELD_BOTTOM - 16, pos.y));
      let nearestWr: GameEntity | null = null;
      let minDist = 64;
      for (const wr of this.entities.filter(ent => ent.team === 'OFFENSE' && ent.receiverIdx !== undefined)) {
        const d = Math.hypot(wr.x - worldX, wr.y - worldY);
        if (d < minDist) {
          minDist = d;
          nearestWr = wr;
        }
      }
      if (nearestWr && nearestWr.receiverIdx !== undefined) {
        this.pushRouteUndoSnapshot();
        this.activePointerId = e.pointerId;
        this.pointerMode = 'CUSTOM_ROUTE';
        this.drawingReceiverIdx = nearestWr.receiverIdx;
        this.drawnRoutes[nearestWr.receiverIdx] = [{ x: nearestWr.x, y: nearestWr.y }];
      }
      return;
    }

    // Defense Pro Play Designer Drawing Mode (Custom Blitz & Zone Drops)
    if (this.isDesigningDefense && this.state.phase === 'PRE_PLAY' && !this.isUserOffense()) {
      const worldX = this.cameraX + pos.x;
      const worldY = Math.max(this.FIELD_TOP + 16, Math.min(this.FIELD_BOTTOM - 16, pos.y));
      const defenders = this.entities.filter(ent => ent.team === 'DEFENSE');
      let bestSlot: number | null = null;
      let minDist = 56;
      defenders.forEach((def, idx) => {
        const d = Math.hypot(def.x - worldX, def.y - worldY);
        if (d < minDist) {
          minDist = d;
          bestSlot = idx;
        }
      });
      if (bestSlot !== null) {
        this.pushDefenseUndoSnapshot();
        this.activePointerId = e.pointerId;
        this.pointerMode = 'CUSTOM_DEFENSE';
        this.activeDefDesignSlot = bestSlot;
      }
      return;
    }

    if (this.state.phase === 'KICK_METER') {
      this.handleKickMeterPress();
      return;
    }

    this.activePointerId = e.pointerId;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }
    this.gestureStartX = pos.x;
    this.gestureStartY = pos.y;
    this.gestureStartTime = performance.now();
    this.gestureMovedMax = 0;
    this.gestureSwipeConsumed = false;
    this.gestureMoveVec = { x: 0, y: 0 };
    this.gestureSprint = false;
    this.prevMoveX = pos.x;
    this.prevMoveY = pos.y;
    this.prevMoveDirX = 0;
    this.prevMoveDirY = 0;
    this.swipeWiggleCount = 0;
    this.lastSwipeWiggleAt = 0;
    this.recentPointerTrail = [{ x: pos.x, y: pos.y, t: this.gestureStartTime }];
    this.startedInPrePlay = this.state.phase === 'PRE_PLAY';
    this.aimAtMaxRange = false;

    // Single-Drag Snap + Pull-Back Passing, OR RB Pre-Snap Press for RUN plays!
    if (this.state.phase === 'PRE_PLAY') {
      if (
        this.isUserOffense() &&
        this.state.selectedPlay.type === 'PASS' &&
        this.state.selectedPlay.id !== 'special-fg' &&
        this.state.selectedPlay.id !== 'special-punt'
      ) {
        this.pointerMode = 'AIM_OR_SCRAMBLE';
        this.isAiming = true;
        this.aimHoldTime = 0;
        this.aimAnchorX = pos.x;
        this.aimAnchorY = pos.y;
        this.aimDragX = pos.x;
        this.aimDragY = pos.y;
        this.startPlay(true);
        this.recomputePullBackTarget();
      } else if (
        this.isUserOffense() &&
        this.state.selectedPlay.type === 'RUN' &&
        !this.isDesignedQbRunPlay() &&
        this.state.selectedPlay.id !== 'special-fg' &&
        this.state.selectedPlay.id !== 'special-punt'
      ) {
        const rb = this.entities.find(ent => ent.role === 'RB');
        const worldX = this.cameraX + pos.x;
        const worldY = pos.y;
        const hitRb = rb ? Math.hypot(rb.x - worldX, rb.y - worldY) <= 58 : true;
        if (hitRb) {
          const alreadyArmed = Boolean(this.state.rbRunArmed);
          this.state.rbRunArmed = true;
          this.pointerMode = 'RB_PRE_SNAP';
          audio.playSelect();
          if (alreadyArmed) {
            this.pointerMode = 'STEER_GESTURE';
            this.startPlay();
          } else {
            if (rb) {
              this.addFloatingText(rb.x, rb.y - 30, 'RB SET! ✓', '#4ade80');
            }
            this.state.lastPlayResultText = 'RB SET — DRAG TO RUN OR TAP SNAP!';
            this.emitState();
          }
        } else {
          this.activePointerId = null;
          this.rbSnapHintPulse = 1.0;
          audio.playClick();
          if (rb) {
            this.addFloatingText(rb.x, rb.y - 30, 'PRESS RB FIRST!', '#facc15');
          }
          this.state.lastPlayResultText = 'RUN PLAY: PRESS THE RUNNING BACK BEFORE SNAP!';
          this.emitState();
        }
      } else {
        this.pointerMode = 'STEER_GESTURE';
        this.startPlay();
      }
      return;
    }

    if (this.state.phase !== 'PLAY_ACTIVE') {
      this.activePointerId = null;
      return;
    }

    const qb = this.entities.find(ent => ent.role === 'QB' && ent.hasBall);
    const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    if (this.isUserOffense() && qb && qb.x <= losX + 18) {
      this.pointerMode = 'AIM_OR_SCRAMBLE';
      this.isAiming = false;
      this.aimHoldTime = 0;
      this.aimAnchorX = pos.x;
      this.aimAnchorY = pos.y;
      this.aimDragX = pos.x;
      this.aimDragY = pos.y;
    } else {
      this.pointerMode = 'STEER_GESTURE';
    }
  }

  private handlePointerMove(e: PointerEvent) {
    if (this.secondaryActionPointer && e.pointerId === this.secondaryActionPointer.id) {
      const sec = this.secondaryActionPointer;
      const pos = this.getCanvasLocalCoords(e);
      const now = performance.now();
      sec.movedMax = Math.max(sec.movedMax, Math.hypot(pos.x - sec.startX, pos.y - sec.startY));
      sec.trail.push({ x: pos.x, y: pos.y, t: now });
      while (sec.trail.length > 16 || (sec.trail.length > 1 && now - sec.trail[0].t > 280)) {
        sec.trail.shift();
      }
      const stepDx = pos.x - sec.prevX;
      const stepDy = pos.y - sec.prevY;
      let reversed = false;
      if (Math.abs(stepDx) >= 14) {
        const curDirX = Math.sign(stepDx);
        if (sec.prevDirX !== 0 && curDirX !== sec.prevDirX && now - sec.lastWiggleAt < 420) reversed = true;
        else if (sec.prevDirX === 0 || now - sec.lastWiggleAt >= 420) {
          sec.wiggleCount = 0;
          sec.lastWiggleAt = now;
        }
        sec.prevDirX = curDirX;
        sec.prevX = pos.x;
      }
      if (Math.abs(stepDy) >= 14) {
        const curDirY = Math.sign(stepDy);
        if (sec.prevDirY !== 0 && curDirY !== sec.prevDirY && now - sec.lastWiggleAt < 420) reversed = true;
        else if (sec.prevDirY === 0 || now - sec.lastWiggleAt >= 420) {
          sec.wiggleCount = 0;
          sec.lastWiggleAt = now;
        }
        sec.prevDirY = curDirY;
        sec.prevY = pos.y;
      }
      if (reversed && this.state.phase === 'PLAY_ACTIVE') {
        sec.wiggleCount += 1;
        sec.lastWiggleAt = now;
        if (sec.wiggleCount >= 2) {
          sec.wiggleCount = 0;
          sec.consumed = true;
          if (!this.isUserOffense()) {
            this.triggerActiveBlockShed();
          } else {
            const carrier = this.entities.find(ent => ent.hasBall);
            if (carrier && (carrier.stiffArmCooldown || 0) <= 0) this.triggerStiffArm();
            else if (carrier && (carrier.jukeCooldown || 0) <= 0) this.triggerJuke(Math.random() > 0.5 ? 1 : -1);
          }
        }
      }
      return;
    }

    if (e.pointerId !== this.activePointerId) return;
    const pos = this.getCanvasLocalCoords(e);

    if (this.pointerMode === 'CUSTOM_ROUTE' && this.isDrawingCustomRoutes && this.drawingReceiverIdx !== null) {
      const worldX = Math.max(2 * this.YARD_PX, Math.min(116 * this.YARD_PX, this.cameraX + pos.x));
      const worldY = Math.max(this.FIELD_TOP + 16, Math.min(this.FIELD_BOTTOM - 16, pos.y));
      const pts = this.drawnRoutes[this.drawingReceiverIdx];
      if (pts && pts.length > 0) {
        const last = pts[pts.length - 1];
        if (Math.hypot(worldX - last.x, worldY - last.y) >= 16) {
          pts.push({ x: worldX, y: worldY });
        }
      }
      return;
    }

    if (this.pointerMode === 'CUSTOM_DEFENSE' && this.isDesigningDefense && this.activeDefDesignSlot !== null) {
      const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
      const worldX = Math.max(2 * this.YARD_PX, Math.min(116 * this.YARD_PX, this.cameraX + pos.x));
      const worldY = Math.max(this.FIELD_TOP + 18, Math.min(this.FIELD_BOTTOM - 18, pos.y));
      const slot = this.activeDefDesignSlot;
      const nextBlitz = this.customDefenseConfig.blitzLanes.filter(b => b.defenderSlotIndex !== slot);
      const nextZones = this.customDefenseConfig.zoneDrops.filter(z => z.defenderSlotIndex !== slot);
      if (this.defDrawKind === 'BLITZ') {
        const lane: DefenseBlitzLane = {
          defenderSlotIndex: slot,
          targetDxFromLos: Math.min(-18, worldX - losX),
          targetY: worldY
        };
        nextBlitz.push(lane);
      } else {
        const drop: DefenseZoneDrop = {
          defenderSlotIndex: slot,
          dxFromLos: Math.max(18, worldX - losX),
          yNorm: (worldY - this.FIELD_TOP) / Math.max(1, this.FIELD_BOTTOM - this.FIELD_TOP),
          radiusPx: 28
        };
        nextZones.push(drop);
      }
      this.customDefenseConfig = {
        ...this.customDefenseConfig,
        blitzLanes: nextBlitz,
        zoneDrops: nextZones
      };
      this.state.customDefenseConfig = {
        ...this.customDefenseConfig,
        blitzLanes: [...nextBlitz],
        zoneDrops: [...nextZones]
      };
      return;
    }

    const now = performance.now();
    this.recentPointerTrail.push({ x: pos.x, y: pos.y, t: now });
    while (this.recentPointerTrail.length > 16 || (this.recentPointerTrail.length > 1 && now - this.recentPointerTrail[0].t > 280)) {
      this.recentPointerTrail.shift();
    }

    const dx = pos.x - this.gestureStartX;
    const dy = pos.y - this.gestureStartY;
    const dist = Math.hypot(dx, dy);
    this.gestureMovedMax = Math.max(this.gestureMovedMax, dist);

    if (this.pointerMode === 'RB_PRE_SNAP') {
      if (dist > 14 && this.state.phase === 'PRE_PLAY' && this.state.rbRunArmed) {
        this.pointerMode = 'STEER_GESTURE';
        this.startPlay();
        this.gestureMoveVec = {
          x: Math.max(-1, Math.min(1, dx / 20)),
          y: Math.max(-1, Math.min(1, dy / 20))
        };
        this.gestureSprint = dist > 18;
      }
      return;
    }

    if (this.pointerMode === 'AIM_OR_SCRAMBLE') {
      // Pull LEFT/BACK -> Aim Pass; Drag RIGHT -> QB Scramble / Dive!
      if (!this.isAiming && dx < -6) {
        this.isAiming = true;
        this.gestureMoveVec = { x: 0, y: 0 };
        this.gestureSprint = false;
      }

      if (this.isAiming) {
        this.aimDragX = pos.x;
        this.aimDragY = pos.y;
        this.recomputePullBackTarget();
        if (!this.aimAtMaxRange && dx > 28) {
          this.isAiming = false;
          this.pointerMode = 'STEER_GESTURE';
        }
      } else if (dist > 6) {
        this.gestureMoveVec = {
          x: Math.max(-1, Math.min(1, dx / 20)),
          y: Math.max(-1, Math.min(1, dy / 20))
        };
        this.gestureSprint = dist > 14;
      }
      return;
    }

    if (this.pointerMode === 'STEER_GESTURE' && this.state.phase === 'PLAY_ACTIVE') {
      const stepDx = pos.x - this.prevMoveX;
      const stepDy = pos.y - this.prevMoveY;
      let reversed = false;

      if (Math.abs(stepDx) >= 14) {
        const curDirX = Math.sign(stepDx);
        if (this.prevMoveDirX !== 0 && curDirX !== this.prevMoveDirX && now - this.lastSwipeWiggleAt < 420) {
          reversed = true;
        } else if (this.prevMoveDirX === 0 || now - this.lastSwipeWiggleAt >= 420) {
          this.swipeWiggleCount = 0;
          this.lastSwipeWiggleAt = now;
        }
        this.prevMoveDirX = curDirX;
        this.prevMoveX = pos.x;
      }
      if (Math.abs(stepDy) >= 14) {
        const curDirY = Math.sign(stepDy);
        if (this.prevMoveDirY !== 0 && curDirY !== this.prevMoveDirY && now - this.lastSwipeWiggleAt < 420) {
          reversed = true;
        } else if (this.prevMoveDirY === 0 || now - this.lastSwipeWiggleAt >= 420) {
          this.swipeWiggleCount = 0;
          this.lastSwipeWiggleAt = now;
        }
        this.prevMoveDirY = curDirY;
        this.prevMoveY = pos.y;
      }

      if (reversed) {
        this.swipeWiggleCount += 1;
        this.lastSwipeWiggleAt = now;
        if (this.swipeWiggleCount >= 2) {
          this.swipeWiggleCount = 0;
          this.gestureSwipeConsumed = true;
          if (!this.isUserOffense()) {
            this.triggerActiveBlockShed();
          } else {
            const carrier = this.entities.find(ent => ent.hasBall);
            if (carrier && (carrier.stiffArmCooldown || 0) <= 0) {
              this.triggerStiffArm();
            } else if (carrier && (carrier.jukeCooldown || 0) <= 0) {
              this.triggerJuke(Math.random() > 0.5 ? 1 : -1);
            }
          }
        }
      }

      if (dist > 3) {
        if (!this.isUserOffense()) {
          this.hasUserSteeredDefense = true;
        }
        this.gestureMoveVec = {
          x: Math.max(-1, Math.min(1, dx / 20)),
          y: Math.max(-1, Math.min(1, dy / 20))
        };
        this.gestureSprint = dist > 13;
      }
    }
  }

  private resolveTouchSwipeOrTap(
    startX: number,
    startY: number,
    startTime: number,
    movedMax: number,
    consumed: boolean,
    trail: { x: number; y: number; t: number }[],
    pos: { x: number; y: number },
    allowDiveBehindLosOnlyFast = false
  ) {
    if (this.state.phase !== 'PLAY_ACTIVE') return;
    const now = performance.now();
    const dt = now - startTime;
    const dx = pos.x - startX;
    const dy = pos.y - startY;
    const dist = Math.hypot(dx, dy);

    // 1. Quick Tap Gesture (dist <= 14px & brief)
    if (movedMax <= 14 && dt < 280) {
      if (this.isUserOffense()) {
        const qb = this.entities.find(ent => ent.role === 'QB' && ent.hasBall);
        const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
        if (qb && qb.x <= losX + 18) {
          const worldTapX = this.cameraX + pos.x;
          const worldTapY = pos.y;
          for (const wr of this.entities.filter(ent => ent.team === 'OFFENSE' && ent.receiverIdx !== undefined)) {
            if (Math.hypot(wr.x - worldTapX, wr.y - worldTapY) < 44) {
              this.throwToReceiver(wr.receiverIdx!, 'NORMAL');
              return;
            }
          }
        }
        this.triggerJump();
      } else {
        const worldTapX = this.cameraX + pos.x;
        const worldTapY = pos.y;
        let tappedDef: GameEntity | null = null;
        let bestDist = 52;
        for (const def of this.entities.filter(ent => ent.team === 'DEFENSE' && ent !== this.activeDefender)) {
          const d = Math.hypot(def.x - worldTapX, def.y - worldTapY);
          if (d < bestDist) {
            bestDist = d;
            tappedDef = def;
          }
        }
        if (tappedDef) {
          this.activeDefender = tappedDef;
          audio.playDefenseSwitch();
          this.addFloatingText(tappedDef.x, tappedDef.y - 24, 'SWITCH', '#38bdf8');
        } else if (this.ball.isAirborne && !this.ball.isFieldGoal) {
          this.triggerBallHawk();
        } else {
          this.triggerJump();
        }
      }
      return;
    }

    // 2. Quick Directional Swipe OR Fast End-of-Drag Flick (Dive / Slide / Juke / Hit-Stick / Shed)
    if (consumed) return;
    let sdx = 0;
    let sdy = 0;
    let isQuickSwipe = false;

    if (dt < 380 && dist > 20) {
      sdx = dx;
      sdy = dy;
      isQuickSwipe = true;
    } else if (trail.length >= 2) {
      const flickSample = trail.find(s => now - s.t <= 210 && now - s.t >= 20) || trail[0];
      const fdt = Math.max(20, now - flickSample.t);
      const fdx = pos.x - flickSample.x;
      const fdy = pos.y - flickSample.y;
      const fdist = Math.hypot(fdx, fdy);
      const fspeed = fdist / fdt;
      if (fdt <= 220 && fdist >= 30 && fspeed >= 0.26) {
        sdx = fdx;
        sdy = fdy;
        isQuickSwipe = true;
      }
    }

    if (!isQuickSwipe) return;

    if (this.isUserOffense()) {
      const qb = this.entities.find(ent => ent.role === 'QB' && ent.hasBall);
      const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
      const qbBehindLosNotScrambling = Boolean(qb && !this.qbScrambling && qb.x <= losX + 6);
      if (sdx > 20 && Math.abs(sdx) >= Math.abs(sdy) * 0.92) {
        if (!allowDiveBehindLosOnlyFast || !qbBehindLosNotScrambling || (dt < 250 && sdx > 36)) {
          this.triggerDive();
        }
      } else if (Math.abs(sdy) > 18 && Math.abs(sdy) > Math.abs(sdx)) {
        this.triggerJuke(Math.sign(sdy));
      }
    } else if (this.activeDefender && Math.hypot(sdx, sdy) > 24) {
      if (this.activeDefender.isBlocked) {
        const nearBlk = this.entities.find(
          b =>
            b.team === 'OFFENSE' &&
            ['LT', 'LG', 'C', 'RG', 'RT', 'TE'].includes(b.role) &&
            Math.hypot(b.x - this.activeDefender!.x, b.y - this.activeDefender!.y) < 30
        );
        if (nearBlk) {
          this.attemptBlockShed(this.activeDefender, nearBlk);
          return;
        }
      }
      this.executeDefenderDive(this.activeDefender);
    }
  }

  private handlePointerUp(e: PointerEvent) {
    if (this.secondaryActionPointer && e.pointerId === this.secondaryActionPointer.id) {
      const sec = this.secondaryActionPointer;
      const pos = this.getCanvasLocalCoords(e);
      try {
        if (this.canvas.hasPointerCapture(e.pointerId)) {
          this.canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }
      this.secondaryActionPointer = null;
      this.resolveTouchSwipeOrTap(
        sec.startX,
        sec.startY,
        sec.startTime,
        sec.movedMax,
        sec.consumed,
        sec.trail,
        pos,
        false
      );
      return;
    }

    if (e.pointerId !== this.activePointerId) return;
    const pos = this.getCanvasLocalCoords(e);

    try {
      if (this.canvas.hasPointerCapture(e.pointerId)) {
        this.canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    this.activePointerId = null;

    if (this.pointerMode === 'CUSTOM_ROUTE' && this.isDrawingCustomRoutes && this.drawingReceiverIdx !== null) {
      this.drawingReceiverIdx = null;
      this.pointerMode = 'NONE';
      this.emitState();
      return;
    }

    if (this.pointerMode === 'CUSTOM_DEFENSE' && this.isDesigningDefense && this.activeDefDesignSlot !== null) {
      this.activeDefDesignSlot = null;
      this.pointerMode = 'NONE';
      this.setupEntities(false);
      this.emitState();
      return;
    }

    const wasAimMode = this.pointerMode === 'AIM_OR_SCRAMBLE';
    const fromPrePlay = this.startedInPrePlay;
    const trailSnapshot = [...this.recentPointerTrail];
    this.startedInPrePlay = false;
    this.pointerMode = 'NONE';
    this.gestureMoveVec = { x: 0, y: 0 };
    this.gestureSprint = false;
    this.recentPointerTrail = [];

    if (wasAimMode && this.isAiming) {
      const pullX = this.aimAnchorX - this.aimDragX;
      const pullDist = Math.hypot(pullX, this.aimAnchorY - this.aimDragY);
      const hitLimit = this.aimAtMaxRange;
      this.isAiming = false;
      this.aimAtMaxRange = false;

      const minPullX = fromPrePlay ? 8 : 5;
      const minPullDist = fromPrePlay ? 10 : 6;
      if ((pullX > minPullX && pullDist > minPullDist) || (hitLimit && pullDist > minPullDist)) {
        // Throw directly to the player's aimed turf coordinates (always executes even at QB throwing limit!)
        this.throwBall(this.aimTargetX, this.aimTargetY, undefined, this.aimLockedReceiver);
        this.aimLockedReceiver = null;
        return;
      }
      this.aimLockedReceiver = null;
      if (fromPrePlay) {
        return;
      }
    }

    this.resolveTouchSwipeOrTap(
      this.gestureStartX,
      this.gestureStartY,
      this.gestureStartTime,
      this.gestureMovedMax,
      this.gestureSwipeConsumed,
      trailSnapshot,
      pos,
      wasAimMode
    );
  }

  private syncKeyboardMoveVector() {
    let kx = 0;
    let ky = 0;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) kx -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) kx += 1;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) ky -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) ky += 1;
    this.keyMove = { x: kx, y: ky };
    this.keySprint = this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight');
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (this.isPaused) return;
    const tag = (document.activeElement as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    this.keysHeld.add(e.code);
    this.syncKeyboardMoveVector();

    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      if (this.state.phase === 'PRE_PLAY') this.startPlay();
      else if (this.state.phase === 'KICK_METER') this.handleKickMeterPress();
      else if (this.state.phase === 'PLAY_ACTIVE') {
        if (!this.isUserOffense() && this.ball.isAirborne) this.triggerBallHawk();
        else this.triggerJump();
      }
    } else if ((e.code === 'KeyF' || e.code === 'Enter') && !e.repeat) {
      if (this.state.phase === 'PLAY_ACTIVE') {
        e.preventDefault();
        if (this.isUserOffense()) this.triggerDive();
        else this.triggerHitStick();
      }
    } else if (e.code === 'KeyP' && !e.repeat && this.state.phase === 'PLAY_ACTIVE' && this.isUserOffense()) {
      e.preventDefault();
      this.triggerPumpFake();
    } else if (e.code === 'KeyT' && !e.repeat && this.state.phase === 'PLAY_ACTIVE' && this.isUserOffense()) {
      e.preventDefault();
      this.cyclePassTrajectory();
    } else if (e.code === 'KeyS' && !e.repeat && this.state.phase === 'PLAY_ACTIVE' && this.isUserOffense()) {
      const qb = this.entities.find(ent => ent.role === 'QB' && ent.hasBall);
      const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
      if (qb && qb.x <= losX + 12 && !this.qbScrambling) {
        e.preventDefault();
        this.triggerScramble();
      }
    } else if (e.code === 'KeyH' && !e.repeat && this.state.phase === 'PRE_PLAY' && this.isUserOffense()) {
      e.preventDefault();
      this.hotRouteReceiver(0);
    } else if (e.code === 'KeyQ' && !e.repeat && this.state.phase === 'PLAY_ACTIVE') {
      if (this.isUserOffense()) this.triggerJuke(-1);
      else this.triggerActiveBlockShed();
    } else if (e.code === 'KeyE' && !e.repeat && this.state.phase === 'PLAY_ACTIVE') {
      if (this.isUserOffense()) this.triggerJuke(1);
      else this.triggerActiveBlockShed();
    } else if ((e.code === 'KeyR' || e.code === 'KeyC') && !e.repeat && this.state.phase === 'PLAY_ACTIVE') {
      e.preventDefault();
      if (this.isUserOffense()) this.triggerStiffArm();
      else this.triggerActiveBlockShed();
    } else if (e.code === 'Tab' && !e.repeat && this.state.phase === 'PLAY_ACTIVE' && !this.isUserOffense()) {
      e.preventDefault();
      this.switchDefender();
    } else if (!e.repeat && this.state.phase === 'PLAY_ACTIVE' && this.isUserOffense()) {
      const pType =
        this.selectedPassTrajectory !== 'AUTO'
          ? this.selectedPassTrajectory === 'TOUCH'
            ? 'NORMAL'
            : this.selectedPassTrajectory
          : e.shiftKey
            ? 'BULLET'
            : 'NORMAL';
      if (e.code === 'Digit1') this.throwToReceiver(0, pType);
      else if (e.code === 'Digit2') this.throwToReceiver(1, pType);
      else if (e.code === 'Digit3') this.throwToReceiver(2, pType);
    }
  }

  private handleKeyUp(e: KeyboardEvent) {
    this.keysHeld.delete(e.code);
    this.syncKeyboardMoveVector();
  }

  private bindInputs() {
    this.canvas.addEventListener('pointerdown', this.boundPointerDown);
    this.canvas.addEventListener('touchstart', this.boundPreventNativeTouch, { passive: false });
    this.canvas.addEventListener('touchmove', this.boundPreventNativeTouch, { passive: false });
    this.canvas.addEventListener('contextmenu', this.boundPreventNativeTouch);
    this.canvas.addEventListener('selectstart', this.boundPreventNativeTouch);
    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
    window.addEventListener('pointercancel', this.boundPointerUp);
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
  }

  public loop = (time: number) => {
    const dt = (time - this.lastTime) / 1000;
    this.lastTime = time;

    this.update(dt);
    this.render();

    this.animId = requestAnimationFrame(this.loop);
  };

  public start() {
    audio.stopMenuMusic();
    this.lastTime = performance.now();
    this.animId = requestAnimationFrame(this.loop);
    audio.startCrowdAmbience();
  }

  public stop() {
    cancelAnimationFrame(this.animId);
    if (this.playTimeoutId) clearTimeout(this.playTimeoutId);
    if (this.simTimerId) clearInterval(this.simTimerId);
    this.replayPlayback = null;
    this.canvas.removeEventListener('pointerdown', this.boundPointerDown);
    this.canvas.removeEventListener('touchstart', this.boundPreventNativeTouch);
    this.canvas.removeEventListener('touchmove', this.boundPreventNativeTouch);
    this.canvas.removeEventListener('contextmenu', this.boundPreventNativeTouch);
    this.canvas.removeEventListener('selectstart', this.boundPreventNativeTouch);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    window.removeEventListener('pointercancel', this.boundPointerUp);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    audio.stopCrowdAmbience();
  }
}
