import {
  AutoCoachCallInfo,
  BallStyle,
  CustomDefenseSchemeConfig,
  DefensiveScheme,
  GameDifficulty,
  GameplanType,
  MatchEnvironmentState,
  OffensivePlay,
  Player,
  StadiumType,
  Team,
  WeatherType
} from '../types';
import type { MpSeat } from '../multiplayer/types';

export type { DefensiveScheme };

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
  celebrationType?: 'SPIKE' | 'BACKFLIP' | 'GRIDDY' | 'FLEX' | 'SKY_POINT' | 'BOW_ARROW' | 'CROWN' | 'PEACE_SIGN' | 'HEISMAN' | 'SOMERSAULT' | 'TEAMMATE_CHEER';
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
  isLeadBlocker?: boolean;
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

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface FloatingText {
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
  isSuperBowl?: boolean;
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
  extraPointMode?: 'PAT' | 'TWO_PT' | null;
  touchdownScorer?: {
    playerName: string;
    jerseyNumber: number;
    position: string;
    xPct: number;
    yPct: number;
    isTwoPt: boolean;
    yards: number;
    celebrationMove?: 'SPIKE' | 'BACKFLIP' | 'GRIDDY' | 'FLEX' | 'SKY_POINT' | 'BOW_ARROW' | 'CROWN' | 'PEACE_SIGN' | 'HEISMAN' | 'SOMERSAULT';
    celebrationLabel?: string;
    isLeadChange?: boolean;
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

export interface ReplayFrame {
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
