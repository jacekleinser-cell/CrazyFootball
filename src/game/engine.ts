import {
  Team,
  Player,
  WeatherType,
  OffensivePlay,
  PlayRouteType,
  GameDifficulty,
  CustomRouteOffset,
  BallStyle,
  GameplanType,
  DefensiveScheme,
  SavedMatchSnapshot,
  CustomDefenseSchemeConfig,
  DefenseBlitzLane,
  DefenseZoneDrop,
  MatchEnvironmentState,
  FieldCondition,
  BodyType
} from '../types';
import { calculateQbMaxThrowYards } from '../data/teams';
import { audio } from '../utils/audio';
import { formatPlayerName } from '../utils/storage';
import { drawNflShieldOnCanvas, drawTeamEmblemOnCanvas } from '../utils/teamLogos';
import { PLAYBOOK } from './playbook';
import {
  DEFENSIVE_SCHEMES,
  GameEntity,
  GameRole,
  FootballBall,
  Particle,
  FloatingText,
  PenaltyInfo,
  ChallengeablePlay,
  MatchState,
  MatchLeaderSummary,
  ReplayFrame
} from './engineTypes';

import {
  MpActionPayload,
  MpEntityTuple,
  MpInputPayload,
  MpLedgerState,
  MpPlayResultPayload,
  MpSeat,
  MpSnapshotPayload
} from '../multiplayer/types';

export { PLAYBOOK };
export * from './engineTypes';

const MP_ROLES: GameRole[] = [
  'QB', 'RB', 'WR', 'TE', 'LT', 'LG', 'C', 'RG', 'RT',
  'LE', 'DT1', 'DT2', 'RE', 'LB', 'CB', 'S', 'K', 'P'
];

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

  // Online Multiplayer Callbacks & State
  public onMpLockPlay?: (playId?: string, scheme?: DefensiveScheme) => void;
  public onMpInput?: (input: MpInputPayload) => void;
  public onMpAction?: (payload: MpActionPayload) => void;
  public onMpSnapshot?: (snapshot: MpSnapshotPayload) => void;
  public onMpPlayResult?: (result: MpPlayResultPayload) => void;
  private remoteMove = { x: 0, y: 0 };
  private remoteSprint = false;
  private actingRemoteSide = false;
  private lastMpInputEmit = 0;
  private lastMpSnapEmit = 0;
  private mpSnapSeq = 0;
  private mpReportedHomeScore = 0;
  private mpReportedAwayScore = 0;
  private mpLastSfxPulse: string | null = null;
  private mpLastSeenSnapSeq = -1;
  private mpEntityTargets: { x: number; y: number; z: number; vx: number; vy: number; facing: number }[] = [];
  private mpBallTarget: { x: number; y: number; z: number; vx: number; vy: number; vz: number } | null = null;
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
  private looseFumbleStallFrames = 0;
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
  private lastIntendedReceiver: GameEntity | null = null;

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
  private weatherParticles: { x: number; y: number; speed: number; size: number; layer: 0 | 1 | 2; driftOffset: number; swayAmp: number }[] = [];
  private rainSplashes: { x: number; y: number; radius: number; maxRadius: number; alpha: number }[] = [];
  private fogBanks: { x: number; y: number; width: number; height: number; speed: number; alpha: number }[] = [];
  private turfPatches: { x: number; y: number; rx: number; ry: number; kind: 'PUDDLE' | 'MUD' | 'SNOW_DRIFT' }[] = [];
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
  private tdCamZoom = 1;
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
  private pendingTdAdvance: (() => void) | null = null;
  private qbPassOverride = false;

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
    wrTargets: [0, 0, 0, 0]
  };
  private userCompletions = 0;
  private userPassAttempts = 0;
  private userTouchdowns = 0;
  private userStopsAndTurnovers = 0;
  private initialStatsSnap = new Map<string, {
    passCompletions: number;
    passAttempts: number;
    passYards: number;
    passTds: number;
    interceptionsThrown: number;
    sacksTaken: number;
    rushCarries: number;
    rushYards: number;
    rushTds: number;
    receptions: number;
    recYards: number;
    recTds: number;
    tackles: number;
    tacklesForLoss: number;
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
  private pointerMode: 'NONE' | 'AIM_OR_SCRAMBLE' | 'STEER_GESTURE' | 'CUSTOM_ROUTE' | 'CUSTOM_DEFENSE' | 'RB_PRE_SNAP' | 'RUN_OR_PASS_SNAP' = 'NONE';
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
    } else if (this.state.multiplayer?.enabled) {
      this.setupEntities();
      this.state.phase = 'PRE_PLAY';
      this.state.lastPlayResultText = 'MULTIPLAYER KICKOFF — LOCK IN PLAYS!';
    } else {
      this.setupEntities();
      this.initCoinFlip('START');
    }
    this.mpReportedHomeScore = this.state.homeScore;
    this.mpReportedAwayScore = this.state.awayScore;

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
    // Difficulty is locked at kickoff and cannot change until the match has ended.
    if (this.state.phase !== 'GAME_OVER') return;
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
    this.emitMpPlayResult('GAME_OVER', this.state.lastPlayResultText);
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
    if (this.isMpActive() && !this.isUserOffense() && this.state.multiplayer?.defenseLocked) {
      return this.state.defensiveScheme || 'COVER_2_ZONE';
    }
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

  private getOffensiveStartersForCoaching() {
    const offTeam = this.getOffenseTeam();
    const healthyOffPool = offTeam.roster.filter(p => !p.injuryStatus);
    const activeOffRoster = healthyOffPool.filter(p => !p.isBenched);
    const offPool = activeOffRoster.length >= 5 ? activeOffRoster : healthyOffPool.length >= 5 ? healthyOffPool : offTeam.roster;
    const usedIds = new Set<string>();
    const pick = (positions: string[]): Player | undefined => {
      for (const pos of positions) {
        const found = offPool.find(p => p.position === pos && !usedIds.has(p.id));
        if (found) {
          usedIds.add(found.id);
          return found;
        }
      }
      for (const pos of positions) {
        const found = offTeam.roster.find(p => p.position === pos && !p.injuryStatus && !usedIds.has(p.id));
        if (found) {
          usedIds.add(found.id);
          return found;
        }
      }
      return undefined;
    };
    const qb = pick(['QB']);
    const rb = pick(['RB']);
    const wr1 = pick(['WR']);
    const wr2 = pick(['WR']);
    const te = pick(['TE', 'WR']);
    const wr3 = pick(['WR', 'TE', 'RB']);
    return { qb, rb, wr1, wr2, te, wr3 };
  }

  private selectFreshOffensivePlay(currentId?: string): OffensivePlay {
    const down = this.state.down;
    const dist = this.state.distance;
    const los = this.state.lineOfScrimmage;
    const qtr = this.state.quarter;
    const time = this.state.timeRemaining;
    const curPlay = PLAYBOOK.find(p => p.id === currentId);
    const fieldZone = this.getFieldZoneLabel(los);

    const { qb, rb, wr1, wr2, te, wr3 } = this.getOffensiveStartersForCoaching();
    const qbArm = qb?.attributes.throwPower ?? 78;
    const qbAcc = qb?.attributes.throwAccuracy ?? 78;
    const qbMob = qb?.attributes.mobility ?? 72;
    const wrSlots: Array<{ idx: 0 | 1 | 2 | 3; player: Player | undefined; isTe: boolean }> = [
      { idx: 0, player: wr1, isTe: false },
      { idx: 1, player: wr2, isTe: false },
      { idx: 2, player: te, isTe: true },
      { idx: 3, player: wr3, isTe: false },
    ];
    const maxWrSpeed = Math.max(...[wr1, wr2, wr3].map(w => w?.attributes.speed ?? 82));
    const maxWrRoute = Math.max(...[wr1, wr2, wr3].map(w => (w ? ((w.attributes.routeRunning ?? 76) + w.attributes.agility) / 2 : 76)));
    const teRecvRating = te
      ? (te.attributes.catching ?? 76) * 0.55 + (te.attributes.routeRunning ?? 74) * 0.25 + te.attributes.speed * 0.20
      : 74;
    const rbPowerRating = rb ? (rb.attributes.strength * 0.5 + (rb.attributes.carrying ?? 78) * 0.5) : 76;
    const rbSpeedRating = rb ? (rb.attributes.speed * 0.6 + rb.attributes.agility * 0.4) : 82;

    let pool = PLAYBOOK.filter(p => p.id !== currentId && p.id !== 'special-fg' && p.id !== 'special-punt' && !p.isAlwaysWorks);
    const runPlays = pool.filter(p => p.type === 'RUN');
    const passPlays = pool.filter(p => p.type === 'PASS');
    const isTwoMinDrill = (qtr === 2 || qtr >= 4) && time <= 125;

    let reason = `${fieldZone} · ${down}&${dist}`;

    if (los < 10) {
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

    // Score plays against active offensive strengths so Auto Coach calls to your roster
    const scored = finalPool.map(p => {
      let score = Math.random() * 6;
      if (p.type === 'PASS') {
        const hasDeep = p.routes.some(r => r.route === 'POST' || r.route === 'CORNER' || r.route === 'FADE' || r.route === 'STREAK' || r.route === 'WHEEL');
        const hasQuick = p.routes.some(r => r.route === 'SLANT' || r.route === 'DRAG' || r.route === 'IN' || r.route === 'OUT' || r.route === 'TEXAS' || r.route === 'DIG');
        const teRoute = p.routes.find(r => r.receiverIndex === 2)?.route;
        if (hasDeep && qbArm >= 86 && maxWrSpeed >= 89 && los < 86) score += 10;
        if (hasQuick && (qbAcc >= 86 || maxWrRoute >= 85)) score += 9;
        if (teRoute && ['SEAM', 'CORNER', 'TEXAS', 'DIG'].includes(teRoute) && teRecvRating >= 82) score += 8;
        if (p.isQbBootleg && qbMob >= 83) score += 9;
      } else {
        if (p.isQbBootleg && qbMob >= 84) score += 11;
        if (p.isRunInside && rbPowerRating >= 83) score += 9;
        if (!p.isRunInside && !p.isQbBootleg && rbSpeedRating >= 86) score += 9;
      }
      return { p, score };
    }).sort((a, b) => b.score - a.score);

    const topSliceCount = Math.max(1, Math.min(4, Math.ceil(scored.length * 0.35)));
    const baseChosen = scored[Math.floor(Math.random() * topSliceCount)]?.p || PLAYBOOK[0];

    let chosen: OffensivePlay = baseChosen;
    let routeAdjustmentNote = '';

    // Dynamically adjust 1-2 routes on single-player PASS plays to match standout receiver traits
    if (!this.isMpActive() && baseChosen.type === 'PASS' && baseChosen.routes.length > 0 && baseChosen.id !== 'play-crazy-miracle') {
      const clonedRoutes = baseChosen.routes.map(r => ({ ...r }));
      const upgrades: { idx: number; newRoute: OffensivePlay['routes'][number]['route']; edge: number; note: string }[] = [];

      for (const slot of wrSlots) {
        const pl = slot.player;
        if (!pl) continue;
        const routeEntry = clonedRoutes.find(r => r.receiverIndex === slot.idx);
        if (!routeEntry) continue;

        const spd = pl.attributes.speed;
        const rte = pl.attributes.routeRunning ?? 76;
        const agi = pl.attributes.agility;
        const cth = pl.attributes.catching ?? 76;
        const jmp = pl.attributes.jumping ?? 76;

        if (slot.isTe) {
          if ((cth >= 86 || rte >= 84) && ['FLAT', 'HITCH', 'STREAK'].includes(routeEntry.route)) {
            const nextRoute = los >= 82 ? 'CORNER' : agi >= 83 ? 'TEXAS' : 'SEAM';
            if (nextRoute !== routeEntry.route) {
              upgrades.push({
                idx: slot.idx,
                newRoute: nextRoute,
                edge: cth + rte - 150,
                note: `${pl.lastName} ${nextRoute}`,
              });
            }
          }
        } else {
          if (spd >= 91 && qbArm >= 84 && los < 84 && dist >= 5 && ['FLAT', 'HITCH', 'CURL', 'DRAG'].includes(routeEntry.route)) {
            const nextRoute = spd >= 94 ? 'POST' : 'CORNER';
            upgrades.push({
              idx: slot.idx,
              newRoute: nextRoute,
              edge: spd + qbArm - 165,
              note: `${pl.lastName} Deep ${nextRoute}`,
            });
          } else if ((rte >= 89 || agi >= 90) && ['STREAK', 'FADE', 'FLAT'].includes(routeEntry.route)) {
            const nextRoute = los >= 80 || dist <= 6 ? 'SLANT' : slot.idx === 1 ? 'DIG' : 'TEXAS';
            if (nextRoute !== routeEntry.route) {
              upgrades.push({
                idx: slot.idx,
                newRoute: nextRoute,
                edge: Math.max(rte, agi) - 75,
                note: `${pl.lastName} ${nextRoute}`,
              });
            }
          } else if (los >= 80 && (cth >= 89 || jmp >= 88) && ['DRAG', 'FLAT'].includes(routeEntry.route)) {
            upgrades.push({
              idx: slot.idx,
              newRoute: 'FADE',
              edge: cth + jmp - 162,
              note: `${pl.lastName} RZ Fade`,
            });
          }
        }
      }

      if (upgrades.length > 0) {
        upgrades.sort((a, b) => b.edge - a.edge);
        const applied = upgrades.slice(0, 2);
        for (const up of applied) {
          const entry = clonedRoutes.find(r => r.receiverIndex === up.idx);
          if (entry) entry.route = up.newRoute;
        }
        routeAdjustmentNote = applied.map(a => a.note).join(' + ');
        chosen = {
          ...baseChosen,
          routes: clonedRoutes,
        };
      }
    }

    if (!routeAdjustmentNote) {
      if (chosen.type === 'RUN' && rb && rb.overall >= 85) {
        routeAdjustmentNote = `Feed #${rb.number} ${rb.lastName}`;
      } else if (chosen.type === 'PASS' && qb && qb.overall >= 88 && qbMob >= 85 && chosen.isQbBootleg) {
        routeAdjustmentNote = `${qb.lastName} Rollout Edge`;
      }
    }

    if (this.isUserOffense()) {
      this.state.autoCoachCall = {
        side: 'OFFENSE',
        playName: chosen.name,
        fieldZone,
        reason: routeAdjustmentNote ? `${reason} · ${routeAdjustmentNote}` : reason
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
      audio.pauseLiveAudio();
    } else {
      this.lastTime = performance.now();
      audio.resumeLiveAudio();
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

  private clampFieldY(y: number): number {
    return Math.max(this.FIELD_TOP + 18, Math.min(this.FIELD_BOTTOM - 18, y));
  }

  private getDifficultyProfile() {
    const d = this.state.difficulty as string;
    let base = {
      offSpeedMult: 0.90,
      sprintMult: 1.15,
      defSpeedMult: 0.90,
      passRushFactor: 0.95,
      coverageTightness: 0.98,
      blitzChance: 0.26,
      olBlockBonusSec: 0.20
    };

    if (d === 'Rookie' || d === 'Easy') {
      base = {
        offSpeedMult: 0.86,
        sprintMult: 1.15,
        defSpeedMult: 0.86,
        passRushFactor: 0.72,
        coverageTightness: 0.82,
        blitzChance: 0.14,
        olBlockBonusSec: 0.85
      };
    } else if (d === 'All-Star' || d === 'Hard') {
      base = {
        offSpeedMult: 0.94,
        sprintMult: 1.15,
        defSpeedMult: 0.94,
        passRushFactor: 1.14,
        coverageTightness: 1.08,
        blitzChance: 0.38,
        olBlockBonusSec: -0.08
      };
    } else if (d === 'Legend' || d === 'Expert') {
      base = {
        offSpeedMult: 0.98,
        sprintMult: 1.15,
        defSpeedMult: 0.98,
        passRushFactor: 1.28,
        coverageTightness: 1.16,
        blitzChance: 0.48,
        olBlockBonusSec: -0.22
      };
    }

    const defOdds = Math.max(0.6, Math.min(1.4, (this.state.odds?.cpuDefenseOdds ?? 100) / 100));
    const offOdds = Math.max(0.6, Math.min(1.4, (this.state.odds?.cpuOffenseOdds ?? 100) / 100));

    if (this.isUserOffense()) {
      base.passRushFactor *= defOdds;
      base.coverageTightness *= 0.88 + defOdds * 0.12;
      base.olBlockBonusSec += (1 - defOdds) * 0.65;
    } else {
      base.offSpeedMult *= 0.92 + offOdds * 0.08;
      base.defSpeedMult *= 0.92 + offOdds * 0.08;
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
    if (this.state.phase !== 'PRE_PLAY' || !this.canControlOffense()) return;
    if (this.isMpActive() && this.state.multiplayer?.offenseLocked) return;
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
    if (this.state.phase !== 'PLAY_ACTIVE' || !this.canControlOffense()) return;
    if (this.isMpGuest() && !this.actingRemoteSide) {
      const dirY: -1 | 1 =
        dirOverride !== undefined && dirOverride !== 0
          ? (dirOverride < 0 ? -1 : 1)
          : this.gestureMoveVec.y !== 0
            ? (this.gestureMoveVec.y < 0 ? -1 : 1)
            : this.virtualMove.y !== 0
              ? (this.virtualMove.y < 0 ? -1 : 1)
              : 1;
      this.onMpAction?.({ action: 'JUKE', jukeDir: dirY });
      return;
    }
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
      this.mpLastSfxPulse = 'JUKE';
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
    if (this.isMpGuest() && !this.actingRemoteSide) {
      this.onMpAction?.({ action: 'JUMP' });
      return;
    }
    const calcJumpVz = (ent: GameEntity, bonus = 0) => {
      const jmp = ent.playerRef?.attributes.jumping ?? 76;
      return 5.4 + (jmp / 100) * 1.75 + bonus;
    };

    if (this.canControlOffense()) {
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
    } else if (this.canControlDefense() && this.activeDefender && this.activeDefender.z === 0 && !this.activeDefender.isDiving && this.activeDefender.knockdownTimer === 0) {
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
    if (this.isMpGuest() && !this.actingRemoteSide) {
      this.onMpAction?.({ action: this.isUserOffense() ? 'DIVE' : 'HIT_STICK' });
      return;
    }

    if (this.canControlOffense()) {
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
    } else if (this.canControlDefense() && this.activeDefender && !this.activeDefender.isDiving && this.activeDefender.knockdownTimer === 0) {
      this.executeDefenderDive(this.activeDefender);
    }
  }

  public triggerStiffArm() {
    if (this.state.phase !== 'PLAY_ACTIVE' || !this.canControlOffense() || this.isAiming) return;
    if (this.isMpGuest() && !this.actingRemoteSide) {
      this.onMpAction?.({ action: 'STIFF_ARM' });
      return;
    }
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
    if (this.state.phase !== 'PLAY_ACTIVE' || !this.canControlDefense() || !this.activeDefender) return;
    if (this.isMpGuest() && !this.actingRemoteSide) {
      this.onMpAction?.({ action: 'SHED_BLOCK' });
      return;
    }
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
    if (this.isMpGuest() && !this.actingRemoteSide) {
      this.onMpAction?.({ action: 'CYCLE_TRAJECTORY' });
    }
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
    if (this.state.phase !== 'PLAY_ACTIVE' || !this.canControlOffense()) return;
    if (this.isMpGuest() && !this.actingRemoteSide) {
      this.onMpAction?.({ action: 'PUMP' });
      return;
    }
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
    if (this.state.phase !== 'PLAY_ACTIVE' || !this.canControlOffense()) return;
    if (this.isMpGuest() && !this.actingRemoteSide) {
      this.onMpAction?.({ action: 'SCRAMBLE' });
      return;
    }
    const qb = this.entities.find(e => e.role === 'QB' && e.hasBall);
    if (!qb) return;
    this.qbScrambling = true;
    this.isQbRollingOut = false;
    qb.speed = Math.max(qb.speed, 2.25);
    qb.vx += 1.45;
    audio.playJuke();
    this.spawnTurfBurst(qb.x, qb.y + 10, '#38bdf8');
    this.addFloatingText(qb.x, qb.y - 28, '⚡ SCRAMBLE BURST!', '#38bdf8');
    this.emitState();
  }

  public triggerRollOut(dirOverride?: number) {
    if (this.state.phase !== 'PLAY_ACTIVE' || !this.canControlOffense()) return;
    if (this.isMpGuest() && !this.actingRemoteSide) {
      const dir: -1 | 1 = dirOverride !== undefined && dirOverride !== 0 ? (dirOverride < 0 ? -1 : 1) : (this.isQbRollingOut ? (this.qbRollOutDir < 0 ? 1 : -1) : 1);
      this.onMpAction?.({ action: 'ROLLOUT', rollDir: dir });
      return;
    }
    const qb = this.entities.find(e => e.role === 'QB' && e.hasBall);
    if (!qb) return;
    const dir = dirOverride !== undefined && dirOverride !== 0
      ? Math.sign(dirOverride)
      : (this.isQbRollingOut ? -this.qbRollOutDir : (qb.y > (this.FIELD_TOP + this.FIELD_BOTTOM) / 2 ? -1 : 1));
    this.isQbRollingOut = true;
    this.qbRollOutDir = dir;
    this.autoDropbackTimer = 0;
    qb.vy = dir * Math.max(2.15, qb.speed * 1.1);
    qb.vx = 0.45;
    qb.facing = 1;
    audio.playJuke();
    this.spawnTurfBurst(qb.x, qb.y + 10, '#38bdf8');
    this.addFloatingText(qb.x, qb.y - 28, dir < 0 ? 'ROLL LEFT!' : 'ROLL RIGHT!', '#38bdf8');
    this.emitState();
  }

  public triggerHitStick() {
    if (this.state.phase !== 'PLAY_ACTIVE' || !this.canControlDefense() || !this.activeDefender) return;
    if (this.isMpGuest() && !this.actingRemoteSide) {
      this.onMpAction?.({ action: 'HIT_STICK' });
      return;
    }
    const def = this.activeDefender;
    if (def.knockdownTimer > 0 || def.isDiving) return;
    this.executeDefenderDive(def);
    this.emitState();
  }

  public triggerBallHawk() {
    if (this.state.phase !== 'PLAY_ACTIVE' || !this.canControlDefense()) return;
    if (this.isMpGuest() && !this.actingRemoteSide) {
      this.onMpAction?.({ action: 'BALL_HAWK' });
      return;
    }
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
    const hawkSpeed = Math.max(bestDef.speed * 1.55, 4.15);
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
    if (this.state.phase !== 'PRE_PLAY' || !this.canControlOffense()) return '';
    if (this.isMpActive() && this.state.multiplayer?.offenseLocked && !this.actingRemoteSide) return '';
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

    if (this.isMpGuest() && !this.actingRemoteSide) {
      this.onMpAction?.({ action: 'HOT_ROUTE', hotRouteIdx: receiverIdx });
    }

    this.setupEntities(false);
    audio.playSelect();
    const label = receiverIdx === 0 ? 'WR1' : receiverIdx === 1 ? 'WR2' : receiverIdx === 2 ? 'TE' : 'WR3';
    this.addFloatingText(
      (10 + this.state.lineOfScrimmage) * this.YARD_PX,
      this.FIELD_TOP + 50 + receiverIdx * 45,
      `${label}: ${nextRoute}`,
      '#38bdf8'
    );
    this.emitState();
    return nextRoute;
  }

  public callAutoCoachPlay(): OffensivePlay | null {
    if (this.state.phase !== 'PRE_PLAY' || !this.canControlOffense()) return null;
    if (this.isMpActive() && this.state.multiplayer?.offenseLocked) return null;
    const chosen = this.selectFreshOffensivePlay(this.state.selectedPlay.id);
    this.state.selectedPlay = chosen;
    this.state.playFlipped = false;
    this.setupEntities(false);
    audio.playSelect();
    const banner = this.state.autoCoachCall?.reason || chosen.name;
    this.addFloatingText(
      (10 + this.state.lineOfScrimmage) * this.YARD_PX,
      this.FIELD_TOP + 34,
      `AUTO COACH: ${banner}`,
      '#fbbf24'
    );
    this.emitState();
    return chosen;
  }

  public switchDefender() {
    if (this.state.phase !== 'PLAY_ACTIVE' || !this.canControlDefense()) return;
    if (this.isMpGuest() && !this.actingRemoteSide) {
      this.onMpAction?.({ action: 'SWITCH_DEFENDER' });
      return;
    }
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
      const hitSpeed = Math.min(5.4, Math.max(3.4, dist / 6.5));
      def.diveTimer = Math.max(8, Math.min(18, Math.round(dist / Math.max(3.6, hitSpeed)) + 2));
      def.vx = (dx / dist) * hitSpeed;
      def.vy = (dy / dist) * hitSpeed;
      def.facing = dx >= 0 ? 1 : -1;
    } else {
      def.diveTimer = 14;
      def.vx = def.facing * 4.2;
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

  public isMpActive(): boolean {
    return Boolean(this.state.multiplayer?.enabled);
  }

  private isMpHost(): boolean {
    return Boolean(this.state.multiplayer?.enabled && this.state.multiplayer.isHost);
  }

  private isMpGuest(): boolean {
    return Boolean(this.state.multiplayer?.enabled && !this.state.multiplayer.isHost);
  }

  private isUserOffense(): boolean {
    const isUserHome = this.state.isUserHome;
    return (this.state.possession === 'HOME' && isUserHome) ||
           (this.state.possession === 'AWAY' && !isUserHome);
  }

  private canControlOffense(): boolean {
    return this.actingRemoteSide ? !this.isUserOffense() : this.isUserOffense();
  }

  private canControlDefense(): boolean {
    return this.actingRemoteSide ? this.isUserOffense() : !this.isUserOffense();
  }

  public setMpPlayLocked(offenseLocked: boolean, defenseLocked: boolean) {
    if (!this.state.multiplayer) return;
    this.state.multiplayer = {
      ...this.state.multiplayer,
      offenseLocked,
      defenseLocked,
    };
    this.emitState();
  }

  public setMpOpponentConnected(connected: boolean) {
    if (!this.state.multiplayer) return;
    this.state.multiplayer = {
      ...this.state.multiplayer,
      opponentConnected: connected,
    };
    this.emitState();
  }

  public applyRemoteMpInput(input: MpInputPayload) {
    this.remoteMove = {
      x: Math.max(-1, Math.min(1, Number(input?.moveX) || 0)),
      y: Math.max(-1, Math.min(1, Number(input?.moveY) || 0)),
    };
    this.remoteSprint = Boolean(input?.sprint);
  }

  public applyRemoteMpAction(fromSeat: MpSeat, payload: MpActionPayload) {
    if (!this.isMpActive()) return;
    const isOffSender = fromSeat === this.state.possession;
    const isLocalSender = fromSeat === this.state.multiplayer?.localSeat;
    if (isLocalSender) return;

    this.actingRemoteSide = true;
    try {
      switch (payload.action) {
        case 'THROW_RECEIVER':
          if (isOffSender && typeof payload.receiverIndex === 'number') {
            this.throwToReceiver(payload.receiverIndex, payload.passType);
          }
          break;
        case 'THROW_BALL':
          if (isOffSender && payload.targetX !== undefined && payload.targetY !== undefined) {
            this.throwBall(payload.targetX, payload.targetY, payload.passType);
          }
          break;
        case 'JUMP':
          this.triggerJump();
          break;
        case 'DIVE':
        case 'SLIDE':
          this.triggerDive();
          break;
        case 'JUKE':
          if (isOffSender) this.triggerJuke(payload.jukeDir);
          break;
        case 'STIFF_ARM':
          if (isOffSender) this.triggerStiffArm();
          break;
        case 'PUMP':
          if (isOffSender) this.triggerPumpFake();
          break;
        case 'SCRAMBLE':
          if (isOffSender) this.triggerScramble();
          break;
        case 'ROLLOUT':
          if (isOffSender) this.triggerRollOut(payload.rollDir);
          break;
        case 'CYCLE_TRAJECTORY':
          if (isOffSender) this.cyclePassTrajectory();
          break;
        case 'HOT_ROUTE':
          if (isOffSender && typeof payload.hotRouteIdx === 'number') {
            this.hotRouteReceiver(payload.hotRouteIdx);
          }
          break;
        case 'SWITCH_DEFENDER':
          if (!isOffSender) this.switchDefender();
          break;
        case 'SHED_BLOCK':
          if (!isOffSender) this.triggerActiveBlockShed();
          break;
        case 'HIT_STICK':
          if (!isOffSender) this.triggerHitStick();
          break;
        case 'BALL_HAWK':
          if (!isOffSender) this.triggerBallHawk();
          break;
        case 'KICK_PRESS':
          if (isOffSender) this.handleKickMeterPress();
          break;
        case 'CHOOSE_XP':
          if (isOffSender) this.chooseExtraPoint(payload.xpChoice === 'TWO_PT' ? 'TWO_PT' : 'PAT');
          break;
        case 'TIMEOUT':
          this.callStandardTimeout();
          break;
        case 'RESUME_HALFTIME':
          break;
      }
    } finally {
      this.actingRemoteSide = false;
    }
  }

  public executeMultiplayerSnap(
    offensePlayId: string,
    defenseScheme: DefensiveScheme,
    possession: MpSeat
  ) {
    if (!this.isMpActive()) return;
    if (this.playTimeoutId) {
      clearTimeout(this.playTimeoutId);
      this.playTimeoutId = null;
    }
    this.isAiming = false;
    this.aimAtMaxRange = false;
    this.activePointerId = null;
    this.pointerMode = 'NONE';
    this.gestureMoveVec = { x: 0, y: 0 };
    this.gestureSprint = false;
    this.remoteMove = { x: 0, y: 0 };
    this.remoteSprint = false;
    this.wasOutOfBoundsThisPlay = false;
    this.isDrawingCustomRoutes = false;
    this.state.isDrawingCustomRoutes = false;
    this.isDesigningDefense = false;
    this.state.isDesigningDefense = false;
    this.clockStoppedForStoppage = false;
    this.state.isClockStopped = false;
    this.state.twoMinuteWarningBanner = null;
    this.playPassReceiver = null;
    this.lastIntendedReceiver = null;
    this.state.challengeablePlay = null;
    this.state.activeCloseCallText = null;
    this.state.rbRunArmed = false;
    this.rbSnapHintPulse = 0;

    this.state.possession = possession;
    if (offensePlayId === 'special-fg') {
      this.state.selectedPlay = {
        id: 'special-fg',
        name: 'Field Goal Attempt',
        type: 'PASS',
        formation: 'SINGLEBACK',
        description: 'Kick field goal through uprights for 3 points.',
        routes: []
      };
    } else if (offensePlayId === 'special-punt') {
      this.state.selectedPlay = {
        id: 'special-punt',
        name: 'Punt Away',
        type: 'PASS',
        formation: 'SINGLEBACK',
        description: 'Pin the opponent deep in their own territory.',
        routes: []
      };
    } else {
      const found = PLAYBOOK.find(p => p.id === offensePlayId) || PLAYBOOK[0];
      this.state.selectedPlay = found;
    }

    this.applyDefensiveScheme(defenseScheme);
    if (this.state.multiplayer) {
      this.state.multiplayer = {
        ...this.state.multiplayer,
        offenseLocked: false,
        defenseLocked: false,
        playSeq: this.state.multiplayer.playSeq + 1,
      };
    }

    this.setupEntities();
    this.cpuRunPlay = false;
    this.cpuThrowTimer = 999999;

    if (this.state.selectedPlay.id === 'special-fg') {
      if (this.isMpHost()) {
        this.configureKickMeterForTeam(this.getOffenseTeam());
      }
      this.state.phase = 'KICK_METER';
      this.emitState();
      return;
    }

    if (this.state.selectedPlay.id === 'special-punt') {
      if (this.isMpHost()) {
        this.executePunt();
      } else {
        this.state.phase = 'PLAY_ACTIVE';
        this.emitState();
      }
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
    this.mpLastSfxPulse = 'SNAP';

    const playLower = this.state.selectedPlay.name.toLowerCase();
    const isPlayAction =
      Boolean(this.state.selectedPlay.isPlayAction) ||
      Boolean(this.state.selectedPlay.isQbBootleg) ||
      playLower.includes('action') ||
      this.state.selectedPlay.id.includes('pa');

    if (this.state.selectedPlay.type === 'RUN' && !this.state.selectedPlay.isQbBootleg) {
      this.qbArmStamina = Math.min(100, this.qbArmStamina + 8);
      const qb = this.entities.find(e => e.role === 'QB');
      const rb = this.entities.find(e => e.role === 'RB' && !e.isLeadBlocker);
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
    } else {
      this.autoDropbackTimer = 26;
      if (isPlayAction) {
        this.playActionFreezeTimer = 22;
      }
    }

    this.emitState();
  }

  private emitMpPlayResult(
    nextStatus: 'PRE_PLAY' | 'EXTRA_POINT' | 'HALFTIME' | 'GAME_OVER',
    summary: string
  ) {
    if (!this.isMpHost() || !this.onMpPlayResult || !this.state.multiplayer) return;
    const h = Math.round(this.state.homeScore);
    const a = Math.round(this.state.awayScore);
    const dh = Math.max(0, h - this.mpReportedHomeScore);
    const da = Math.max(0, a - this.mpReportedAwayScore);
    let pointsScored: 0 | 1 | 2 | 3 | 6 | 7 | 8 = 0;
    let scoringSide: MpSeat | null = null;
    if (dh > 0 && [1, 2, 3, 6, 7, 8].includes(dh)) {
      scoringSide = 'HOME';
      pointsScored = dh as 1 | 2 | 3 | 6 | 7 | 8;
    } else if (da > 0 && [1, 2, 3, 6, 7, 8].includes(da)) {
      scoringSide = 'AWAY';
      pointsScored = da as 1 | 2 | 3 | 6 | 7 | 8;
    }
    this.mpReportedHomeScore = h;
    this.mpReportedAwayScore = a;

    this.onMpPlayResult({
      playSeq: this.state.multiplayer.playSeq,
      nextStatus,
      quarter: this.state.quarter,
      timeRemaining: Math.round(this.state.timeRemaining),
      homeScore: h,
      awayScore: a,
      possession: this.state.possession,
      down: this.state.down,
      distance: this.state.distance,
      lineOfScrimmage: this.state.lineOfScrimmage,
      firstDownLine: this.state.firstDownLine,
      homeTimeouts: this.state.homeTimeouts,
      awayTimeouts: this.state.awayTimeouts,
      extraPointMode: Boolean(this.state.extraPointMode),
      pointsScored,
      scoringSide,
      summary: summary.slice(0, 140),
    });
  }

  private buildMpSnapshot(): MpSnapshotPayload {
    const homeIsOff = this.state.possession === 'HOME';
    const entities: MpEntityTuple[] = this.entities.slice(0, 28).map((e) => {
      const teamCode = (e.team === 'OFFENSE') === homeIsOff ? 0 : 1;
      const roleIdx = MP_ROLES.indexOf(e.role);
      const roleCode = roleIdx >= 0 ? roleIdx : 13;
      const flags =
        (e.hasBall ? 1 : 0) |
        (e.isDiving ? 2 : 0) |
        (e.isHurdling ? 4 : 0) |
        (e.isSliding ? 8 : 0);
      const timerPacked = Math.max(
        e.stiffArmTimer || 0,
        e.jukeBurstTimer || 0,
        e.knockdownTimer || 0,
        e.throwAnimTimer || 0,
        e.celebrationTimer || 0
      );
      return [
        Math.round(e.x * 10) / 10,
        Math.round(e.y * 10) / 10,
        Math.round(e.z * 10) / 10,
        Math.round(e.vx * 100) / 100,
        Math.round(e.vy * 100) / 100,
        e.facing >= 0 ? 1 : -1,
        Math.round((e.animFrame % 100) * 10) / 10,
        flags,
        e.jerseyNumber || 0,
        teamCode,
        roleCode,
        Math.round(timerPacked),
      ];
    });

    const thresh = Math.max(0.065, this.state.kickMeterState?.sweetSpotWidth ? this.state.kickMeterState.sweetSpotWidth / 2 : 0.12);
    const pulse = this.mpLastSfxPulse;
    this.mpLastSfxPulse = null;

    return {
      seq: ++this.mpSnapSeq,
      phase: this.state.phase,
      quarter: this.state.quarter,
      timeRemaining: Math.round(this.state.timeRemaining),
      playClock: Math.round(this.state.playClock ?? 25),
      homeScore: Math.round(this.state.homeScore),
      awayScore: Math.round(this.state.awayScore),
      possession: this.state.possession,
      down: this.state.down,
      distance: this.state.distance,
      lineOfScrimmage: this.state.lineOfScrimmage,
      firstDownLine: this.state.firstDownLine,
      cameraX: Math.round(this.cameraX),
      isClockStopped: Boolean(this.state.isClockStopped),
      extraPointMode: Boolean(this.state.extraPointMode),
      activePenaltyText: this.state.activePenaltyText || null,
      lastPlayResultText: this.state.lastPlayResultText || null,
      selectedPlayId: this.state.selectedPlay.id,
      defensiveScheme: this.state.defensiveScheme || 'COVER_2_ZONE',
      kickMeter:
        this.state.phase === 'KICK_METER'
          ? {
              active: true,
              mode: this.kickStage,
              cursor: this.kickMeterValue,
              targetMin: Math.max(0, this.kickTargetCenter - thresh),
              targetMax: Math.min(1, this.kickTargetCenter + thresh),
              accuracyConfirmed: this.kickStage === 'POWER',
              lockedPower: this.kickPowerValue,
            }
          : null,
      ball: {
        x: Math.round(this.ball.x * 10) / 10,
        y: Math.round(this.ball.y * 10) / 10,
        z: Math.round(this.ball.z * 10) / 10,
        vx: Math.round(this.ball.vx * 100) / 100,
        vy: Math.round(this.ball.vy * 100) / 100,
        vz: Math.round(this.ball.vz * 100) / 100,
        isInAir: Boolean(this.ball.isAirborne),
        isKick: Boolean(this.ball.isKick || this.ball.isFieldGoal),
        isLiveFumble: Boolean(this.ball.isLooseFumble),
        carrierId: this.ball.carrier ? `${this.ball.carrier.role}:${this.ball.carrier.jerseyNumber}` : null,
        targetReceiverId: this.ball.intendedReceiver ? `${this.ball.intendedReceiver.role}:${this.ball.intendedReceiver.jerseyNumber}` : null,
        spinAngle: Math.round(this.ball.rotAngle * 100) / 100,
      },
      entities,
      activeDefenderId: this.activeDefender ? `${this.activeDefender.role}:${this.activeDefender.jerseyNumber}` : null,
      sfxPulse: pulse,
    };
  }

  public applyMpSnapshot(snap: MpSnapshotPayload) {
    if (!this.isMpGuest()) return;
    if (snap.seq <= this.mpLastSeenSnapSeq && this.mpLastSeenSnapSeq - snap.seq < 50) return;
    this.mpLastSeenSnapSeq = snap.seq;

    const prevPhase = this.state.phase;
    this.state.phase = snap.phase as MatchState['phase'];
    this.state.quarter = snap.quarter;
    this.state.timeRemaining = snap.timeRemaining;
    this.state.playClock = snap.playClock;
    this.state.homeScore = snap.homeScore;
    this.state.awayScore = snap.awayScore;
    this.state.possession = snap.possession;
    this.state.down = snap.down;
    this.state.distance = snap.distance;
    this.state.lineOfScrimmage = snap.lineOfScrimmage;
    this.state.firstDownLine = snap.firstDownLine;
    this.state.isClockStopped = snap.isClockStopped;
    this.state.lastPlayResultText = snap.lastPlayResultText || this.state.lastPlayResultText;
    this.state.activePenaltyText = snap.activePenaltyText || undefined;

    if (snap.kickMeter?.active && snap.phase === 'KICK_METER') {
      this.kickStage = snap.kickMeter.mode === 'POWER' ? 'POWER' : 'AIM';
      this.kickMeterValue = snap.kickMeter.cursor;
      this.kickTargetCenter = (snap.kickMeter.targetMin + snap.kickMeter.targetMax) / 2;
      this.kickPowerValue = snap.kickMeter.lockedPower;
      this.state.kickMeterState = {
        stage: this.kickStage,
        aimValue: this.kickAimValue,
        powerValue: this.kickPowerValue,
        targetAim: this.kickTargetCenter,
        sweetSpotWidth: Math.max(0.08, snap.kickMeter.targetMax - snap.kickMeter.targetMin),
      };
    } else if (snap.phase !== 'KICK_METER') {
      this.state.kickMeterState = undefined;
    }

    this.mpBallTarget = {
      x: snap.ball.x,
      y: snap.ball.y,
      z: snap.ball.z,
      vx: snap.ball.vx,
      vy: snap.ball.vy,
      vz: snap.ball.vz,
    };
    const ballJump = Math.hypot(snap.ball.x - this.ball.x, snap.ball.y - this.ball.y);
    if (ballJump > 95 || prevPhase !== this.state.phase) {
      this.ball.x = snap.ball.x;
      this.ball.y = snap.ball.y;
      this.ball.z = snap.ball.z;
    } else {
      this.ball.x += (snap.ball.x - this.ball.x) * 0.48;
      this.ball.y += (snap.ball.y - this.ball.y) * 0.48;
      this.ball.z += (snap.ball.z - this.ball.z) * 0.48;
    }
    this.ball.vx = snap.ball.vx;
    this.ball.vy = snap.ball.vy;
    this.ball.vz = snap.ball.vz;
    this.ball.isAirborne = snap.ball.isInAir;
    this.ball.isKick = snap.ball.isKick;
    this.ball.isLooseFumble = snap.ball.isLiveFumble;
    this.ball.rotAngle = snap.ball.spinAngle;

    const homeIsOff = snap.possession === 'HOME';
    const offTeam = this.getOffenseTeam();
    const defTeam = this.getDefenseTeam();

    this.mpEntityTargets = [];
    this.entities = snap.entities.map((tuple, idx) => {
      const [x, y, z, vx, vy, facing, animFrame, flags, jerseyNumber, teamCode, roleCode] = tuple;
      const team: 'OFFENSE' | 'DEFENSE' = (teamCode === 0) === homeIsOff ? 'OFFENSE' : 'DEFENSE';
      const role: GameRole = MP_ROLES[roleCode] || 'LB';
      const rosterPool = team === 'OFFENSE' ? offTeam.roster : defTeam.roster;
      const matchedPlayer = rosterPool.find(p => p.number === jerseyNumber) || rosterPool[idx % Math.max(1, rosterPool.length)];
      const existing = this.entities[idx];
      this.mpEntityTargets[idx] = { x, y, z, vx, vy, facing };
      const shouldLerp =
        existing &&
        prevPhase === this.state.phase &&
        existing.team === team &&
        existing.role === role &&
        Math.hypot(x - existing.x, y - existing.y) < 90;
      const nextX = shouldLerp ? existing.x + (x - existing.x) * 0.45 : x;
      const nextY = shouldLerp ? existing.y + (y - existing.y) * 0.45 : y;
      const nextZ = shouldLerp ? existing.z + (z - existing.z) * 0.45 : z;
      return {
        ...(existing || {}),
        x: nextX,
        y: nextY,
        z: nextZ,
        vx,
        vy,
        vz: 0,
        speed: existing?.speed || 2.4,
        team,
        role,
        playerRef: matchedPlayer,
        jerseyNumber,
        animFrame,
        facing,
        hasBall: Boolean(flags & 1),
        isTackled: false,
        isDiving: Boolean(flags & 2),
        isHurdling: Boolean(flags & 4),
        isSliding: Boolean(flags & 8),
        diveTimer: 0,
        knockdownTimer: 0,
        throwAnimTimer: 0,
        jukeCooldown: 0,
        hurdleCooldown: 0,
        stamina: existing?.stamina ?? 100,
        bodyType: existing?.bodyType || 'BALANCED',
        skinTone: matchedPlayer?.portrait.skinTone ?? (idx % 4),
        hasVisor: existing?.hasVisor ?? false,
        hasHelmetStripe: existing?.hasHelmetStripe ?? true,
        hasGloves: existing?.hasGloves ?? true,
      } as GameEntity;
    });

    this.ball.carrier = this.entities.find(e => e.hasBall) || null;
    if (snap.activeDefenderId) {
      const defMatch = this.entities.find(
        e => e.team === 'DEFENSE' && `${e.role}:${e.jerseyNumber}` === snap.activeDefenderId
      );
      if (defMatch) this.activeDefender = defMatch;
    }

    if (snap.sfxPulse === 'SNAP') audio.playSnap();
    else if (snap.sfxPulse === 'JUKE') audio.playJuke();
    else if (snap.sfxPulse === 'TACKLE') audio.playTackle();
    else if (snap.sfxPulse === 'TD') audio.playTouchdownFanfare();

    this.centerCamera();
    if (prevPhase !== this.state.phase || this.frameCount % 6 < 1) {
      this.emitState();
    }
  }

  public applyMpLedger(ledger: MpLedgerState, summary?: string | null) {
    if (!this.isMpActive()) return;
    if (this.playTimeoutId) {
      clearTimeout(this.playTimeoutId);
      this.playTimeoutId = null;
    }
    const prevPhase = this.state.phase;
    const prevPoss = this.state.possession;
    const prevLos = this.state.lineOfScrimmage;
    const prevQuarter = this.state.quarter;

    this.state.quarter = ledger.quarter;
    this.state.timeRemaining = ledger.timeRemaining;
    this.state.homeScore = ledger.homeScore;
    this.state.awayScore = ledger.awayScore;
    this.state.possession = ledger.possession;
    this.state.down = ledger.down;
    this.state.distance = ledger.distance;
    this.state.lineOfScrimmage = ledger.lineOfScrimmage;
    this.state.firstDownLine = ledger.firstDownLine;
    this.state.homeTimeouts = ledger.homeTimeouts;
    this.state.awayTimeouts = ledger.awayTimeouts;
    this.state.extraPointMode = ledger.extraPointMode ? (ledger.lineOfScrimmage >= 97 ? 'TWO_PT' : 'PAT') : null;
    if (this.state.multiplayer) {
      this.state.multiplayer = {
        ...this.state.multiplayer,
        offenseLocked: ledger.offenseLocked,
        defenseLocked: ledger.defenseLocked,
        playSeq: ledger.playSeq,
      };
    }
    if (summary) {
      this.state.lastPlayResultText = summary;
    }

    const mappedPhase =
      ledger.phase === 'EXTRA_POINT' ? 'EXTRA_POINT_CHOICE' : (ledger.phase as MatchState['phase']);
    this.state.phase = mappedPhase;

    if (
      mappedPhase === 'PRE_PLAY' &&
      (prevPhase !== 'PRE_PLAY' || prevPoss !== ledger.possession || prevLos !== ledger.lineOfScrimmage || prevQuarter !== ledger.quarter)
    ) {
      this.isAiming = false;
      this.ball.isAirborne = false;
      this.ball.isLooseFumble = false;
      if (!this.isUserOffense() && this.isMpGuest()) {
        // Keep Guest's chosen scheme fresh without leaking opponent's offensive play
        this.state.selectedPlay = PLAYBOOK[0];
      }
      this.setupEntities();
    }

    if (mappedPhase === 'HALFTIME' || mappedPhase === 'GAME_OVER') {
      this.computeMatchLeaders();
    }
    this.emitState();
  }

  public resetForMultiplayerRematch(ledger: MpLedgerState) {
    if (!this.isMpActive()) return;
    if (this.playTimeoutId) {
      clearTimeout(this.playTimeoutId);
      this.playTimeoutId = null;
    }
    this.mpSnapSeq = 0;
    this.mpLastSeenSnapSeq = -1;
    this.mpReportedHomeScore = 0;
    this.mpReportedAwayScore = 0;
    this.state.homeScore = 0;
    this.state.awayScore = 0;
    this.state.quarter = 1;
    this.state.timeRemaining = ledger.timeRemaining;
    this.state.possession = ledger.possession;
    this.state.down = 1;
    this.state.distance = 10;
    this.state.lineOfScrimmage = 25;
    this.state.firstDownLine = 35;
    this.state.homeTimeouts = 3;
    this.state.awayTimeouts = 3;
    this.state.extraPointMode = null;
    this.state.phase = 'PRE_PLAY';
    this.state.lastPlayResultText = 'REMATCH KICKOFF — LOCK IN PLAYS!';
    if (this.state.multiplayer) {
      this.state.multiplayer = {
        ...this.state.multiplayer,
        offenseLocked: false,
        defenseLocked: false,
        playSeq: 0,
      };
    }
    this.setupEntities();
    this.emitState();
  }

  private getEnv(): MatchEnvironmentState {
    if (!this.state.environment) {
      this.initEnvironment();
    }
    return this.state.environment!;
  }

  private snapshotBaselinePlayerStats() {
    this.initialStatsSnap.clear();
    const rosters = [...this.state.homeTeam.roster, ...this.state.awayTeam.roster];
    for (const p of rosters) {
      this.initialStatsSnap.set(p.id, {
        passCompletions: p.seasonStats.passCompletions || 0,
        passAttempts: p.seasonStats.passAttempts || 0,
        passYards: p.seasonStats.passYards,
        passTds: p.seasonStats.passTds,
        interceptionsThrown: p.seasonStats.interceptionsThrown,
        sacksTaken: p.seasonStats.sacksTaken || 0,
        rushCarries: p.seasonStats.rushCarries || 0,
        rushYards: p.seasonStats.rushYards,
        rushTds: p.seasonStats.rushTds,
        receptions: p.seasonStats.receptions || 0,
        recYards: p.seasonStats.recYards,
        recTds: p.seasonStats.recTds,
        tackles: p.seasonStats.tackles,
        tacklesForLoss: p.seasonStats.tacklesForLoss || 0,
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

  private adjustMomentum(delta: number, isPositiveStreak: boolean, streakBoost = 1) {
    if (!this.state.momentum) {
      this.state.momentum = { value: 0, streak: 0, label: 'EVEN' };
    }
    const nextVal = Math.max(-100, Math.min(100, this.state.momentum.value + delta));
    const nextStreak = isPositiveStreak
      ? Math.max(1, this.state.momentum.streak + streakBoost)
      : delta < -8
        ? 0
        : this.state.momentum.streak;
    const label =
      nextVal >= 45
        ? 'UNSTOPPABLE'
        : nextVal >= 20
          ? 'ON FIRE'
          : nextVal <= -50
            ? 'CPU SURGE'
            : nextVal <= -22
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
    for (let yrd = 16; yrd <= 104; yrd += 6) {
      const seed = (yrd * 31) % 100;
      const px = yrd * this.YARD_PX + (seed % 18) - 9;
      const isEdgeDrift = seed % 2 === 0;
      const py = isEdgeDrift
        ? (seed % 4 === 0 ? this.FIELD_TOP + 10 + (seed % 18) : this.FIELD_BOTTOM - 10 - (seed % 18))
        : this.FIELD_TOP + 44 + ((seed * 17) % (this.FIELD_BOTTOM - this.FIELD_TOP - 88));
      this.turfPatches.push({
        x: px,
        y: py,
        rx: isEdgeDrift ? 22 + (seed % 20) : 14 + (seed % 16),
        ry: isEdgeDrift ? 7 + (seed % 6) : 6 + (seed % 8),
        kind: seed % 3 === 0 ? 'MUD' : seed % 2 === 0 ? 'SNOW_DRIFT' : 'PUDDLE'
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

    const count = isRain ? 185 : isSnow ? 240 : isWindy ? 48 : 0;
    for (let i = 0; i < count; i++) {
      const layer: 0 | 1 | 2 = isSnow
        ? (i % 7 === 0 ? 2 : i % 3 === 0 ? 1 : 0)
        : (i % 3 === 0 ? 1 : 0);
      this.weatherParticles.push({
        x: Math.random() * 1450,
        y: Math.random() * this.FIELD_HEIGHT_PX,
        speed: isRain
          ? (layer >= 1 ? 14 : 10.5) + Math.random() * 4.5
          : isWindy
            ? 8 + Math.random() * 5
            : layer === 2
              ? 1.9 + Math.random() * 0.9
              : layer === 1
                ? 1.25 + Math.random() * 0.75
                : 0.72 + Math.random() * 0.55,
        size: isRain
          ? (layer >= 1 ? 13 : 9)
          : isWindy
            ? 16 + Math.random() * 14
            : layer === 2
              ? 3.1 + Math.random() * 1.4
              : layer === 1
                ? 1.9 + Math.random() * 0.9
                : 1.0 + Math.random() * 0.65,
        layer,
        driftOffset: Math.random() * Math.PI * 2,
        swayAmp: layer === 2 ? 1.15 : layer === 1 ? 0.75 : 0.42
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

    const usedOffIds = new Set<string>();
    const usedOffNums = new Set<number>();
    const usedDefIds = new Set<string>();
    const usedDefNums = new Set<number>();

    const pickStarter = (
      pool: Player[],
      full: Player[],
      posList: string[],
      usedIds: Set<string>,
      usedNums: Set<number>,
      defaultNum: number
    ): { player?: Player; jerseyNumber: number } => {
      let chosen: Player | undefined;
      for (const pos of posList) {
        chosen = pool.find(p => p.position === pos && !usedIds.has(p.id));
        if (chosen) break;
      }
      if (!chosen) {
        for (const pos of posList) {
          chosen = full.find(p => p.position === pos && !p.injuryStatus && !usedIds.has(p.id));
          if (chosen) break;
        }
      }
      if (!chosen) {
        chosen = pool.find(p => !usedIds.has(p.id)) || full.find(p => !p.injuryStatus && !usedIds.has(p.id));
      }
      if (chosen) {
        usedIds.add(chosen.id);
        let num = chosen.number;
        while (usedNums.has(num)) {
          num = (num % 99) + 1;
        }
        usedNums.add(num);
        return { player: chosen, jerseyNumber: num };
      }
      let num = defaultNum;
      while (usedNums.has(num)) {
        num = (num % 99) + 1;
      }
      usedNums.add(num);
      return { player: undefined, jerseyNumber: num };
    };

    const profile = this.getDifficultyProfile();
    const offOcBonus = this.getCoachBonus(offTeam, 'OFFENSIVE_COORD');
    const offTrainingBonus = Math.max(0, (offTeam.facilities?.training ?? 2) - 2) * 0.015;
    const defDcBonus = this.getCoachBonus(defTeam, 'DEFENSIVE_COORD');
    const defTrainingBonus = Math.max(0, (defTeam.facilities?.training ?? 2) - 2) * 0.015;
    const isRunPlay = this.state.selectedPlay.type === 'RUN';
    const isAlwaysWorks = Boolean(this.state.selectedPlay.isAlwaysWorks);

    const effOffSpeedMult = profile.offSpeedMult * (1 + offOcBonus * 0.015 + offTrainingBonus) * (isAlwaysWorks ? 1.18 : 1);
    const effDefSpeedMult = profile.defSpeedMult * (1 + defDcBonus * 0.015 + defTrainingBonus);

    const clampFieldY = (y: number) => Math.max(this.FIELD_TOP + 18, Math.min(this.FIELD_BOTTOM - 18, y));

    const getBlockDuration = (ol?: Player) => {
      if (isAlwaysWorks) return 420;
      const blkRating = isRunPlay
        ? (ol?.attributes.runBlock || 75)
        : (ol?.attributes.passBlock || 75);
      const strRating = ol?.attributes.strength || 75;
      const effBlk = blkRating * 0.78 + strRating * 0.22;
      const runBlockExtra = isRunPlay && !this.qbPassOverride ? 0.25 : 0;
      const baseSec = 2.05 + (effBlk / 100) * 1.35 + profile.olBlockBonusSec + runBlockExtra + offOcBonus * 0.22 + offTrainingBonus * 8;
      return Math.max(70, Math.round(baseSec * 60));
    };

    const makeOL = (role: GameRole, yOffset: number, xOffset: number, p?: Player, jNum = 65): GameEntity => ({
      x: losX + xOffset,
      y: centerY + yOffset,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: 1.15,
      team: 'OFFENSE',
      role,
      playerRef: p,
      jerseyNumber: jNum,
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

    // === FIELD GOAL / EXTRA POINT 11-on-11 SPECIAL TEAMS FORMATION ===
    if (this.state.selectedPlay.id === 'special-fg') {
      const lt = pickStarter(offPool, offTeam.roster, ['LT', 'OL', 'RT'], usedOffIds, usedOffNums, 72);
      const lg = pickStarter(offPool, offTeam.roster, ['LG', 'OL', 'C'], usedOffIds, usedOffNums, 66);
      const c = pickStarter(offPool, offTeam.roster, ['C', 'OL'], usedOffIds, usedOffNums, 62);
      const rg = pickStarter(offPool, offTeam.roster, ['RG', 'OL', 'LG'], usedOffIds, usedOffNums, 68);
      const rt = pickStarter(offPool, offTeam.roster, ['RT', 'OL', 'LT'], usedOffIds, usedOffNums, 77);
      const te1 = pickStarter(offPool, offTeam.roster, ['TE', 'WR'], usedOffIds, usedOffNums, 84);
      const te2 = pickStarter(offPool, offTeam.roster, ['TE', 'WR', 'OL'], usedOffIds, usedOffNums, 87);
      const up1 = pickStarter(offPool, offTeam.roster, ['RB', 'LB', 'S'], usedOffIds, usedOffNums, 34);
      const up2 = pickStarter(offPool, offTeam.roster, ['RB', 'LB', 'S'], usedOffIds, usedOffNums, 42);
      const holder = pickStarter(offPool, offTeam.roster, ['P', 'QB', 'WR'], usedOffIds, usedOffNums, 10);
      const kicker = pickStarter(offPool, offTeam.roster, ['K'], usedOffIds, usedOffNums, 3);

      this.entities.push(
        makeOL('LT', -34, -8, lt.player, lt.jerseyNumber),
        makeOL('LG', -17, -6, lg.player, lg.jerseyNumber),
        makeOL('C', 0, -6, c.player, c.jerseyNumber),
        makeOL('RG', 17, -6, rg.player, rg.jerseyNumber),
        makeOL('RT', 34, -8, rt.player, rt.jerseyNumber),
        makeOL('TE', -51, -10, te1.player, te1.jerseyNumber),
        makeOL('TE', 51, -10, te2.player, te2.jerseyNumber),
        makeOL('RB', -24, -20, up1.player, up1.jerseyNumber),
        makeOL('RB', 24, -20, up2.player, up2.jerseyNumber)
      );

      const holderX = Math.max(1.5 * this.YARD_PX, losX - 7.0 * this.YARD_PX);
      const holderEnt: GameEntity = {
        x: holderX,
        y: centerY,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: 1.35,
        team: 'OFFENSE',
        role: 'P',
        playerRef: holder.player,
        jerseyNumber: holder.jerseyNumber,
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
        bodyType: 'BALANCED',
        skinTone: holder.player?.portrait.skinTone ?? 1,
        hasVisor: false,
        hasHelmetStripe: true,
        hasGloves: true
      };
      this.entities.push(holderEnt);

      const kickerX = Math.max(1.0 * this.YARD_PX, losX - 9.8 * this.YARD_PX);
      const kickerEnt: GameEntity = {
        x: kickerX,
        y: centerY + 6,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: 1.45,
        team: 'OFFENSE',
        role: 'K',
        playerRef: kicker.player,
        jerseyNumber: kicker.jerseyNumber,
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
        skinTone: kicker.player?.portrait.skinTone ?? 1,
        hasVisor: false,
        hasHelmetStripe: true,
        hasGloves: false
      };
      this.entities.push(kickerEnt);

      // 11 Defensive FG Block Unit (6 Line Rushers + 2 Edge Rushers + 2 Box LBs + 1 Returner Safety)
      const defLineOffsets = [-48, -28, -10, 10, 28, 48];
      const defLineRoles: GameRole[] = ['LE', 'DT1', 'DT2', 'DT1', 'DT2', 'RE'];
      defLineOffsets.forEach((yOff, i) => {
        const dlp = pickStarter(defPool, defTeam.roster, ['DE', 'DT', 'DL', 'LB'], usedDefIds, usedDefNums, 91 + i);
        this.entities.push({
          x: losX + 16,
          y: centerY + yOff,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          speed: this.getSkillSpeed(78, 1.22, 0.50, effDefSpeedMult),
          team: 'DEFENSE',
          role: defLineRoles[i],
          playerRef: dlp.player,
          jerseyNumber: dlp.jerseyNumber,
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
          bodyType: 'POWER_BUILD',
          skinTone: (i + 1) % 4,
          hasVisor: false,
          hasHelmetStripe: true,
          hasGloves: true,
          shedTimer: Math.round(16 + Math.random() * 12)
        });
      });

      [-76, 76].forEach((yOff, i) => {
        const cbp = pickStarter(defPool, defTeam.roster, ['CB', 'S'], usedDefIds, usedDefNums, 25 + i * 4);
        this.entities.push({
          x: losX + 22,
          y: centerY + yOff,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          speed: this.getSkillSpeed(84, 1.58, 0.68, effDefSpeedMult),
          team: 'DEFENSE',
          role: 'CB',
          playerRef: cbp.player,
          jerseyNumber: cbp.jerseyNumber,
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
          skinTone: i % 4,
          hasVisor: false,
          hasHelmetStripe: true,
          hasGloves: true
        });
      });

      [-22, 22].forEach((yOff, i) => {
        const lbp = pickStarter(defPool, defTeam.roster, ['LB'], usedDefIds, usedDefNums, 53 + i * 5);
        const lbEnt: GameEntity = {
          x: losX + 3.8 * this.YARD_PX,
          y: centerY + yOff,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          speed: this.getSkillSpeed(80, 1.48, 0.62, effDefSpeedMult),
          team: 'DEFENSE',
          role: 'LB',
          playerRef: lbp.player,
          jerseyNumber: lbp.jerseyNumber,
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
          bodyType: 'POWER_BUILD',
          skinTone: (i + 2) % 4,
          hasVisor: false,
          hasHelmetStripe: true,
          hasGloves: true
        };
        this.entities.push(lbEnt);
        if (i === 0) this.activeDefender = lbEnt;
      });

      const sp = pickStarter(defPool, defTeam.roster, ['S', 'CB'], usedDefIds, usedDefNums, 31);
      this.entities.push({
        x: Math.min(115 * this.YARD_PX, losX + 28 * this.YARD_PX),
        y: centerY,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: this.getSkillSpeed(84, 1.62, 0.70, effDefSpeedMult),
        team: 'DEFENSE',
        role: 'S',
        playerRef: sp.player,
        jerseyNumber: sp.jerseyNumber,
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
        skinTone: 2,
        hasVisor: true,
        hasHelmetStripe: true,
        hasGloves: true
      });

      this.ball.carrier = null;
      this.ball.x = holderX;
      this.ball.y = centerY;
      this.ball.z = 0;
      this.ball.isAirborne = false;
      this.ball.isFieldGoal = true;
      return;
    }

    // === PUNT 11-on-11 SPECIAL TEAMS FORMATION (PRE-SNAP) ===
    if (this.state.selectedPlay.id === 'special-punt') {
      const punterX = Math.max(2 * this.YARD_PX, losX - 13 * this.YARD_PX);
      const landX = (10 + Math.min(106, this.state.lineOfScrimmage + 44)) * this.YARD_PX;
      const { returnerEnt } = this.populatePuntFormationEntities(offTeam, defTeam, losX, centerY, punterX, landX, centerY, false);
      this.activeDefender = returnerEnt;
      this.ball.carrier = null;
      this.ball.x = losX;
      this.ball.y = centerY;
      this.ball.z = 4;
      this.ball.isAirborne = false;
      this.ball.isPunt = true;
      this.ball.isKickoff = false;
      this.ball.isKick = true;
      this.ball.isFieldGoal = false;
      return;
    }

    // === STANDARD OFFENSE 11-MAN UNIT (5 OL + 1 QB + 1 TAILBACK RB + 4 SKILL WEAPONS) ===
    const ltPlayer = pickStarter(offPool, offTeam.roster, ['LT', 'OL', 'LG', 'RT'], usedOffIds, usedOffNums, 72);
    const lgPlayer = pickStarter(offPool, offTeam.roster, ['LG', 'OL', 'C', 'RG'], usedOffIds, usedOffNums, 66);
    const cPlayer = pickStarter(offPool, offTeam.roster, ['C', 'OL', 'LG', 'RG'], usedOffIds, usedOffNums, 62);
    const rgPlayer = pickStarter(offPool, offTeam.roster, ['RG', 'OL', 'LG', 'RT'], usedOffIds, usedOffNums, 68);
    const rtPlayer = pickStarter(offPool, offTeam.roster, ['RT', 'OL', 'LT', 'RG'], usedOffIds, usedOffNums, 77);

    const ltEntity = makeOL('LT', -36, -9, ltPlayer.player, ltPlayer.jerseyNumber);
    const lgEntity = makeOL('LG', -18, -7, lgPlayer.player, lgPlayer.jerseyNumber);
    const cEntity = makeOL('C', 0, -6, cPlayer.player, cPlayer.jerseyNumber);
    const rgEntity = makeOL('RG', 18, -7, rgPlayer.player, rgPlayer.jerseyNumber);
    const rtEntity = makeOL('RT', 36, -9, rtPlayer.player, rtPlayer.jerseyNumber);
    this.entities.push(ltEntity, lgEntity, cEntity, rgEntity, rtEntity);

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

    const qbPlayer = pickStarter(offPool, offTeam.roster, ['QB'], usedOffIds, usedOffNums, 12);
    const qbEntity: GameEntity = {
      x: qbX,
      y: centerY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: this.getSkillSpeed(qbPlayer.player?.attributes.mobility || 72, 1.46, 0.64, effOffSpeedMult),
      team: 'OFFENSE',
      role: 'QB',
      playerRef: qbPlayer.player,
      jerseyNumber: qbPlayer.jerseyNumber,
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
      bodyType: qbPlayer.player?.bodyType || 'BALANCED',
      skinTone: qbPlayer.player?.portrait.skinTone ?? 1,
      hasVisor: qbPlayer.player?.equipment?.visor ?? false,
      hasHelmetStripe: qbPlayer.player?.equipment?.helmetStripe ?? true,
      hasGloves: qbPlayer.player?.equipment?.gloves ?? false,
      hasArmSleeves: qbPlayer.player?.equipment?.armSleeves ?? false,
      hasHighSocks: qbPlayer.player?.equipment?.socksStyle === 'HIGH'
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

    const rbPlayer = pickStarter(offPool, offTeam.roster, ['RB'], usedOffIds, usedOffNums, 24);
    const rbXOffset = isShotgun ? 6.0 * this.YARD_PX : isIForm ? 6.8 * this.YARD_PX : 6.2 * this.YARD_PX;
    const rbYOffset = isShotgun ? (this.state.playFlipped ? -18 : 18) : isIForm ? 0 : (this.state.playFlipped ? -10 : 10);
    const rbEntity: GameEntity = {
      x: Math.max(1.5 * this.YARD_PX, losX - rbXOffset),
      y: centerY + rbYOffset,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: this.getSkillSpeed(rbPlayer.player?.attributes.speed || 84, 1.72, 0.76, effOffSpeedMult),
      team: 'OFFENSE',
      role: 'RB',
      isLeadBlocker: false,
      playerRef: rbPlayer.player,
      jerseyNumber: rbPlayer.jerseyNumber,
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
      bodyType: rbPlayer.player?.bodyType || 'POWER_BUILD',
      skinTone: rbPlayer.player?.portrait.skinTone ?? 2,
      hasVisor: rbPlayer.player?.equipment?.visor ?? true,
      hasHelmetStripe: rbPlayer.player?.equipment?.helmetStripe ?? true,
      hasGloves: rbPlayer.player?.equipment?.gloves ?? true,
      hasArmSleeves: rbPlayer.player?.equipment?.armSleeves ?? false,
      hasHighSocks: rbPlayer.player?.equipment?.socksStyle === 'HIGH',
      routeProgress: 0,
      routeWaypoints: rbFlareWaypoints,
      extendDirX: 1,
      extendDirY: 0
    };
    this.entities.push(rbEntity);

    const wr1Pick = pickStarter(offPool, offTeam.roster, ['WR'], usedOffIds, usedOffNums, 18);
    const wr2Pick = pickStarter(offPool, offTeam.roster, ['WR'], usedOffIds, usedOffNums, 88);
    const tePick = pickStarter(offPool, offTeam.roster, ['TE', 'WR'], usedOffIds, usedOffNums, 85);

    const flipDir = this.state.playFlipped ? -1 : 1;
    let wr1Y = centerY - 96 * flipDir;
    let wr2Y = centerY + 96 * flipDir;
    let teY = centerY - 50 * flipDir;
    let wr1X = losX - 6;
    let wr2X = losX - 6;
    let teX = losX - 8;

    // 11th Player Coordinates & Positional Archetype (WR3 / Fullback / TE2)
    let p11Role: GameRole = 'WR';
    let p11BodyType: BodyType = 'AGILE';
    let p11Positions = ['WR', 'TE', 'RB'];
    let p11DefaultNum = 83;
    let p11X = losX - 14;
    let p11Y = centerY + 58 * flipDir;
    let p11IsLeadBlocker = false;

    if (isIForm) {
      // Authentic NFL Fullback ahead of the tailback (lead blocks on runs, pass protects or checkdowns on pass)
      p11Role = 'RB';
      p11BodyType = 'POWER_BUILD';
      p11Positions = ['RB', 'TE', 'FB'];
      p11DefaultNum = 44;
      p11X = Math.max(1.8 * this.YARD_PX, losX - 4.7 * this.YARD_PX);
      p11Y = centerY;
      p11IsLeadBlocker = true;
      wr1Y = centerY - 92 * flipDir;
      wr2Y = centerY + 92 * flipDir;
      teY = centerY - 48 * flipDir;
    } else if (chosenAlign.includes('TRIPS')) {
      // 3x1 Trips: WR1 outside top, WR2 slot top, WR3 inside slot top, TE isolated bottom
      wr1Y = centerY - 100 * flipDir;
      wr2Y = centerY - 66 * flipDir;
      p11Y = centerY - 32 * flipDir;
      teY = centerY + 78 * flipDir;
      wr2X = losX - 14;
      p11X = losX - 15;
    } else if (chosenAlign.includes('TWINS')) {
      // Twins: WR1 & WR2 paired top, TE & WR3 paired bottom
      wr1Y = centerY - 96 * flipDir;
      wr2Y = centerY - 56 * flipDir;
      p11Y = centerY + 26 * flipDir;
      teY = centerY + 64 * flipDir;
      wr2X = losX - 12;
      p11X = losX - 14;
    } else if (chosenAlign.includes('HEAVY TE')) {
      // 2-TE Set: TE1 and TE2 flanking the tackles
      p11Role = 'TE';
      p11BodyType = 'POWER_BUILD';
      p11Positions = ['TE', 'OL', 'WR'];
      p11DefaultNum = 89;
      wr1Y = centerY - 88 * flipDir;
      wr2Y = centerY + 88 * flipDir;
      teY = centerY - 48 * flipDir;
      p11Y = centerY + 48 * flipDir;
      teX = losX - 10;
      p11X = losX - 10;
    } else {
      // Standard 4-wide / Spread: WR1 top boundary, WR2 bottom boundary, TE top slot/wing, WR3 bottom slot
      wr1Y = centerY - 98 * flipDir;
      wr2Y = centerY + 98 * flipDir;
      teY = centerY - 48 * flipDir;
      p11Y = centerY + 48 * flipDir;
      p11X = losX - 14;
    }

    wr1Y = clampFieldY(wr1Y);
    wr2Y = clampFieldY(wr2Y);
    teY = clampFieldY(teY);
    p11Y = clampFieldY(p11Y);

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
    } else if (motionTarget === 'WR3') {
      p11Y = clampFieldY(p11Y + (p11Y < centerY ? 24 : -24));
      p11X -= 5;
    }

    const p11Pick = pickStarter(offPool, offTeam.roster, p11Positions, usedOffIds, usedOffNums, p11DefaultNum);

    const skillConfigs = [
      { x: wr1X, y: wr1Y, p: wr1Pick.player, num: wr1Pick.jerseyNumber, type: 'TALL_LEAN' as const, role: 'WR' as const, isLead: false },
      { x: wr2X, y: wr2Y, p: wr2Pick.player, num: wr2Pick.jerseyNumber, type: 'AGILE' as const, role: 'WR' as const, isLead: false },
      { x: teX, y: teY, p: tePick.player, num: tePick.jerseyNumber, type: 'POWER_BUILD' as const, role: 'TE' as const, isLead: false },
      { x: p11X, y: p11Y, p: p11Pick.player, num: p11Pick.jerseyNumber, type: p11BodyType, role: p11Role, isLead: p11IsLeadBlocker }
    ];

    skillConfigs.forEach((info, idx) => {
      const routeData = this.calculateRouteWaypoints(idx, losX, info.y, info.x);
      const isFbLead = info.isLead && isRunPlay;
      this.entities.push({
        x: info.x,
        y: info.y,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: this.getSkillSpeed(
          info.p?.attributes.speed || 80,
          info.role === 'TE' ? 1.54 : info.role === 'RB' ? 1.58 : 1.66,
          info.role === 'TE' || info.role === 'RB' ? 0.62 : 0.76,
          effOffSpeedMult
        ),
        team: 'OFFENSE',
        role: info.role,
        receiverIdx: idx,
        isLeadBlocker: info.isLead,
        playerRef: info.p,
        jerseyNumber: info.num,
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
        blockTimer: isFbLead ? 240 : isRunPlay ? (info.role === 'TE' ? 210 : 170) : (info.isLead ? 36 : 0),
        snapReleaseTimer: isFbLead ? 0 : 16,
        routeProgress: 0,
        routeWaypoints: isFbLead ? undefined : routeData.waypoints,
        extendDirX: routeData.extendX,
        extendDirY: routeData.extendY
      });
    });

    // === STANDARD DEFENSE 11-MAN UNIT (4 DL + AUTHENTIC NFL 7-MAN SECONDARY/BOX) ===
    const dl1 = pickStarter(defPool, defTeam.roster, ['DE', 'DL', 'DT', 'LB'], usedDefIds, usedDefNums, 99);
    const dl2 = pickStarter(defPool, defTeam.roster, ['DT', 'DL', 'DE'], usedDefIds, usedDefNums, 92);
    const dl3 = pickStarter(defPool, defTeam.roster, ['DT', 'DL', 'DE'], usedDefIds, usedDefNums, 95);
    const dl4 = pickStarter(defPool, defTeam.roster, ['DE', 'DL', 'DT', 'LB'], usedDefIds, usedDefNums, 97);

    const makeDL = (role: GameRole, yOffset: number, blockTarget: GameEntity, p?: Player, jNum = 99): GameEntity => {
      const rushRating = isRunPlay ? (p?.attributes.runDefense || 78) : (p?.attributes.passRush || 78);
      return {
        x: losX + (scheme === 'GOAL_LINE' ? 11 : 14),
        y: centerY + yOffset,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: this.getSkillSpeed(rushRating, 1.18, 0.48, effDefSpeedMult),
        team: 'DEFENSE',
        role,
        playerRef: p,
        jerseyNumber: jNum,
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
    const leEntity = makeDL('LE', Math.round(-36 * dlSpread), ltEntity, dl1.player, dl1.jerseyNumber);
    const dt1Entity = makeDL('DT1', Math.round(-13 * dlSpread), cEntity, dl2.player, dl2.jerseyNumber);
    const dt2Entity = makeDL('DT2', Math.round(14 * dlSpread), rgEntity, dl3.player, dl3.jerseyNumber);
    const reEntity = makeDL('RE', Math.round(36 * dlSpread), rtEntity, dl4.player, dl4.jerseyNumber);
    this.entities.push(leEntity, dt1Entity, dt2Entity, reEntity);

    // Authentic NFL Back-7 Packages (4 DL + 7 Back-7 = 11 Defenders)
    const isNickel =
      scheme === 'NICKEL_BLITZ' ||
      scheme === 'NICKEL_COVER_3' ||
      (chosenAlign.includes('TRIPS') || (isShotgun && !['GOAL_LINE', 'PREVENT_DEEP'].includes(scheme)));
    const isDime = scheme === 'DIME_PASS_SHELL' || scheme === 'PREVENT_DEEP';
    const isGoalLine = scheme === 'GOAL_LINE';

    const mlbBlitz =
      scheme === 'DOUBLE_A_GAP' ||
      scheme === 'NICKEL_BLITZ' ||
      scheme === 'FIRE_ZONE_BLITZ' ||
      scheme === 'ZERO_BLITZ' ||
      (isGoalLine && Math.random() < 0.65) ||
      (!['TAMPA_2', 'QUARTERS_4', 'DIME_PASS_SHELL', 'PREVENT_DEEP'].includes(scheme) && Math.random() < profile.blitzChance * 0.45);

    const mlbX = isGoalLine ? losX + 2.0 * this.YARD_PX : mlbBlitz ? losX + 2.8 * this.YARD_PX : isDime ? losX + 5.6 * this.YARD_PX : losX + 3.8 * this.YARD_PX;
    const mlbY = centerY + (scheme === 'FIRE_ZONE_BLITZ' ? -18 : 0);

    const mlbPick = pickStarter(defPool, defTeam.roster, ['LB'], usedDefIds, usedDefNums, 54);
    const mlbEntity: GameEntity = {
      x: mlbX,
      y: mlbY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: this.getSkillSpeed(mlbPick.player?.attributes.speed || 80, 1.56, 0.66, effDefSpeedMult),
      team: 'DEFENSE',
      role: 'LB',
      playerRef: mlbPick.player,
      jerseyNumber: mlbPick.jerseyNumber,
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
      stamina: mlbPick.player?.attributes.stamina ?? 90,
      bodyType: 'POWER_BUILD',
      skinTone: mlbPick.player?.portrait.skinTone ?? 4,
      hasVisor: mlbPick.player?.equipment?.visor ?? false,
      hasHelmetStripe: mlbPick.player?.equipment?.helmetStripe ?? true,
      hasGloves: mlbPick.player?.equipment?.gloves ?? true,
      hasArmSleeves: mlbPick.player?.equipment?.armSleeves ?? false,
      hasHighSocks: mlbPick.player?.equipment?.socksStyle === 'HIGH',
      isBlitzing: mlbBlitz,
      coverZone: mlbBlitz ? 'BLITZ' : scheme === 'TAMPA_2' ? 'DEEP_MID' : isGoalLine ? 'BOX' : 'HOOK',
      zoneAnchorY: centerY,
      shedBurstTimer: 0,
      shedCooldown: 0
    };
    this.entities.push(mlbEntity);
    this.activeDefender = mlbEntity;

    const cb1Pick = pickStarter(defPool, defTeam.roster, ['CB'], usedDefIds, usedDefNums, 21);
    const cb2Pick = pickStarter(defPool, defTeam.roster, ['CB'], usedDefIds, usedDefNums, 23);
    const fsPick = pickStarter(defPool, defTeam.roster, ['S', 'CB'], usedDefIds, usedDefNums, 32);
    const ssPick = pickStarter(defPool, defTeam.roster, ['S', 'LB'], usedDefIds, usedDefNums, 29);

    const cbDepthYards =
      scheme === 'COVER_1_PRESS' || scheme === 'COVER_1_ROBBER' || scheme === 'COVER_2_MAN' || scheme === 'ZERO_BLITZ'
        ? 1.8
        : scheme === 'CORNER_CAT_BLITZ' || isGoalLine
          ? 2.2
          : isDime
            ? 7.2
            : scheme === 'QUARTERS_4' || scheme === 'COVER_6_HALF'
              ? 5.4
              : 4.2;

    const cbCoverZone: GameEntity['coverZone'] =
      scheme === 'COVER_2_ZONE' || scheme === 'TAMPA_2' || scheme === 'COVER_6_HALF'
        ? 'FLAT'
        : scheme === 'COVER_3_SKY' || scheme === 'COVER_3_MATCH' || scheme === 'QUARTERS_4' || scheme === 'NICKEL_COVER_3' || scheme === 'FIRE_ZONE_BLITZ' || isDime
          ? 'DEEP_THIRD'
          : 'MAN';

    const catBlitzIdx = scheme === 'CORNER_CAT_BLITZ' ? (snapHash % 2) : -1;

    // CB1 (covering WR1 on top boundary)
    this.entities.push({
      x: losX + cbDepthYards * this.YARD_PX,
      y: clampFieldY(wr1Y),
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: this.getSkillSpeed(cb1Pick.player?.attributes.speed || 84, 1.66, 0.74, effDefSpeedMult),
      team: 'DEFENSE',
      role: 'CB',
      receiverIdx: 0,
      playerRef: cb1Pick.player,
      jerseyNumber: cb1Pick.jerseyNumber,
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
      stamina: cb1Pick.player?.attributes.stamina ?? 92,
      bodyType: 'AGILE',
      skinTone: cb1Pick.player?.portrait.skinTone ?? 3,
      hasVisor: cb1Pick.player?.equipment?.visor ?? false,
      hasHelmetStripe: cb1Pick.player?.equipment?.helmetStripe ?? true,
      hasGloves: cb1Pick.player?.equipment?.gloves ?? true,
      hasArmSleeves: cb1Pick.player?.equipment?.armSleeves ?? false,
      hasHighSocks: cb1Pick.player?.equipment?.socksStyle === 'HIGH',
      isBlitzing: catBlitzIdx === 0,
      coverZone: catBlitzIdx === 0 ? 'BLITZ' : cbCoverZone,
      zoneAnchorY: clampFieldY(wr1Y),
      shedBurstTimer: 0,
      shedCooldown: 0
    });

    // CB2 (covering WR2 on bottom boundary)
    this.entities.push({
      x: losX + cbDepthYards * this.YARD_PX,
      y: clampFieldY(wr2Y),
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: this.getSkillSpeed(cb2Pick.player?.attributes.speed || 84, 1.66, 0.74, effDefSpeedMult),
      team: 'DEFENSE',
      role: 'CB',
      receiverIdx: 1,
      playerRef: cb2Pick.player,
      jerseyNumber: cb2Pick.jerseyNumber,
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
      stamina: cb2Pick.player?.attributes.stamina ?? 92,
      bodyType: 'AGILE',
      skinTone: cb2Pick.player?.portrait.skinTone ?? 2,
      hasVisor: cb2Pick.player?.equipment?.visor ?? false,
      hasHelmetStripe: cb2Pick.player?.equipment?.helmetStripe ?? true,
      hasGloves: cb2Pick.player?.equipment?.gloves ?? true,
      hasArmSleeves: cb2Pick.player?.equipment?.armSleeves ?? false,
      hasHighSocks: cb2Pick.player?.equipment?.socksStyle === 'HIGH',
      isBlitzing: catBlitzIdx === 1,
      coverZone: catBlitzIdx === 1 ? 'BLITZ' : cbCoverZone,
      zoneAnchorY: clampFieldY(wr2Y),
      shedBurstTimer: 0,
      shedCooldown: 0
    });

    // Remaining 4 Defenders (bringing secondary + box to exactly 7 back-7 players):
    if (isGoalLine) {
      // Goal Line: 4 LBs total (MLB already added + WLB, SLB, ILB2) + 2 CBs + 1 SS = 7 Back-7
      const wlb = pickStarter(defPool, defTeam.roster, ['LB'], usedDefIds, usedDefNums, 51);
      const slb = pickStarter(defPool, defTeam.roster, ['LB'], usedDefIds, usedDefNums, 55);
      const ilb = pickStarter(defPool, defTeam.roster, ['LB', 'DL'], usedDefIds, usedDefNums, 58);
      [
        { pick: wlb, yOff: -34, role: 'LB' as const },
        { pick: slb, yOff: 34, role: 'LB' as const },
        { pick: ilb, yOff: -16, role: 'LB' as const }
      ].forEach(boxD => {
        this.entities.push({
          x: losX + 2.2 * this.YARD_PX,
          y: clampFieldY(centerY + boxD.yOff),
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          speed: this.getSkillSpeed(boxD.pick.player?.attributes.speed || 80, 1.54, 0.64, effDefSpeedMult),
          team: 'DEFENSE',
          role: boxD.role,
          playerRef: boxD.pick.player,
          jerseyNumber: boxD.pick.jerseyNumber,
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
          bodyType: 'POWER_BUILD',
          skinTone: 1,
          hasVisor: false,
          hasHelmetStripe: true,
          hasGloves: true,
          isBlitzing: true,
          coverZone: 'BLITZ',
          zoneAnchorY: clampFieldY(centerY + boxD.yOff),
          shedBurstTimer: 0,
          shedCooldown: 0
        });
      });

      // Box Strong Safety
      this.entities.push({
        x: losX + 4.6 * this.YARD_PX,
        y: centerY,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: this.getSkillSpeed(ssPick.player?.attributes.speed || 84, 1.62, 0.70, effDefSpeedMult),
        team: 'DEFENSE',
        role: 'S',
        receiverIdx: 2,
        playerRef: ssPick.player,
        jerseyNumber: ssPick.jerseyNumber,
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
        skinTone: 2,
        hasVisor: true,
        hasHelmetStripe: true,
        hasGloves: true,
        coverZone: 'BOX',
        zoneAnchorY: centerY,
        shedBurstTimer: 0,
        shedCooldown: 0
      });
    } else if (isDime) {
      // Dime: 1 MLB + 4 CBs (CB1, CB2 + Dime CB3, Dime CB4) + 2 Safeties (FS, SS) = 7 Back-7
      const cb3Pick = pickStarter(defPool, defTeam.roster, ['CB', 'S'], usedDefIds, usedDefNums, 26);
      const cb4Pick = pickStarter(defPool, defTeam.roster, ['CB', 'S'], usedDefIds, usedDefNums, 28);
      [
        { pick: cb3Pick, y: p11Y, rIdx: 3, zone: 'MAN' as const },
        { pick: cb4Pick, y: teY, rIdx: 2, zone: 'HOOK' as const }
      ].forEach(extraCb => {
        this.entities.push({
          x: losX + (cbDepthYards + 1.2) * this.YARD_PX,
          y: clampFieldY(extraCb.y),
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          speed: this.getSkillSpeed(extraCb.pick.player?.attributes.speed || 84, 1.64, 0.72, effDefSpeedMult),
          team: 'DEFENSE',
          role: 'CB',
          receiverIdx: extraCb.rIdx,
          playerRef: extraCb.pick.player,
          jerseyNumber: extraCb.pick.jerseyNumber,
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
          skinTone: 1,
          hasVisor: false,
          hasHelmetStripe: true,
          hasGloves: true,
          coverZone: extraCb.zone,
          zoneAnchorY: clampFieldY(extraCb.y),
          shedBurstTimer: 0,
          shedCooldown: 0
        });
      });

      // 2 Deep Dime Safeties (Two-High Split)
      [
        { pick: fsPick, y: centerY - 46, role: 'S' as const, num: 32 },
        { pick: ssPick, y: centerY + 46, role: 'S' as const, num: 29 }
      ].forEach((s, i) => {
        this.entities.push({
          x: Math.min(115 * this.YARD_PX, losX + 11.5 * this.YARD_PX),
          y: clampFieldY(s.y),
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          speed: this.getSkillSpeed(s.pick.player?.attributes.speed || 84, 1.66, 0.72, effDefSpeedMult),
          team: 'DEFENSE',
          role: 'S',
          playerRef: s.pick.player,
          jerseyNumber: s.pick.jerseyNumber,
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
          skinTone: i + 1,
          hasVisor: true,
          hasHelmetStripe: true,
          hasGloves: true,
          coverZone: 'DEEP_MID',
          zoneAnchorY: clampFieldY(s.y),
          shedBurstTimer: 0,
          shedCooldown: 0
        });
      });
    } else if (isNickel) {
      // Nickel: 2 LBs (MLB + WLB) + 3 CBs (CB1, CB2 + Nickel Slot CB3) + 2 Safeties (FS, SS) = 7 Back-7
      const wlbPick = pickStarter(defPool, defTeam.roster, ['LB'], usedDefIds, usedDefNums, 51);
      const nickelCbPick = pickStarter(defPool, defTeam.roster, ['CB', 'S'], usedDefIds, usedDefNums, 27);

      // Will Linebacker (hook zone or A-gap rush)
      const wlbBlitz = scheme === 'NICKEL_BLITZ' || scheme === 'DOUBLE_A_GAP';
      this.entities.push({
        x: losX + (wlbBlitz ? 2.6 : 3.8) * this.YARD_PX,
        y: clampFieldY(centerY + (snapHash % 2 === 0 ? -36 : 36)),
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: this.getSkillSpeed(wlbPick.player?.attributes.speed || 82, 1.56, 0.66, effDefSpeedMult),
        team: 'DEFENSE',
        role: 'LB',
        receiverIdx: 2,
        playerRef: wlbPick.player,
        jerseyNumber: wlbPick.jerseyNumber,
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
        bodyType: 'POWER_BUILD',
        skinTone: 2,
        hasVisor: false,
        hasHelmetStripe: true,
        hasGloves: true,
        isBlitzing: wlbBlitz,
        coverZone: wlbBlitz ? 'BLITZ' : 'HOOK',
        zoneAnchorY: clampFieldY(centerY + (snapHash % 2 === 0 ? -36 : 36)),
        shedBurstTimer: 0,
        shedCooldown: 0
      });

      // Nickel Slot Corner (shadowing receiverIdx: 3)
      this.entities.push({
        x: losX + (cbDepthYards + 0.6) * this.YARD_PX,
        y: clampFieldY(p11Y),
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: this.getSkillSpeed(nickelCbPick.player?.attributes.speed || 84, 1.66, 0.74, effDefSpeedMult),
        team: 'DEFENSE',
        role: 'CB',
        receiverIdx: 3,
        playerRef: nickelCbPick.player,
        jerseyNumber: nickelCbPick.jerseyNumber,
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
        skinTone: 3,
        hasVisor: false,
        hasHelmetStripe: true,
        hasGloves: true,
        coverZone: cbCoverZone === 'FLAT' ? 'FLAT' : 'MAN',
        zoneAnchorY: clampFieldY(p11Y),
        shedBurstTimer: 0,
        shedCooldown: 0
      });

      // 2 Safeties (FS Free Safety over top + SS Strong Safety)
      const isTwoHighNickel = scheme === 'COVER_2_ZONE' || scheme === 'TAMPA_2' || scheme === 'QUARTERS_4';
      [
        { pick: fsPick, y: isTwoHighNickel ? centerY - 46 : centerY, depth: isTwoHighNickel ? 9.8 : 8.8, zone: isTwoHighNickel ? 'DEEP_MID' : 'DEEP_THIRD', rIdx: 2 },
        { pick: ssPick, y: isTwoHighNickel ? centerY + 46 : centerY + 42, depth: isTwoHighNickel ? 9.8 : 6.8, zone: isTwoHighNickel ? 'DEEP_MID' : 'HOOK', rIdx: 2 }
      ].forEach((s, idx) => {
        this.entities.push({
          x: Math.min(115 * this.YARD_PX, losX + s.depth * this.YARD_PX),
          y: clampFieldY(s.y),
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          speed: this.getSkillSpeed(s.pick.player?.attributes.speed || 84, 1.66, 0.72, effDefSpeedMult),
          team: 'DEFENSE',
          role: 'S',
          receiverIdx: s.rIdx,
          playerRef: s.pick.player,
          jerseyNumber: s.pick.jerseyNumber,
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
          skinTone: (idx + 1) % 4,
          hasVisor: true,
          hasHelmetStripe: true,
          hasGloves: true,
          coverZone: s.zone as GameEntity['coverZone'],
          zoneAnchorY: clampFieldY(s.y),
          shedBurstTimer: 0,
          shedCooldown: 0
        });
      });
    } else {
      // Authentic Base 4-3: 3 LBs (MLB + WLB Will + SLB Sam) + 2 CBs (CB1, CB2) + 2 Safeties (FS, SS) = 7 Back-7
      const wlbPick = pickStarter(defPool, defTeam.roster, ['LB'], usedDefIds, usedDefNums, 51);
      const slbPick = pickStarter(defPool, defTeam.roster, ['LB'], usedDefIds, usedDefNums, 55);

      // Will Linebacker (Weak side hook)
      this.entities.push({
        x: losX + 3.8 * this.YARD_PX,
        y: clampFieldY(centerY - 44),
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: this.getSkillSpeed(wlbPick.player?.attributes.speed || 82, 1.56, 0.66, effDefSpeedMult),
        team: 'DEFENSE',
        role: 'LB',
        receiverIdx: 3,
        playerRef: wlbPick.player,
        jerseyNumber: wlbPick.jerseyNumber,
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
        bodyType: 'POWER_BUILD',
        skinTone: 2,
        hasVisor: false,
        hasHelmetStripe: true,
        hasGloves: true,
        coverZone: 'HOOK',
        zoneAnchorY: clampFieldY(centerY - 44),
        shedBurstTimer: 0,
        shedCooldown: 0
      });

      // Sam Linebacker (Strong side hook / curl over TE)
      this.entities.push({
        x: losX + 3.8 * this.YARD_PX,
        y: clampFieldY(centerY + 44),
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: this.getSkillSpeed(slbPick.player?.attributes.speed || 82, 1.56, 0.66, effDefSpeedMult),
        team: 'DEFENSE',
        role: 'LB',
        receiverIdx: 2,
        playerRef: slbPick.player,
        jerseyNumber: slbPick.jerseyNumber,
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
        bodyType: 'POWER_BUILD',
        skinTone: 1,
        hasVisor: false,
        hasHelmetStripe: true,
        hasGloves: true,
        coverZone: 'HOOK',
        zoneAnchorY: clampFieldY(centerY + 44),
        shedBurstTimer: 0,
        shedCooldown: 0
      });

      // Free Safety & Strong Safety
      const isTwoHighBase = scheme === 'COVER_2_ZONE' || scheme === 'COVER_2_MAN' || scheme === 'TAMPA_2' || scheme === 'QUARTERS_4' || scheme === 'COVER_6_HALF';
      const sDepth = isTwoHighBase ? 9.8 : scheme === 'COVER_1_ROBBER' ? 6.2 : 8.8;
      [
        { pick: fsPick, y: isTwoHighBase ? centerY - 46 : centerY, zone: isTwoHighBase ? 'DEEP_MID' : scheme === 'COVER_1_ROBBER' ? 'HOOK' : 'DEEP_THIRD', rIdx: 2 },
        { pick: ssPick, y: isTwoHighBase ? centerY + 46 : centerY + 38, zone: isTwoHighBase ? 'DEEP_MID' : 'HOOK', rIdx: 2 }
      ].forEach((s, idx) => {
        this.entities.push({
          x: Math.min(115 * this.YARD_PX, losX + sDepth * this.YARD_PX),
          y: clampFieldY(s.y),
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          speed: this.getSkillSpeed(s.pick.player?.attributes.speed || 84, 1.66, 0.72, effDefSpeedMult),
          team: 'DEFENSE',
          role: 'S',
          receiverIdx: s.rIdx,
          playerRef: s.pick.player,
          jerseyNumber: s.pick.jerseyNumber,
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
          skinTone: (idx + 1) % 4,
          hasVisor: true,
          hasHelmetStripe: true,
          hasGloves: true,
          coverZone: s.zone as GameEntity['coverZone'],
          zoneAnchorY: clampFieldY(s.y),
          shedBurstTimer: 0,
          shedCooldown: 0
        });
      });
    }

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
        waypoints.push({ x: clampX(losX + 3.5 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 26 * this.YARD_PX), y: clampY(isTop ? startY + 76 : startY - 76) });
        extendX = 0.92;
        extendY = isTop ? 0.36 : -0.36;
        break;
      case 'OUT': {
        const outY = clampY(isTop ? startY - 48 : startY + 48);
        waypoints.push({ x: clampX(losX + 7 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 18 * this.YARD_PX), y: outY });
        extendX = 0.96;
        extendY = isTop ? -0.22 : 0.22;
        break;
      }
      case 'IN':
      case 'DIG': {
        const inY = clampY(isTop ? centerY + 34 : centerY - 34);
        const stem = routeType === 'DIG' ? 11 : 8;
        waypoints.push({ x: clampX(losX + stem * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + (stem + 16) * this.YARD_PX), y: inY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'POST':
        waypoints.push({ x: clampX(losX + 8.5 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 36 * this.YARD_PX), y: centerY });
        extendX = 0.98;
        extendY = 0;
        break;
      case 'CORNER': {
        const cornerY = isTop ? this.FIELD_TOP + 24 : this.FIELD_BOTTOM - 24;
        waypoints.push({ x: clampX(losX + 8.5 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 34 * this.YARD_PX), y: cornerY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'CURL':
        waypoints.push({ x: clampX(losX + 10.5 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 9.2 * this.YARD_PX), y: clampY(startY + (isTop ? 14 : -14)) });
        extendX = 0.98;
        extendY = isTop ? 0.12 : -0.12;
        break;
      case 'HITCH':
        waypoints.push({ x: clampX(losX + 5.5 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 16 * this.YARD_PX), y: clampY(startY + (isTop ? 12 : -12)) });
        extendX = 1;
        extendY = 0;
        break;
      case 'COMEBACK': {
        const sideY = clampY(isTop ? startY - 30 : startY + 30);
        waypoints.push({ x: clampX(losX + 12 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 10.2 * this.YARD_PX), y: sideY });
        extendX = 0.98;
        extendY = isTop ? -0.16 : 0.16;
        break;
      }
      case 'WHEEL': {
        const wheelY = isTop ? this.FIELD_TOP + 24 : this.FIELD_BOTTOM - 24;
        waypoints.push({ x: clampX(losX + 3 * this.YARD_PX), y: wheelY });
        waypoints.push({ x: clampX(losX + 34 * this.YARD_PX), y: wheelY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'SEAM':
        waypoints.push({ x: clampX(losX + 42 * this.YARD_PX), y: clampY(startY + (isTop ? 14 : -14)) });
        extendX = 1;
        extendY = 0;
        break;
      case 'DRAG': {
        const dragTargetY = clampY(isTop ? centerY + 62 : centerY - 62);
        waypoints.push({ x: clampX(losX + 3.5 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 22 * this.YARD_PX), y: dragTargetY });
        extendX = 0.98;
        extendY = isTop ? 0.14 : -0.14;
        break;
      }
      case 'FADE': {
        const fadeY = isTop ? this.FIELD_TOP + 22 : this.FIELD_BOTTOM - 22;
        waypoints.push({ x: clampX(losX + 6 * this.YARD_PX), y: fadeY });
        waypoints.push({ x: clampX(losX + 44 * this.YARD_PX), y: fadeY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'FLAT': {
        const flatY = isTop ? this.FIELD_TOP + 24 : this.FIELD_BOTTOM - 24;
        waypoints.push({ x: clampX(losX + 4 * this.YARD_PX), y: flatY });
        waypoints.push({ x: clampX(losX + 24 * this.YARD_PX), y: flatY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'SCREEN': {
        const screenY = isTop ? this.FIELD_TOP + 24 : this.FIELD_BOTTOM - 24;
        waypoints.push({ x: clampX(losX - 0.5 * this.YARD_PX), y: screenY });
        waypoints.push({ x: clampX(losX + 24 * this.YARD_PX), y: screenY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'TEXAS': {
        const fakeOutY = clampY(startY + (isTop ? -20 : 20));
        const cutBackY = clampY(centerY + (isTop ? 26 : -26));
        waypoints.push({ x: clampX(losX + 4 * this.YARD_PX), y: fakeOutY });
        waypoints.push({ x: clampX(losX + 22 * this.YARD_PX), y: cutBackY });
        extendX = 0.94;
        extendY = isTop ? 0.28 : -0.28;
        break;
      }
      case 'STREAK':
      default:
        waypoints.push({ x: clampX(losX + 44 * this.YARD_PX), y: startY });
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
          this.state.homeTimeouts = 2;
          this.state.awayTimeouts = 2;
          this.state.homeOffPlayDesignsLeft = 2;
          this.state.awayOffPlayDesignsLeft = 2;
          this.state.homeDefPlayDesignsLeft = 2;
          this.state.awayDefPlayDesignsLeft = 2;
          this.state.homePlayTimeouts = 2;
          this.state.awayPlayTimeouts = 2;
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
        this.state.homeOffPlayDesignsLeft = 2;
        this.state.awayOffPlayDesignsLeft = 2;
        this.state.homeDefPlayDesignsLeft = 2;
        this.state.awayDefPlayDesignsLeft = 2;
        this.state.homePlayTimeouts = 2;
        this.state.awayPlayTimeouts = 2;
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
    this.pendingTdAdvance = null;
    this.qbPassOverride = false;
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

  public skipTouchdownToConversion(): boolean {
    if (this.state.phase !== 'TOUCHDOWN' || !this.pendingTdAdvance) return false;
    audio.stopTouchdownSong();
    if (this.playTimeoutId) {
      clearTimeout(this.playTimeoutId);
      this.playTimeoutId = null;
    }
    const fn = this.pendingTdAdvance;
    this.pendingTdAdvance = null;
    fn();
    return true;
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
    if (this.isMpActive()) return false;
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
    if (this.isMpActive()) return false;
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
    if (this.isMpActive()) return false;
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
    if (this.isMpActive()) return false;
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
      this.state.homeTimeouts = 3;
      this.state.awayTimeouts = 3;
      this.state.homeOffPlayDesignsLeft = 2;
      this.state.awayOffPlayDesignsLeft = 2;
      this.state.homeDefPlayDesignsLeft = 2;
      this.state.awayDefPlayDesignsLeft = 2;
      this.state.homePlayTimeouts = 2;
      this.state.awayPlayTimeouts = 2;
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
      this.state.homeTimeouts = 3;
      this.state.awayTimeouts = 3;
      this.state.homeOffPlayDesignsLeft = 2;
      this.state.awayOffPlayDesignsLeft = 2;
      this.state.homeDefPlayDesignsLeft = 2;
      this.state.awayDefPlayDesignsLeft = 2;
      this.state.homePlayTimeouts = 2;
      this.state.awayPlayTimeouts = 2;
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
    if (!this.canControlDefense()) return false;
    if (this.isMpGuest() && !this.actingRemoteSide) {
      this.onMpAction?.({ action: 'BALL_HAWK' });
      return false;
    }
    const ball = this.ball;
    if (!ball.isAirborne || ball.isFieldGoal) return false;
    if (!ball.isPunt && !ball.isKickoff) return false;

    const kind = ball.isPunt ? 'PUNT' : 'KICKOFF';
    const returnStartYard = Math.max(2, Math.min(82, Math.round(20 + Math.random() * 25)));
    audio.playCatch();
    this.setupLiveReturn(kind, returnStartYard);
    return true;
  }

  public startPlay(fromPointerDrag = false, qbPassOverride = false) {
    if (this.state.phase !== 'PRE_PLAY') return;
    if (this.isMpActive()) {
      const mp = this.state.multiplayer!;
      const amOffense = this.isUserOffense();
      if ((amOffense && mp.offenseLocked) || (!amOffense && mp.defenseLocked)) return;
      this.state.multiplayer = {
        ...mp,
        offenseLocked: amOffense ? true : mp.offenseLocked,
        defenseLocked: !amOffense ? true : mp.defenseLocked,
      };
      this.state.lastPlayResultText = amOffense
        ? 'OFFENSE PLAY LOCKED — WAITING ON DEFENSE...'
        : 'DEFENSE LOCKED — WAITING ON OFFENSE...';
      audio.playSelect();
      this.emitState();
      this.onMpLockPlay?.(
        amOffense ? this.state.selectedPlay.id : undefined,
        !amOffense ? (this.state.defensiveScheme || 'COVER_2_ZONE') : undefined
      );
      return;
    }
    this.state.rbRunArmed = false;
    this.rbSnapHintPulse = 0;
    this.qbPassOverride = qbPassOverride;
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
    this.lastIntendedReceiver = null;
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
      !this.isMpActive() &&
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

    if (this.state.selectedPlay.type === 'RUN' && !this.state.selectedPlay.isQbBootleg && !qbPassOverride) {
      this.qbArmStamina = Math.min(100, this.qbArmStamina + 8);
      const qb = this.entities.find(e => e.role === 'QB');
      const rb = this.entities.find(e => e.role === 'RB' && !e.isLeadBlocker);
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
    if (this.isMpGuest() && !this.actingRemoteSide) {
      const isHome = this.state.isUserHome;
      const left = isHome ? this.state.homeTimeouts : this.state.awayTimeouts;
      if (left <= 0) return false;
      this.onMpAction?.({ action: 'TIMEOUT' });
      return true;
    }
    const isHome = this.actingRemoteSide ? !this.state.isUserHome : this.state.isUserHome;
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
    if (this.isMpHost()) {
      this.emitMpPlayResult('PRE_PLAY', 'TIMEOUT CALLED — CLOCK STOPPED!');
    }
    return true;
  }

  public enterPlayTimeoutDrawMode(): boolean {
    if (this.isMpActive()) return false;
    if (this.state.phase === 'HALFTIME' || this.state.phase === 'GAME_OVER') return false;
    if (!this.isUserOffense()) return false;

    if (this.playTimeoutId) {
      clearTimeout(this.playTimeoutId);
      this.playTimeoutId = null;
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
    this.state.lastPlayResultText = 'PRO OFFENSE PLAY DESIGNER';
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

  public setDesignerMotion(motionTarget: 'NONE' | 'WR1' | 'WR2' | 'TE' | 'WR3') {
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

  public getDesignedPlaySnapshot(): OffensivePlay {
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
    const mergedWaypoints =
      Object.keys(customWaypoints).length > 0
        ? customWaypoints
        : this.state.selectedPlay.customWaypoints;
    const baseRoutes =
      this.state.selectedPlay.type === 'PASS' && this.state.selectedPlay.routes.length > 0
        ? this.state.selectedPlay.routes
        : [
            { receiverIndex: 0, route: 'STREAK' as const },
            { receiverIndex: 1, route: 'POST' as const },
            { receiverIndex: 2, route: 'OUT' as const }
          ];
    return {
      ...this.state.selectedPlay,
      id: `play-custom-${Date.now()}`,
      name: this.state.selectedPlay.isPlayAction ? 'Custom PA Concept' : 'Coach Designed Play',
      type: 'PASS',
      formation: this.state.selectedPlay.formation || 'SHOTGUN',
      motionTarget: this.state.selectedPlay.motionTarget,
      isPlayAction: this.state.selectedPlay.isPlayAction,
      isFlipped: this.state.selectedPlay.isFlipped,
      description: 'Custom coach-designed offensive play.',
      routes: baseRoutes.map(r => ({
        receiverIndex: r.receiverIndex,
        route: mergedWaypoints?.[r.receiverIndex] ? ('CUSTOM' as const) : r.route
      })),
      customWaypoints: mergedWaypoints
    };
  }

  public loadPlayIntoDesigner(play: OffensivePlay) {
    if (!this.isDrawingCustomRoutes || !this.isUserOffense()) return;
    audio.playSelect();
    this.state.selectedPlay = {
      ...play,
      routes: play.routes.map(r => ({ ...r })),
      customWaypoints: play.customWaypoints ? structuredClone(play.customWaypoints) : undefined
    };
    this.state.playFlipped = Boolean(play.isFlipped);
    this.setupEntities(false);
    const restoredDrawn: Record<number, { x: number; y: number }[]> = {};
    if (play.customWaypoints) {
      for (const wr of this.entities.filter(e => e.team === 'OFFENSE' && e.receiverIdx !== undefined)) {
        const idx = wr.receiverIdx!;
        const offsets = play.customWaypoints[idx];
        if (offsets && offsets.length > 0) {
          restoredDrawn[idx] = [
            { x: wr.x, y: wr.y },
            ...offsets.map(o => ({ x: wr.x + o.dx, y: wr.y + o.dy }))
          ];
        }
      }
    }
    this.drawnRoutes = restoredDrawn;
    this.customRouteUndoStack = [];
    this.emitState();
  }

  public enterDefenseDesigner(): boolean {
    if (this.isMpActive()) return false;
    if (this.state.phase === 'HALFTIME' || this.state.phase === 'GAME_OVER') return false;
    if (this.isUserOffense()) return false;

    if (this.playTimeoutId) {
      clearTimeout(this.playTimeoutId);
      this.playTimeoutId = null;
    }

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
    this.state.lastPlayResultText = 'PRO DEFENSE PLAY DESIGNER';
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
    if (this.isMpActive() && !this.canControlOffense()) return;
    if (this.isMpGuest() && !this.actingRemoteSide) {
      this.onMpAction?.({ action: 'CHOOSE_XP', xpChoice: mode === 'PAT' ? 'KICK' : 'TWO_PT' });
      return;
    }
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
      if (this.isMpHost() && !this.actingRemoteSide) {
        this.onMpAction?.({ action: 'CHOOSE_XP', xpChoice: 'TWO_PT' });
      }
    }
  }

  public resumeFromHalftime() {
    if (this.state.phase !== 'HALFTIME') return;
    if (this.isMpGuest()) return;
    if (this.isMpHost()) {
      this.onMpAction?.({ action: 'RESUME_HALFTIME' });
    }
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
    if (this.isMpActive() && !this.canControlOffense()) return;
    if (this.isMpGuest() && !this.actingRemoteSide) {
      this.onMpAction?.({ action: 'KICK_PRESS' });
      return;
    }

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
    const isNarrowMiss = !isShort && !isAccurate && Math.abs(accuracyDelta - effectiveAccuracyThreshold) < 0.028;
    const isDoinkMiss = isNarrowMiss;
    const uprightOffsetY = this.kickAimValue > sweetSpot ? 32 : -32;
    const missOffset = !isAccurate ? (isDoinkMiss ? uprightOffsetY : this.kickAimValue > sweetSpot ? 62 : -62) : 0;
    const targetY = Math.max(
      this.FIELD_TOP + 12,
      Math.min(this.FIELD_BOTTOM - 12, centerY + (isDoinkMiss ? uprightOffsetY : windCurveY * (isAccurate ? 0.25 : 0.8) + missOffset))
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
    this.ball.windCurveY = isDoinkMiss ? 0 : windCurveY * 0.48;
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
        this.spawnCelebrationBurst(this.ball.x, this.ball.y, this.getOffenseTeam().colors.primary, this.getOffenseTeam().colors.accent);
        if (kicker && !isPAT) {
          kicker.seasonStats.fgMade += 1;
          kicker.seasonStats.fgAttempts += 1;
          kicker.careerStats.fgMade += 1;
          kicker.careerStats.fgAttempts += 1;
        }
      } else {
        if (isDoinkMiss) {
          audio.playUprightDoink();
          this.screenShake = Math.max(this.screenShake, 7);
          this.spawnTurfBurst(targetX, targetY, '#facc15');
          this.addFloatingText(targetX - 18, targetY - 26, 'DOINK!', '#facc15');
        } else {
          audio.playWhistle();
        }
        const missReason = isShort
          ? 'SHORT'
          : isDoinkMiss
            ? 'HIT UPRIGHT'
            : this.kickAimValue < sweetSpot
              ? 'WIDE LEFT'
              : 'WIDE RIGHT';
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

  private populatePuntFormationEntities(
    offTeam: Team,
    defTeam: Team,
    losX: number,
    centerY: number,
    punterX: number,
    landX: number,
    landY: number,
    preserveOl: boolean
  ): { punterEnt: GameEntity; returnerEnt: GameEntity } {
    const profile = this.getDifficultyProfile();

    const addSpecEntity = (
      opts: Partial<GameEntity> & { x: number; y: number; team: 'OFFENSE' | 'DEFENSE'; role: GameEntity['role']; speed: number; jerseyNumber: number; facing: 1 | -1 }
    ) => {
      const ent: GameEntity = {
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        animFrame: 0,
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
        skinTone: 1,
        hasVisor: false,
        hasHelmetStripe: true,
        hasGloves: true,
        ...opts,
        y: this.clampFieldY(opts.y),
      };
      this.entities.push(ent);
      return ent;
    };

    if (preserveOl) {
      this.entities = this.entities.filter(e => ['LT', 'LG', 'C', 'RG', 'RT'].includes(e.role));
    } else {
      this.entities = [];
    }

    const olRoles: GameEntity['role'][] = ['LT', 'LG', 'C', 'RG', 'RT'];
    if (this.entities.length === 5) {
      this.entities.forEach((e, idx) => {
        e.hasBall = false;
        e.facing = 1;
        e.x = losX - 6;
        e.y = this.clampFieldY(centerY + (idx - 2) * 16);
        e.blockTimer = 110;
        e.speed = 1.15;
      });
    } else {
      this.entities = [];
      const defaultOlNums = [72, 66, 62, 68, 77];
      olRoles.forEach((role, idx) => {
        const p = offTeam.roster.find(r => r.position === role || r.position === 'OL');
        addSpecEntity({
          x: losX - 6,
          y: centerY + (idx - 2) * 16,
          team: 'OFFENSE',
          role,
          playerRef: p,
          jerseyNumber: defaultOlNums[idx],
          speed: 1.15,
          facing: 1,
          bodyType: 'HEAVY_LINEMAN',
          blockTimer: 110,
        });
      });
    }

    const usedPuntOffNums = new Set<number>(this.entities.map(e => e.jerseyNumber));
    const uniqueNum = (set: Set<number>, desired: number) => {
      let n = desired;
      while (set.has(n)) n = (n % 99) + 1;
      set.add(n);
      return n;
    };

    const punterPlayer = offTeam.roster.find(p => p.position === 'P') || offTeam.roster.find(p => p.position === 'K');

    // 3 Personal Protectors guarding the punter pocket (5 OL + 3 Protectors = 8)
    addSpecEntity({ x: losX - 30, y: centerY - 24, team: 'OFFENSE', role: 'TE', speed: 1.32, jerseyNumber: uniqueNum(usedPuntOffNums, 84), facing: 1, bodyType: 'POWER_BUILD', blockTimer: 110 });
    addSpecEntity({ x: losX - 42, y: centerY + 22, team: 'OFFENSE', role: 'RB', speed: 1.44, jerseyNumber: uniqueNum(usedPuntOffNums, 33), facing: 1, bodyType: 'BALANCED', blockTimer: 110, isLeadBlocker: true });
    addSpecEntity({ x: losX - 30, y: centerY, team: 'OFFENSE', role: 'TE', speed: 1.35, jerseyNumber: uniqueNum(usedPuntOffNums, 87), facing: 1, bodyType: 'POWER_BUILD', blockTimer: 110 });

    // 2 Wide Gunners outside the numbers (8 + 2 = 10)
    [-118, 118].forEach((yOff, idx) => {
      const gunP = offTeam.roster.filter(p => p.position === 'WR' || p.position === 'CB')[idx];
      addSpecEntity({
        x: losX - 8,
        y: centerY + yOff,
        team: 'OFFENSE',
        role: 'WR',
        playerRef: gunP,
        jerseyNumber: uniqueNum(usedPuntOffNums, gunP?.number || (idx === 0 ? 18 : 81)),
        speed: this.getSkillSpeed(gunP?.attributes.speed || 84, 1.60, 0.68, profile.offSpeedMult),
        facing: 1,
        bodyType: 'AGILE',
        skinTone: gunP?.portrait.skinTone ?? (idx % 4),
      });
    });

    // 1 Punter (10 + 1 = 11 Offense)
    const punterEnt = addSpecEntity({
      x: punterX,
      y: centerY,
      team: 'OFFENSE',
      role: 'P',
      playerRef: punterPlayer,
      jerseyNumber: uniqueNum(usedPuntOffNums, punterPlayer?.number || 4),
      speed: 1.45,
      facing: 1,
      hasGloves: false,
      skinTone: punterPlayer?.portrait.skinTone ?? 1,
    });

    const usedPuntDefNums = new Set<number>();

    // 4 Defensive Punt Rushers aligned across the line (LE, DT1, DT2, RE)
    [-26, -8, 10, 28].forEach((yOff, idx) => {
      const roles: GameEntity['role'][] = ['LE', 'DT1', 'DT2', 'RE'];
      addSpecEntity({
        x: losX + 18,
        y: centerY + yOff,
        team: 'DEFENSE',
        role: roles[idx],
        jerseyNumber: uniqueNum(usedPuntDefNums, 90 + idx * 2),
        speed: this.getSkillSpeed(78, 1.24, 0.52, profile.defSpeedMult),
        facing: -1,
        bodyType: 'POWER_BUILD',
        skinTone: idx % 4,
      });
    });

    // 2 Jammers shadowing wide gunners (4 + 2 = 6)
    [-116, 116].forEach((yOff, idx) => {
      addSpecEntity({
        x: losX + 18,
        y: centerY + yOff,
        team: 'DEFENSE',
        role: 'CB',
        jerseyNumber: uniqueNum(usedPuntDefNums, 24 + idx * 5),
        speed: this.getSkillSpeed(83, 1.56, 0.64, profile.defSpeedMult),
        facing: -1,
        bodyType: 'AGILE',
        skinTone: (idx + 1) % 4,
      });
    });

    // 4 Mid-field punt return wall blockers (6 + 4 = 10)
    [-54, -18, 18, 54].forEach((yOff, idx) => {
      addSpecEntity({
        x: Math.min(106 * this.YARD_PX, losX + 22 * this.YARD_PX),
        y: centerY + yOff,
        team: 'DEFENSE',
        role: idx % 2 === 0 ? 'LB' : 'S',
        jerseyNumber: uniqueNum(usedPuntDefNums, 51 + idx * 7),
        speed: 1.42,
        facing: -1,
        bodyType: 'BALANCED',
        skinTone: (idx + 2) % 4,
      });
    });

    // 1 Deep Returner (10 + 1 = 11 Defense)
    const retPlayer = defTeam.roster.find(p => p.position === 'RB' || p.position === 'WR');
    const returnerEnt = addSpecEntity({
      x: Math.min(115 * this.YARD_PX, landX),
      y: landY,
      team: 'DEFENSE',
      role: 'RB',
      playerRef: retPlayer,
      jerseyNumber: uniqueNum(usedPuntDefNums, retPlayer?.number || 22),
      speed: this.getSkillSpeed(retPlayer?.attributes.speed || 86, 1.66, 0.72, profile.defSpeedMult),
      facing: -1,
      bodyType: 'AGILE',
      skinTone: retPlayer?.portrait.skinTone ?? 2,
      hasVisor: true,
    });

    return { punterEnt, returnerEnt };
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
    const punterX = Math.max(2 * this.YARD_PX, losX - 13 * this.YARD_PX);
    const landYardFromOff = Math.min(106, this.state.lineOfScrimmage + puntYards);
    const landX = (10 + landYardFromOff) * this.YARD_PX;
    const crossDrift = env.windDirection * (env.windSpeedMph / 25) * 24;
    const landY = Math.max(this.FIELD_TOP + 34, Math.min(this.FIELD_BOTTOM - 34, centerY + crossDrift + (Math.random() - 0.5) * 70));

    const { punterEnt, returnerEnt } = this.populatePuntFormationEntities(
      offTeam,
      defTeam,
      losX,
      centerY,
      punterX,
      landX,
      landY,
      true
    );
    this.activeDefender = returnerEnt;

    this.ball.carrier = null;
    this.ball.x = losX;
    this.ball.y = centerY;
    this.ball.z = 4;
    this.ball.isAirborne = false;
    this.ball.isPunt = true;
    this.ball.isKickoff = false;
    this.ball.isKick = true;
    this.ball.isFieldGoal = false;

    const receivingTeam: 'HOME' | 'AWAY' = this.state.possession === 'HOME' ? 'AWAY' : 'HOME';
    this.kickPhaseState = {
      active: true,
      kind: 'PUNT',
      prepTimer: 28,
      kicker: punterEnt,
      snapFromX: losX,
      landTargetX: landX,
      landTargetY: landY,
      kickYards: puntYards,
      receivingTeam
    };

    this.state.lastPlayResultText = `PUNT TEAM LINED UP — SNAP!`;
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
    if (this.isMpHost()) {
      this.emitMpPlayResult('PRE_PLAY', bannerText);
    }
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

    const profile = this.getDifficultyProfile();
    const kickerEnt: GameEntity = {
      x: kickX - 4.5 * this.YARD_PX,
      y: this.clampFieldY(centerY + 14),
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: 1.56,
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

    const usedKoOffNums = new Set<number>([kickerPlayer?.number || 3]);
    const uniqueKoNum = (set: Set<number>, desired: number) => {
      let n = desired;
      while (set.has(n)) n = (n % 99) + 1;
      set.add(n);
      return n;
    };

    // 10 kicking coverage gunners across the kickoff line (1 Kicker + 10 Gunners = 11 Offense)
    [-114, -88, -64, -40, -16, 16, 40, 64, 88, 114].forEach((yOff, i) => {
      this.entities.push({
        x: kickX - 24,
        y: this.clampFieldY(centerY + yOff),
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: this.getSkillSpeed(83, 1.60, 0.68, profile.offSpeedMult),
        team: 'OFFENSE',
        role: i % 2 === 0 ? 'LB' : 'CB',
        jerseyNumber: uniqueKoNum(usedKoOffNums, 40 + i * 3),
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

    const usedKoDefNums = new Set<number>();

    // 5 Front-Line Up-Men + 5 Wedge Blockers + 1 Deep Returner = 11 Defense
    const frontUpX = Math.min(100 * this.YARD_PX, Math.max(kickX + 10 * this.YARD_PX, landX - 36 * this.YARD_PX));
    [-72, -36, 0, 36, 72].forEach((yOff, i) => {
      this.entities.push({
        x: frontUpX,
        y: this.clampFieldY(centerY + yOff),
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: 1.34,
        team: 'DEFENSE',
        role: i % 2 === 0 ? 'LB' : 'TE',
        jerseyNumber: uniqueKoNum(usedKoDefNums, 50 + i * 3),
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
        bodyType: 'POWER_BUILD',
        skinTone: i % 4,
        hasVisor: false,
        hasHelmetStripe: true,
        hasGloves: true
      });
    });

    const wedgeX = Math.min(104 * this.YARD_PX, Math.max(kickX + 16 * this.YARD_PX, landX - 22 * this.YARD_PX));
    [-56, -26, 0, 26, 56].forEach((yOff, i) => {
      const roles: GameRole[] = ['TE', 'LG', 'C', 'RG', 'LT'];
      this.entities.push({
        x: wedgeX,
        y: this.clampFieldY(centerY + yOff),
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: 1.38,
        team: 'DEFENSE',
        role: roles[i],
        jerseyNumber: uniqueKoNum(usedKoDefNums, 66 + i * 4),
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
        bodyType: 'POWER_BUILD',
        skinTone: (i + 1) % 4,
        hasVisor: false,
        hasHelmetStripe: true,
        hasGloves: true
      });
    });

    const retPlayer = recTeamObj.roster.find(p => p.position === 'RB' || p.position === 'WR');
    const returnerEnt: GameEntity = {
      x: Math.min(114 * this.YARD_PX, landX),
      y: this.clampFieldY(landY),
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: this.getSkillSpeed(retPlayer?.attributes.speed || 86, 1.68, 0.74, profile.defSpeedMult),
      team: 'DEFENSE',
      role: 'RB',
      playerRef: retPlayer,
      jerseyNumber: uniqueKoNum(usedKoDefNums, retPlayer?.number || 22),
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
    this.ball.z = 3;

    this.kickPhaseState = {
      active: true,
      kind: 'KICKOFF',
      prepTimer: 22,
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
      speed: this.getSkillSpeed(returnerPlayer?.attributes.speed || 86, 1.72, 0.76, profile.offSpeedMult),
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

    const usedRetOffNums = new Set<number>([returner.jerseyNumber]);
    const uniqueRetNum = (set: Set<number>, desired: number) => {
      let n = desired;
      while (set.has(n)) n = (n % 99) + 1;
      set.add(n);
      return n;
    };

    // 10 Return Blockers forming an authentic NFL wedge & wall (1 Returner + 10 Blockers = 11 Offense)
    const returnBlockers = [
      { xOff: 8 * this.YARD_PX, yOff: -56, role: 'TE' as const, num: 85 },
      { xOff: 9 * this.YARD_PX, yOff: -28, role: 'LG' as const, num: 62 },
      { xOff: 10 * this.YARD_PX, yOff: 0, role: 'C' as const, num: 54 },
      { xOff: 9 * this.YARD_PX, yOff: 28, role: 'RG' as const, num: 68 },
      { xOff: 8 * this.YARD_PX, yOff: 56, role: 'LT' as const, num: 74 },
      { xOff: 14 * this.YARD_PX, yOff: -72, role: 'WR' as const, num: 18 },
      { xOff: 15 * this.YARD_PX, yOff: -34, role: 'RT' as const, num: 77 },
      { xOff: 16 * this.YARD_PX, yOff: 0, role: 'RB' as const, num: 44, isLead: true },
      { xOff: 15 * this.YARD_PX, yOff: 34, role: 'TE' as const, num: 88 },
      { xOff: 14 * this.YARD_PX, yOff: 72, role: 'WR' as const, num: 81 }
    ];

    returnBlockers.forEach((b, i) => {
      this.entities.push({
        x: Math.min(108 * this.YARD_PX, losX + b.xOff),
        y: centerY + b.yOff,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: 1.36,
        team: 'OFFENSE',
        role: b.role,
        isLeadBlocker: b.isLead ?? false,
        jerseyNumber: uniqueRetNum(usedRetOffNums, b.num),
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
        blockTimer: 180
      });
    });

    const usedRetDefNums = new Set<number>();

    // 10 Coverage Lane Tacklers + 1 Safety = 11 Defense
    const covOffsets = [
      { xOff: 24 * this.YARD_PX, yOff: -110 },
      { xOff: 22 * this.YARD_PX, yOff: -85 },
      { xOff: 20 * this.YARD_PX, yOff: -60 },
      { xOff: 19 * this.YARD_PX, yOff: -36 },
      { xOff: 18 * this.YARD_PX, yOff: -12 },
      { xOff: 18 * this.YARD_PX, yOff: 12 },
      { xOff: 19 * this.YARD_PX, yOff: 36 },
      { xOff: 20 * this.YARD_PX, yOff: 60 },
      { xOff: 22 * this.YARD_PX, yOff: 85 },
      { xOff: 24 * this.YARD_PX, yOff: 110 }
    ];
    covOffsets.forEach((c, idx) => {
      const covP = covPool[idx % Math.max(1, covPool.length)];
      const ent: GameEntity = {
        x: Math.min(114 * this.YARD_PX, losX + c.xOff),
        y: Math.max(this.FIELD_TOP + 18, Math.min(this.FIELD_BOTTOM - 18, centerY + c.yOff)),
        z: 0,
        vx: -1.1,
        vy: 0,
        vz: 0,
        speed: this.getSkillSpeed(covP?.attributes.speed || 82, 1.58, 0.68, profile.defSpeedMult),
        team: 'DEFENSE',
        role: idx % 2 === 0 ? 'LB' : 'CB',
        playerRef: covP,
        jerseyNumber: uniqueRetNum(usedRetDefNums, covP?.number || 30 + idx),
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
      if (idx === 4) this.activeDefender = ent;
    });

    // Deep Safety Kicker
    this.entities.push({
      x: Math.min(115 * this.YARD_PX, losX + 34 * this.YARD_PX),
      y: centerY,
      z: 0,
      vx: -0.85,
      vy: 0,
      vz: 0,
      speed: 1.45,
      team: 'DEFENSE',
      role: 'S',
      jerseyNumber: uniqueRetNum(usedRetDefNums, 3),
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
      bodyType: 'BALANCED',
      skinTone: 1,
      hasVisor: false,
      hasHelmetStripe: true,
      hasGloves: false
    });

    audio.playCatch();
    this.state.lastPlayResultText = kind === 'PUNT' ? 'PUNT RETURN — RUN IT BACK!' : 'KICKOFF RETURN — GO!';
    this.addFloatingText(losX, centerY - 28, `${kind} CAUGHT!`, '#facc15');
    this.emitState();
  }

  private predictReceiverLeadPosition(
    wr: GameEntity,
    qb: GameEntity,
    passType: 'BULLET' | 'NORMAL' | 'LOB'
  ): { x: number; y: number } {
    const dist = Math.hypot(wr.x - qb.x, wr.y - qb.y);
    const speedPx = passType === 'BULLET' ? 11.2 : passType === 'LOB' ? 7.6 : 9.4;
    const totalFrames = Math.max(8, Math.min(28, Math.round(dist / speedPx)));

    let simX = wr.x;
    let simY = wr.y;
    let wpIdx = wr.routeProgress || 0;
    const waypoints = wr.routeWaypoints;
    const grip = this.getEnv().turfGrip;
    const rrStat = wr.playerRef?.attributes.routeRunning ?? 76;
    const stepSpeed = Math.max(1.15, wr.speed * (0.93 + Math.max(0, (rrStat - 60) / 39) * 0.14) * (0.92 + grip * 0.08));

    if (waypoints && waypoints.length > 0 && wpIdx < waypoints.length) {
      for (let f = 0; f < totalFrames; f++) {
        const target = waypoints[wpIdx];
        if (target) {
          const dx = target.x - simX;
          const dy = target.y - simY;
          const d = Math.hypot(dx, dy);
          if (d <= stepSpeed * 1.1) {
            simX = target.x;
            simY = target.y;
            if (wpIdx < waypoints.length - 1) {
              wpIdx += 1;
            } else {
              const ex = wr.extendDirX ?? 1;
              let ey = wr.extendDirY ?? 0;
              if (simY < this.FIELD_TOP + 26 && ey < 0) ey = Math.abs(ey);
              if (simY > this.FIELD_BOTTOM - 26 && ey > 0) ey = -Math.abs(ey);
              simX += ex * stepSpeed * 0.94;
              simY += ey * stepSpeed * 0.94;
            }
          } else {
            simX += (dx / d) * stepSpeed;
            simY += (dy / d) * stepSpeed;
          }
        } else {
          const ex = wr.extendDirX ?? 1;
          const ey = wr.extendDirY ?? 0;
          simX += ex * stepSpeed * 0.94;
          simY += ey * stepSpeed * 0.94;
        }
      }
    } else {
      simX = wr.x + wr.vx * totalFrames;
      simY = wr.y + wr.vy * totalFrames;
    }

    return {
      x: Math.max(2 * this.YARD_PX, Math.min(115 * this.YARD_PX, simX)),
      y: Math.max(this.FIELD_TOP + 16, Math.min(this.FIELD_BOTTOM - 16, simY))
    };
  }

  public throwToReceiver(receiverIdx: number, passType?: 'BULLET' | 'NORMAL' | 'LOB') {
    if (!this.canControlOffense()) return;
    const qb = this.entities.find(e => e.role === 'QB' && e.hasBall);
    const wr = this.entities.find(e => e.team === 'OFFENSE' && e.receiverIdx === receiverIdx);
    if (!qb || !wr || this.state.phase !== 'PLAY_ACTIVE' || (wr.isLeadBlocker && this.state.selectedPlay.type === 'RUN')) return;

    const resolvedType =
      passType ||
      (this.selectedPassTrajectory !== 'AUTO'
        ? this.selectedPassTrajectory === 'TOUCH'
          ? 'NORMAL'
          : this.selectedPassTrajectory
        : 'NORMAL');
    if (this.isMpGuest() && !this.actingRemoteSide) {
      this.onMpAction?.({ action: 'THROW_RECEIVER', receiverIndex: receiverIdx, passType: resolvedType });
      return;
    }
    const leadPos = this.predictReceiverLeadPosition(wr, qb, resolvedType);
    this.ball.intendedReceiver = wr;
    this.throwBall(leadPos.x, leadPos.y, resolvedType, wr);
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

    if (this.isMpGuest() && !this.actingRemoteSide) {
      this.onMpAction?.({
        action: 'THROW_BALL',
        targetX,
        targetY,
        passType: passTypeOverride || 'NORMAL',
        receiverIndex: intendedRec?.receiverIdx
      });
      return;
    }

    const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    if (qb.x > losX + 60) {
      this.addFloatingText(qb.x, qb.y - 24, 'PAST LOS!', '#fb7185');
      return;
    }
    if (qb.x > losX + 12 && !this.livePlayPenalty && !this.state.extraPointMode && !this.isMpActive()) {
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
      !this.isMpActive() &&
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
    const allowScreenBehindQb = clampedTargetX < qb.x + 8 || resolvedReceiver?.role === 'RB';
    const minThrowX = allowScreenBehindQb ? 2 * this.YARD_PX : qb.x + 12;
    clampedTargetX = Math.max(minThrowX, Math.min(this.FIELD_WIDTH_YARDS * this.YARD_PX - 12, clampedTargetX + offsetX));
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
    this.lastIntendedReceiver = resolvedReceiver;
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
    const baseSpeed = (this.ball.passType === 'BULLET' ? 14.5 : this.ball.passType === 'LOB' ? 7.8 : 9.6) * armBoost * rainDragFactor * windSpeedAdj;
    this.ball.flightDuration = Math.max(12, Math.round(dist / baseSpeed));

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
      if (this.isMpActive()) {
        this.state.lastPlayResultText = 'OVERTIME PERIOD! LOCK PLAYS!';
        this.state.phase = 'PRE_PLAY';
        this.setupEntities();
        this.emitState();
        this.emitMpPlayResult('PRE_PLAY', this.state.lastPlayResultText);
      } else {
        this.initCoinFlip('OVERTIME');
      }
    } else {
      this.state.overtimeState.period = nextPeriod;
      this.state.lastPlayResultText = `OVERTIME PERIOD ${nextPeriod} — SUDDEN DEATH CONTINUES!`;
      this.state.phase = 'PRE_PLAY';
      this.setupEntities();
      this.emitState();
      this.emitMpPlayResult('PRE_PLAY', this.state.lastPlayResultText);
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
    move: 'SPIKE' | 'BACKFLIP' | 'GRIDDY' | 'FLEX' | 'SKY_POINT' | 'BOW_ARROW' | 'CROWN' | 'PEACE_SIGN' | 'HEISMAN' | 'SOMERSAULT';
    label: string;
  } {
    const signatureCatalog: Record<
      'SPIKE' | 'BACKFLIP' | 'GRIDDY' | 'FLEX' | 'SKY_POINT' | 'BOW_ARROW' | 'CROWN' | 'PEACE_SIGN' | 'HEISMAN' | 'SOMERSAULT',
      string
    > = {
      GRIDDY: 'THE GRIDDY',
      BOW_ARROW: 'BOW & ARROW',
      PEACE_SIGN: 'PEACE SIGN',
      CROWN: 'CROWN THE KING',
      SPIKE: 'MONSTER SPIKE',
      BACKFLIP: 'ENDZONE BACKFLIP',
      FLEX: 'HULK FLEX',
      SKY_POINT: 'SKY POINT',
      HEISMAN: 'HEISMAN STANCE',
      SOMERSAULT: 'FRONT SOMERSAULT'
    };

    const pos = ent?.playerRef?.position || ent?.role || 'WR';
    const num = ent?.jerseyNumber ?? 1;
    const lastNameLen = ent?.playerRef?.lastName?.length ?? 5;
    const seed = num + lastNameLen * 3 + this.state.homeScore + this.state.awayScore;

    let pool: ('SPIKE' | 'BACKFLIP' | 'GRIDDY' | 'FLEX' | 'SKY_POINT' | 'BOW_ARROW' | 'CROWN' | 'PEACE_SIGN' | 'HEISMAN' | 'SOMERSAULT')[];
    if (pos === 'WR') {
      pool = ['GRIDDY', 'PEACE_SIGN', 'BACKFLIP', 'HEISMAN', 'BOW_ARROW', 'SOMERSAULT', 'CROWN'];
    } else if (pos === 'TE') {
      pool = ['SPIKE', 'FLEX', 'BOW_ARROW', 'CROWN', 'HEISMAN'];
    } else if (pos === 'RB') {
      pool = ['BACKFLIP', 'SOMERSAULT', 'GRIDDY', 'HEISMAN', 'FLEX', 'PEACE_SIGN', 'CROWN'];
    } else {
      pool = ['SKY_POINT', 'HEISMAN', 'CROWN', 'BOW_ARROW', 'FLEX', 'SPIKE'];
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
    if (this.state.timeRemaining <= 0 && this.checkClockEnd()) return;
    this.state.phase = 'PRE_PLAY';
    this.setupEntities();
    this.emitState();
    this.emitMpPlayResult('PRE_PLAY', this.state.lastPlayResultText || 'CHANGE OF POSSESSION');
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
    if (this.isMpActive()) {
      onComplete?.();
      return false;
    }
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
    this.handoffTimer = 0;
    this.handoffTargetRb = null;
    this.looseFumbleStallFrames = 0;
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
    if (isTwoPt) {
      this.livePlayPenalty = null;
      this.secondaryLivePenalty = null;
    }

    if (!this.state.teamStats) {
      this.state.teamStats = { userYards: 0, cpuYards: 0, userFirstDowns: 0, cpuFirstDowns: 0, userTurnovers: 0, cpuTurnovers: 0 };
    }
    const userOnOffense = this.isUserOffense();

    // Handle live Penalty Flag on the play before finalizing non-two-pt outcomes
    if (this.livePlayPenalty && !isTwoPt && !this.isMpActive()) {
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
      this.mpLastSfxPulse = 'TD';
      this.setRefSignal('TD');
      this.screenShake = 13;
      this.hitStopFrames = 3;
      this.crowdExcitement = 1.0;
      if (userOnOffense) {
        this.userTouchdowns += 1;
        this.adjustMomentum(48, true, 2);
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

      const prevDiff = this.state.homeScore - this.state.awayScore;
      const isHomeScoring = this.state.possession === 'HOME';
      const projectedDiff = prevDiff + (isHomeScoring ? (isTwoPt ? 2 : 6) : -(isTwoPt ? 2 : 6));
      const leadChanged =
        !isTwoPt && ((prevDiff <= 0 && projectedDiff > 0) || (prevDiff >= 0 && projectedDiff < 0));

      if (scorer) {
        scorer.vx = 0;
        scorer.vy = 0;
        scorer.celebrationType = chosenMove;
        scorer.celebrationTimer = 0;
        scorer.celebrationPitch = 0;
        if (chosenMove !== 'BACKFLIP' && chosenMove !== 'SOMERSAULT') {
          scorer.vz = 3.5;
          scorer.z = Math.max(1, scorer.z);
        }
        this.spawnCelebrationBurst(scorer.x, scorer.y, offColors.primary, offColors.accent);
        this.spawnCelebrationBurst(111 * this.YARD_PX, this.FIELD_TOP + 22, offColors.primary, offColors.accent);
        this.spawnCelebrationBurst(111 * this.YARD_PX, this.FIELD_BOTTOM - 22, offColors.primary, offColors.accent);
        this.addFloatingText(scorer.x, scorer.y - 40, sigCelebration.label, '#facc15');
        if (leadChanged) {
          this.addFloatingText(scorer.x, scorer.y - 58, 'LEAD CHANGE!', '#ffffff');
        }

        // Four offensive teammates sprint over to mob the scorer in the endzone
        const teammates = this.entities
          .filter(e => e.team === 'OFFENSE' && e !== scorer && !['LT', 'LG', 'C', 'RG', 'RT'].includes(e.role))
          .sort((a, b) => Math.hypot(a.x - scorer.x, a.y - scorer.y) - Math.hypot(b.x - scorer.x, b.y - scorer.y))
          .slice(0, 4);
        const offsets = [
          { dx: -22, dy: -22 },
          { dx: 18, dy: 22 },
          { dx: -26, dy: 18 },
          { dx: 22, dy: -20 }
        ];
        teammates.forEach((mate, idx) => {
          const off = offsets[idx] || { dx: -18, dy: 18 };
          mate.celebrationType = 'TEAMMATE_CHEER';
          mate.celebrationTimer = -(idx * 4);
          mate.celebrationTargetX = Math.max(10.5 * this.YARD_PX, Math.min(118 * this.YARD_PX, scorer.x + off.dx));
          mate.celebrationTargetY = Math.max(this.FIELD_TOP + 22, Math.min(this.FIELD_BOTTOM - 22, scorer.y + off.dy));
        });
      }

      // Trigger stadium grandstand camera flashes
      for (let f = 0; f < 14; f++) {
        this.cameraFlashes.push({
          x: this.cameraX + 40 + Math.random() * Math.max(200, this.canvas.width - 80),
          y: 12 + Math.random() * 26,
          life: 10 + Math.random() * 14,
          maxLife: 24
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
        isLeadChange: leadChanged,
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

      this.state.lastPlayResultText = leadChanged ? 'TOUCHDOWN! LEAD CHANGED! (+6 PTS)' : 'TOUCHDOWN! +6 POINTS!';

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
        if (this.isUserOffense() || this.isMpActive()) {
          this.state.phase = 'EXTRA_POINT_CHOICE';
          this.emitState();
          this.emitMpPlayResult('EXTRA_POINT', 'TOUCHDOWN! +6 POINTS!');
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

      this.pendingTdAdvance = () => {
        this.pendingTdAdvance = null;
        proceedAfterTd();
      };
      this.scheduleNext(() => {
        if (this.pendingTdAdvance) {
          const fn = this.pendingTdAdvance;
          this.pendingTdAdvance = null;
          fn();
        }
      }, 7000);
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
        audio.playCrowdCheer(0.96, 'SACK');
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
        audio.playCrowdCheer(0.98, 'BIG_PLAY');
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
      audio.playCrowdCheer(0.88, 'FIRST_DOWN');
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
      audio.playCrowdCheer(0.88, 'FIRST_DOWN');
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
          audio.playCrowdCheer(0.96, 'SACK');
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
      this.emitMpPlayResult('PRE_PLAY', this.state.lastPlayResultText || 'NEXT PLAY');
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
      audio.playTwoMinuteHorn();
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
      this.emitMpPlayResult('HALFTIME', 'HALFTIME!');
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
    const safeDt = Math.min(0.034, Math.max(0.001, dt));
    const rawDtScale = Math.min(1.8, Math.max(0.35, safeDt * 60));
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
    if (this.state.phase === 'TOUCHDOWN') {
      this.tdCamZoom = Math.min(1.13, this.tdCamZoom + safeDt * 0.22);
    } else {
      this.tdCamZoom = Math.max(1, this.tdCamZoom - safeDt * 0.9);
    }
    const tensionScore =
      this.state.phase === 'PLAY_ACTIVE'
        ? Math.min(
            1,
            (this.state.down >= 3 ? 0.36 : 0.1) +
              (this.state.lineOfScrimmage >= 80 ? 0.35 : 0) +
              (this.ball.isAirborne ? 0.32 : 0)
          )
        : this.state.down >= 3 && this.state.lineOfScrimmage >= 75
          ? 0.3
          : 0;
    audio.setCrowdTension(tensionScore);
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

    if (this.state.phase === 'KICK_METER' && !this.isMpGuest()) {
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
        } else if (ent.celebrationType === 'SOMERSAULT') {
          if (prevT < 5 && t >= 5 && ent.z === 0) {
            ent.vz = 5.8;
            ent.z = 1;
          }
          if (t >= 5 && t <= 35) {
            ent.celebrationPitch = ((ent.celebrationTimer - 5) / 30) * Math.PI * 2;
            ent.x = Math.min(118.5 * this.YARD_PX, ent.x + 0.55 * dtScale);
          } else {
            ent.celebrationPitch = 0;
          }
          if (prevT < 37 && t >= 37) {
            this.spawnTurfBurst(ent.x, ent.y + 8, '#38bdf8');
          }
        } else if (ent.celebrationType === 'HEISMAN') {
          if (prevT < 10 && t >= 10 && ent.z === 0) {
            ent.vz = 3.2;
            ent.z = 1;
          }
          if (Math.floor(t / 22) > Math.floor(prevT / 22)) {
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
        if (this.replayTickCounter < 52 && this.replayTickCounter % 2 === 0 && this.playReplayFrames.length < 280) {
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

    if (this.isMpGuest()) {
      // Smooth 60 FPS dead-reckoning + target blend between host snapshots
      const blend = Math.min(0.45, safeDt * 18);
      for (let i = 0; i < this.entities.length; i++) {
        const ent = this.entities[i];
        const target = this.mpEntityTargets[i];
        ent.x += ent.vx * dtScale;
        ent.y += ent.vy * dtScale;
        if (target) {
          ent.x += (target.x - ent.x) * blend;
          ent.y += (target.y - ent.y) * blend;
          ent.z += (target.z - ent.z) * blend;
        }
      }
      if (this.ball.carrier) {
        this.ball.x = this.ball.carrier.x + this.ball.carrier.facing * 5;
        this.ball.y = this.ball.carrier.y - 2;
      } else if (this.mpBallTarget) {
        this.ball.x += this.ball.vx * dtScale;
        this.ball.y += this.ball.vy * dtScale;
        this.ball.x += (this.mpBallTarget.x - this.ball.x) * blend;
        this.ball.y += (this.mpBallTarget.y - this.ball.y) * blend;
        this.ball.z += (this.mpBallTarget.z - this.ball.z) * blend;
      }

      if (this.state.phase === 'PLAY_ACTIVE') {
        const now = performance.now();
        if (now - this.lastMpInputEmit >= 25) {
          this.lastMpInputEmit = now;
          const flipSign = this.isFlippedSide() ? -1 : 1;
          const moveX = Math.max(-1, Math.min(1, (this.virtualMove.x + this.keyMove.x) * flipSign + this.gestureMoveVec.x));
          const moveY = Math.max(-1, Math.min(1, this.virtualMove.y + this.gestureMoveVec.y + this.keyMove.y));
          const sprint = Boolean(this.virtualSprint || this.gestureSprint || this.keySprint);
          this.onMpInput?.({ moveX, moveY, sprint });
        }
      }
      this.centerCamera();
      return;
    }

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
      !this.isMpActive() &&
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
        const laneY = this.state.selectedPlay.isRunLeft ? -1.1 : this.state.selectedPlay.isRunInside ? 0 : 1.1;
        qbEnt.vx = -0.42;
        qbEnt.vy = laneY * 0.3;
        rbEnt.vx = 1.25;
        rbEnt.vy = laneY * 0.55;
        rbEnt.animFrame += 0.14 * dtScale;
        if (this.handoffTimer <= 0) {
          this.handoffTimer = 0;
          qbEnt.hasBall = false;
          rbEnt.hasBall = true;
          this.ball.carrier = rbEnt;
          rbEnt.vx = Math.max(rbEnt.vx, 1.95);
          this.spawnTurfBurst(rbEnt.x, rbEnt.y + 8, this.getFieldSplashColor());
          this.handoffTargetRb = null;
        }
      } else {
        this.handoffTimer = 0;
        this.handoffTargetRb = null;
      }
    }

    // Special Teams Punt / Kickoff Snap, Run-up & Launch Phase
    if (this.kickPhaseState && this.kickPhaseState.active) {
      const kp = this.kickPhaseState;
      const kicker = kp.kicker;
      if (kicker && (kicker.kickAnimTimer || 0) > 0) {
        kicker.kickAnimTimer = Math.max(0, (kicker.kickAnimTimer || 0) - dtScale);
      }
      if (kp.prepTimer > 0) {
        kp.prepTimer = Math.max(0, kp.prepTimer - dtScale);
        this.updateEnvironment(safeDt);

        if (kp.kind === 'PUNT') {
          const centerY = (this.FIELD_TOP + this.FIELD_BOTTOM) / 2;
          if (kp.prepTimer > 16 && kicker) {
            // Visible long-snap flight from Center back to Punter
            const snapT = Math.max(0, Math.min(1, (28 - kp.prepTimer) / 12));
            this.ball.x = kp.snapFromX + (kicker.x + 6 - kp.snapFromX) * snapT;
            this.ball.y = centerY + (kicker.y - centerY) * snapT;
            this.ball.z = 4 + Math.sin(snapT * Math.PI) * 14;
            this.ball.rotAngle -= 0.35 * dtScale;
          } else if (kicker) {
            if (!kicker.hasBall) {
              kicker.hasBall = true;
              this.ball.carrier = kicker;
              this.ball.z = 6;
            }
            kicker.x += 0.92 * dtScale;
            kicker.animFrame += 0.16 * dtScale;
          }
          // OL & personal protectors hold the pocket; rushers push in; gunners & jammers release cleanly
          for (const ent of this.entities) {
            if (ent === kicker) continue;
            if (ent.team === 'OFFENSE' && ent.role === 'WR') {
              ent.x += 1.62 * dtScale;
              ent.animFrame += 0.2 * dtScale;
            } else if (ent.team === 'OFFENSE') {
              ent.x = Math.max(kp.snapFromX - 38, ent.x - 0.15 * dtScale);
              ent.animFrame += 0.12 * dtScale;
            } else if (['LE', 'DT1', 'DT2', 'RE'].includes(ent.role)) {
              ent.x = Math.max(kp.snapFromX - 18, ent.x - 0.55 * dtScale);
              ent.animFrame += 0.14 * dtScale;
            } else if (ent.role === 'CB') {
              ent.x += 1.15 * dtScale;
              ent.animFrame += 0.17 * dtScale;
            }
          }
        } else if (kicker) {
          // Kickoff approach toward tee; gunners jog up to kicking line without crossing early
          kicker.x += 1.65 * dtScale;
          kicker.y += (this.ball.y - kicker.y) * 0.12 * dtScale;
          kicker.animFrame += 0.2 * dtScale;
          for (const ent of this.entities) {
            if (ent.team === 'OFFENSE' && ent !== kicker) {
              ent.x = Math.min(kp.snapFromX - 4, ent.x + 0.72 * dtScale);
              ent.animFrame += 0.15 * dtScale;
            }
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
          this.ball.flightDuration = kp.kind === 'PUNT' ? 84 : 88;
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
      // During punt/kickoff air flight: coverage lanes fan toward landing spot while return team sets wedge & returner settles under the kick
      for (const ent of this.entities) {
        if (ent.team === 'OFFENSE' && ent !== kicker) {
          const isLinemanOrProtector = ['LT', 'LG', 'C', 'RG', 'RT', 'TE'].includes(ent.role);
          if (!isLinemanOrProtector || this.ball.flightProgress > 14) {
            const laneTargetY = Math.max(this.FIELD_TOP + 22, Math.min(this.FIELD_BOTTOM - 22, ent.y * 0.84 + this.ball.targetY * 0.16));
            const dyLane = laneTargetY - ent.y;
            const covSpd = isLinemanOrProtector ? 1.38 : Math.min(1.74, ent.speed || 1.65);
            ent.x += covSpd * dtScale;
            ent.y = this.clampFieldY(ent.y + Math.max(-0.55, Math.min(0.55, dyLane * 0.04)) * dtScale);
            ent.animFrame += 0.2 * dtScale;
          }
        } else if (ent.team === 'DEFENSE') {
          if (ent === this.activeDefender) {
            const dx = this.ball.targetX - ent.x;
            const dy = this.ball.targetY - ent.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 3) {
              const trackSpd = Math.min(1.65, dist * 0.14);
              ent.x += (dx / dist) * trackSpd * dtScale;
              ent.y = this.clampFieldY(ent.y + (dy / dist) * trackSpd * dtScale);
              ent.animFrame += 0.18 * dtScale;
            }
          } else {
            const wedgeAnchorX = Math.max(this.ball.startX + 60, this.ball.targetX - 18 * this.YARD_PX);
            if (ent.x > wedgeAnchorX + 8) {
              ent.x -= 0.65 * dtScale;
            } else if (ent.x < wedgeAnchorX - 14) {
              ent.x += 0.45 * dtScale;
            }
            ent.animFrame += 0.14 * dtScale;
          }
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
            ? 66
            : this.ball.passType === 'BULLET'
              ? 14
              : 42;
      this.ball.z = Math.sin(t * Math.PI) * peakZ;

      // Continuous aerodynamic wind drift in flight proportional to ball height & hangtime
      const env = this.getEnv();
      if (env.windSpeedMph >= 7 && t > 0.1 && t < 0.96) {
        const loftFactor = Math.min(1.3, this.ball.z / 58);
        const crossDrift = env.windDirection * (env.windSpeedMph / 25) * 0.34 * loftFactor * dtScale;
        const axialDrift = env.windAlongX * (env.windSpeedMph / 25) * 0.22 * loftFactor * dtScale;
        this.ball.targetY = Math.max(this.FIELD_TOP + 6, Math.min(this.FIELD_BOTTOM - 6, this.ball.targetY + crossDrift));
        if (!this.ball.isFieldGoal && !this.ball.isPunt && !this.ball.isKickoff) {
          const minAirX = this.ball.targetX < this.ball.startX + 8 ? 2 * this.YARD_PX : this.ball.startX + 12;
          this.ball.targetX = Math.max(minAirX, Math.min(this.FIELD_WIDTH_YARDS * this.YARD_PX - 10, this.ball.targetX + axialDrift));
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
            if (
              t >= 0.78 &&
              this.isEligiblePassCatcher(ent) &&
              (ent === this.ball.intendedReceiver || (!this.ball.intendedReceiver && distToSpot <= 64)) &&
              distToSpot >= 20 &&
              distToSpot <= 82 &&
              !ent.isDiving &&
              ent.z === 0
            ) {
              const dx = this.ball.targetX - ent.x;
              const dy = this.ball.targetY - ent.y;
              const d = Math.max(1, Math.hypot(dx, dy));
              ent.isDiving = true;
              ent.diveTimer = 18;
              ent.vx = (dx / d) * (ent.speed * 1.72);
              ent.vy = (dy / d) * (ent.speed * 1.72);
              ent.vz = 2.6;
              ent.z = 1;
              ent.facing = dx >= 0 ? 1 : -1;
            } else if (ent.z === 0 && distToSpot < 46 && !ent.isDiving) {
              ent.vz = 5.0;
              ent.z = 1;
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
    if (!this.isUserOffense() && !this.isMpActive() && !this.cpuRunPlay && !this.ball.isAirborne) {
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
            const cpuLead = this.predictReceiverLeadPosition(bestPick, cpuQb, 'NORMAL');
            this.throwBall(cpuLead.x, cpuLead.y, undefined, bestPick);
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

    const isReturnLive = Boolean(this.state.isReturnPlay);
    const isSpecialKickBlock = this.state.selectedPlay.id === 'special-fg' || this.kickPhaseState?.kind === 'PUNT';

    const activeBlockers = this.entities.filter(
      e =>
        ['LT', 'LG', 'C', 'RG', 'RT'].includes(e.role) ||
        ((e.role === 'TE' || e.role === 'WR' || e.isLeadBlocker) && (isRunPlay || isReturnLive) && (e.blockTimer || 0) > 0) ||
        (isSpecialKickBlock && e.team === 'OFFENSE' && ['TE', 'RB'].includes(e.role) && (e.blockTimer || 0) > 0) ||
        (e.isLeadBlocker && !isRunPlay && (e.blockTimer || 0) > 0)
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
      const hasFirmBlock = (blk.blockTimer || 0) > 0;
      const searchRad = blk.isLeadBlocker ? 130 : hasFirmBlock ? (blk.role === 'WR' ? 105 : 92) : 64;
      let threat: GameEntity | null = null;
      let bestScore = searchRad;

      for (const def of allDefenders) {
        if (def.knockdownTimer > 0 || (def.shedBurstTimer || 0) > 0) continue;
        const d = Math.hypot(def.x - blk.x, def.y - blk.y);
        const alreadyBlockedBias = def.isBlocked && def.blockTarget !== blk ? 28 : 0;
        const blitzPriorityBonus = def.isBlitzing && !def.isBlocked ? -18 : 0;
        const assignedBonus = def.blockTarget === blk ? -14 : 0;
        const score = d + alreadyBlockedBias + blitzPriorityBonus + assignedBonus;
        if (d < bestScore && score < bestScore + 14) {
          bestScore = score;
          threat = def;
        }
      }

      // On run plays, unengaged OL/TE/FB climb upfield to seal 2nd-level Linebackers/Safeties in the run lane
      if (!threat && isRunPlay && (hasFirmBlock || blk.isLeadBlocker)) {
        const laneBiasY = this.state.selectedPlay.isRunLeft ? -28 : this.state.selectedPlay.isRunInside ? 0 : 28;
        let climbBest = blk.isLeadBlocker ? 240 : 165;
        for (const def of allDefenders) {
          if (def.knockdownTimer > 0 || (def.shedBurstTimer || 0) > 0 || def.isBlocked) continue;
          if (def.x < blk.x - 15) continue;
          const d = Math.hypot(def.x - blk.x, def.y - (blk.y + laneBiasY * 0.45));
          if (d < climbBest) {
            climbBest = d;
            threat = def;
          }
        }
      }

      if (!threat && blk.isLeadBlocker && isRunPlay && carrier) {
        const laneY = carrier.y + (this.state.selectedPlay.isRunLeft ? -20 : this.state.selectedPlay.isRunInside ? 0 : 20);
        blk.vx += ((carrier.x + 36 - blk.x) * 0.15 - blk.vx) * Math.min(1, 0.35 * dtScale);
        blk.vy += ((laneY - blk.y) * 0.15 - blk.vy) * Math.min(1, 0.35 * dtScale);
        blk.x += blk.vx * dtScale;
        blk.y += blk.vy * dtScale;
        blk.facing = 1;
        blk.animFrame += 0.14 * dtScale;
      }

      if (threat && (!this.ball.isAirborne || isRunPlay)) {
        // Anchor OL directly between rusher and QB/carrier so linemen never slide behind rushers
        const protectAnchorX = blk.isLeadBlocker && isRunPlay
          ? threat.x - 12
          : qb && !isRunPlay ? Math.min(threat.x - 14.5, qb.x + 28) : threat.x - 14.5;
        const desiredX = blk.isLeadBlocker && isRunPlay ? threat.x - 10 : Math.max(losX - 24, protectAnchorX);
        const lateralBias = qb && !isRunPlay && threat.x > qb.x ? (qb.y - threat.y) * 0.16 : 0;
        const desiredY = threat.y + (blk.isLeadBlocker ? 0 : lateralBias);
        blk.vx += ((desiredX - blk.x) * 0.24 - blk.vx) * Math.min(1, 0.40 * dtScale);
        blk.vy += ((desiredY - blk.y) * 0.24 - blk.vy) * Math.min(1, 0.40 * dtScale);
        const maxBlkSpd = blk.isLeadBlocker ? 1.85 : blk.role === 'WR' || blk.role === 'TE' ? 1.48 : 1.24;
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
          if (hasFirmBlock && !wasBlocked && threat === this.activeDefender) {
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
          const minPadDist = 16.5;
          if (sep < minPadDist) {
            const targetPushX = blk.x + ((threat.x - blk.x) / sep) * minPadDist;
            const targetPushY = blk.y + (pushAngleY / sep) * minPadDist;
            const pushScale = hasFirmBlock ? 0.68 : 0.36;
            threat.x += (targetPushX - threat.x) * pushScale;
            threat.y += (targetPushY - threat.y) * pushScale;
          }
          if (!(threat.shedBurstTimer && threat.shedBurstTimer > 0) && threat.x < blk.x + 12) {
            threat.vx = Math.max(-0.18, threat.vx);
          }
          const blkAttr = isRunPlay
            ? (blk.playerRef?.attributes.runBlock || 76)
            : (blk.playerRef?.attributes.passBlock || 76);
          const holdStrength = (hasFirmBlock ? 0.32 + (blkAttr / 100) * 0.32 : 0.22 + (blkAttr / 100) * 0.20);
          threat.vx *= Math.pow(1 - holdStrength, dtScale);
          threat.vy *= Math.pow(0.68, dtScale);
          if (hasFirmBlock) {
            threat.x += 0.24 * dtScale * (isRunPlay ? 1 : profile.olBlockBonusSec >= 0 ? 1 : 0.6);
          }
        }
      } else if (isRunPlay) {
        const laneShift = this.state.selectedPlay.isRunLeft ? -0.36 : this.state.selectedPlay.isRunInside ? 0 : 0.36;
        blk.vx = blk.role === 'WR' ? 0.78 : 0.48;
        blk.vy = laneShift;
        blk.x += blk.vx * dtScale;
        blk.y += blk.vy * dtScale;
        blk.animFrame += 0.13 * dtScale;
      } else if (qb && !this.ball.isAirborne && qb.hasBall) {
        blk.vx = -0.10 * profile.passRushFactor;
        blk.x += blk.vx * dtScale;
      }

      blk.blockTimer = Math.max(0, (blk.blockTimer || 0) - dtScale);
      blk.animFrame += 0.09 * dtScale;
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
          def.knockdownTimer = 45;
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

      // User or online opponent controls active defender when on defense
      const defRemoteControlled = this.isMpHost() && this.isUserOffense();
      if ((!this.isUserOffense() || defRemoteControlled) && def === this.activeDefender) {
        const activelySteering = this.handleUserDefenderMovement(def, dtScale, defRemoteControlled);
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
        if (!activelySteering && !this.hasUserSteeredDefense && !defRemoteControlled && this.activePointerId === null && !this.livePlayPenalty && !this.state.extraPointMode && this.state.phase === 'PLAY_ACTIVE') {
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
        const leadScale = (this.state.difficulty === 'Rookie' || this.state.difficulty === 'Easy') ? 0.55 : (this.state.difficulty === 'Pro' || this.state.difficulty === 'Normal') ? 0.85 : 1.05;
        const leadFrames = Math.min(11, (distToCarrier / 12) * leadScale);
        const aimX = carrier.x + carrier.vx * leadFrames;
        const aimY = carrier.y + carrier.vy * leadFrames;
        const dx = aimX - def.x;
        const dy = aimY - def.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 4) {
          const isCatchUpChase = carrier.x > def.x && distToCarrier > 42;
          const diffPursuitBonus =
            (this.state.difficulty === 'Rookie' || this.state.difficulty === 'Easy')
              ? -0.09
              : (this.state.difficulty === 'All-Star' || this.state.difficulty === 'Hard')
                ? 0.04
                : (this.state.difficulty === 'Legend' || this.state.difficulty === 'Expert')
                  ? 0.08
                  : 0;
          const basePursuit = isDLine
            ? 0.94
            : (def.role === 'CB' || def.role === 'S')
              ? (isCatchUpChase ? 1.09 : 1.04)
              : (isCatchUpChase ? 1.06 : 1.01);
          const pursuitBoost = Math.max(0.78, basePursuit + diffPursuitBonus);
          const tvx = (dx / dist) * def.speed * pursuitBoost;
          const tvy = (dy / dist) * def.speed * pursuitBoost;
          const blockDamp = def.isBlocked ? 0.14 : 0.42;
          def.vx += (tvx - def.vx) * Math.min(1, blockDamp * dtScale);
          def.vy += (tvy - def.vy) * Math.min(1, blockDamp * dtScale);
          if (Math.abs(dx) > 4) def.facing = dx >= 0 ? 1 : -1;
          def.animFrame += 0.21 * dtScale;

          const diveChance = (this.state.difficulty === 'Rookie' || this.state.difficulty === 'Easy') ? 0.032 : (this.state.difficulty === 'Legend' || this.state.difficulty === 'Expert') ? 0.085 : 0.058;
          if (!def.isBlocked && dist < 38 && dist > 16 && Math.random() < diveChance * dtScale && def.z === 0) {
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
            const shedProb = Math.max(0.16, Math.min(0.68, (0.29 + (rushStat - blkStat) * 0.007) * profile.passRushFactor));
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
              def.shedTimer = (this.state.difficulty === 'Legend' || this.state.difficulty === 'Expert') ? 12 : (this.state.difficulty === 'Rookie' || this.state.difficulty === 'Easy') ? 24 : 18;
            }
          }
        }

        if (blk.blockTimer && blk.blockTimer > 0) {
          const swimJostle = Math.sin(this.frameCount * 0.24 + def.y * 0.14) * 2.0;
          const targetVx = (blk.x + 14.5 - def.x) * 0.26 - 0.26;
          const targetVy = (blk.y + swimJostle - def.y) * 0.24;
          def.vx += (targetVx - def.vx) * Math.min(1, 0.44 * dtScale);
          def.vy += (targetVy - def.vy) * Math.min(1, 0.44 * dtScale);
          def.facing = -1;
          def.animFrame += 0.22 * dtScale;
        } else if (qb) {
          const dx = qb.x - def.x;
          const dy = qb.y - def.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 3) {
            const rushSpeed = def.speed * (0.90 + 0.07 * profile.passRushFactor);
            def.vx += ((dx / dist) * rushSpeed - def.vx) * Math.min(1, 0.35 * dtScale);
            def.vy += ((dy / dist) * rushSpeed - def.vy) * Math.min(1, 0.35 * dtScale);
            if (Math.abs(dx) > 4) def.facing = dx >= 0 ? 1 : -1;
            def.animFrame += 0.2 * dtScale;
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
          def.vx += ((dx / dist) * def.speed * 0.98 - def.vx) * Math.min(1, 0.36 * dtScale);
          def.vy += ((dy / dist) * def.speed * 0.98 - def.vy) * Math.min(1, 0.36 * dtScale);
          if (Math.abs(dx) > 4) def.facing = dx >= 0 ? 1 : -1;
          def.animFrame += 0.2 * dtScale;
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
          const diffLagAdj =
            (this.state.difficulty === 'Rookie' || this.state.difficulty === 'Easy')
              ? 4
              : (this.state.difficulty === 'All-Star' || this.state.difficulty === 'Hard')
                ? -1
                : (this.state.difficulty === 'Legend' || this.state.difficulty === 'Expert')
                  ? -3
                  : 1;
          if (def.prevWrVy !== undefined && Math.abs(targetWr.vy - def.prevWrVy) > 1.15 && (def.reactionLagTimer || 0) <= 0) {
            const rawLag = 9 - Math.round((awrRating - 72) * 0.14) + Math.round((wrRouteSkill - 75) * 0.1) + fogVisLag + diffLagAdj;
            def.reactionLagTimer = Math.max(2, Math.min(16, rawLag));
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
            } else if (activeScheme === 'COVER_2_ZONE' || activeScheme === 'COVER_2_MAN' || activeScheme === 'TAMPA_2' || activeScheme === 'COVER_6_HALF') {
              const isTopSafety = (def.zoneAnchorY ?? centerY) < centerY;
              const halfThreats = this.entities
                .filter(
                  e =>
                    e.team === 'OFFENSE' &&
                    e.receiverIdx !== undefined &&
                    (isTopSafety ? e.y <= centerY + 18 : e.y >= centerY - 18)
                )
                .sort((a, b) => b.x - a.x);
              const deepHalfThreat = halfThreats[0] || targetWr;
              const deepSide = isTopSafety ? centerY - 56 : centerY + 56;
              goalX = Math.max(deepHalfThreat.x + 36, losX + 12 * this.YARD_PX);
              goalY = deepSide * 0.6 + deepHalfThreat.y * 0.4;
            } else if (activeScheme === 'QUARTERS_4' || activeScheme === 'COVER_3_SKY' || activeScheme === 'COVER_3_MATCH' || activeScheme === 'NICKEL_COVER_3' || activeScheme === 'FIRE_ZONE_BLITZ' || activeScheme === 'DIME_PASS_SHELL' || activeScheme === 'PREVENT_DEEP') {
              const isTopSafety = (def.zoneAnchorY ?? centerY) < centerY;
              const halfThreats = this.entities
                .filter(
                  e =>
                    e.team === 'OFFENSE' &&
                    e.receiverIdx !== undefined &&
                    (activeScheme === 'QUARTERS_4' || activeScheme === 'DIME_PASS_SHELL' || activeScheme === 'PREVENT_DEEP'
                      ? isTopSafety ? e.y <= centerY + 20 : e.y >= centerY - 20
                      : true)
                )
                .sort((a, b) => b.x - a.x);
              const deepThreat = halfThreats[0] || targetWr;
              const cushion = activeScheme === 'PREVENT_DEEP' ? 62 : activeScheme === 'DIME_PASS_SHELL' ? 46 : 34;
              goalX = Math.max(deepThreat.x + cushion, losX + (activeScheme === 'PREVENT_DEEP' ? 18 : 12.5) * this.YARD_PX);
              goalY = deepThreat.y * 0.6 + (def.zoneAnchorY ?? centerY) * 0.4;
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
          // Tampa 2 MLB carries deep middle seam or matches vertical middle crossers
          const seamThreat = this.entities
            .filter(e => e.team === 'OFFENSE' && e.receiverIdx !== undefined && Math.abs(e.y - centerY) < 42 && e.x > losX + 10)
            .sort((a, b) => b.x - a.x)[0];
          const dropX = seamThreat
            ? Math.min(115 * this.YARD_PX, Math.max(losX + 9.5 * this.YARD_PX, seamThreat.x + 14))
            : Math.min(115 * this.YARD_PX, losX + 11.5 * this.YARD_PX);
          const dropY = seamThreat ? seamThreat.y * 0.65 + centerY * 0.35 : centerY;
          const dx = dropX - def.x;
          const dy = dropY - def.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 6) {
            const arriveScale = dist < 16 ? Math.max(0.28, dist / 16) : 1;
            def.vx += ((dx / dist) * def.speed * 0.94 * arriveScale - def.vx) * Math.min(1, 0.32 * dtScale);
            def.vy += ((dy / dist) * def.speed * 0.94 * arriveScale - def.vy) * Math.min(1, 0.32 * dtScale);
            def.facing = -1;
            def.animFrame += 0.18 * dtScale;
          } else {
            def.vx *= Math.pow(0.65, dtScale);
            def.vy *= Math.pow(0.65, dtScale);
          }
        } else if (def.role === 'LB' && !isRunPlay) {
          // Authentic NFL Linebacker Pass Drop: Man Assignment in Man Shells, Hook/Curl Match in Zone Shells
          const isManLb = activeScheme === 'COVER_1_PRESS' || activeScheme === 'COVER_1_ROBBER' || activeScheme === 'COVER_2_MAN' || activeScheme === 'ZERO_BLITZ';
          const manTarget = isManLb && def.receiverIdx !== undefined
            ? this.entities.find(e => e.team === 'OFFENSE' && e.receiverIdx === def.receiverIdx)
            : undefined;
          const anchorY = def.zoneAnchorY ?? centerY;
          const zoneThreat = !manTarget
            ? this.entities
                .filter(
                  e =>
                    e.team === 'OFFENSE' &&
                    (e.receiverIdx !== undefined || e.role === 'RB') &&
                    e.x >= losX - 6 &&
                    e.x <= losX + 13 * this.YARD_PX &&
                    Math.abs(e.y - anchorY) < 46
                )
                .sort((a, b) => Math.hypot(a.x - def.x, a.y - def.y) - Math.hypot(b.x - def.x, b.y - def.y))[0]
            : undefined;
          const goalX = manTarget
            ? Math.max(losX + 2.4 * this.YARD_PX, manTarget.x + 12)
            : zoneThreat
              ? Math.max(losX + 3.2 * this.YARD_PX, zoneThreat.x + 10)
              : losX + (def.coverZone === 'BOX' ? 2.8 : 5.6) * this.YARD_PX;
          const goalY = manTarget ? manTarget.y : zoneThreat ? zoneThreat.y * 0.72 + anchorY * 0.28 : anchorY;
          const dx = goalX - def.x;
          const dy = goalY - def.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 4) {
            const arriveScale = dist < 14 ? Math.max(0.32, dist / 14) : 1;
            def.vx += ((dx / dist) * def.speed * 0.94 * arriveScale - def.vx) * Math.min(1, 0.34 * dtScale);
            def.vy += ((dy / dist) * def.speed * 0.94 * arriveScale - def.vy) * Math.min(1, 0.34 * dtScale);
            def.facing = dx > 10 ? 1 : -1;
            def.animFrame += 0.19 * dtScale;
          } else {
            def.vx *= Math.pow(0.68, dtScale);
            def.vy *= Math.pow(0.68, dtScale);
          }
        } else {
          // Run-key / QB spy containment when run play or box defender
          const rbKey = isRunPlay ? this.entities.find(e => e.team === 'OFFENSE' && e.role === 'RB' && !e.isLeadBlocker) : undefined;
          const spyX = rbKey && this.frameCount > 12 ? Math.max(rbKey.x + 16, losX + 10) : Math.max(qb.x + (this.frameCount > 65 ? 24 : 56), losX + (def.coverZone === 'BOX' ? 12 : 22));
          const spyY = rbKey && this.frameCount > 12 ? rbKey.y : (qb.y + Math.sin(this.frameCount * 0.12) * 14);
          const dx = spyX - def.x;
          const dy = spyY - def.y;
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
          if (entity.hasBall) {
            entity.knockdownTimer = 42;
          }
          entity.isSliding = false;
        }
      }

      this.updateVerticalPhysics(entity, dtScale);

      const teIsRunBlocking =
        !this.isAiming &&
        !this.qbPassOverride &&
        (((entity.role === 'TE' || entity.role === 'WR') && isRunPlay) || entity.isLeadBlocker) &&
        (entity.blockTimer || 0) > 0;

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
        if (entity.knockdownTimer > 0) {
          entity.vx *= Math.pow(0.80, dtScale);
          entity.vy *= Math.pow(0.80, dtScale);
        } else if (this.isUserOffense() || this.isMpHost()) {
          const carrierRemote = this.isMpHost() && !this.isUserOffense();
          carrierActivelySteering = this.handleUserBallCarrierMovement(entity, dtScale, carrierRemote);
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
      entity.x = Math.max(1.5 * this.YARD_PX, Math.min(118.5 * this.YARD_PX, entity.x));
      entity.y = Math.max(this.FIELD_TOP + 4, Math.min(this.FIELD_BOTTOM - 4, entity.y));

      // Keep receivers from phasing straight through DBs during pass stems
      if (!entity.hasBall && (entity.role === 'WR' || entity.role === 'TE') && !isRunPlay) {
        for (const def of allDefenders) {
          if (def.knockdownTimer > 0) continue;
          const dx = entity.x - def.x;
          const dy = entity.y - def.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.1 && dist < 11.5) {
            const nudge = (11.5 - dist) * 0.38;
            entity.y = Math.max(this.FIELD_TOP + 8, Math.min(this.FIELD_BOTTOM - 8, entity.y + (dy / dist) * nudge));
            def.y = Math.max(this.FIELD_TOP + 8, Math.min(this.FIELD_BOTTOM - 8, def.y - (dy / dist) * (nudge * 0.45)));
          }
        }
      }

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
              ? (activeCarrier.role === 'RB' ? 0.20 : 0.06)
              : activeCarrier.role === 'RB'
                ? 0.14 + (strStat / 100) * 0.28 + strDiffBonus
                : activeCarrier.jukeCooldown > 22
                  ? 0.25
                  : 0.04 + Math.max(0, strDiffBonus)) +
            gpBonus -
            tckEdge +
            (stiffArmActive ? 0.52 + Math.max(0, (strStat - defStrStat) * 0.005) : 0);
          const breakChance = Math.max(0.02, Math.min(stiffArmActive ? 0.82 : activeCarrier.role === 'RB' ? 0.48 : 0.36, rawBreak));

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
    if (!this.ball.isLooseFumble) {
      this.looseFumbleStallFrames = 0;
      return false;
    }

    this.looseFumbleStallFrames += dtScale;
    const rawNextX = this.ball.x + this.ball.vx * dtScale;
    const rawNextY = this.ball.y + this.ball.vy * dtScale;

    // Fumble goes out of bounds over sidelines or through either endzone
    if (rawNextY <= this.FIELD_TOP + 2 || rawNextY >= this.FIELD_BOTTOM - 2) {
      this.ball.isLooseFumble = false;
      this.ball.fumbledBy = null;
      this.looseFumbleStallFrames = 0;
      this.ball.z = 0;
      audio.playWhistle();
      this.wasOutOfBoundsThisPlay = true;
      const oobYard = Math.round(rawNextX / this.YARD_PX - 10);
      if (oobYard <= 0) {
        this.handleSafety(
          this.state.possession === 'HOME' ? 'AWAY' : 'HOME',
          'FUMBLE OUT OF OWN ENDZONE — SAFETY!'
        );
        return true;
      }
      if (oobYard >= 100) {
        // NFL rule: Fumble forward out of opponent's endzone -> Touchback for defense at 20!
        this.state.lastPlayResultText = 'FUMBLE THROUGH ENDZONE — TOUCHBACK (DEFENSE BALL AT 20)!';
        this.addFloatingText(110 * this.YARD_PX, this.ball.y - 24, 'ENDZONE TOUCHBACK!', '#f43f5e');
        this.emitState();
        this.scheduleNext(() => this.switchPossession(20), 1100);
        return true;
      }
      const spotYards = Math.max(1 - this.state.lineOfScrimmage, oobYard - this.state.lineOfScrimmage);
      this.state.lastPlayResultText = 'FUMBLE OUT OF BOUNDS — OFFENSE RETAINS BALL!';
      this.addFloatingText(rawNextX, this.ball.y - 24, 'FUMBLE OOB — RETAINED', '#38bdf8');
      this.endPlay('TACKLE', spotYards);
      return true;
    }

    if (rawNextX >= 110 * this.YARD_PX && this.ball.vx > 0.25 && this.ball.z <= 8) {
      this.ball.isLooseFumble = false;
      this.ball.fumbledBy = null;
      this.looseFumbleStallFrames = 0;
      audio.playWhistle();
      this.state.lastPlayResultText = 'FUMBLE OUT OF ENDZONE — TOUCHBACK!';
      this.addFloatingText(110 * this.YARD_PX, this.ball.y - 24, 'TOUCHBACK!', '#f43f5e');
      this.emitState();
      this.scheduleNext(() => this.switchPossession(20), 1100);
      return true;
    }

    this.ball.x = Math.max(2 * this.YARD_PX, Math.min(118 * this.YARD_PX, rawNextX));
    this.ball.y = Math.max(this.FIELD_TOP + 4, Math.min(this.FIELD_BOTTOM - 4, rawNextY));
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

      const defRemote = this.isMpHost() && this.isUserOffense();
      if ((!this.isUserOffense() || defRemote) && ent === this.activeDefender) {
        if (this.handleUserDefenderMovement(ent, dtScale, defRemote)) {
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

    if (((this.ball.fumbleGraceTimer || 0) <= 0 && this.ball.z <= 12) || this.looseFumbleStallFrames > 180) {
      const contenders = this.entities
        .filter(e => e.knockdownTimer <= 0 && (this.looseFumbleStallFrames > 180 || e !== this.ball.fumbledBy))
        .map(e => ({ ent: e, d: Math.hypot(e.x - this.ball.x, e.y - this.ball.y) }))
        .filter(item => item.d <= (this.looseFumbleStallFrames > 180 ? 120 : 18))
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

  private handleUserBallCarrierMovement(carrier: GameEntity, dtScale = 1, useRemote = false): boolean {
    const flipSign = this.isFlippedSide() ? -1 : 1;
    const moveX = useRemote
      ? this.remoteMove.x
      : (this.virtualMove.x + this.keyMove.x) * flipSign + this.gestureMoveVec.x;
    const moveY = useRemote
      ? this.remoteMove.y
      : this.virtualMove.y + this.gestureMoveVec.y + this.keyMove.y;

    const profile = this.getDifficultyProfile();
    const isSprinting = useRemote
      ? this.remoteSprint
      : this.virtualSprint || this.gestureSprint || this.keySprint;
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
      currentSpeed *= 1.04;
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
      carrier.animFrame += (isSprinting ? 0.24 : 0.18) * dtScale;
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
        carrier.animFrame += 0.20 * dtScale;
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
      carrier.animFrame += (isSprinting ? 0.23 : 0.18) * dtScale;
      return true;
    }

    if (isQb && this.autoDropbackTimer > 0 && !this.isAiming) {
      this.autoDropbackTimer = Math.max(0, this.autoDropbackTimer - dtScale);
      carrier.vx = -1.15;
      carrier.vy = this.state.selectedPlay.isQbBootleg ? 0.68 : 0;
      carrier.facing = 1;
      carrier.animFrame += 0.14 * dtScale;
      return true;
    }
    return false;
  }

  private handleUserDefenderMovement(def: GameEntity, dtScale = 1, useRemote = false): boolean {
    const flipSign = this.isFlippedSide() ? -1 : 1;
    const moveX = useRemote
      ? this.remoteMove.x
      : (this.virtualMove.x + this.keyMove.x) * flipSign + this.gestureMoveVec.x;
    const moveY = useRemote
      ? this.remoteMove.y
      : this.virtualMove.y + this.gestureMoveVec.y + this.keyMove.y;

    const isSprinting = useRemote
      ? this.remoteSprint
      : this.virtualSprint || this.gestureSprint || this.keySprint;
    const staStat = def.playerRef?.attributes.stamina ?? 80;
    const drainRate = Math.max(0.24, 0.56 - (staStat / 100) * 0.24) * dtScale;
    const recoverRate = (0.14 + (staStat / 100) * 0.15) * dtScale;
    const grip = this.getEnv().turfGrip;

    let currentSpeed = def.speed * 1.06 * (0.94 + grip * 0.06);
    if (isSprinting && def.stamina > 4) {
      currentSpeed *= 1.14;
      def.stamina = Math.max(0, def.stamina - drainRate);
    } else if (!isSprinting) {
      def.stamina = Math.min(100, def.stamina + recoverRate);
    }

    if (Math.hypot(moveX, moveY) > 0.06 && !def.isDiving) {
      if (!useRemote) {
        this.hasUserSteeredDefense = true;
      }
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
    if (this.isMpActive() || this.livePlayPenalty || this.state.extraPointMode) return;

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

    const wasDivingCatch = Boolean(receiver.isDiving || receiver.diveTimer > 0);
    this.ball.isAirborne = false;
    this.ball.z = 0;
    this.ball.intendedReceiver = null;
    this.playPassReceiver = receiver;
    audio.playCatch();
    if (wasDivingCatch) {
      audio.playCrowdCheer(0.94, 'BIG_PLAY');
    }
    receiver.hasBall = true;
    receiver.isDiving = false;
    receiver.diveTimer = 0;
    if (wasDivingCatch) {
      receiver.knockdownTimer = 14;
      receiver.vx = Math.max(receiver.vx * 0.45, 0.9);
      receiver.vy = receiver.vy * 0.45;
    } else {
      receiver.vx = Math.max(receiver.vx * 0.72, 1.4);
      receiver.vy = receiver.vy * 0.65;
    }
    this.ball.carrier = receiver;
    this.spawnTurfBurst(receiver.x, receiver.y, wasDivingCatch ? '#22d3ee' : '#facc15');
    this.addFloatingText(
      receiver.x,
      receiver.y - 26,
      wasDivingCatch ? 'DIVING CATCH!' : nearTopOob || nearBotOob ? 'TOE-TAP!' : receiver.z > 4 ? 'JUMP CATCH!' : 'CAUGHT!',
      wasDivingCatch ? '#22d3ee' : '#facc15'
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
    const recAirBonus = closestReceiver && (closestReceiver.z > 4 || closestReceiver.isDiving || closestReceiver.diveTimer > 0)
      ? (closestReceiver.isDiving || closestReceiver.diveTimer > 0 ? 14 : 9) + Math.round((recJumpAttr - 70) * 0.24)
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

    // 1. Undercut play by defender reaching ball before receiver
    if (
      closestDefender &&
      minDefDist < (isBallHawk ? 40 : 28) + defJumpBonus + userSkillReach &&
      (!closestReceiver || minDefDist + (isBallHawk ? 10 : userTimedPlay ? 5 : 8) < minRecDist + (userTimedPlay ? 6 : 0))
    ) {
      if (targetRef?.playerRef) {
        targetRef.playerRef.seasonStats.targets += 1;
        targetRef.playerRef.careerStats.targets += 1;
      }
      const cleanPickProb = Math.max(
        0.38,
        Math.min(
          0.90,
          0.56 + (defCatchAttr - 70) * 0.008 + (covStat - 76) * 0.005 + (isBallHawk ? 0.16 : userTimedPlay ? 0.10 : 0) - (this.ball.passType === 'BULLET' ? 0.08 : 0)
        )
      );
      if (Math.random() < cleanPickProb) {
        this.interceptorRef = closestDefender;
        this.addFloatingText(closestDefender.x, closestDefender.y - 32, 'INTERCEPTION! 🎯', '#38bdf8');
        this.endPlay('INTERCEPTION');
      } else {
        this.spawnTurfBurst(closestDefender.x, closestDefender.y, '#38bdf8');
        this.addFloatingText(closestDefender.x, closestDefender.y - 28, 'PASS DEFLECTED! PBU', '#38bdf8');
        this.endPlay('INCOMPLETE');
      }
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
      const errPickProb = Math.max(0.42, Math.min(0.84, 0.58 + (defCatchAttr - 70) * 0.009 + (minDefDist < 18 ? 0.12 : 0)));
      if (Math.random() < errPickProb) {
        this.interceptorRef = closestDefender;
        this.endPlay('INTERCEPTION');
      } else {
        this.spawnTurfBurst(closestDefender.x, closestDefender.y, '#38bdf8');
        this.addFloatingText(closestDefender.x, closestDefender.y - 26, 'BAT AWAY! PBU', '#38bdf8');
        this.endPlay('INCOMPLETE');
      }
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
      const lead = this.predictReceiverLeadPosition(off, qb, 'NORMAL');
      const d = Math.hypot(lead.x - this.aimTargetX, lead.y - this.aimTargetY);
      if (d < bestDist) {
        bestDist = d;
        best = off;
      }
    }
    this.aimLockedReceiver = best;
    if (best && accStat >= 84) {
      const lead = this.predictReceiverLeadPosition(best, qb, 'NORMAL');
      const assistBlend = Math.min(0.45, (accStat - 80) * 0.022);
      this.aimTargetX += (lead.x - this.aimTargetX) * assistBlend;
      this.aimTargetY += (lead.y - this.aimTargetY) * assistBlend;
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

  private spawnCelebrationBurst(x: number, y: number, primaryColor?: string, accentColor?: string) {
    const colors = [
      primaryColor || '#38bdf8',
      accentColor || '#facc15',
      '#facc15',
      '#ffffff',
      '#4ade80'
    ];
    for (let i = 0; i < 46; i++) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 9.2,
        vy: -Math.random() * 7.8 - 1.2,
        life: 36 + Math.random() * 24,
        maxLife: 60,
        color: colors[i % colors.length],
        size: i % 3 === 0 ? 5 : 3.5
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
        p.x += windShift * (p.layer >= 1 ? 3.8 : 2.6);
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
        const gustWave = Math.sin(this.envElapsed * 0.9 + p.driftOffset * 0.7) * 0.45;
        p.y += p.speed + Math.cos(this.envElapsed * 1.4 + p.driftOffset) * 0.14;
        p.x += Math.sin(this.envElapsed * 1.15 + p.driftOffset) * p.swayAmp + (windShift + gustWave) * (1.2 + p.layer * 0.52);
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
    if (this.tdCamZoom > 1.002) {
      const scorerEnt = this.entities.find(e => e.celebrationType && e.celebrationType !== 'TEAMMATE_CHEER') || this.ball.carrier;
      const rawX = scorerEnt ? scorerEnt.x - this.cameraX : this.canvas.width * 0.72;
      const anchorX = Math.max(0, Math.min(this.canvas.width, flipView ? this.canvas.width - rawX : rawX));
      const anchorY = Math.max(0, Math.min(this.canvas.height, scorerEnt ? scorerEnt.y : this.canvas.height * 0.5));
      ctx.translate(anchorX, anchorY);
      ctx.scale(this.tdCamZoom, this.tdCamZoom);
      ctx.translate(-anchorX, -anchorY);
    }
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

    // Upper stadium tiers & floodlight overhang
    const standGrad = sctx.createLinearGradient(0, 0, 0, top);
    standGrad.addColorStop(0, '#070b14');
    standGrad.addColorStop(0.65, '#0f172a');
    standGrad.addColorStop(1, '#1e293b');
    sctx.fillStyle = standGrad;
    sctx.fillRect(0, 0, totalW, top);

    // Subtle concrete stadium wall & fascia trim above upper sideline
    sctx.fillStyle = '#1e293b';
    sctx.fillRect(0, Math.max(0, top - 16), totalW, 16);
    sctx.fillStyle = '#334155';
    sctx.fillRect(0, Math.max(0, top - 9), totalW, 9);
    sctx.fillStyle = homeTeam.colors.primary;
    sctx.fillRect(0, Math.max(0, top - 8), totalW, 6);
    sctx.fillStyle = homeTeam.colors.accent;
    sctx.fillRect(0, Math.max(0, top - 2), totalW, 2);

    // Lower sideline bench/coaching apron
    sctx.fillStyle = '#090d16';
    sctx.fillRect(0, bottom, totalW, this.FIELD_HEIGHT_PX - bottom);
    sctx.fillStyle = '#131b2c';
    sctx.fillRect(0, bottom + 6, totalW, Math.max(0, this.FIELD_HEIGHT_PX - bottom - 6));
    sctx.fillStyle = homeTeam.colors.primary;
    sctx.fillRect(0, bottom, totalW, 5);
    sctx.fillStyle = homeTeam.colors.accent;
    sctx.fillRect(0, bottom + 5, totalW, 2);

    // Painted white coaching/team sideline boxes between the 25-yard lines
    const boxStart = 35 * this.YARD_PX;
    const boxEnd = 85 * this.YARD_PX;
    sctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    sctx.fillRect(boxStart, bottom + 8, boxEnd - boxStart, 8);
    sctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    sctx.lineWidth = 1.5;
    sctx.setLineDash([6, 4]);
    sctx.beginPath();
    sctx.moveTo(boxStart, bottom + 8);
    sctx.lineTo(boxEnd, bottom + 8);
    sctx.stroke();
    sctx.setLineDash([]);

    // Alternating mowed turf stripes (realistic frosted sage/slate winter turf in snow, deep stadium grass otherwise)
    const grass1 = isSnow ? '#7e96a4' : isWetTurf ? '#165829' : '#217537';
    const grass2 = isSnow ? '#6c8492' : isWetTurf ? '#114721' : '#1a612d';

    for (let yrd = 0; yrd < this.FIELD_WIDTH_YARDS; yrd += 5) {
      const isAlt = (yrd / 5) % 2 === 0;
      sctx.fillStyle = isAlt ? grass1 : grass2;
      sctx.fillRect(yrd * this.YARD_PX, top, 5 * this.YARD_PX, fieldH);
    }

    // Centerfield crown / stadium sunlight sheen gradient across turf depth
    if (isSnow) {
      // Softly plowed/frosted snow coverage — thicker along sidelines, trampled darker turf near center hash
      const winterShade = sctx.createLinearGradient(0, top, 0, bottom);
      winterShade.addColorStop(0, 'rgba(241, 245, 249, 0.56)');
      winterShade.addColorStop(0.14, 'rgba(226, 232, 240, 0.34)');
      winterShade.addColorStop(0.5, 'rgba(148, 163, 184, 0.08)');
      winterShade.addColorStop(0.86, 'rgba(226, 232, 240, 0.36)');
      winterShade.addColorStop(1, 'rgba(241, 245, 249, 0.58)');
      sctx.fillStyle = winterShade;
      sctx.fillRect(10 * this.YARD_PX, top, 100 * this.YARD_PX, fieldH);

      // Irregular shoveled snowbanks along top wall and sideline apron
      sctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
      for (let sx = 0; sx < totalW; sx += 28) {
        const bankH = 5 + ((sx * 13) % 7);
        sctx.beginPath();
        sctx.ellipse(sx + 14, top + 2, 18, bankH, 0, 0, Math.PI * 2);
        sctx.fill();
        sctx.beginPath();
        sctx.ellipse(sx + 10, bottom - 1, 19, bankH + 1, 0, 0, Math.PI * 2);
        sctx.fill();
      }
    } else {
      const sheen = sctx.createLinearGradient(0, top, 0, bottom);
      sheen.addColorStop(0, 'rgba(0, 0, 0, 0.14)');
      sheen.addColorStop(0.25, 'rgba(255, 255, 255, 0.04)');
      sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.07)');
      sheen.addColorStop(0.75, 'rgba(255, 255, 255, 0.03)');
      sheen.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
      sctx.fillStyle = sheen;
      sctx.fillRect(10 * this.YARD_PX, top, 100 * this.YARD_PX, fieldH);
    }

    // Subtle organic micro-turf blades & trampled snow/hash wear texture
    sctx.fillStyle = isSnow ? 'rgba(248, 250, 252, 0.36)' : 'rgba(255,255,255,0.055)';
    for (let gx = 10 * this.YARD_PX; gx < 110 * this.YARD_PX; gx += 14) {
      const gy1 = top + ((gx * 7 + 13) % Math.max(10, fieldH - 22)) + 10;
      const gy2 = top + ((gx * 13 + 31) % Math.max(10, fieldH - 22)) + 10;
      sctx.fillRect(gx + 3, gy1, isSnow ? 5 : 2, isSnow ? 2 : 1.5);
      sctx.fillRect(gx + 9, gy2, isSnow ? 4 : 2, 1.5);
    }
    sctx.fillStyle = isSnow ? 'rgba(51, 65, 85, 0.14)' : 'rgba(0, 0, 0, 0.06)';
    for (let wx = 12 * this.YARD_PX; wx < 108 * this.YARD_PX; wx += 22) {
      sctx.fillRect(wx, midY - 12 + ((wx * 3) % 24), 4, 2);
    }

    // Painted Endzones with diagonal stadium sheen & crisp inset trim
    const drawEndzone = (startX: number, team: Team, isRight: boolean) => {
      const ezW = 10 * this.YARD_PX;
      sctx.fillStyle = team.colors.primary;
      sctx.fillRect(startX, top, ezW, fieldH);

      sctx.save();
      sctx.beginPath();
      sctx.rect(startX, top, ezW, fieldH);
      sctx.clip();
      sctx.fillStyle = isSnow ? 'rgba(241, 245, 249, 0.16)' : 'rgba(255, 255, 255, 0.065)';
      for (let sx = startX - fieldH; sx < startX + ezW + fieldH; sx += 26) {
        sctx.beginPath();
        sctx.moveTo(sx, top);
        sctx.lineTo(sx + 12, top);
        sctx.lineTo(sx + 12 - fieldH * 0.4, bottom);
        sctx.lineTo(sx - fieldH * 0.4, bottom);
        sctx.closePath();
        sctx.fill();
      }
      sctx.restore();

      // Secondary accent endcap bar & inner chalk outline
      sctx.fillStyle = team.colors.accent;
      sctx.fillRect(isRight ? startX + ezW - 10 : startX, top, 10, fieldH);
      sctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      sctx.lineWidth = 2;
      sctx.strokeRect(startX + 3, top + 3, ezW - 6, fieldH - 6);

      // Shadow-backed team name
      sctx.save();
      sctx.translate(startX + ezW / 2, top + fieldH / 2);
      if (flipView) sctx.scale(-1, 1);
      sctx.rotate(isRight ? Math.PI / 2 : -Math.PI / 2);
      sctx.font = 'bold 26px "Chakra Petch", sans-serif';
      sctx.textAlign = 'center';
      sctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      sctx.fillText(team.name.toUpperCase(), 2, 11);
      sctx.fillStyle = team.colors.text;
      sctx.fillText(team.name.toUpperCase(), 0, 9);
      sctx.restore();
    };

    drawEndzone(0, awayTeam, false);
    drawEndzone(110 * this.YARD_PX, homeTeam, true);

    // Midfield Logo: Super Bowl / Crazy Bowl uses classic NFL Shield; regular games paint the Home Team's custom emblem
    const midX = 60 * this.YARD_PX;
    const isSuperBowlGame = Boolean(this.state.isSuperBowl || this.state.rivalryTitle === 'GRAND CRAZY BOWL');
    if (isSuperBowlGame) {
      drawNflShieldOnCanvas(sctx, midX, midY, 31, flipView);
    } else {
      drawTeamEmblemOnCanvas(sctx, homeTeam, midX, midY, 29, flipView);
    }

    // Yard lines, Red Zone 20-yard markers, Directional chevrons & Hash marks
    sctx.lineWidth = 2;
    for (let yrd = 10; yrd <= 110; yrd++) {
      const x = yrd * this.YARD_PX;
      const isFiveYard = yrd % 5 === 0;
      const isTenYard = yrd % 10 === 0;
      const isRedZoneLine = yrd === 30 || yrd === 90;

      if (isFiveYard) {
        if (isSnow && !isRedZoneLine) {
          sctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
          sctx.lineWidth = 4;
          sctx.beginPath();
          sctx.moveTo(x, top);
          sctx.lineTo(x, bottom);
          sctx.stroke();
        }
        sctx.strokeStyle = isRedZoneLine
          ? isSnow ? 'rgba(220, 38, 38, 0.85)' : 'rgba(254, 226, 226, 0.92)'
          : isSnow ? 'rgba(248, 250, 252, 0.88)' : 'rgba(255, 255, 255, 0.82)';
        sctx.lineWidth = isRedZoneLine ? 2.5 : 2;
        sctx.beginPath();
        sctx.moveTo(x, top);
        sctx.lineTo(x, bottom);
        sctx.stroke();

        // Red Zone subtle edge brackets at each 20-yard line
        if (isRedZoneLine) {
          sctx.fillStyle = 'rgba(239, 68, 68, 0.78)';
          sctx.fillRect(x - 2, top + 1, 4, 8);
          sctx.fillRect(x - 2, bottom - 9, 4, 8);
        }

        if (isTenYard && yrd > 10 && yrd < 110) {
          const num = yrd <= 60 ? yrd - 10 : 110 - yrd;
          const arrowDir = yrd < 60 ? -1 : yrd > 60 ? 1 : 0;
          sctx.font = 'bold 14px "Press Start 2P", monospace';
          sctx.textAlign = 'center';

          const drawYardNum = (ny: number) => {
            sctx.save();
            sctx.translate(x, ny);
            if (flipView) sctx.scale(-1, 1);
            if (isSnow) {
              sctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
              sctx.fillText(`${num}`, 1.2, 1.2);
            }
            sctx.fillStyle = isSnow ? 'rgba(248, 250, 252, 0.90)' : 'rgba(255, 255, 255, 0.84)';
            sctx.fillText(`${num}`, 0, 0);
            if (arrowDir !== 0) {
              const localDir = flipView ? -arrowDir : arrowDir;
              const triX = localDir * 23;
              sctx.beginPath();
              sctx.moveTo(triX + localDir * 5, -5);
              sctx.lineTo(triX, -8.5);
              sctx.lineTo(triX, -1.5);
              sctx.closePath();
              sctx.fill();
            }
            sctx.restore();
          };
          drawYardNum(top + 34);
          drawYardNum(bottom - 20);
        }
      } else {
        sctx.strokeStyle = isSnow ? 'rgba(248, 250, 252, 0.48)' : 'rgba(255, 255, 255, 0.45)';
        sctx.lineWidth = 1.6;
        sctx.beginPath();
        sctx.moveTo(x, top + 4);
        sctx.lineTo(x, top + 9);
        sctx.moveTo(x, bottom - 4);
        sctx.lineTo(x, bottom - 9);
        sctx.moveTo(x, top + fieldH * 0.36);
        sctx.lineTo(x, top + fieldH * 0.36 + 6);
        sctx.moveTo(x, top + fieldH * 0.64);
        sctx.lineTo(x, top + fieldH * 0.64 - 6);
        sctx.stroke();
      }
    }

    // Crisp outer field chalk line & orange goal-line pylons
    sctx.strokeStyle = '#ffffff';
    sctx.lineWidth = 4;
    sctx.strokeRect(2, top, totalW - 4, fieldH);

    sctx.fillStyle = '#f97316';
    [10 * this.YARD_PX, 110 * this.YARD_PX].forEach(px => {
      sctx.fillRect(px - 3, top - 4, 6, 8);
      sctx.fillRect(px - 3, bottom - 4, 6, 8);
      sctx.fillStyle = '#fed7aa';
      sctx.fillRect(px - 2, top - 3, 2, 6);
      sctx.fillRect(px - 2, bottom - 3, 2, 6);
      sctx.fillStyle = '#f97316';
    });

    // 3D-Beveled Goalposts
    const drawGoalpostStatic = (postX: number, dir: 1 | -1) => {
      const topPostY = midY - 28;
      const botPostY = midY + 28;
      const crossX = postX + dir * 10;

      // Ground cast shadow
      sctx.fillStyle = 'rgba(0, 0, 0, 0.40)';
      sctx.fillRect(postX - 2, midY - 2, 17, 6);
      sctx.fillRect(crossX - 1, topPostY + 3, 6, botPostY - topPostY);

      // Cushioned base stanchion pad
      sctx.fillStyle = '#0f172a';
      sctx.fillRect(postX - 5, midY - 6, 11, 12);
      sctx.fillStyle = homeTeam.colors.primary;
      sctx.fillRect(postX - 3, midY - 4, 7, 8);
      sctx.fillStyle = 'rgba(255,255,255,0.28)';
      sctx.fillRect(postX - 3, midY - 4, 7, 2);

      // Gooseneck strut & upright pipes
      sctx.strokeStyle = '#090d16';
      sctx.lineWidth = 6.5;
      sctx.lineCap = 'round';
      sctx.beginPath();
      sctx.moveTo(postX, midY);
      sctx.lineTo(crossX, midY);
      sctx.moveTo(crossX, topPostY);
      sctx.lineTo(crossX, botPostY);
      sctx.moveTo(crossX, topPostY);
      sctx.lineTo(crossX - dir * 12, topPostY - 38);
      sctx.moveTo(crossX, botPostY);
      sctx.lineTo(crossX - dir * 12, botPostY - 38);
      sctx.stroke();

      sctx.strokeStyle = '#eab308';
      sctx.lineWidth = 4.2;
      sctx.beginPath();
      sctx.moveTo(postX, midY);
      sctx.lineTo(crossX, midY);
      sctx.moveTo(crossX, topPostY);
      sctx.lineTo(crossX, botPostY);
      sctx.moveTo(crossX, topPostY);
      sctx.lineTo(crossX - dir * 12, topPostY - 38);
      sctx.moveTo(crossX, botPostY);
      sctx.lineTo(crossX - dir * 12, botPostY - 38);
      sctx.stroke();

      // Specular metallic bevel highlight along gold pipes
      sctx.strokeStyle = '#fef08a';
      sctx.lineWidth = 1.4;
      sctx.beginPath();
      sctx.moveTo(crossX - 1, topPostY);
      sctx.lineTo(crossX - 1, botPostY);
      sctx.moveTo(crossX - 1, topPostY);
      sctx.lineTo(crossX - dir * 12 - 1, topPostY - 38);
      sctx.moveTo(crossX - 1, botPostY);
      sctx.lineTo(crossX - dir * 12 - 1, botPostY - 38);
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
    const isNightOrStorm = this.state.weather === 'NIGHT' || this.state.weather === 'RAIN' || this.state.weather === 'FOG';

    const isSuperBowlGame = Boolean(this.state.isSuperBowl || this.state.rivalryTitle === 'GRAND CRAZY BOWL');
    const fieldKey = `${totalW}_${this.FIELD_HEIGHT_PX}_${homeTeam.id}_${awayTeam.id}_${this.state.stadiumType}_${flipView}_${isSnow}_${isWetTurf}_${isSuperBowlGame}_${homeTeam.colors.primary}_${awayTeam.colors.primary}`;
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

    // Subtle Stadium Floodlight Pools across the upper stands & turf edge
    const lightStep = 280;
    const firstLight = Math.floor(this.cameraX / lightStep) * lightStep;
    const lightAlpha = isNightOrStorm ? 0.14 : 0.055;
    for (let lx = firstLight; lx < this.cameraX + this.canvas.width + lightStep; lx += lightStep) {
      const cone = ctx.createRadialGradient(lx + 90, 4, 6, lx + 90, top + 36, 155);
      cone.addColorStop(0, `rgba(248, 250, 252, ${(lightAlpha * 1.4).toFixed(3)})`);
      cone.addColorStop(0.55, `rgba(226, 232, 240, ${(lightAlpha * 0.5).toFixed(3)})`);
      cone.addColorStop(1, 'rgba(226, 232, 240, 0)');
      ctx.fillStyle = cone;
      ctx.fillRect(lx - 65, 0, 310, top + 140);
    }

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
      ctx.fillRect(tx + 8, top - 8, tickerStep - 24, 6);
      ctx.fillStyle = this.state.phase === 'TOUCHDOWN' ? (ribbonBlink ? '#facc15' : '#4ade80') : '#fbbf24';
      ctx.save();
      ctx.translate(tx + (flipView ? tickerStep - 20 : 14), top - 3);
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

    // Dynamic field condition surface patches (wet puddles, muddy hash wear, drifted snow, rain splashes)
    if (isSnow) {
      for (const patch of this.turfPatches) {
        if (patch.x < startFanX - 60 || patch.x > endFanX + 60) continue;
        if (patch.kind === 'SNOW_DRIFT') {
          ctx.fillStyle = 'rgba(248, 250, 252, 0.28)';
          ctx.beginPath();
          ctx.ellipse(patch.x, patch.y, patch.rx * 1.15, patch.ry * 0.9, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (isWetTurf) {
      for (const patch of this.turfPatches) {
        if (patch.x < startFanX - 60 || patch.x > endFanX + 60 || patch.kind === 'SNOW_DRIFT') continue;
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

    // Broadcast-glowing Line of Scrimmage (Blue) and First Down Marker (Gold)
    const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(losX, top);
    ctx.lineTo(losX, bottom);
    ctx.stroke();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(losX, top);
    ctx.lineTo(losX, bottom);
    ctx.stroke();

    const fdX = (10 + this.state.firstDownLine) * this.YARD_PX;
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.34)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(fdX, top);
    ctx.lineTo(fdX, bottom);
    ctx.stroke();

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.8;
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
      ctx.save();
      ctx.translate(wr.x, wr.y - 27);
      if (this.isFlippedSide()) ctx.scale(-1, 1);
      ctx.fillText(`${idx + 1}`, 0, 0);
      ctx.restore();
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

    const isSubtleRunRoute = this.state.selectedPlay.type === 'RUN' && !this.isDesignedQbRunPlay() && !this.isAiming;
    for (const entity of this.entities) {
      if (entity.team === 'OFFENSE' && entity.routeWaypoints && (!entity.isLeadBlocker || this.isAiming)) {
        const isCustom = Boolean(this.state.selectedPlay.customWaypoints?.[entity.receiverIdx ?? -1]);
        ctx.strokeStyle = isCustom
          ? '#4ade80'
          : isSubtleRunRoute
            ? 'rgba(250, 204, 21, 0.28)'
            : '#facc15';
        ctx.beginPath();
        ctx.moveTo(entity.x, entity.y);
        for (const wp of entity.routeWaypoints) {
          ctx.lineTo(wp.x, wp.y);
        }
        ctx.stroke();

        const last = entity.routeWaypoints[entity.routeWaypoints.length - 1];
        if (last) {
          ctx.fillStyle = isCustom
            ? '#4ade80'
            : isSubtleRunRoute
              ? 'rgba(250, 204, 21, 0.35)'
              : '#facc15';
          ctx.beginPath();
          ctx.arc(last.x, last.y, 4.5, 0, Math.PI * 2);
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
    const rb = this.entities.find(e => e.role === 'RB' && !e.isLeadBlocker);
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

    // Lead-Blocker (FB) clearing arrow on I-Formation runs
    const fb = this.entities.find(e => e.team === 'OFFENSE' && e.isLeadBlocker);
    if (fb) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(fb.x, fb.y);
      ctx.lineTo(fb.x + 68, fb.y + laneY * 0.85);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(fb.x + 65, fb.y + laneY * 0.85 - 4, 8, 8);
    }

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

    const badgeText = 'TAP = RUN · PULL = PASS';
    const badgeW = 148;
    ctx.fillStyle = 'rgba(7, 11, 20, 0.92)';
    ctx.fillRect(rb.x - badgeW / 2, rb.y - 42, badgeW, 14);
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(rb.x - badgeW / 2, rb.y - 42, badgeW, 14);

    ctx.fillStyle = ringColor;
    ctx.font = 'bold 6.5px "Press Start 2P", monospace';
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

    // Receiver quick-pass [1] [2] [3] [4] badges + Target Lock ring
    for (const entity of this.entities) {
      if (
        entity.team === 'OFFENSE' &&
        entity.receiverIdx !== undefined &&
        !(entity.isLeadBlocker && this.state.selectedPlay.type === 'RUN')
      ) {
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
      ctx.rotate(dir * 1.18);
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
      : isHurtlePose || celType === 'HEISMAN'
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
          : celType === 'HEISMAN'
            ? -dir * 5.0
            : celType === 'GRIDDY'
              ? -griddyWave * 4.5
              : zOffset > 4
                ? 3
                : isMoving
                  ? -Math.sin(phase) * 4.6
                  : 1.5;
    const kneeLiftA = isSlidePose
      ? 2
      : isHurtlePose || celType === 'HEISMAN'
        ? 7.2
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

    // Cold-weather breath condensation puff in snow/freezing stadiums
    const cond = this.getEnv().fieldCondition;
    if ((cond === 'FROZEN' || this.state.weather === 'SNOW') && zOffset < 2) {
      const breathPhase = (this.envElapsed * 1.65 + (entity.jerseyNumber % 7) * 0.4) % 1;
      if (breathPhase < 0.62) {
        const bp = breathPhase / 0.62;
        ctx.fillStyle = `rgba(241, 245, 249, ${(0.36 * (1 - bp)).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(dir * (6.2 + bp * 5.2), headY + 0.6 - bp * 1.8, 1.4 + bp * 2.4, 1.0 + bp * 1.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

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

    if (entity.isDiving && !entity.hasBall) {
      // Superman horizontal dive catch extension
      elbowX = shoulderX + dir * 7.5;
      elbowY = shoulderY - 2.5;
      handX = shoulderX + dir * 13.8;
      handY = shoulderY - 4.0;
    } else if ((entity.stiffArmTimer || 0) > 0) {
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
    } else if (celType === 'HEISMAN') {
      elbowX = shoulderX + dir * 7.5;
      elbowY = shoulderY - 0.5;
      handX = shoulderX + dir * 13.5;
      handY = shoulderY - 1.5;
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

    // Render football on tee / during long snap before carrier catches or kick launches
    if (!this.ball.isAirborne && !this.ball.carrier && this.kickPhaseState?.active && this.kickPhaseState.prepTimer > 0) {
      const ctx = this.ctx;
      const palette = this.getBallPalette();
      const sh = Math.max(0.45, 1 - this.ball.z / 80);
      ctx.fillStyle = `rgba(0, 0, 0, ${(0.32 * sh).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(this.ball.x, this.ball.y + 5, 6.5 * sh, 2.8 * sh, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(this.ball.x, this.ball.y - this.ball.z);
      ctx.rotate(this.ball.rotAngle || 0);
      ctx.fillStyle = palette.body;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.2, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = palette.laces;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-3.2, 0);
      ctx.lineTo(3.2, 0);
      ctx.stroke();
      ctx.strokeStyle = palette.outline;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.2, 4.5, 0, 0, Math.PI * 2);
      ctx.stroke();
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
          p.layer >= 1
            ? `rgba(224, 242, 254, ${(0.58 + intensity * 0.24).toFixed(2)})`
            : `rgba(148, 197, 233, ${(0.34 + intensity * 0.2).toFixed(2)})`;
        ctx.lineWidth = p.layer >= 1 ? 1.8 : 1.1;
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
      // Crisp cold winter overcast haze
      const coldVeil = ctx.createLinearGradient(0, 0, 0, this.canvas.height);
      coldVeil.addColorStop(0, 'rgba(203, 213, 225, 0.14)');
      coldVeil.addColorStop(0.65, 'rgba(226, 232, 240, 0.04)');
      coldVeil.addColorStop(1, 'rgba(226, 232, 240, 0.11)');
      ctx.fillStyle = coldVeil;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

      // Multi-depth feathered circular snowflakes (distant mist powder + mid flakes + soft close bokeh)
      for (const p of this.weatherParticles) {
        if (p.layer === 2) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 1.45, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.layer === 1) {
          ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.58, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(226, 232, 240, 0.44)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.52, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Sweeping ground snow wisps in stiff stadium winds
      if (env.windSpeedMph >= 9) {
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.16)';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 12; i++) {
          const wx = ((this.envElapsed * (85 + i * 7) * env.windDirection + i * 130) % (this.canvas.width + 160)) - 80;
          const wy = this.FIELD_TOP + 22 + ((i * 53) % Math.max(40, this.FIELD_BOTTOM - this.FIELD_TOP - 44));
          ctx.beginPath();
          ctx.moveTo(wx, wy);
          ctx.lineTo(wx + env.windDirection * 32, wy + env.windAlongX * 3);
          ctx.stroke();
        }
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
    const kickPrompt =
      this.isMpActive() && !this.isUserOffense()
        ? 'OPPONENT KICKING...'
        : this.kickStage === 'AIM'
          ? '1/2 TAP TO LOCK AIM'
          : '2/2 TAP FOR POWER';
    ctx.fillText(kickPrompt, this.canvas.width / 2, y - 11);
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
      if (this.isMpActive() && !this.isUserOffense()) return;
      this.handleKickMeterPress();
      return;
    }

    if (this.state.phase === 'PRE_PLAY' && this.isMpActive()) {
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
        this.pointerMode = 'RUN_OR_PASS_SNAP';
        this.isAiming = false;
        this.aimHoldTime = 0;
        this.aimAnchorX = pos.x;
        this.aimAnchorY = pos.y;
        this.aimDragX = pos.x;
        this.aimDragY = pos.y;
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
      if (this.state.phase === 'PLAY_ACTIVE' && this.isAiming && !sec.consumed && sec.movedMax >= 18) {
        sec.consumed = true;
        const qbEnt = this.entities.find(ent => ent.role === 'QB' && ent.hasBall);
        if (qbEnt) {
          this.addFloatingText(qbEnt.x, qbEnt.y - 30, 'BULLET DOT!', '#38bdf8');
        }
        this.isAiming = false;
        this.aimAtMaxRange = false;
        this.pointerMode = 'NONE';
        this.activePointerId = null;
        this.throwBall(this.aimTargetX, this.aimTargetY, 'BULLET', this.aimLockedReceiver);
        this.aimLockedReceiver = null;
        return;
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

    if (this.pointerMode === 'RUN_OR_PASS_SNAP') {
      if (this.state.phase === 'PRE_PLAY') {
        if (dx < -8) {
          this.pointerMode = 'AIM_OR_SCRAMBLE';
          this.isAiming = true;
          this.aimDragX = pos.x;
          this.aimDragY = pos.y;
          this.startPlay(true, true);
          this.recomputePullBackTarget();
        } else if (dist > 10) {
          this.pointerMode = 'STEER_GESTURE';
          this.startPlay(false, false);
          this.gestureMoveVec = {
            x: Math.max(-1, Math.min(1, dx / 20)),
            y: Math.max(-1, Math.min(1, dy / 20))
          };
          this.gestureSprint = dist > 16;
        }
      }
      return;
    }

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

    // 1. Quick Tap Gesture (dist <= 16px & brief)
    if (movedMax <= 16 && dt < 320) {
      const worldTapX = this.cameraX + pos.x;
      const worldTapY = pos.y;

      if (this.isUserOffense()) {
        const qb = this.entities.find(ent => ent.role === 'QB' && ent.hasBall);
        const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;

        // If loose fumble on field, dive toward the ball
        if (this.ball.isLooseFumble) {
          this.triggerDive();
          return;
        }

        if (qb && qb.x <= losX + 22) {
          // Tap QB directly to execute a pump fake
          if (Math.hypot(qb.x - worldTapX, qb.y - worldTapY) < 42) {
            this.triggerPumpFake();
            return;
          }
          // Tap near any receiver on the field to fire pass directly to them
          for (const wr of this.entities.filter(ent => ent.team === 'OFFENSE' && ent.receiverIdx !== undefined)) {
            if (Math.hypot(wr.x - worldTapX, wr.y - worldTapY) < 64) {
              this.throwToReceiver(wr.receiverIdx!, 'NORMAL');
              return;
            }
          }
        }
        this.triggerJump();
      } else {
        // If loose fumble on field, defender dives toward the ball
        if (this.ball.isLooseFumble) {
          if (this.activeDefender) this.executeDefenderDive(this.activeDefender);
          return;
        }

        let tappedDef: GameEntity | null = null;
        let bestDist = 64;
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
          // Tap on/near ball carrier triggers dive tackle
          const carrier = this.entities.find(ent => ent.hasBall);
          if (carrier && Math.hypot(carrier.x - worldTapX, carrier.y - worldTapY) < 56 && this.activeDefender) {
            this.executeDefenderDive(this.activeDefender);
          } else {
            this.triggerJump();
          }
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

    const wasRunOrPassSnap = this.pointerMode === 'RUN_OR_PASS_SNAP';
    const wasAimMode = this.pointerMode === 'AIM_OR_SCRAMBLE';
    const fromPrePlay = this.startedInPrePlay;
    const trailSnapshot = [...this.recentPointerTrail];
    this.startedInPrePlay = false;
    this.pointerMode = 'NONE';
    this.gestureMoveVec = { x: 0, y: 0 };
    this.gestureSprint = false;
    this.recentPointerTrail = [];

    if (wasRunOrPassSnap && this.state.phase === 'PRE_PLAY') {
      this.startPlay(false, false);
      return;
    }

    if (wasAimMode && this.isAiming) {
      const pullX = this.aimAnchorX - this.aimDragX;
      const pullDist = Math.hypot(pullX, this.aimAnchorY - this.aimDragY);
      const hitLimit = this.aimAtMaxRange;
      this.isAiming = false;
      this.aimAtMaxRange = false;

      let quickDotFlick = false;
      if (trailSnapshot.length >= 2) {
        const now = performance.now();
        const flickSample = trailSnapshot.find(s => now - s.t <= 160 && now - s.t >= 16) || trailSnapshot[0];
        const fdt = Math.max(16, now - flickSample.t);
        const fdx = pos.x - flickSample.x;
        if (fdt <= 170 && fdx >= 20 && fdx / fdt >= 0.24) {
          quickDotFlick = true;
        }
      }

      const minPullX = fromPrePlay ? 8 : 5;
      const minPullDist = fromPrePlay ? 10 : 6;
      if ((pullX > minPullX && pullDist > minPullDist) || (hitLimit && pullDist > minPullDist)) {
        // Throw directly to the player's aimed turf coordinates (always executes even at QB throwing limit!)
        this.throwBall(this.aimTargetX, this.aimTargetY, quickDotFlick ? 'BULLET' : undefined, this.aimLockedReceiver);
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
      else if (this.state.phase === 'KICK_METER' && (!this.isMpActive() || this.isUserOffense())) this.handleKickMeterPress();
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
      else if (e.code === 'Digit4') this.throwToReceiver(3, pType);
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
    if (
      this.isMpHost() &&
      ['PLAY_ACTIVE', 'KICK_METER', 'TOUCHDOWN', 'TACKLE', 'ENDING_CELEBRATION'].includes(this.state.phase)
    ) {
      const now = performance.now();
      if (now - this.lastMpSnapEmit >= 33) {
        this.lastMpSnapEmit = now;
        this.onMpSnapshot?.(this.buildMpSnapshot());
      }
    }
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
    audio.setCrowdTension(0);
    audio.stopCrowdAmbience();
  }
}
