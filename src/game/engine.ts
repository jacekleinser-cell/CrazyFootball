import { Team, Player, WeatherType, OffensivePlay, GameDifficulty, StadiumType, CustomRouteOffset, BallStyle, GameplanType, FieldCondition, MatchEnvironmentState } from '../types';
import { calculateQbMaxThrowYards } from '../data/teams';
import { audio } from '../utils/audio';
import { PLAYBOOK } from './playbook';

export { PLAYBOOK };

export type GameRole =
  | 'QB' | 'RB' | 'WR' | 'TE'
  | 'LT' | 'LG' | 'C' | 'RG' | 'RT'
  | 'LE' | 'DT1' | 'DT2' | 'RE' | 'LB' | 'CB' | 'S';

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
  prevWrVy?: number;
  reactionLagTimer?: number;
  celebrationType?: 'SPIKE' | 'BACKFLIP' | 'GRIDDY' | 'FLEX' | 'SKY_POINT' | 'TEAMMATE_CHEER';
  celebrationTimer?: number;
  celebrationPitch?: number;
  celebrationTargetX?: number;
  celebrationTargetY?: number;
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
  rotAngle: number;
  spiralPhase: number;
  spiralRate: number;
  wobbleAmp: number;
  deflected: boolean;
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
  showPassGuide?: boolean;
  isRivalry?: boolean;
  rivalryTitle?: string;
  isDrawingCustomRoutes?: boolean;
  recentInjuryText?: string;
  teamStats?: {
    userYards: number;
    cpuYards: number;
    userFirstDowns: number;
    cpuFirstDowns: number;
    userTurnovers: number;
    cpuTurnovers: number;
  };

  phase:
    | 'PRE_PLAY'
    | 'PLAY_ACTIVE'
    | 'TACKLE'
    | 'TOUCHDOWN'
    | 'EXTRA_POINT_CHOICE'
    | 'KICK_METER'
    | 'TURNOVER'
    | 'INCOMPLETE'
    | 'INTERCEPTION'
    | 'FIRST_DOWN'
    | 'HALFTIME'
    | 'GAME_OVER';

  selectedPlay: OffensivePlay;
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
    celebrationMove?: 'SPIKE' | 'BACKFLIP' | 'GRIDDY' | 'FLEX' | 'SKY_POINT';
    teamColors: {
      primary: string;
      secondary: string;
      accent: string;
      text: string;
    };
  };
  environment?: MatchEnvironmentState;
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
  private clockAccumulator = 0;
  private cpuThrowTimer = 0;
  private cpuRunPlay = false;
  private autoDropbackTimer = 0;
  private qbScrambling = false;
  private handoffTimer = 0;
  private handoffTargetRb: GameEntity | null = null;
  private playActionFreezeTimer = 0;
  private qbArmStamina = 100;

  // Custom Route Drawing ("Play A Timeout")
  public isDrawingCustomRoutes = false;
  private drawingReceiverIdx: number | null = null;
  public drawnRoutes: Record<number, { x: number; y: number }[]> = {};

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

  // Kick Meter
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

  // 100% Mobile Touch Gesture Inputs
  public virtualMove = { x: 0, y: 0 };
  public virtualSprint = false;
  public activePointerId: number | null = null;
  private pointerMode: 'NONE' | 'AIM_OR_SCRAMBLE' | 'STEER_GESTURE' | 'CUSTOM_ROUTE' = 'NONE';
  private startedInPrePlay = false;
  private gestureStartX = 0;
  private gestureStartY = 0;
  private gestureStartTime = 0;
  private gestureMovedMax = 0;
  private gestureSwipeConsumed = false;
  private gestureMoveVec = { x: 0, y: 0 };
  private gestureSprint = false;

  private lastTime = 0;
  private animId = 0;
  public onStateUpdate?: (state: MatchState) => void;
  public onPlayOver?: () => void;
  public onPlayerInjured?: (teamId: string, playerId: string, injuryType: string, weeks: number) => void;

  public readonly YARD_PX = 28;
  public readonly FIELD_WIDTH_YARDS = 120;
  public readonly FIELD_HEIGHT_PX = 480;
  public readonly FIELD_TOP = 54;
  public readonly FIELD_BOTTOM = 442;

  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;

  constructor(canvas: HTMLCanvasElement, matchState: MatchState) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;
    this.state = matchState;
    this.crowdExcitement = matchState.isRivalry ? 0.58 : 0.25;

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
      rotAngle: 0,
      spiralPhase: 0,
      spiralRate: 0.44,
      wobbleAmp: 0,
      deflected: false,
      trailHistory: []
    };

    this.boundPointerDown = this.handlePointerDown.bind(this);
    this.boundPointerMove = this.handlePointerMove.bind(this);
    this.boundPointerUp = this.handlePointerUp.bind(this);

    this.initEnvironment();
    this.initWeatherParticles();
    this.initTurfPatches();
    this.setupEntities();
    this.bindInputs();
  }

  public setPaused(paused: boolean) {
    this.isPaused = paused;
    if (!paused) {
      this.lastTime = performance.now();
    }
  }

  public resizeViewport(containerWidth: number, containerHeight: number) {
    if (containerWidth <= 0 || containerHeight <= 0) return;
    const aspect = containerWidth / containerHeight;
    const nextWidth = Math.max(680, Math.min(1440, Math.round(this.FIELD_HEIGHT_PX * aspect)));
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

    return base;
  }

  private isEligiblePassCatcher(ent: GameEntity): boolean {
    return ent.team === 'OFFENSE' && !ent.hasBall && (ent.receiverIdx !== undefined || ent.role === 'RB');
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
      carrier.jukeCooldown = 30;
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
      carrier.vy = dirY * (6.9 * staScale * (0.86 + grip * 0.14));
      carrier.vx += 1.6 * staScale * grip;
      audio.playJuke();
      this.spawnTurfBurst(carrier.x, carrier.y + 10, this.getFieldSplashColor());
      this.addFloatingText(carrier.x, carrier.y - 24, 'JUKE!', '#38bdf8');
    }
  }

  public triggerJump() {
    if (this.state.phase !== 'PLAY_ACTIVE') return;
    const calcJumpVz = (ent: GameEntity, bonus = 0) => {
      const jmp = ent.playerRef?.attributes.jumping ?? 76;
      return 5.2 + (jmp / 100) * 1.55 + bonus;
    };

    if (this.isUserOffense()) {
      const carrier = this.entities.find(e => e.hasBall);
      if (carrier && carrier.z === 0 && carrier.hurdleCooldown === 0 && !carrier.isTackled) {
        carrier.stamina = Math.max(0, carrier.stamina - 10);
        carrier.vz = calcJumpVz(carrier);
        carrier.z = 1;
        carrier.vx += 2.0;
        carrier.hurdleCooldown = 42;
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
    } else if (this.activeDefender && this.activeDefender.z === 0 && !this.activeDefender.isDiving) {
      this.activeDefender.vz = calcJumpVz(this.activeDefender, 0.35);
      this.activeDefender.z = 1;
      audio.playJump();
      this.addFloatingText(this.activeDefender.x, this.activeDefender.y - 26, 'LEAP!', '#38bdf8');
    }
  }

  public triggerDive() {
    if (this.state.phase !== 'PLAY_ACTIVE') return;

    if (this.isUserOffense()) {
      const carrier = this.entities.find(e => e.hasBall);
      if (carrier && !carrier.isDiving && !carrier.isTackled) {
        carrier.stamina = Math.max(0, carrier.stamina - 7);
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

  public switchDefender() {
    if (this.state.phase !== 'PLAY_ACTIVE' || this.isUserOffense()) return;
    const targetX = this.ball.isAirborne ? this.ball.targetX : this.ball.carrier?.x || this.ball.x;
    const targetY = this.ball.isAirborne ? this.ball.targetY : this.ball.carrier?.y || this.ball.y;
    const defenders = this.entities.filter(ent => ent.team === 'DEFENSE' && ent !== this.activeDefender);
    defenders.sort((a, b) => Math.hypot(a.x - targetX, a.y - targetY) - Math.hypot(b.x - targetX, b.y - targetY));
    if (defenders[0]) {
      this.activeDefender = defenders[0];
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
    def.diveTimer = 18;
    const carrier = this.ball.carrier;
    if (carrier) {
      const dx = carrier.x - def.x;
      const dy = carrier.y - def.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      def.vx = (dx / dist) * 6.9;
      def.vy = (dy / dist) * 6.9;
      def.facing = dx >= 0 ? 1 : -1;
    } else {
      def.vx = def.facing * 6.6;
    }
    def.vz = 2.6;
    def.z = Math.max(def.z, 1);
    audio.playDive();
    this.spawnTurfBurst(def.x, def.y + 10, '#38bdf8');
  }

  private emitState() {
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
        y: Math.random() * 520,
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
        y: 30 + Math.random() * 430,
        width: 210 + Math.random() * 240,
        height: 75 + Math.random() * 95,
        speed: 0.25 + Math.random() * 0.55,
        alpha: 0.22 + Math.random() * 0.28
      });
    }
  }

  public setupEntities() {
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
    this.pointerMode = 'NONE';
    this.gestureMoveVec = { x: 0, y: 0 };
    this.gestureSprint = false;
    this.ball.intendedReceiver = null;
    this.state.touchdownScorer = undefined;
    this.spikedBall = null;
    this.lowStaminaWarned = false;

    if (this.state.homePlayTimeouts === undefined) this.state.homePlayTimeouts = 1;
    if (this.state.awayPlayTimeouts === undefined) this.state.awayPlayTimeouts = 1;

    const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    const centerY = (this.FIELD_TOP + this.FIELD_BOTTOM) / 2;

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

    const getBlockDuration = (ol?: Player) => {
      const passBlock = ol?.attributes.passBlock || 75;
      const baseSec = 2.25 + (passBlock / 100) * 1.15 + profile.olBlockBonusSec;
      return Math.max(75, Math.round(baseSec * 60));
    };

    const makeOL = (role: GameRole, yOffset: number, xOffset: number, p?: Player, fallbackNum = 65): GameEntity => ({
      x: losX + xOffset,
      y: centerY + yOffset,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: 1.85,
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
      blockTimer: getBlockDuration(p)
    });

    const ltEntity = makeOL('LT', -52, -12, ltPlayer, 72);
    const lgEntity = makeOL('LG', -26, -9, lgPlayer, 66);
    const cEntity = makeOL('C', 0, -8, cPlayer, 62);
    const rgEntity = makeOL('RG', 26, -9, rgPlayer, 68);
    const rtEntity = makeOL('RT', 52, -12, rtPlayer, 77);
    this.entities.push(ltEntity, lgEntity, cEntity, rgEntity, rtEntity);

    const qbX = losX - 4.4 * this.YARD_PX;
    const qbEntity: GameEntity = {
      x: qbX,
      y: centerY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: (2.68 + ((qbPlayer?.attributes.mobility || 72) / 100) * 0.82) * profile.offSpeedMult,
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
      hasGloves: false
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
          { x: Math.min(115 * this.YARD_PX, losX - 1.2 * this.YARD_PX), y: Math.min(this.FIELD_BOTTOM - 28, centerY + 86) },
          { x: Math.min(115 * this.YARD_PX, losX + 4.8 * this.YARD_PX), y: Math.min(this.FIELD_BOTTOM - 26, centerY + 112) },
          { x: Math.min(115 * this.YARD_PX, losX + 19 * this.YARD_PX), y: Math.min(this.FIELD_BOTTOM - 28, centerY + 96) }
        ]
      : undefined;

    const rbEntity: GameEntity = {
      x: losX - 6.6 * this.YARD_PX,
      y: centerY + 26,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: (2.98 + ((rbPlayer?.attributes.speed || 80) / 100) * 0.96) * profile.offSpeedMult,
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
      hasGloves: true,
      routeProgress: 0,
      routeWaypoints: rbFlareWaypoints,
      extendDirX: 1,
      extendDirY: 0
    };
    this.entities.push(rbEntity);

    const isRunPlay = this.state.selectedPlay.type === 'RUN' && !this.state.selectedPlay.isQbBootleg;
    const wrConfigs = [
      { y: centerY - 135, p: wr1, num: 18, type: 'TALL_LEAN' as const, role: 'WR' as const },
      { y: centerY + 135, p: wr2, num: 88, type: 'AGILE' as const, role: 'WR' as const },
      { y: centerY - 74, p: tePlayer, num: 85, type: 'POWER_BUILD' as const, role: 'TE' as const }
    ];

    wrConfigs.forEach((info, idx) => {
      const startX = losX - 8;
      const routeData = this.calculateRouteWaypoints(idx, losX, info.y, startX);
      this.entities.push({
        x: startX,
        y: info.y,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: (3.06 + ((info.p?.attributes.speed || 80) / 100) * 1.0) * profile.offSpeedMult,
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
        hasGloves: true,
        blockTimer: info.role === 'TE' && isRunPlay ? 110 : 0,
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

    const defSpeedMod = profile.defSpeedMult;

    const makeDL = (role: GameRole, yOffset: number, blockTarget: GameEntity, p?: Player, num = 99): GameEntity => {
      const rushRating = p?.attributes.passRush || 78;
      return {
        x: losX + 18,
        y: centerY + yOffset,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: (2.15 + (rushRating / 100) * 0.62) * defSpeedMod,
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
        hasHelmetStripe: false,
        hasGloves: true,
        blockTarget,
        shedTimer: Math.round(48 + Math.random() * 34),
        shedBurstTimer: 0,
        shedCooldown: 0
      };
    };

    const leEntity = makeDL('LE', -54, ltEntity, dl1, 99);
    const dt1Entity = makeDL('DT1', -18, cEntity, dl2, 92);
    const dt2Entity = makeDL('DT2', 20, rgEntity, dl2, 95);
    const reEntity = makeDL('RE', 54, rtEntity, dl1, 97);
    this.entities.push(leEntity, dt1Entity, dt2Entity, reEntity);

    const lbBlitz = Math.random() < profile.blitzChance;
    const mlbEntity: GameEntity = {
      x: losX + 4.1 * this.YARD_PX,
      y: centerY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: (2.94 + ((lb1?.attributes.speed || 80) / 100) * 0.88) * defSpeedMod,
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
      hasVisor: false,
      hasHelmetStripe: true,
      hasGloves: true,
      isBlitzing: lbBlitz,
      shedBurstTimer: 0,
      shedCooldown: 0
    };
    this.entities.push(mlbEntity);
    this.activeDefender = mlbEntity;

    this.entities.push({
      x: losX + 4.0 * this.YARD_PX,
      y: centerY - 135,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: (3.06 + ((cb1?.attributes.speed || 84) / 100) * 1.0) * defSpeedMod,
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
      hasVisor: false,
      hasHelmetStripe: true,
      hasGloves: true,
      shedBurstTimer: 0,
      shedCooldown: 0
    });

    this.entities.push({
      x: losX + 4.0 * this.YARD_PX,
      y: centerY + 135,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: (3.06 + ((cb2?.attributes.speed || 84) / 100) * 1.0) * defSpeedMod,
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
      hasVisor: false,
      hasHelmetStripe: true,
      hasGloves: true,
      shedBurstTimer: 0,
      shedCooldown: 0
    });

    this.entities.push({
      x: losX + 8.5 * this.YARD_PX,
      y: centerY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: (3.08 + ((s1?.attributes.speed || 84) / 100) * 1.0) * defSpeedMod,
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
      hasVisor: true,
      hasHelmetStripe: true,
      hasGloves: true,
      isBlitzing: !lbBlitz && Math.random() < profile.blitzChance * 0.25,
      shedBurstTimer: 0,
      shedCooldown: 0
    });

    const focusX = losX - this.canvas.width * 0.28;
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
        waypoints.push({ x: clampX(losX + 20 * this.YARD_PX), y: clampY(isTop ? startY + 110 : startY - 110) });
        waypoints.push({ x: clampX(losX + 38 * this.YARD_PX), y: clampY(isTop ? startY + 135 : startY - 135) });
        extendX = 0.96;
        extendY = isTop ? 0.18 : -0.18;
        break;
      case 'OUT': {
        const outY = clampY(isTop ? startY - 62 : startY + 62);
        waypoints.push({ x: clampX(losX + 7.5 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 11 * this.YARD_PX), y: outY });
        waypoints.push({ x: clampX(losX + 34 * this.YARD_PX), y: outY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'IN': {
        const inY = clampY(isTop ? startY + 95 : startY - 95);
        waypoints.push({ x: clampX(losX + 8.5 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 14 * this.YARD_PX), y: inY });
        waypoints.push({ x: clampX(losX + 35 * this.YARD_PX), y: clampY(inY + (isTop ? 25 : -25)) });
        extendX = 0.97;
        extendY = isTop ? 0.15 : -0.15;
        break;
      }
      case 'POST':
        waypoints.push({ x: clampX(losX + 9 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 32 * this.YARD_PX), y: centerY });
        waypoints.push({ x: clampX(losX + 48 * this.YARD_PX), y: clampY(centerY + (isTop ? 24 : -24)) });
        extendX = 0.98;
        extendY = 0;
        break;
      case 'CORNER': {
        const cornerY = isTop ? this.FIELD_TOP + 24 : this.FIELD_BOTTOM - 24;
        waypoints.push({ x: clampX(losX + 8.5 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 28 * this.YARD_PX), y: cornerY });
        waypoints.push({ x: clampX(losX + 44 * this.YARD_PX), y: cornerY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'CURL':
        waypoints.push({ x: clampX(losX + 11 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 9.2 * this.YARD_PX), y: clampY(startY + (isTop ? 12 : -12)) });
        waypoints.push({ x: clampX(losX + 34 * this.YARD_PX), y: clampY(startY + (isTop ? 45 : -45)) });
        extendX = 0.95;
        extendY = isTop ? 0.22 : -0.22;
        break;
      case 'HITCH':
        waypoints.push({ x: clampX(losX + 6 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 4.8 * this.YARD_PX), y: clampY(startY + (isTop ? 14 : -14)) });
        waypoints.push({ x: clampX(losX + 28 * this.YARD_PX), y: clampY(startY + (isTop ? 36 : -36)) });
        extendX = 0.98;
        extendY = isTop ? 0.14 : -0.14;
        break;
      case 'COMEBACK': {
        const sideY = clampY(isTop ? startY - 40 : startY + 40);
        waypoints.push({ x: clampX(losX + 14 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 11.5 * this.YARD_PX), y: sideY });
        waypoints.push({ x: clampX(losX + 36 * this.YARD_PX), y: sideY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'WHEEL': {
        const wheelY = isTop ? this.FIELD_TOP + 24 : this.FIELD_BOTTOM - 24;
        waypoints.push({ x: clampX(losX + 2.5 * this.YARD_PX), y: wheelY });
        waypoints.push({ x: clampX(losX + 18 * this.YARD_PX), y: wheelY });
        waypoints.push({ x: clampX(losX + 44 * this.YARD_PX), y: wheelY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'SEAM':
        waypoints.push({ x: clampX(losX + 6 * this.YARD_PX), y: clampY(startY + (isTop ? 24 : -24)) });
        waypoints.push({ x: clampX(losX + 44 * this.YARD_PX), y: clampY(startY + (isTop ? 24 : -24)) });
        extendX = 1;
        extendY = 0;
        break;
      case 'DRAG': {
        const dragTargetY = clampY(isTop ? centerY + 95 : centerY - 95);
        waypoints.push({ x: clampX(losX + 3.5 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 7.5 * this.YARD_PX), y: dragTargetY });
        waypoints.push({ x: clampX(losX + 28 * this.YARD_PX), y: clampY(dragTargetY + (isTop ? 18 : -18)) });
        extendX = 0.96;
        extendY = isTop ? 0.16 : -0.16;
        break;
      }
      case 'DIG': {
        const digY = clampY(isTop ? centerY + 60 : centerY - 60);
        waypoints.push({ x: clampX(losX + 12 * this.YARD_PX), y: startY });
        waypoints.push({ x: clampX(losX + 14.5 * this.YARD_PX), y: digY });
        waypoints.push({ x: clampX(losX + 38 * this.YARD_PX), y: digY });
        extendX = 0.98;
        extendY = isTop ? 0.12 : -0.12;
        break;
      }
      case 'FADE': {
        const fadeY = isTop ? this.FIELD_TOP + 22 : this.FIELD_BOTTOM - 22;
        waypoints.push({ x: clampX(losX + 5 * this.YARD_PX), y: fadeY });
        waypoints.push({ x: clampX(losX + 48 * this.YARD_PX), y: fadeY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'FLAT': {
        const flatY = isTop ? this.FIELD_TOP + 24 : this.FIELD_BOTTOM - 24;
        waypoints.push({ x: clampX(losX + 2.8 * this.YARD_PX), y: flatY });
        waypoints.push({ x: clampX(losX + 9 * this.YARD_PX), y: flatY });
        waypoints.push({ x: clampX(losX + 32 * this.YARD_PX), y: flatY });
        extendX = 1;
        extendY = 0;
        break;
      }
      case 'SCREEN': {
        const screenY = isTop ? this.FIELD_TOP + 26 : this.FIELD_BOTTOM - 26;
        waypoints.push({ x: clampX(losX - 0.6 * this.YARD_PX), y: clampY(startY + (isTop ? -12 : 12)) });
        waypoints.push({ x: clampX(losX + 1.5 * this.YARD_PX), y: screenY });
        waypoints.push({ x: clampX(losX + 28 * this.YARD_PX), y: screenY });
        extendX = 1;
        extendY = 0;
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
    let screenRatio = 0.25;
    if (this.ball.isAirborne) {
      focusX = this.ball.isFieldGoal
        ? this.ball.x + 120
        : this.ball.x + (this.ball.targetX - this.ball.x) * 0.32;
      screenRatio = 0.28;
    } else if (this.ball.carrier) {
      const behindLos = this.ball.carrier.role === 'QB' && this.ball.carrier.x <= (10 + this.state.lineOfScrimmage) * this.YARD_PX + 12;
      const lookAhead = behindLos ? 155 : 68;
      focusX = this.ball.carrier.x + lookAhead;
      screenRatio = behindLos ? 0.20 : 0.26;
    }
    const targetCamX = focusX - this.canvas.width * screenRatio;
    this.cameraX += (targetCamX - this.cameraX) * 0.14;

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

  public startPlay(fromPointerDrag = false) {
    if (this.state.phase !== 'PRE_PLAY') return;
    this.isDrawingCustomRoutes = false;
    this.state.isDrawingCustomRoutes = false;
    this.playPassReceiver = null;

    if (!this.isUserOffense()) {
      this.state.selectedPlay = this.pickCpuPlay();
      this.setupEntities();
      this.cpuRunPlay = this.state.selectedPlay.type === 'RUN';
      this.cpuThrowTimer = Math.round(62 + Math.random() * 62);
    }

    if (this.state.selectedPlay.id === 'special-fg') {
      if (!this.isUserOffense()) {
        // CPU automatic realistic FG attempt
        const los = this.state.lineOfScrimmage;
        const distYards = 100 - los + 17;
        const offTeam = this.getOffenseTeam();
        const kicker = offTeam.roster.find(p => p.position === 'K');
        const kickPower = kicker?.attributes.kickPower || 76;
        const maxDist = 40 + (kickPower / 100) * 26;
        const makeChance = distYards <= 35 ? 0.94 : distYards <= maxDist ? Math.max(0.45, 0.88 - (distYards - 35) * 0.022) : 0.12;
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
      this.state.phase = 'KICK_METER';
      this.kickMeterValue = 0;
      this.kickMeterDirection = 1;
      this.emitState();
      return;
    }

    if (this.state.selectedPlay.id === 'special-punt') {
      this.executePunt();
      return;
    }

    this.state.phase = 'PLAY_ACTIVE';
    this.state.playClock = 25;
    this.qbScrambling = false;
    this.handoffTimer = 0;
    this.handoffTargetRb = null;
    this.playActionFreezeTimer = 0;
    audio.playSnap();

    const playLower = this.state.selectedPlay.name.toLowerCase();
    const isPlayAction = this.state.selectedPlay.isQbBootleg || playLower.includes('action') || this.state.selectedPlay.id.includes('pa');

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
    } else if (this.isUserOffense() && !fromPointerDrag) {
      // Classic Retro Bowl 3-step auto dropback on PASS plays
      this.autoDropbackTimer = 26;
      if (isPlayAction) {
        this.playActionFreezeTimer = 18;
      }
    } else if (isPlayAction) {
      this.playActionFreezeTimer = 18;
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
    this.isAiming = false;
    this.aimAtMaxRange = false;
    this.activePointerId = null;
    this.qbScrambling = false;
    this.handoffTimer = 0;
    this.handoffTargetRb = null;
    this.playActionFreezeTimer = 0;
    this.ball.isAirborne = false;
    this.tackleResolveTimer = 0;
    this.qbArmStamina = 100;
    this.state.phase = 'PRE_PLAY';
    this.state.lastPlayResultText = 'TIMEOUT CALLED — STAMINA RESTORED!';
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
    const playTimeoutsLeft = isHome ? (this.state.homePlayTimeouts ?? 1) : (this.state.awayPlayTimeouts ?? 1);
    if (playTimeoutsLeft <= 0) return false;

    if (this.playTimeoutId) {
      clearTimeout(this.playTimeoutId);
      this.playTimeoutId = null;
    }

    if (isHome) this.state.homePlayTimeouts = playTimeoutsLeft - 1;
    else this.state.awayPlayTimeouts = playTimeoutsLeft - 1;

    this.isAiming = false;
    this.activePointerId = null;
    this.ball.isAirborne = false;
    this.tackleResolveTimer = 0;
    this.qbArmStamina = 100;
    this.state.phase = 'PRE_PLAY';
    this.setupEntities();

    this.drawnRoutes = {};
    this.drawingReceiverIdx = null;
    this.isDrawingCustomRoutes = true;
    this.state.isDrawingCustomRoutes = true;
    this.state.lastPlayResultText = 'PLAY A TIMEOUT — DRAW YOUR CUSTOM ROUTES!';
    this.setPaused(false);
    audio.playWhistle();
    this.emitState();
    return true;
  }

  public clearCustomRoutes() {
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
      id: 'play-timeout-custom',
      name: 'Play Timeout Custom',
      type: 'PASS',
      formation: 'SHOTGUN',
      description: 'Custom hand-drawn routes from Play A Timeout.',
      routes: baseRoutes.map(r => ({
        receiverIndex: r.receiverIndex,
        route: customWaypoints[r.receiverIndex] ? ('CUSTOM' as const) : r.route
      })),
      customWaypoints
    };

    this.isDrawingCustomRoutes = false;
    this.state.isDrawingCustomRoutes = false;
    this.drawingReceiverIdx = null;
    this.drawnRoutes = {};
    this.setupEntities();
    this.state.lastPlayResultText = 'CUSTOM ROUTE SET — SNAP WHEN READY!';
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
      this.state.phase = 'KICK_METER';
      this.kickMeterValue = 0;
      this.kickMeterDirection = 1;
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
    this.state.homeTimeouts = 3;
    this.state.awayTimeouts = 3;
    this.state.homePlayTimeouts = 1;
    this.state.awayPlayTimeouts = 1;
    this.state.possession = this.state.isUserHome ? 'AWAY' : 'HOME';
    this.state.down = 1;
    this.state.distance = 10;
    this.state.lineOfScrimmage = 25;
    this.state.firstDownLine = 35;
    this.state.lastPlayResultText = '3RD QUARTER KICKOFF — 1ST & 10';
    this.qbArmStamina = 100;
    this.state.phase = 'PRE_PLAY';
    this.setupEntities();
    this.emitState();
  }

  public handleKickMeterPress() {
    if (this.state.phase !== 'KICK_METER') return;

    audio.playFieldGoalKick();
    this.state.phase = 'PLAY_ACTIVE';

    const sweetSpot = 0.5;
    const accuracyDelta = Math.abs(this.kickMeterValue - sweetSpot);
    const los = this.state.lineOfScrimmage;
    const isPAT = this.state.extraPointMode === 'PAT';
    const distanceYards = isPAT ? 33 : 100 - los + 17;

    const offTeam = this.getOffenseTeam();
    const kicker = offTeam.roster.find(p => p.position === 'K');
    const kickPower = kicker?.attributes.kickPower || 75;

    const env = this.getEnv();
    const windRangeAdj = env.windAlongX * (env.windSpeedMph / 25) * 4.5 - env.rainIntensity * 2.5;
    const maxDistance = 38 + (kickPower / 100) * 30 + windRangeAdj;
    const windCurveY = env.windDirection * (env.windSpeedMph / 25) * (isPAT ? 12 : 24);
    const windAccuracyPenalty = (env.windSpeedMph / 25) * 0.045 + env.rainIntensity * 0.025;
    const effectiveAccuracyThreshold = Math.max(0.14, 0.24 - windAccuracyPenalty);
    const isGood = distanceYards <= maxDistance && accuracyDelta < effectiveAccuracyThreshold;

    const losX = (10 + los) * this.YARD_PX;
    const targetX = this.FIELD_WIDTH_YARDS * this.YARD_PX - 16;
    const centerY = (this.FIELD_TOP + this.FIELD_BOTTOM) / 2;
    const targetY =
      centerY +
      windCurveY +
      (accuracyDelta >= effectiveAccuracyThreshold ? (this.kickMeterValue > sweetSpot ? 62 : -62) : 0);

    this.ball.carrier = null;
    this.ball.startX = losX - 7 * this.YARD_PX;
    this.ball.startY = centerY;
    this.ball.x = this.ball.startX;
    this.ball.y = this.ball.startY;
    this.ball.z = 4;
    this.ball.isAirborne = true;
    this.ball.isFieldGoal = true;
    this.ball.passType = 'LOB';
    this.ball.targetX = targetX;
    this.ball.targetY = targetY;
    this.ball.flightProgress = 0;
    this.ball.flightDuration = 64;
    this.ball.rotAngle = 0;
    this.ball.spiralPhase = 0;
    this.ball.wobbleAmp = 0;
    this.ball.deflected = false;
    this.ball.trailHistory = [];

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
        this.state.lastPlayResultText = isPAT
          ? 'EXTRA POINT MISSED!'
          : `FIELD GOAL NO GOOD! (${distanceYards} YDS)`;
        if (kicker && !isPAT) {
          kicker.seasonStats.fgAttempts += 1;
          kicker.careerStats.fgAttempts += 1;
        }
      }

      this.state.extraPointMode = null;
      this.switchPossession(isGood || isPAT ? 25 : Math.max(20, los));
    }, 1500);
  }

  public executePunt() {
    audio.playFieldGoalKick();
    this.state.phase = 'PLAY_ACTIVE';
    const offTeam = this.getOffenseTeam();
    const env = this.getEnv();
    const punter = offTeam.roster.find(p => p.position === 'P') || offTeam.roster.find(p => p.position === 'K');
    const windPuntAdj = Math.round(env.windAlongX * (env.windSpeedMph / 25) * 7 - env.rainIntensity * 3);
    const puntYards = Math.round(38 + ((punter?.attributes.kickPower || 75) / 100) * 16 + windPuntAdj + (Math.random() * 8 - 4));

    if (punter) {
      punter.seasonStats.punts += 1;
      punter.careerStats.punts += 1;
      punter.seasonStats.puntYards += puntYards;
      punter.careerStats.puntYards += puntYards;
    }

    const newOpponentYard = Math.max(10, Math.min(80, 100 - (this.state.lineOfScrimmage + puntYards)));
    this.state.lastPlayResultText = `PUNT DOWNFIELD FOR ${puntYards} YARDS!`;
    this.addFloatingText((10 + this.state.lineOfScrimmage) * this.YARD_PX, 220, `${puntYards} YD PUNT`, '#38bdf8');
    this.emitState();

    this.scheduleNext(() => {
      audio.playWhistle();
      this.switchPossession(newOpponentYard);
    }, 1100);
  }

  public throwToReceiver(receiverIdx: number, passType: 'BULLET' | 'NORMAL' | 'LOB' = 'NORMAL') {
    const qb = this.entities.find(e => e.role === 'QB' && e.hasBall);
    const wr = this.entities.find(e => e.team === 'OFFENSE' && e.receiverIdx === receiverIdx);
    if (!qb || !wr || this.state.phase !== 'PLAY_ACTIVE') return;

    const leadFrames = passType === 'BULLET' ? 14 : passType === 'LOB' ? 28 : 20;
    const leadX = Math.min(115 * this.YARD_PX, wr.x + wr.vx * leadFrames);
    const leadY = Math.max(this.FIELD_TOP + 16, Math.min(this.FIELD_BOTTOM - 16, wr.y + wr.vy * leadFrames));
    this.ball.intendedReceiver = wr;
    this.throwBall(leadX, leadY, passType, wr);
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
    if (qb.x > losX + 18) {
      this.addFloatingText(qb.x, qb.y - 24, 'PAST LOS!', '#fb7185');
      return;
    }

    audio.playThrow();
    qb.hasBall = false;
    qb.throwAnimTimer = 18;
    qb.facing = targetX >= qb.x ? 1 : -1;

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

    // Always resolve an intended catcher near the throw target so throwing away from receivers makes the closest receiver sprint for it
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

    // Realistic QB pocket-pressure, throwing-on-the-run, wind & arm-fatigue accuracy
    const accStat = qb.playerRef?.attributes.throwAccuracy ?? 78;
    const nearestRusher = Math.min(
      999,
      ...this.entities
        .filter(e => e.team === 'DEFENSE' && e.knockdownTimer === 0)
        .map(d => Math.hypot(d.x - qb.x, d.y - qb.y))
    );
    const underPressure = nearestRusher < 38;
    const onTheRun = Math.hypot(qb.vx, qb.vy) > 1.05;
    const lowArmStamina = this.qbArmStamina < 72;
    if ((underPressure || onTheRun || lowArmStamina) && accStat < 95) {
      const pressureMult = underPressure ? 1.1 : onTheRun ? 0.65 : 0.45;
      const distanceScale = Math.min(1.45, Math.max(0.6, rawDist / 300));
      const accFactor = Math.max(0.15, (97 - accStat) / 52);
      const jitter = Math.min(28, 16 * pressureMult * distanceScale * accFactor);
      clampedTargetX = Math.max(qb.x + 12, Math.min(this.FIELD_WIDTH_YARDS * this.YARD_PX - 12, clampedTargetX + (Math.random() - 0.5) * jitter));
      clampedTargetY = Math.max(this.FIELD_TOP + 12, Math.min(this.FIELD_BOTTOM - 12, clampedTargetY + (Math.random() - 0.5) * jitter));
      if (underPressure && Math.random() < 0.55) {
        this.addFloatingText(qb.x, qb.y - 36, 'UNDER PRESSURE!', '#fb923c');
      } else if (onTheRun && Math.random() < 0.35) {
        this.addFloatingText(qb.x, qb.y - 36, 'THROW ON RUN', '#fde047');
      }
    }

    // Wind & snow initial crosswind drift on deep throws (aerodynamic mid-flight drift handles curve)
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
    } else {
      this.ball.passType = distYards < 12 ? 'BULLET' : distYards > 22 ? 'LOB' : 'NORMAL';
    }

    // Set true aerodynamic spiral RPM & realistic wobble on pressured / wet-ball throws
    const throwVelX = this.ball.targetX - qb.x;
    const throwVelY = this.ball.targetY - qb.y;
    this.ball.rotAngle = Math.atan2(throwVelY, throwVelX);
    this.ball.spiralPhase = 0;
    this.ball.spiralRate = this.ball.passType === 'BULLET' ? 0.56 : this.ball.passType === 'LOB' ? 0.34 : 0.45;
    const backfootThrow = qb.vx < -0.9;
    const wetGripPenalty = env.rainIntensity * (this.state.ballStyle === 'SNOW_GRIP' ? 0.05 : 0.12);
    const wobbleBase = (underPressure ? 0.24 : 0) + (onTheRun || backfootThrow ? 0.14 : 0) + wetGripPenalty;
    const poiseReduction = Math.max(0.25, (104 - accStat) / 45);
    this.ball.wobbleAmp = Math.min(0.45, wobbleBase * poiseReduction);

    const armDrain = distYards >= 36 ? 6 : distYards >= 20 ? 4 : 2;
    this.qbArmStamina = Math.max(55, this.qbArmStamina - armDrain);
    qb.stamina = this.qbArmStamina;

    if (hitMaxLimit) {
      this.addFloatingText(qb.x, qb.y - 26, `MAX ARM: ${Math.round(maxRangePx / this.YARD_PX)} YD`, '#f97316');
    }

    const throwAttr = qb.playerRef?.attributes.throwPower || 78;
    const armBoost = 0.90 + (throwAttr / 100) * 0.18;
    const rainDragFactor = 1 - env.rainIntensity * 0.055;
    const windSpeedAdj = 1 + env.windAlongX * (env.windSpeedMph / 25) * 0.05;
    const baseSpeed = (this.ball.passType === 'BULLET' ? 13.0 : this.ball.passType === 'LOB' ? 8.5 : 10.7) * armBoost * rainDragFactor * windSpeedAdj;
    this.ball.flightDuration = Math.max(17, Math.round(dist / baseSpeed));

    if (qb.playerRef) {
      qb.playerRef.seasonStats.passAttempts += 1;
      qb.playerRef.careerStats.passAttempts += 1;
    }
  }

  private scheduleNext(fn: () => void, ms: number) {
    if (this.playTimeoutId) clearTimeout(this.playTimeoutId);
    this.playTimeoutId = window.setTimeout(() => {
      this.playTimeoutId = null;
      fn();
    }, ms);
  }

  private switchPossession(startYard = 25) {
    this.state.possession = this.state.possession === 'HOME' ? 'AWAY' : 'HOME';
    this.state.down = 1;
    this.state.distance = 10;
    this.state.lineOfScrimmage = startYard;
    this.state.firstDownLine = Math.min(100, startYard + 10);
    this.state.extraPointMode = null;
    this.state.selectedPlay = PLAYBOOK[0];
    this.playPassReceiver = null;
    this.qbArmStamina = 100;
    this.state.phase = 'PRE_PLAY';
    this.setupEntities();
    this.emitState();
  }

  public endPlay(
    result: 'TACKLE' | 'TOUCHDOWN' | 'INCOMPLETE' | 'INTERCEPTION' | 'FIRST_DOWN',
    yardsGained = 0
  ) {
    if (this.state.phase !== 'PLAY_ACTIVE') return;
    this.state.phase = result;
    this.ball.isAirborne = false;
    this.isAiming = false;
    this.tackleResolveTimer = 0;

    const isTwoPt = this.state.extraPointMode === 'TWO_PT';

    if (!this.state.teamStats) {
      this.state.teamStats = { userYards: 0, cpuYards: 0, userFirstDowns: 0, cpuFirstDowns: 0, userTurnovers: 0, cpuTurnovers: 0 };
    }
    const userOnOffense = this.isUserOffense();

    if (result === 'TOUCHDOWN') {
      this.screenShake = 12;
      this.crowdExcitement = 1.0;

      const scorer = this.ball.carrier || this.playPassReceiver;
      const scorerScreenX = scorer ? scorer.x - this.cameraX : this.canvas.width * 0.78;
      const scorerScreenY = scorer ? scorer.y : this.canvas.height * 0.5;
      const xPct = Math.max(10, Math.min(90, (scorerScreenX / Math.max(1, this.canvas.width)) * 100));
      const yPct = Math.max(18, Math.min(82, (scorerScreenY / Math.max(1, this.canvas.height)) * 100));
      const offColors = this.getOffenseTeam().colors;
      const tdYards = isTwoPt ? 2 : Math.max(1, 100 - this.state.lineOfScrimmage);

      const celebrationPool: ('SPIKE' | 'BACKFLIP' | 'GRIDDY' | 'FLEX' | 'SKY_POINT')[] = [
        'SPIKE', 'BACKFLIP', 'GRIDDY', 'FLEX', 'SKY_POINT'
      ];
      const chosenMove = celebrationPool[((scorer?.jerseyNumber ?? 10) + tdYards + Math.floor(Math.random() * 5)) % celebrationPool.length];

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
        playerName: scorer?.playerRef ? `${scorer.playerRef.firstName.charAt(0)}. ${scorer.playerRef.lastName}` : scorer?.role || 'TD',
        jerseyNumber: scorer?.jerseyNumber ?? 88,
        position: scorer?.playerRef?.position || scorer?.role || 'WR',
        xPct,
        yPct,
        isTwoPt,
        yards: tdYards,
        celebrationMove: chosenMove,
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
        this.emitState();
        this.scheduleNext(() => this.switchPossession(25), 2100);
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

      this.emitState();

      this.scheduleNext(() => {
        if (this.isUserOffense()) {
          this.state.phase = 'EXTRA_POINT_CHOICE';
          this.emitState();
        } else {
          if (isHome) this.state.homeScore += 1;
          else this.state.awayScore += 1;
          audio.playFieldGoalGood();
          this.state.lastPlayResultText = 'CPU EXTRA POINT GOOD (+1)';
          this.switchPossession(25);
        }
      }, 2100);
      return;
    }

    if (isTwoPt) {
      audio.playWhistle();
      this.state.lastPlayResultText = '2-POINT CONVERSION FAILED!';
      this.state.extraPointMode = null;
      this.emitState();
      this.scheduleNext(() => this.switchPossession(25), 1700);
      return;
    }

    if (result === 'INTERCEPTION') {
      if (userOnOffense) this.state.teamStats.userTurnovers += 1;
      else this.state.teamStats.cpuTurnovers += 1;
      audio.playInterception();
      this.screenShake = 9;
      this.crowdExcitement = 0.85;
      this.state.lastPlayResultText = 'INTERCEPTED BY THE DEFENSE!';
      this.addFloatingText(this.ball.x, this.ball.y - 24, 'INTERCEPTED!', '#f43f5e');
      const qb = this.entities.find(e => e.role === 'QB');
      if (qb?.playerRef) {
        qb.playerRef.seasonStats.interceptionsThrown += 1;
        qb.playerRef.careerStats.interceptionsThrown += 1;
      }
      if (this.interceptorRef?.playerRef) {
        this.interceptorRef.playerRef.seasonStats.interceptions += 1;
        this.interceptorRef.playerRef.careerStats.interceptions += 1;
      }
      this.emitState();
      this.scheduleNext(() => {
        const intYard = Math.max(15, Math.min(85, 100 - Math.round(this.ball.x / this.YARD_PX - 10)));
        this.switchPossession(intYard);
      }, 1900);
      return;
    }

    if (result === 'INCOMPLETE') {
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

    if (this.tacklerRef?.playerRef) {
      this.tacklerRef.playerRef.seasonStats.tackles += 1;
      this.tacklerRef.playerRef.careerStats.tackles += 1;
      if (yardsGained < 0) {
        this.tacklerRef.playerRef.seasonStats.tacklesForLoss += 1;
        this.tacklerRef.playerRef.careerStats.tacklesForLoss += 1;
        if (this.ball.carrier?.role === 'QB') {
          this.tacklerRef.playerRef.seasonStats.sacks += 1;
          this.tacklerRef.playerRef.careerStats.sacks += 1;
        }
      }
    }
    if (yardsGained < 0) {
      this.addFloatingText(this.ball.carrier?.x || this.ball.x, (this.ball.carrier?.y || this.ball.y) - 24, `LOSS ${Math.abs(yardsGained)} YDS`, '#fb7185');
    } else if (yardsGained >= 10) {
      this.addFloatingText(this.ball.carrier?.x || this.ball.x, (this.ball.carrier?.y || this.ball.y) - 24, `+${yardsGained} YDS!`, '#4ade80');
      this.crowdExcitement = Math.min(1, this.crowdExcitement + 0.35);
    }
    this.advanceDown(yardsGained);
  }

  private advanceDown(yardsGained: number) {
    const newLine = Math.max(1, Math.min(99, this.state.lineOfScrimmage + yardsGained));
    const yardsAdvanced = newLine - this.state.lineOfScrimmage;
    this.state.lineOfScrimmage = newLine;

    if (newLine >= this.state.firstDownLine) {
      if (!this.state.teamStats) {
        this.state.teamStats = { userYards: 0, cpuYards: 0, userFirstDowns: 0, cpuFirstDowns: 0, userTurnovers: 0, cpuTurnovers: 0 };
      }
      if (this.isUserOffense()) this.state.teamStats.userFirstDowns += 1;
      else this.state.teamStats.cpuFirstDowns += 1;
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
      this.state.down += 1;
      this.state.distance = Math.max(1, this.state.distance - yardsAdvanced);
      this.state.lastPlayResultText =
        yardsAdvanced > 0
          ? `GAIN OF ${yardsAdvanced} YARDS`
          : yardsAdvanced < 0
            ? `SACK / LOSS OF ${Math.abs(yardsAdvanced)} YARDS`
            : 'NO GAIN ON THE PLAY';

      if (this.state.down > 4) {
        audio.playWhistle();
        this.state.lastPlayResultText = 'TURNOVER ON DOWNS!';
        this.emitState();
        this.scheduleNext(() => {
          this.switchPossession(Math.max(1, Math.min(99, 100 - newLine)));
        }, 1700);
        return;
      }
    }

    this.state.timeRemaining = Math.max(0, this.state.timeRemaining - 12);
    if (this.checkClockEnd()) return;

    this.emitState();
    this.scheduleNext(() => {
      this.state.phase = 'PRE_PLAY';
      this.setupEntities();
      this.emitState();
    }, 1250);
  }

  private checkClockEnd(): boolean {
    if (this.state.timeRemaining > 0) return false;

    if (this.state.quarter === 2) {
      this.state.phase = 'HALFTIME';
      this.state.lastPlayResultText = 'HALFTIME!';
      this.emitState();
      return true;
    } else if (this.state.quarter >= 4) {
      if (this.state.homeScore === this.state.awayScore && this.state.quarter === 4) {
        this.state.quarter = 5;
        this.state.timeRemaining = this.state.quarterLengthMin * 60;
        this.state.lastPlayResultText = 'OVERTIME! TIE GAME!';
        return false;
      }
      // Credit games played for active non-benched healthy players on both teams
      for (const t of [this.state.homeTeam, this.state.awayTeam]) {
        const activePlayers = t.roster.filter(p => !p.isBenched && !p.injuryStatus);
        const gamePool = activePlayers.length >= 11 ? activePlayers : t.roster.filter(p => !p.injuryStatus);
        for (const p of gamePool.slice(0, 22)) {
          p.seasonStats.games += 1;
          p.careerStats.games += 1;
        }
      }
      this.state.phase = 'GAME_OVER';
      this.state.lastPlayResultText = 'FINAL WHISTLE — GAME OVER!';
      audio.playTouchdownFanfare();
      this.emitState();
      return true;
    } else {
      this.state.quarter += 1;
      this.state.timeRemaining = this.state.quarterLengthMin * 60;
      this.state.lastPlayResultText = `START OF QUARTER ${this.state.quarter}`;
      return false;
    }
  }

  private updateVerticalPhysics(entity: GameEntity) {
    if (entity.z > 0 || entity.vz !== 0) {
      entity.z += entity.vz;
      entity.vz -= 0.42;
      if (entity.z <= 0) {
        entity.z = 0;
        entity.vz = 0;
      }
    }
  }

  // --- GAMEPLAY UPDATE LOOP ---
  public update(dt: number) {
    if (this.isPaused) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    this.crowdPulse += safeDt * (2 + this.crowdExcitement * 7);
    this.crowdExcitement = Math.max(0.25, this.crowdExcitement - safeDt * 0.08);
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - safeDt * 28);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += 0.12;
      pt.life--;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 0.7;
      ft.life--;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    if (this.state.phase === 'KICK_METER') {
      this.kickMeterValue += this.kickMeterSpeed * this.kickMeterDirection;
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
      this.cameraFlashes[i].life--;
      if (this.cameraFlashes[i].life <= 0) this.cameraFlashes.splice(i, 1);
    }

    if (this.spikedBall && this.spikedBall.active) {
      this.spikedBall.x += this.spikedBall.vx;
      this.spikedBall.y += this.spikedBall.vy;
      this.spikedBall.z += this.spikedBall.vz;
      this.spikedBall.vz -= 0.46;
      this.spikedBall.rot += 0.34;
      if (this.spikedBall.z <= 0) {
        this.spikedBall.z = 0;
        if (Math.abs(this.spikedBall.vz) > 1.2) {
          this.spikedBall.vz = Math.abs(this.spikedBall.vz) * 0.56;
          this.spikedBall.vx *= 0.85;
          this.spikedBall.vy *= 0.85;
          this.spawnTurfBurst(this.spikedBall.x, this.spikedBall.y, '#facc15');
        } else {
          this.spikedBall.vz = 0;
          this.spikedBall.vx *= 0.8;
          this.spikedBall.vy *= 0.8;
        }
      }
    }

    // Advance micro-celebrations (First Down fist pump / TD choreography)
    for (const ent of this.entities) {
      if (!ent.celebrationType) continue;
      ent.celebrationTimer = (ent.celebrationTimer || 0) + 1;
      const t = ent.celebrationTimer;

      if (this.state.phase === 'TOUCHDOWN') {
        if (ent.celebrationType === 'BACKFLIP') {
          if (t === 6 && ent.z === 0) {
            ent.vz = 6.4;
            ent.z = 1;
          }
          if (t >= 6 && t <= 38) {
            ent.celebrationPitch = -((t - 6) / 32) * Math.PI * 2;
          } else {
            ent.celebrationPitch = 0;
          }
          if (t === 40) {
            this.spawnTurfBurst(ent.x, ent.y + 8, '#facc15');
          }
        } else if (ent.celebrationType === 'SPIKE') {
          if (t === 16) {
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
          } else if (t > 24 && t % 18 === 0 && ent.z === 0) {
            ent.vz = 3.2;
            ent.z = 1;
          }
        } else if (ent.celebrationType === 'GRIDDY') {
          ent.x = Math.min(118.5 * this.YARD_PX, Math.max(10.5 * this.YARD_PX, ent.x + Math.cos(t * 0.24) * 1.05));
          ent.y = Math.max(this.FIELD_TOP + 16, Math.min(this.FIELD_BOTTOM - 16, ent.y + Math.sin(t * 0.34) * 0.75));
          ent.animFrame += 0.34;
        } else if (ent.celebrationType === 'FLEX' || ent.celebrationType === 'SKY_POINT') {
          if (t % 24 === 8 && ent.z === 0) {
            ent.vz = 2.8;
            ent.z = 1;
          }
        } else if (ent.celebrationType === 'TEAMMATE_CHEER') {
          const tx = ent.celebrationTargetX ?? ent.x;
          const ty = ent.celebrationTargetY ?? ent.y;
          const dx = tx - ent.x;
          const dy = ty - ent.y;
          const d = Math.hypot(dx, dy);
          if (d > 8) {
            ent.x += (dx / d) * 3.1;
            ent.y += (dy / d) * 3.1;
            ent.facing = dx >= 0 ? 1 : -1;
            ent.animFrame += 0.24;
          } else if (ent.z === 0 && t % 16 === 0) {
            ent.vz = 3.6;
            ent.z = 1;
          }
        }
      }
    }

    if (this.state.phase === 'TOUCHDOWN') {
      if (Math.random() < 0.28) {
        this.cameraFlashes.push({
          x: this.cameraX + 30 + Math.random() * Math.max(200, this.canvas.width - 60),
          y: 12 + Math.random() * 26,
          life: 10 + Math.random() * 10,
          maxLife: 20
        });
      }
      for (const ent of this.entities) {
        this.updateVerticalPhysics(ent);
      }
      this.centerCamera();
    }

    if (this.state.phase !== 'PLAY_ACTIVE') return;

    // Live tackle tumble resolution (~0.32s kinetic tackle slide before whistle)
    if (this.tackleResolveTimer > 0) {
      this.tackleResolveTimer--;
      const carrier = this.entities.find(e => e.hasBall);
      if (carrier) {
        carrier.x += carrier.vx;
        carrier.y += carrier.vy;
        carrier.vx *= 0.85;
        carrier.vy *= 0.85;
        this.updateVerticalPhysics(carrier);
      }
      if (this.tacklerRef) {
        this.tacklerRef.x += this.tacklerRef.vx;
        this.tacklerRef.y += this.tacklerRef.vy;
        this.tacklerRef.vx *= 0.85;
        this.tacklerRef.vy *= 0.85;
        this.updateVerticalPhysics(this.tacklerRef);
      }
      if (this.tackleResolveTimer === 0) {
        this.endPlay('TACKLE', this.pendingTackleYards);
      }
      return;
    }

    // Live Clock
    this.clockAccumulator += safeDt;
    if (this.clockAccumulator >= 1) {
      this.clockAccumulator -= 1;
      this.state.timeRemaining = Math.max(0, this.state.timeRemaining - 1);
      if (this.state.timeRemaining <= 0 && !this.ball.isAirborne) {
        if (this.checkClockEnd()) return;
      }
    }

    if (this.isAiming) {
      this.aimHoldTime += safeDt;
      this.recomputePullBackTarget();
    }

    if (this.playActionFreezeTimer > 0) {
      this.playActionFreezeTimer--;
    }

    // Realistic QB-to-RB handoff mesh animation before RB bursts into the run lane
    if (this.handoffTimer > 0) {
      this.handoffTimer--;
      const qbEnt = this.entities.find(e => e.role === 'QB');
      const rbEnt = this.handoffTargetRb;
      if (qbEnt && rbEnt) {
        const laneY = this.state.selectedPlay.isRunLeft ? -1.4 : this.state.selectedPlay.isRunInside ? 0 : 1.4;
        qbEnt.vx = -0.65;
        qbEnt.vy = laneY * 0.35;
        rbEnt.vx = 2.05;
        rbEnt.vy = laneY * 0.7;
        rbEnt.animFrame += 0.16;
        if (this.handoffTimer === 0) {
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

    // 1. Update Ball Flight (True Parabolic Spiral + Mid-Flight Line/Coverage Interception & Deflection Physics)
    if (this.ball.isAirborne) {
      this.ball.flightProgress++;
      const t = Math.min(1, this.ball.flightProgress / this.ball.flightDuration);

      const peakZ = this.ball.isFieldGoal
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
        const crossDrift = env.windDirection * (env.windSpeedMph / 25) * 0.34 * loftFactor;
        const axialDrift = env.windAlongX * (env.windSpeedMph / 25) * 0.22 * loftFactor;
        this.ball.targetY = Math.max(this.FIELD_TOP + 6, Math.min(this.FIELD_BOTTOM - 6, this.ball.targetY + crossDrift));
        if (!this.ball.isFieldGoal) {
          this.ball.targetX = Math.max(this.ball.startX + 12, Math.min(this.FIELD_WIDTH_YARDS * this.YARD_PX - 10, this.ball.targetX + axialDrift));
        }
      }

      this.ball.x = this.ball.startX + (this.ball.targetX - this.ball.startX) * t;
      this.ball.y = this.ball.startY + (this.ball.targetY - this.ball.startY) * t;

      this.ball.trailHistory.push({ x: this.ball.x, y: this.ball.y, z: this.ball.z });
      if (this.ball.trailHistory.length > 9) {
        this.ball.trailHistory.shift();
      }

      if (this.ball.isFieldGoal) {
        // Kicked footballs tumble end-over-end
        this.ball.rotAngle += 0.28;
      } else {
        // Thrown footballs fly nose-first along parabolic tangent while spiraling on longitudinal axis
        const dX = this.ball.targetX - this.ball.startX;
        const dY = this.ball.targetY - this.ball.startY;
        const dZdt = Math.PI * peakZ * Math.cos(t * Math.PI);
        const tangentAngle = Math.atan2(dY - dZdt, Math.max(10, dX));
        this.ball.spiralPhase = (this.ball.spiralPhase + this.ball.spiralRate) % (Math.PI * 2);
        const wobble = this.ball.wobbleAmp > 0.01 ? Math.sin(this.ball.spiralPhase * 0.45) * this.ball.wobbleAmp : 0;
        this.ball.rotAngle = tangentAngle + wobble;
      }

      // Mid-flight defensive bat-down at line or undercut pick in throwing lane
      if (!this.ball.isFieldGoal && !this.ball.deflected && t >= 0.14 && t <= 0.84) {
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
        } else if (t > 0.34 && t <= 0.84 && this.ball.z <= 23) {
          for (const def of this.entities) {
            if (def.team === 'DEFENSE' && !['LE', 'DT1', 'DT2', 'RE'].includes(def.role) && def.knockdownTimer === 0) {
              const reachZ = 21 + (def.z > 0 ? 10 : 0);
              if (this.ball.z <= reachZ && Math.hypot(def.x - this.ball.x, def.y - this.ball.y) < 13.5) {
                this.ball.deflected = true;
                const cov = def.playerRef?.attributes.coverage ?? 78;
                const awr = def.playerRef?.attributes.awareness ?? 78;
                const playChance = Math.max(0.28, Math.min(0.76, 0.42 + ((cov + awr) / 2 - 78) * 0.01));
                if (Math.random() < playChance) {
                  def.vz = Math.max(def.vz, 4.4);
                  def.z = Math.max(def.z, 1);
                  const pickChance = 0.32 + Math.max(0, (cov - 78) * 0.008);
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
      if (t >= 0.86 && t < 1 && !this.ball.isFieldGoal) {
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

      if (t >= 1 && !this.ball.isFieldGoal) {
        this.ball.z = 0;
        this.resolvePassLanding();
        return;
      }
    }

    // 2. Smart CPU Offense Quarterback AI
    if (!this.isUserOffense() && !this.cpuRunPlay && !this.ball.isAirborne) {
      const cpuQb = this.entities.find(e => e.role === 'QB' && e.hasBall);
      if (cpuQb) {
        this.cpuThrowTimer--;
        const nearestRusherDist = Math.min(
          999,
          ...this.entities
            .filter(d => d.team === 'DEFENSE')
            .map(d => Math.hypot(d.x - cpuQb.x, d.y - cpuQb.y))
        );

        if (this.cpuThrowTimer > 42 && nearestRusherDist > 58) {
          cpuQb.vx += (-0.65 - cpuQb.vx) * 0.25;
          cpuQb.animFrame += 0.1;
        }

        if (this.cpuThrowTimer <= 0 || (nearestRusherDist < 46 && this.cpuThrowTimer < 72)) {
          const wrs = this.entities.filter(e => e.team === 'OFFENSE' && e.receiverIdx !== undefined);
          const defenders = this.entities.filter(e => e.team === 'DEFENSE');
          let bestPick: GameEntity | null = null;
          let bestScore = -999;

          for (const wr of wrs) {
            const closestDef = Math.min(999, ...defenders.map(d => Math.hypot(d.x - wr.x, d.y - wr.y)));
            const distFromQb = Math.hypot(wr.x - cpuQb.x, wr.y - cpuQb.y);
            const inRangeBonus = distFromQb <= this.getMaxThrowRangePx(cpuQb) ? 40 : -120;
            const score = closestDef + (wr.x - cpuQb.x) * 0.14 + inRangeBonus + (Math.random() * 18 - 9);
            if (score > bestScore) {
              bestScore = score;
              bestPick = wr;
            }
          }

          if (bestPick) {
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
    const isRunPlay = this.state.selectedPlay.type === 'RUN' && !this.state.selectedPlay.isQbBootleg;

    const activeBlockers = this.entities.filter(
      e => ['LT', 'LG', 'C', 'RG', 'RT'].includes(e.role) || (e.role === 'TE' && isRunPlay && (e.blockTimer || 0) > 0)
    );
    const allDefenders = this.entities.filter(e => e.team === 'DEFENSE');

    for (const blk of activeBlockers) {
      if (blk.knockdownTimer > 0) {
        blk.knockdownTimer--;
        blk.vx *= 0.8;
        blk.vy *= 0.8;
        blk.x += blk.vx;
        blk.y += blk.vy;
        continue;
      }

      blk.isBlocked = false;
      if ((blk.blockTimer || 0) > 0) {
        // Check for any threatening defender right in front of or near this blocker (including activeDefender!)
        let threat: GameEntity | null = null;
        let threatDist = 34;
        for (const def of allDefenders) {
          if (def.knockdownTimer > 0 || (def.shedBurstTimer || 0) > 0) continue;
          const d = Math.hypot(def.x - blk.x, def.y - blk.y);
          if (d < threatDist) {
            threatDist = d;
            threat = def;
          }
        }

        if (threat && (!this.ball.isAirborne || isRunPlay)) {
          // Square up and mirror the incoming rusher / user defender!
          const desiredX = threat.x - 10;
          const desiredY = threat.y;
          blk.vx += ((desiredX - blk.x) * 0.22 - blk.vx) * 0.45;
          blk.vy += ((desiredY - blk.y) * 0.25 - blk.vy) * 0.45;
          blk.vx = Math.max(-1.4, Math.min(1.4, blk.vx));
          blk.vy = Math.max(-1.6, Math.min(1.6, blk.vy));
          blk.x += blk.vx;
          blk.y += blk.vy;
          blk.animFrame += 0.16;

          // Physical blocking contact: hold & push back defender if they try to run through!
          if (threatDist < 22) {
            const wasBlocked = threat.isBlocked;
            threat.isBlocked = true;
            if (!wasBlocked && threat === this.activeDefender && Math.random() < 0.45) {
              this.addFloatingText(blk.x, blk.y - 22, 'BLOCKED!', '#f59e0b');
            }
            const pushAngleY = threat.y - blk.y;
            const sep = Math.max(1, Math.hypot(threat.x - blk.x, pushAngleY));
            const minPadDist = 17;
            if (sep < minPadDist) {
              threat.x = blk.x + ((threat.x - blk.x) / sep) * minPadDist;
              threat.y = blk.y + (pushAngleY / sep) * minPadDist;
            }
            // Counter pushback based on passBlock / runBlock strength
            const blkAttr = isRunPlay
              ? (blk.playerRef?.attributes.runBlock || 76)
              : (blk.playerRef?.attributes.passBlock || 76);
            const holdStrength = 0.22 + (blkAttr / 100) * 0.28;
            threat.vx *= 1 - holdStrength;
            threat.vy *= 0.72;
            threat.x += 0.35 * (isRunPlay ? 1 : profile.olBlockBonusSec >= 0 ? 1 : 0.6);
          }
        } else if (isRunPlay) {
          const laneShift = this.state.selectedPlay.isRunLeft ? -0.45 : this.state.selectedPlay.isRunInside ? 0 : 0.45;
          blk.vx = 0.55;
          blk.vy = laneShift;
          blk.x += blk.vx;
          blk.y += blk.vy;
          blk.animFrame += 0.14;
        } else if (qb && !this.ball.isAirborne && qb.hasBall) {
          blk.vx = -0.14 * profile.passRushFactor;
          blk.x += blk.vx;
        }

        blk.blockTimer = Math.max(0, (blk.blockTimer || 0) - 1);
        blk.animFrame += 0.1;
      }
    }

    // 4. Defensive AI (Natural Pursuit, Realistic Airborne Reaction, & User Control)
    const flightRatio = this.ball.isAirborne
      ? this.ball.flightProgress / Math.max(1, this.ball.flightDuration)
      : 0;
    const intendedWrIdx = this.ball.intendedReceiver?.receiverIdx;

    for (const def of allDefenders) {
      if (def.jukeCooldown > 0) def.jukeCooldown--;
      if (def.hurdleCooldown > 0) def.hurdleCooldown--;
      if ((def.shedBurstTimer || 0) > 0) def.shedBurstTimer = (def.shedBurstTimer || 0) - 1;
      if ((def.shedCooldown || 0) > 0) def.shedCooldown = (def.shedCooldown || 0) - 1;

      if (def.knockdownTimer > 0) {
        def.knockdownTimer--;
        def.vx *= 0.82;
        def.vy *= 0.82;
        def.x += def.vx;
        def.y += def.vy;
        this.updateVerticalPhysics(def);
        continue;
      }
      if (def.diveTimer > 0) {
        def.diveTimer--;
        if (def.diveTimer === 0) {
          def.isDiving = false;
          def.knockdownTimer = 16;
        }
        def.x += def.vx;
        def.y += def.vy;
        def.vx *= 0.94;
        def.vy *= 0.94;
        this.updateVerticalPhysics(def);
        continue;
      }

      this.updateVerticalPhysics(def);

      // User controls active defender when on defense
      if (!this.isUserOffense() && def === this.activeDefender) {
        const activelySteering = this.handleUserDefenderMovement(def);
        def.x += def.vx;
        def.y += def.vy;
        def.y = Math.max(this.FIELD_TOP + 8, Math.min(this.FIELD_BOTTOM - 8, def.y));
        if (!activelySteering) {
          def.vx *= 0.84;
          def.vy *= 0.84;
        }
        def.isBlocked = false;
        continue;
      }

      def.isBlocked = false;
      const isDLine = ['LE', 'DT1', 'DT2', 'RE'].includes(def.role);

      if (this.ball.isAirborne) {
        const distToTarget = Math.hypot(this.ball.targetX - def.x, this.ball.targetY - def.y);
        const isCoveringTarget =
          !isDLine &&
          this.ball.flightProgress > 3 &&
          (def.receiverIdx === intendedWrIdx || def.role === 'S' || def.role === 'LB' || distToTarget < 260);

        if (isCoveringTarget && distToTarget > 4) {
          const dx = this.ball.targetX - def.x;
          const dy = this.ball.targetY - def.y;
          const covRating = def.playerRef?.attributes.coverage || 78;
          const awrRating = def.playerRef?.attributes.awareness || 78;
          const reactMult = Math.min(
            1.22,
            (1.03 + ((covRating + awrRating) / 200) * 0.16) * Math.min(1.08, profile.coverageTightness)
          );
          const targetVx = (dx / distToTarget) * def.speed * reactMult;
          const targetVy = (dy / distToTarget) * def.speed * reactMult;
          const lerpRate = flightRatio > 0.30 ? 0.44 : 0.30;
          def.vx += (targetVx - def.vx) * lerpRate;
          def.vy += (targetVy - def.vy) * lerpRate;
          def.facing = dx >= 0 ? 1 : -1;
          def.animFrame += 0.21;
        }
      } else if (carrier && (carrier.role !== 'QB' || carrier.x > losX + 4)) {
        const distToCarrier = Math.hypot(carrier.x - def.x, carrier.y - def.y);
        const leadFrames = Math.min(12, distToCarrier / 11);
        const aimX = carrier.x + carrier.vx * leadFrames;
        const aimY = carrier.y + carrier.vy * leadFrames;
        const dx = aimX - def.x;
        const dy = aimY - def.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 4) {
          const isCatchUpChase = carrier.x > def.x && distToCarrier > 42;
          const pursuitBoost = isDLine ? 0.94 : (def.role === 'CB' || def.role === 'S') ? (isCatchUpChase ? 1.13 : 1.09) : (isCatchUpChase ? 1.09 : 1.05);
          const tvx = (dx / dist) * def.speed * pursuitBoost;
          const tvy = (dy / dist) * def.speed * pursuitBoost;
          def.vx += (tvx - def.vx) * 0.42;
          def.vy += (tvy - def.vy) * 0.42;
          def.facing = dx >= 0 ? 1 : -1;
          def.animFrame += 0.22;

          if (dist < 38 && dist > 16 && Math.random() < 0.075 && def.z === 0) {
            this.executeDefenderDive(def);
          }
        }
      } else if (isDLine && def.blockTarget) {
        const blk = def.blockTarget;
        if (blk.blockTimer && blk.blockTimer > 0 && def.shedTimer !== undefined) {
          def.shedTimer--;
          if (def.shedTimer <= 0) {
            const rushStat = def.playerRef?.attributes.passRush || 78;
            const blkStat = blk.playerRef?.attributes.passBlock || 75;
            const shedProb = Math.max(0.12, Math.min(0.45, (0.20 + (rushStat - blkStat) * 0.005) * profile.passRushFactor));
            if (Math.random() < shedProb) {
              blk.blockTimer = 0;
              this.addFloatingText(def.x, def.y - 24, 'SHED!', '#fb7185');
            } else {
              def.shedTimer = 36;
            }
          }
        }

        if (blk.blockTimer && blk.blockTimer > 0) {
          def.vx = (blk.x + 11 - def.x) * 0.18;
          def.vy = (blk.y - def.y) * 0.18;
          def.facing = -1;
          def.animFrame += 0.15;
        } else if (qb) {
          const dx = qb.x - def.x;
          const dy = qb.y - def.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 2) {
            const rushSpeed = def.speed * (0.94 + 0.06 * profile.passRushFactor);
            def.vx += ((dx / dist) * rushSpeed - def.vx) * 0.35;
            def.vy += ((dy / dist) * rushSpeed - def.vy) * 0.35;
            def.facing = dx >= 0 ? 1 : -1;
            def.animFrame += 0.21;
            if (dist < 36 && dist > 18 && Math.random() < 0.05 && def.z === 0) {
              this.executeDefenderDive(def);
            }
          }
        }
      } else if (def.isBlitzing && qb) {
        const dx = qb.x - def.x;
        const dy = qb.y - def.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 4) {
          def.vx += ((dx / dist) * def.speed * 0.98 - def.vx) * 0.34;
          def.vy += ((dy / dist) * def.speed * 0.98 - def.vy) * 0.34;
          def.facing = dx >= 0 ? 1 : -1;
          def.animFrame += 0.21;
          if (dist < 36 && dist > 18 && Math.random() < 0.05 && def.z === 0) {
            this.executeDefenderDive(def);
          }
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
            const rawLag = 10 - Math.round((awrRating - 72) * 0.14) + Math.round((wrRouteSkill - 75) * 0.08) + fogVisLag;
            def.reactionLagTimer = Math.max(3, Math.min(13, rawLag));
          }
          def.prevWrVy = targetWr.vy;
          if ((def.reactionLagTimer || 0) > 0) {
            def.reactionLagTimer = (def.reactionLagTimer || 0) - 1;
          }

          const cushionX = Math.max(10, 23 - profile.coverageTightness * 10);
          const goalX = targetWr.x + targetWr.vx * 3 + cushionX;
          const goalY = targetWr.y + targetWr.vy * 3;
          const dx = goalX - def.x;
          const dy = goalY - def.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 2) {
            const covSpeed = def.speed * Math.min(1.06, (0.94 + (covRating / 100) * 0.08) * profile.coverageTightness);
            const turfGrip = this.getEnv().turfGrip;
            const agiLerp = ((def.reactionLagTimer || 0) > 0
              ? 0.14
              : 0.32 + (awrRating / 100) * 0.14) * (0.75 + turfGrip * 0.25);
            def.vx += ((dx / dist) * covSpeed - def.vx) * agiLerp;
            def.vy += ((dy / dist) * covSpeed - def.vy) * agiLerp;
            def.facing = dx >= 0 ? 1 : -1;
            def.animFrame += 0.20;
          }
        }
      } else if (qb) {
        // Play-action freezes non-blitzing linebackers toward the LOS briefly before they drop into spy/zone
        if (this.playActionFreezeTimer > 0 && def.role === 'LB') {
          def.vx += (-1.05 - def.vx) * 0.32;
          def.vy += ((Math.random() - 0.5) * 0.3 - def.vy) * 0.2;
          def.facing = -1;
          def.animFrame += 0.15;
        } else {
          const spyX = Math.max(qb.x + 84, losX + 36);
          const dx = spyX - def.x;
          const dy = qb.y - def.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 6) {
            def.vx += ((dx / dist) * def.speed * 0.86 - def.vx) * 0.32;
            def.vy += ((dy / dist) * def.speed * 0.86 - def.vy) * 0.32;
            def.facing = -1;
            def.animFrame += 0.16;
          }
        }
      }

      def.x += def.vx;
      def.y += def.vy;
      def.vx *= 0.91;
      def.vy *= 0.91;
    }

    // 5. Offensive Receivers & Ball Carrier
    for (const entity of this.entities.filter(e => e.team === 'OFFENSE')) {
      if (entity.jukeCooldown > 0) entity.jukeCooldown--;
      if (entity.hurdleCooldown > 0) entity.hurdleCooldown--;
      if (entity.throwAnimTimer > 0) entity.throwAnimTimer--;
      if (entity.knockdownTimer > 0) entity.knockdownTimer--;
      if (entity.diveTimer > 0) {
        entity.diveTimer--;
        if (entity.diveTimer <= 0) entity.isDiving = false;
      }

      this.updateVerticalPhysics(entity);

      // TE blocks on RUN plays while blockTimer > 0, then releases!
      const teIsRunBlocking = entity.role === 'TE' && isRunPlay && (entity.blockTimer || 0) > 0;

      if (entity.routeWaypoints && !entity.hasBall && !this.ball.isAirborne && !teIsRunBlocking) {
        const curTarget = entity.routeWaypoints[entity.routeProgress || 0];
        if (curTarget) {
          const dx = curTarget.x - entity.x;
          const dy = curTarget.y - entity.y;
          const dist = Math.hypot(dx, dy);

          if (dist > 8) {
            const grip = this.getEnv().turfGrip;
            const tvx = (dx / dist) * entity.speed * (0.92 + grip * 0.08);
            const tvy = (dy / dist) * entity.speed * (0.92 + grip * 0.08);
            const cutLerp = 0.34 * (0.72 + grip * 0.28);
            entity.vx += (tvx - entity.vx) * cutLerp;
            entity.vy += (tvy - entity.vy) * cutLerp;
            entity.facing = dx >= 0 ? 1 : -1;
            entity.animFrame += 0.18;
          } else if ((entity.routeProgress || 0) < entity.routeWaypoints.length - 1) {
            entity.routeProgress = (entity.routeProgress || 0) + 1;
          } else {
            const maxExtendX = 117 * this.YARD_PX;
            if (entity.x < maxExtendX) {
              const ex = entity.extendDirX ?? 1;
              let ey = entity.extendDirY ?? 0;
              if (entity.y < this.FIELD_TOP + 26 && ey < 0) ey = Math.abs(ey);
              if (entity.y > this.FIELD_BOTTOM - 26 && ey > 0) ey = -Math.abs(ey);
              entity.vx += (ex * entity.speed * 0.92 - entity.vx) * 0.3;
              entity.vy += (ey * entity.speed * 0.92 - entity.vy) * 0.3;
              entity.facing = 1;
              entity.animFrame += 0.17;
            } else {
              const centerY = (this.FIELD_TOP + this.FIELD_BOTTOM) / 2;
              entity.vx *= 0.8;
              entity.vy = (entity.y < centerY ? 1 : -1) * entity.speed * 0.55;
              entity.animFrame += 0.14;
            }
          }
        }
      } else if (this.isEligiblePassCatcher(entity) && this.ball.isAirborne) {
        const dx = this.ball.targetX - entity.x;
        const dy = this.ball.targetY - entity.y;
        const dist = Math.hypot(dx, dy);
        const isIntended = this.ball.intendedReceiver === entity;
        if (dist > 4 && (isIntended || dist < 210 || (!this.ball.intendedReceiver && dist < 320))) {
          const skillBonus = ((entity.playerRef?.attributes.catching || 75) + (entity.playerRef?.attributes.routeRunning || 75)) / 400;
          const trackMult = isIntended ? 1.18 + skillBonus * 0.14 : 1.06 + skillBonus * 0.08;
          entity.vx += ((dx / dist) * entity.speed * trackMult - entity.vx) * 0.48;
          entity.vy += ((dy / dist) * entity.speed * trackMult - entity.vy) * 0.48;
          entity.facing = dx >= 0 ? 1 : -1;
          entity.animFrame += 0.22;
        }
      }

      let carrierActivelySteering = false;
      if (entity.hasBall) {
        if (this.isUserOffense()) {
          carrierActivelySteering = this.handleUserBallCarrierMovement(entity);
        } else if (entity.role !== 'QB' || this.cpuRunPlay) {
          carrierActivelySteering = true;
          // Smarter CPU Runner: aims into designed lane and dodges nearby tacklers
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
          entity.vx += (entity.speed * 0.94 - entity.vx) * 0.28;
          entity.vy += (steerY - entity.vy) * 0.22;
          entity.facing = 1;
          entity.animFrame += 0.17;
        }

        const carrierYard = entity.x / this.YARD_PX - 10;
        if (carrierYard >= 100) {
          this.endPlay('TOUCHDOWN');
          return;
        }

        if (entity.y <= this.FIELD_TOP + 6 || entity.y >= this.FIELD_BOTTOM - 6) {
          const yardsGained = Math.round(carrierYard - this.state.lineOfScrimmage);
          this.endPlay('TACKLE', yardsGained);
          return;
        }
      }

      entity.x += entity.vx;
      entity.y += entity.vy;
      entity.y = Math.max(this.FIELD_TOP + 4, Math.min(this.FIELD_BOTTOM - 4, entity.y));
      if (!carrierActivelySteering && (!entity.routeWaypoints || entity.hasBall || this.ball.isAirborne)) {
        entity.vx *= 0.85;
        entity.vy *= 0.85;
      }
    }

    // 6. Real Tackling, Hurdling & Hit-Stick Physics
    const activeCarrier = this.entities.find(e => e.hasBall);
    if (activeCarrier && !activeCarrier.isTackled) {
      for (const def of allDefenders) {
        if (def.knockdownTimer > 0) continue;

        const defTackleStat = def.playerRef?.attributes.tackling ?? 76;
        const baseTackleRad = 16.5 + ((defTackleStat - 72) / 100) * 4.5;
        const tackleRadius = def.isDiving ? baseTackleRad + 6.5 : baseTackleRad;
        const dist = Math.hypot(def.x - activeCarrier.x, def.y - activeCarrier.y);
        if (dist < tackleRadius) {
          if (activeCarrier.z > 10 && def.z < 6) {
            def.knockdownTimer = 28;
            def.isDiving = false;
            def.vx = -3;
            audio.playStiffArm();
            this.spawnTurfBurst(def.x, def.y + 8, '#facc15');
            this.addFloatingText(activeCarrier.x, activeCarrier.y - 32, 'HURDLED!', '#facc15');
            continue;
          }

          const gpBonus = this.isUserOffense() && this.state.gameplan === 'GROUND_POUND' ? 0.05 : 0;
          const tckEdge = Math.max(-0.08, Math.min(0.08, (defTackleStat - 76) * 0.0035));
          const strStat = activeCarrier.playerRef?.attributes.strength ?? 75;
          const rawBreak =
            (def.isDiving
              ? 0.04
              : activeCarrier.role === 'RB'
                ? (strStat / 100) * 0.23
                : activeCarrier.jukeCooldown > 22
                  ? 0.25
                  : 0.04) + gpBonus - tckEdge;
          const breakChance = Math.max(0.02, Math.min(0.32, rawBreak));

          if (Math.random() < breakChance) {
            audio.playStiffArm();
            def.knockdownTimer = 28;
            def.vx = -5.5;
            def.vy = (Math.random() > 0.5 ? 1 : -1) * 4.5;
            this.screenShake = 5;
            this.spawnTurfBurst(activeCarrier.x, activeCarrier.y, '#f59e0b');
            this.addFloatingText(activeCarrier.x, activeCarrier.y - 24, 'STIFF ARM!', '#fbbf24');
            continue;
          }

          if (def.isDiving) {
            audio.playBigHit();
            this.screenShake = 10;
            this.addFloatingText(activeCarrier.x, activeCarrier.y - 26, 'BIG HIT!', '#f43f5e');
            activeCarrier.vx = def.vx * 0.55;
            activeCarrier.vy = def.vy * 0.55;
            activeCarrier.vz = 2.1;
            activeCarrier.z = Math.max(activeCarrier.z, 1);

            // Realistic Fumble check when tired runner takes a Big Hit (higher in wet rain!)
            const carryStat = activeCarrier.playerRef?.attributes.carrying ?? 78;
            const env = this.getEnv();
            const wetFumbleMult = 1 + env.rainIntensity * (this.state.ballStyle === 'SNOW_GRIP' ? 0.15 : 0.42);
            const fumbleChance = (activeCarrier.stamina < 40 ? 0.095 : 0.025) * Math.max(0.35, 1.25 - carryStat / 100) * wetFumbleMult;
            if (this.state.lineOfScrimmage > 5 && Math.random() < fumbleChance) {
              if (activeCarrier.playerRef) {
                activeCarrier.playerRef.seasonStats.fumbles += 1;
                activeCarrier.playerRef.careerStats.fumbles += 1;
              }
              if (def.playerRef) {
                def.playerRef.seasonStats.forcedFumbles += 1;
                def.playerRef.careerStats.forcedFumbles += 1;
              }
              if (!this.state.teamStats) {
                this.state.teamStats = { userYards: 0, cpuYards: 0, userFirstDowns: 0, cpuFirstDowns: 0, userTurnovers: 0, cpuTurnovers: 0 };
              }
              if (this.isUserOffense()) this.state.teamStats.userTurnovers += 1;
              else this.state.teamStats.cpuTurnovers += 1;

              this.maybeTriggerInjury(activeCarrier, true);
              audio.playInterception();
              this.state.phase = 'TURNOVER';
              this.ball.isAirborne = false;
              this.state.lastPlayResultText = 'FUMBLE! DEFENSE RECOVERED THE BALL!';
              this.addFloatingText(activeCarrier.x, activeCarrier.y - 38, 'FUMBLE! RECOVERED!', '#f43f5e');
              this.emitState();
              const fumbleYard = Math.max(10, Math.min(90, 100 - Math.round(activeCarrier.x / this.YARD_PX - 10)));
              this.scheduleNext(() => this.switchPossession(fumbleYard), 1900);
              return;
            }
          } else {
            audio.playTackle();
            this.screenShake = 6;
            const carryStrength = activeCarrier.playerRef?.attributes.strength ?? 75;
            const fallForwardBoost = activeCarrier.role === 'RB' || carryStrength >= 78 ? 0.65 : 0.45;
            activeCarrier.vx = Math.max(0.75, activeCarrier.vx * fallForwardBoost);
            activeCarrier.vy *= 0.45;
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
      const rawWeeks = isBigHit && Math.random() > 0.58 ? 2 : 1;
      const weeks = Math.max(1, medLevel >= 4 ? 1 : rawWeeks);
      player.injuryStatus = { type: injuryType, weeksRemaining: weeks };

      const alertText = `${ownerTeam.abbreviation} INJURY: ${player.position} #${player.number} ${player.lastName} (${injuryType} · ${weeks} WK)`;
      this.state.recentInjuryText = alertText;
      this.addFloatingText(target.x, target.y - 38, `INJURY: #${player.number} ${player.lastName}`, '#fb7185');
      this.onPlayerInjured?.(ownerTeam.id, player.id, injuryType, weeks);
    }
  }

  private handleUserBallCarrierMovement(carrier: GameEntity): boolean {
    const moveX = this.virtualMove.x + this.gestureMoveVec.x;
    const moveY = this.virtualMove.y + this.gestureMoveVec.y;

    const profile = this.getDifficultyProfile();
    const isSprinting = this.virtualSprint || this.gestureSprint;
    const staStat = carrier.playerRef?.attributes.stamina ?? 78;
    const sprintDrain = Math.max(0.24, 0.50 - (staStat / 100) * 0.22);
    const runDrain = Math.max(0.11, 0.25 - (staStat / 100) * 0.11);

    const env = this.getEnv();
    const grip = env.turfGrip;
    const agilityStat = carrier.playerRef?.attributes.agility ?? 78;
    const weatherSpeedMult = 1 - (1 - grip) * Math.max(0.15, 0.36 - (agilityStat / 100) * 0.18);

    const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
    const isQb = carrier.role === 'QB';
    if (isQb && (moveX > 0.25 || carrier.x > losX + 6)) {
      this.qbScrambling = true;
    }

    const shouldAutoRunForward =
      !carrier.isDiving &&
      (
        !isQb ||
        this.qbScrambling ||
        carrier.x > losX + 6 ||
        (this.state.selectedPlay.isQbBootleg && this.autoDropbackTimer <= 0 && !this.isAiming)
      );

    const isActivelyRunning = !carrier.isDiving && (shouldAutoRunForward || Math.hypot(moveX, moveY) > 0.12);

    // Ball carrier continuously burns stamina whenever running downfield (never recovers while sprinting/auto-running)
    if (isActivelyRunning) {
      if (isSprinting && carrier.stamina > 12) {
        carrier.stamina = Math.max(0, carrier.stamina - sprintDrain);
        if (grip < 0.88 && Math.random() < 0.14) {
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
      carrier.stamina = Math.min(100, carrier.stamina + 0.08);
    }

    // Continuous stamina slowdown across the entire 100->0 stamina curve so defenders catch tired runners unless you juke/hurdle
    const fatigueMult = 0.72 + 0.28 * Math.pow(Math.max(0, carrier.stamina) / 100, 0.78);
    let currentSpeed = carrier.speed * weatherSpeedMult * fatigueMult;
    if (isSprinting && carrier.stamina > 12) {
      currentSpeed *= profile.sprintMult;
    }

    const cutResp = 0.56 * (0.68 + grip * 0.32);

    if (Math.hypot(moveX, moveY) > 0.08 && !carrier.isDiving) {
      this.autoDropbackTimer = 0;
      const effX = shouldAutoRunForward && moveX >= -0.35 ? Math.max(0.72, moveX) : moveX;
      const len = Math.max(1, Math.hypot(effX, moveY));
      const tvx = (effX / len) * currentSpeed;
      const tvy = (moveY / len) * currentSpeed;
      carrier.vx += (tvx - carrier.vx) * cutResp;
      carrier.vy += (tvy - carrier.vy) * cutResp;
      carrier.facing = effX >= -0.05 ? 1 : -1;
      carrier.animFrame += isSprinting ? 0.25 : 0.19;
      return true;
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
      carrier.vx += (tvx - carrier.vx) * (0.44 * (0.72 + grip * 0.28));
      carrier.vy += (tvy - carrier.vy) * (0.44 * (0.72 + grip * 0.28));
      carrier.facing = 1;
      carrier.animFrame += isSprinting ? 0.24 : 0.19;
      return true;
    }

    if (isQb && this.autoDropbackTimer > 0 && !this.isAiming) {
      this.autoDropbackTimer--;
      carrier.vx = -1.75;
      carrier.vy = this.state.selectedPlay.isQbBootleg ? 1.0 : 0;
      carrier.facing = 1;
      carrier.animFrame += 0.15;
      return true;
    }
    return false;
  }

  private handleUserDefenderMovement(def: GameEntity): boolean {
    const moveX = this.virtualMove.x + this.gestureMoveVec.x;
    const moveY = this.virtualMove.y + this.gestureMoveVec.y;

    const isSprinting = this.virtualSprint || this.gestureSprint;
    const staStat = def.playerRef?.attributes.stamina ?? 80;
    const drainRate = Math.max(0.12, 0.34 - (staStat / 100) * 0.19);
    const recoverRate = 0.15 + (staStat / 100) * 0.16;
    const grip = this.getEnv().turfGrip;

    let currentSpeed = def.speed * 1.08 * (0.94 + grip * 0.06);
    if (isSprinting && def.stamina > 4) {
      currentSpeed *= 1.15;
      def.stamina = Math.max(0, def.stamina - drainRate);
    } else if (!isSprinting) {
      def.stamina = Math.min(100, def.stamina + recoverRate);
    }

    if (Math.hypot(moveX, moveY) > 0.08 && !def.isDiving) {
      const len = Math.max(1, Math.hypot(moveX, moveY));
      const tvx = (moveX / len) * currentSpeed;
      const tvy = (moveY / len) * currentSpeed;
      const cutResp = 0.56 * (0.68 + grip * 0.32);
      def.vx += (tvx - def.vx) * cutResp;
      def.vy += (tvy - def.vy) * cutResp;
      def.facing = moveX >= 0 ? 1 : -1;
      def.animFrame += isSprinting ? 0.24 : 0.19;
      return true;
    }
    return false;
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
      if (Math.random() > toeTapProb) {
        if (receiver.playerRef) {
          receiver.playerRef.seasonStats.targets += 1;
          receiver.playerRef.careerStats.targets += 1;
        }
        audio.playIncomplete();
        this.spawnTurfBurst(receiver.x, receiver.y, '#94a3b8');
        this.addFloatingText(receiver.x, receiver.y - 26, 'OUT OF BOUNDS!', '#94a3b8');
        this.endPlay('INCOMPLETE');
        return;
      }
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

    const cthStat = closestReceiver?.playerRef?.attributes.catching ?? 76;
    const recJumpAttr = closestReceiver?.playerRef?.attributes.jumping ?? 76;
    const defJumpAttr = closestDefender?.playerRef?.attributes.jumping ?? 76;
    const covStat = closestDefender?.playerRef?.attributes.coverage ?? 78;

    const recAirBonus = closestReceiver && (closestReceiver.z > 4 || closestReceiver.isDiving)
      ? 9 + Math.round((recJumpAttr - 70) * 0.22)
      : 0;
    const defJumpBonus = closestDefender && (closestDefender.z > 4 || closestDefender.isDiving)
      ? 9 + Math.round((defJumpAttr - 70) * 0.22)
      : 0;

    // True physical arm catch reach (~1.15 - 1.7 yards depending on catching & dive/jump, never 2.5 yards!)
    const catchReach = 32 + Math.max(0, Math.round((cthStat - 72) * 0.28)) + recAirBonus;

    // 1. Clear interception when defender undercuts/beats receiver cleanly to the ball
    if (closestDefender && minDefDist < 26 + defJumpBonus && (!closestReceiver || minDefDist + 5 < minRecDist)) {
      if (targetRef?.playerRef) {
        targetRef.playerRef.seasonStats.targets += 1;
        targetRef.playerRef.careerStats.targets += 1;
      }
      this.interceptorRef = closestDefender;
      this.endPlay('INTERCEPTION');
      return;
    }

    // 2. Receiver is within physical catching reach
    if (closestReceiver && minRecDist <= catchReach) {
      const isContested = Boolean(closestDefender && minDefDist < 30 + defJumpBonus);

      if (isContested && closestDefender) {
        // Defender breaks up or contests catch based on coverage vs receiver catching + pass lob hangtime
        const lobPenalty = this.ball.passType === 'LOB' ? 0.09 : 0;
        const pbuChance = Math.max(0.22, Math.min(0.68, 0.36 + (covStat - cthStat) * 0.011 + lobPenalty));

        if (Math.random() < pbuChance) {
          if (targetRef?.playerRef) {
            targetRef.playerRef.seasonStats.targets += 1;
            targetRef.playerRef.careerStats.targets += 1;
          }
          // Rare tipped interception when defender tightly blankets poor-catching receiver
          if (minDefDist < 19 && Math.random() < 0.2) {
            this.interceptorRef = closestDefender;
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

      // Realistic Catch Security vs Drops (even open throws can be dropped if off-center, bullet hot, wet ball, or low catching!)
      const env = this.getEnv();
      const stretchRatio = Math.max(0, (minRecDist - 14) / Math.max(12, catchReach - 14));
      const gripMitigation = this.state.ballStyle === 'SNOW_GRIP' ? 0.5 : 1.0;
      const weatherDropPen =
        (env.rainIntensity * 0.075 + (env.fieldCondition === 'FROZEN' ? 0.055 : 0)) * gripMitigation;
      const bulletDropPen = this.ball.passType === 'BULLET' && minRecDist > 16 ? 0.045 : 0;
      const contestedPen = isContested ? 0.14 : 0;
      const skillSafety = (cthStat - 75) * 0.0045; // 95 CTH reduces drop chance by ~9%; 65 CTH adds ~4.5%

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
      // Physically stop the pull-back handle right at the QB's throwing limit!
      this.aimDragX = this.aimAnchorX - throwDistX / sensX;
      this.aimDragY = this.aimAnchorY - throwDistY / sensY;
    } else {
      this.aimAtMaxRange = false;
    }

    this.aimTargetX = Math.max(qb.x + 14, Math.min(this.FIELD_WIDTH_YARDS * this.YARD_PX - 12, qb.x + throwDistX));
    this.aimTargetY = Math.max(this.FIELD_TOP + 12, Math.min(this.FIELD_BOTTOM - 12, qb.y + throwDistY));

    let best: GameEntity | null = null;
    let bestDist = 42;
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

    ctx.save();
    if (this.screenShake > 0) {
      const sx = (Math.random() - 0.5) * this.screenShake;
      const sy = (Math.random() - 0.5) * this.screenShake;
      ctx.translate(sx, sy);
    }

    ctx.save();
    ctx.translate(-this.cameraX, 0);

    this.drawStadiumAndField();

    if (this.isDrawingCustomRoutes && this.isUserOffense()) {
      this.drawCustomRouteCanvasOverlay();
    } else if (this.state.phase === 'PRE_PLAY' && this.isUserOffense()) {
      this.drawRoutePreviews();
    }

    if (this.state.phase === 'PLAY_ACTIVE' && this.isUserOffense() && this.ball.carrier?.role === 'QB') {
      const losX = (10 + this.state.lineOfScrimmage) * this.YARD_PX;
      if (this.ball.carrier.x <= losX + 18) {
        this.drawPassingReticleAndHotkeys();
      }
    }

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

    ctx.restore();
  }

  private drawStadiumAndField() {
    const ctx = this.ctx;
    const totalW = this.FIELD_WIDTH_YARDS * this.YARD_PX;
    const top = this.FIELD_TOP;
    const bottom = this.FIELD_BOTTOM;
    const fieldH = bottom - top;
    const homeTeam = this.state.homeTeam;
    const awayTeam = this.state.awayTeam;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, totalW, top);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 14, totalW, 12);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 32, totalW, 14);

    ctx.fillStyle = homeTeam.colors.primary;
    ctx.fillRect(0, top - 11, totalW, 11);
    ctx.fillStyle = homeTeam.colors.accent;
    ctx.fillRect(0, top - 2, totalW, 2);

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
    ctx.font = 'bold 7px "Press Start 2P", monospace';
    ctx.textAlign = 'left';
    const tickerStep = 340;
    const firstTick = Math.floor(this.cameraX / tickerStep) * tickerStep;
    for (let tx = firstTick; tx < this.cameraX + this.canvas.width + tickerStep; tx += tickerStep) {
      ctx.fillStyle = '#070b14';
      ctx.fillRect(tx + 8, top - 10, tickerStep - 24, 8);
      ctx.fillStyle = this.state.phase === 'TOUCHDOWN' ? (ribbonBlink ? '#facc15' : '#4ade80') : '#fbbf24';
      ctx.fillText(ribbonText, tx + 14, top - 3.5);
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
        const jump = Math.sin(this.crowdPulse + seed) > (1.0 - this.crowdExcitement * 0.85) ? 3 : 0;
        const fy = 14 + row * 13 - jump;
        ctx.fillStyle = crowdColors[(fx / 12 + row) % crowdColors.length];
        ctx.fillRect(fx, fy, 7, 7);
        ctx.fillStyle = SKIN_PALETTE[seed % SKIN_PALETTE.length];
        ctx.fillRect(fx + 1, fy - 4, 5, 4);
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

    // Sideline Team Benches & Players/Staff along bottom sideline
    for (let bx = startFanX - (startFanX % 220); bx < endFanX + 180; bx += 220) {
      if (bx < 14 * this.YARD_PX || bx > 106 * this.YARD_PX) continue;
      ctx.fillStyle = '#475569';
      ctx.fillRect(bx, bottom + 11, 52, 5);
      const isHomeSide = bx >= 60 * this.YARD_PX;
      const benchColor = isHomeSide ? homeTeam.colors.primary : awayTeam.colors.primary;
      const accentColor = isHomeSide ? homeTeam.colors.accent : awayTeam.colors.accent;
      for (let p = 0; p < 5; p++) {
        const sx = bx + 5 + p * 10;
        const cheerBob = this.state.phase === 'TOUCHDOWN' ? Math.abs(Math.sin(this.crowdPulse * 1.5 + p)) * 3 : 0;
        ctx.fillStyle = benchColor;
        ctx.fillRect(sx, bottom + 8 - cheerBob, 6, 7);
        ctx.fillStyle = accentColor;
        ctx.fillRect(sx + 1, bottom + 5 - cheerBob, 4, 3);
      }
    }

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, bottom, totalW, this.FIELD_HEIGHT_PX - bottom);
    ctx.fillStyle = homeTeam.colors.primary;
    ctx.fillRect(0, bottom, totalW, 5);
    ctx.fillStyle = homeTeam.colors.accent;
    ctx.fillRect(0, bottom + 5, totalW, 2);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, bottom + 10, totalW, 18);

    // Subtle sideline hash/crew yardage markers every 10 yards
    for (let yrd = 20; yrd <= 100; yrd += 10) {
      const mx = yrd * this.YARD_PX;
      if (mx < startFanX - 40 || mx > endFanX + 40) continue;
      ctx.fillStyle = '#334155';
      ctx.fillRect(mx - 10, bottom + 12, 20, 12);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 8px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      const yardLabel = yrd <= 60 ? yrd - 10 : 110 - yrd;
      ctx.fillText(`${yardLabel}`, mx, bottom + 21);
    }

    const env = this.getEnv();
    const isSnow = this.state.stadiumType === 'SNOW_COLISEUM' || env.fieldCondition === 'FROZEN';
    const isWetTurf = env.fieldCondition === 'WET_SLIPPERY' || env.fieldCondition === 'MUDDY';
    const grass1 = isSnow ? '#dbeafe' : isWetTurf ? '#175427' : '#1f6e33';
    const grass2 = isSnow ? '#cbd5e1' : isWetTurf ? '#124620' : '#195d2b';

    for (let yrd = 0; yrd < this.FIELD_WIDTH_YARDS; yrd += 5) {
      const isAlt = (yrd / 5) % 2 === 0;
      ctx.fillStyle = isAlt ? grass1 : grass2;
      ctx.fillRect(yrd * this.YARD_PX, top, 5 * this.YARD_PX, fieldH);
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

    ctx.fillStyle = isSnow ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.05)';
    for (let gx = startFanX; gx < endFanX; gx += 28) {
      ctx.fillRect(gx + 6, top + ((gx * 3) % (fieldH - 30)) + 12, 3, 2);
      ctx.fillRect(gx + 18, top + ((gx * 7) % (fieldH - 30)) + 12, 2, 2);
    }

    // Endzones
    ctx.fillStyle = awayTeam.colors.primary;
    ctx.fillRect(0, top, 10 * this.YARD_PX, fieldH);
    ctx.fillStyle = awayTeam.colors.accent;
    ctx.fillRect(0, top, 10, fieldH);
    ctx.save();
    ctx.translate(5 * this.YARD_PX, top + fieldH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = awayTeam.colors.text;
    ctx.font = 'bold 26px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(awayTeam.name.toUpperCase(), 0, 9);
    ctx.restore();

    ctx.fillStyle = homeTeam.colors.primary;
    ctx.fillRect(110 * this.YARD_PX, top, 10 * this.YARD_PX, fieldH);
    ctx.fillStyle = homeTeam.colors.accent;
    ctx.fillRect(totalW - 10, top, 10, fieldH);
    ctx.save();
    ctx.translate(115 * this.YARD_PX, top + fieldH / 2);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = homeTeam.colors.text;
    ctx.font = 'bold 26px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(homeTeam.name.toUpperCase(), 0, 9);
    ctx.restore();

    // Midfield Crest
    const midX = 60 * this.YARD_PX;
    const midY = top + fieldH / 2;
    ctx.fillStyle = homeTeam.colors.primary;
    ctx.beginPath();
    ctx.arc(midX, midY, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = homeTeam.colors.accent;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = homeTeam.colors.text;
    ctx.font = 'bold 13px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(homeTeam.abbreviation, midX, midY + 5);

    ctx.lineWidth = 2;
    for (let yrd = 10; yrd <= 110; yrd++) {
      const x = yrd * this.YARD_PX;
      const isFiveYard = yrd % 5 === 0;
      const isTenYard = yrd % 10 === 0;

      if (isFiveYard) {
        ctx.strokeStyle = isSnow ? 'rgba(15, 23, 42, 0.45)' : 'rgba(255, 255, 255, 0.8)';
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, bottom);
        ctx.stroke();

        if (isTenYard && yrd > 10 && yrd < 110) {
          const num = yrd <= 60 ? yrd - 10 : 110 - yrd;
          ctx.fillStyle = isSnow ? 'rgba(15, 23, 42, 0.55)' : 'rgba(255, 255, 255, 0.8)';
          ctx.font = 'bold 14px "Press Start 2P", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${num}`, x, top + 34);
          ctx.fillText(`${num}`, x, bottom - 20);
        }
      } else {
        ctx.strokeStyle = isSnow ? 'rgba(15, 23, 42, 0.25)' : 'rgba(255, 255, 255, 0.42)';
        ctx.beginPath();
        ctx.moveTo(x, top + fieldH * 0.36);
        ctx.lineTo(x, top + fieldH * 0.36 + 6);
        ctx.moveTo(x, top + fieldH * 0.64);
        ctx.lineTo(x, top + fieldH * 0.64 - 6);
        ctx.stroke();
      }
    }

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, top, totalW - 4, fieldH);

    ctx.fillStyle = '#f97316';
    [10 * this.YARD_PX, 110 * this.YARD_PX].forEach(px => {
      ctx.fillRect(px - 3, top - 4, 6, 8);
      ctx.fillRect(px - 3, bottom - 4, 6, 8);
    });

    // Real H-Shaped Yellow Field Goal Posts in Both Endzones
    const drawGoalpost = (postX: number, dir: 1 | -1) => {
      const topPostY = midY - 28;
      const botPostY = midY + 28;
      const crossX = postX + dir * 10;

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.fillRect(postX - 2, midY - 2, 16, 5);
      ctx.fillRect(crossX - 1, topPostY + 3, 5, botPostY - topPostY);

      // Dark padded base stanchion
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(postX - 5, midY - 6, 10, 12);
      ctx.fillStyle = homeTeam.colors.primary;
      ctx.fillRect(postX - 3, midY - 4, 6, 8);

      // Gooseneck support arm
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(postX, midY);
      ctx.lineTo(crossX, midY);
      ctx.stroke();

      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(postX, midY);
      ctx.lineTo(crossX, midY);
      ctx.stroke();

      // Horizontal crossbar + uprights outline
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(crossX, topPostY);
      ctx.lineTo(crossX, botPostY);
      // Uprights angling upward/back for crisp broadcast perspective
      ctx.moveTo(crossX, topPostY);
      ctx.lineTo(crossX - dir * 12, topPostY - 38);
      ctx.moveTo(crossX, botPostY);
      ctx.lineTo(crossX - dir * 12, botPostY - 38);
      ctx.stroke();

      // Bright yellow goalpost metal
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(crossX, topPostY);
      ctx.lineTo(crossX, botPostY);
      ctx.moveTo(crossX, topPostY);
      ctx.lineTo(crossX - dir * 12, topPostY - 38);
      ctx.moveTo(crossX, botPostY);
      ctx.lineTo(crossX - dir * 12, botPostY - 38);
      ctx.stroke();

      // Dynamic Orange Wind Ribbons at upright tips reacting to live wind speed & direction
      const envWind = this.getEnv();
      const ribbonLen = 4 + Math.round((envWind.windSpeedMph / 25) * 9);
      const ribbonTiltY = envWind.windDirection * Math.round((envWind.windSpeedMph / 25) * 6);
      const flutter = Math.sin(this.envElapsed * (6 + envWind.windSpeedMph * 0.4)) * (envWind.windSpeedMph > 6 ? 2.5 : 0.8);
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(crossX - dir * 12, topPostY - 38);
      ctx.lineTo(crossX - dir * 12 + envWind.windAlongX * ribbonLen, topPostY - 38 + ribbonTiltY + flutter);
      ctx.moveTo(crossX - dir * 12, botPostY - 38);
      ctx.lineTo(crossX - dir * 12 + envWind.windAlongX * ribbonLen, botPostY - 38 + ribbonTiltY - flutter);
      ctx.stroke();
    };

    drawGoalpost(14, 1);
    drawGoalpost(totalW - 14, -1);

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
    ctx.fillText(`${this.state.down}`, fdX, top - 3);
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
        ctx.fillText(`${keyNum}`, entity.x, entity.y - 25 - entity.z);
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
        const arcColor = this.aimLockedReceiver ? '#4ade80' : this.aimAtMaxRange ? '#f97316' : distYards < 12 ? '#38bdf8' : '#facc15';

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

        // Landing Target Reticle
        ctx.strokeStyle = arcColor;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(this.aimTargetX, this.aimTargetY, 16, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(this.aimTargetX - 22, this.aimTargetY);
        ctx.lineTo(this.aimTargetX - 10, this.aimTargetY);
        ctx.moveTo(this.aimTargetX + 10, this.aimTargetY);
        ctx.lineTo(this.aimTargetX + 22, this.aimTargetY);
        ctx.stroke();

        ctx.fillStyle = '#090d16';
        ctx.fillRect(this.aimTargetX - 48, this.aimTargetY - 36, 96, 16);
        ctx.fillStyle = arcColor;
        ctx.font = 'bold 8px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        const label = this.aimAtMaxRange
          ? `LIMIT ${maxYards} YD`
          : this.aimLockedReceiver
            ? `${distYards}YD LOCK`
            : `${distYards}YD ${passLabel}`;
        ctx.fillText(label, this.aimTargetX, this.aimTargetY - 24);
      }
    }
  }

  // --- ATHLETIC 16-BIT FOOTBALL PLAYER SPRITE (SCULPTED PADS, ARTICULATED LIMBS, HELMET & POSES) ---
  private drawPlayerSprite(entity: GameEntity) {
    const ctx = this.ctx;
    const isOff = entity.team === 'OFFENSE';
    const colors = isOff ? this.getOffenseTeam().colors : this.getDefenseTeam().colors;

    const x = Math.round(entity.x);
    const y = Math.round(entity.y);
    const zOffset = Math.round(entity.z);
    const dir = entity.facing;

    let shoulderW = 16;
    let waistW = 11;
    let torsoH = 14;
    let legW = 4.5;

    if (entity.bodyType === 'HEAVY_LINEMAN') {
      shoulderW = 21;
      waistW = 16;
      torsoH = 15;
      legW = 5.4;
    } else if (entity.bodyType === 'POWER_BUILD') {
      shoulderW = 18;
      waistW = 13;
      torsoH = 14;
      legW = 5;
    } else if (entity.bodyType === 'TALL_LEAN') {
      shoulderW = 15;
      waistW = 10;
      torsoH = 16;
      legW = 4.2;
    } else if (entity.bodyType === 'AGILE') {
      shoulderW = 15;
      waistW = 10;
      torsoH = 13;
      legW = 4.2;
    }

    const skinColor = SKIN_PALETTE[entity.skinTone % SKIN_PALETTE.length] || SKIN_PALETTE[1];
    const isUserControlled =
      (this.isUserOffense() && entity.hasBall) ||
      (!this.isUserOffense() && entity === this.activeDefender);
    const isMoving = Math.hypot(entity.vx, entity.vy) > 0.35;

    // Ground Shadow (shrinks dynamically with jump height)
    const shadowScale = Math.max(0.5, 1 - zOffset * 0.015);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14, shoulderW * 0.58 * shadowScale, 4.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Active User Player Ring + Always-Visible Live Carrier Stamina Bar
    if (isUserControlled) {
      ctx.strokeStyle = this.isUserOffense() ? '#facc15' : '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y + 14, shoulderW * 0.78, 6.2, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (entity.stamina < 99 || entity.hasBall) {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(x - 13, y - torsoH - 26 - zOffset, 26, 4.5);
        ctx.fillStyle = entity.stamina > 55 ? '#4ade80' : entity.stamina > 25 ? '#facc15' : '#f43f5e';
        ctx.fillRect(x - 12, y - torsoH - 25 - zOffset, Math.round(24 * (Math.max(0, entity.stamina) / 100)), 2.5);
      }
    }

    ctx.save();
    ctx.translate(x, y - zOffset);

    if (entity.celebrationPitch) {
      ctx.rotate(entity.celebrationPitch);
    } else if (entity.knockdownTimer > 0) {
      ctx.rotate(dir * -1.05);
    } else if (entity.isDiving) {
      ctx.rotate(dir * 0.78);
    } else if (isMoving && zOffset === 0) {
      ctx.rotate(dir * 0.08);
    }

    const phase = entity.animFrame;
    const celType = entity.celebrationType;
    const celT = entity.celebrationTimer || 0;
    const griddyWave = celType === 'GRIDDY' ? Math.sin(celT * 0.45) : 0;

    const strideA = celType === 'GRIDDY' ? griddyWave * 4.5 : zOffset > 4 ? -3 : isMoving ? Math.sin(phase) * 4.2 : -1.5;
    const strideB = celType === 'GRIDDY' ? -griddyWave * 4.5 : zOffset > 4 ? 3 : isMoving ? -Math.sin(phase) * 4.2 : 1.5;
    const kneeLiftA = celType === 'GRIDDY' ? Math.max(0, griddyWave) * 4.5 : zOffset > 4 ? 3 : isMoving ? Math.max(0, -Math.cos(phase)) * 2.5 : 0;
    const kneeLiftB = celType === 'GRIDDY' ? Math.max(0, -griddyWave) * 4.5 : zOffset > 4 ? 2 : isMoving ? Math.max(0, Math.cos(phase)) * 2.5 : 0;

    // 1. Back Arm (partially behind torso for depth + celebration poses)
    const backArmRaised =
      celType === 'TEAMMATE_CHEER' ||
      celType === 'FLEX' ||
      (celType === 'SPIKE' && celT < 15) ||
      (celType === 'GRIDDY' && griddyWave < 0);
    const backArmSwing =
      backArmRaised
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

    ctx.strokeStyle = skinColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-dir * (shoulderW * 0.4), -torsoH + 4);
    ctx.lineTo(
      -dir * (shoulderW * 0.48) - backArmSwing * 0.55,
      backArmRaised ? -torsoH - 6 : -torsoH + 9 + Math.min(2, backArmSwing * 0.35)
    );
    ctx.stroke();

    // 2. Articulated Athletic Legs (Fuller Thighs + Pants + Team Socks + Cleats)
    const drawLeg = (hipX: number, footOffset: number, lift: number) => {
      const kneeX = hipX + footOffset * 0.5 + dir * 1.2;
      const kneeY = 6.2 - lift * 0.6;
      const footX = hipX + footOffset;
      const footY = 13.2 - lift;

      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = legW + 2.2;
      ctx.beginPath();
      ctx.moveTo(hipX, 0);
      ctx.lineTo(kneeX, kneeY);
      ctx.lineTo(footX, footY);
      ctx.stroke();

      // Athletic Thighs / Football Pants
      ctx.strokeStyle = colors.pants;
      ctx.lineWidth = legW + 0.6;
      ctx.beginPath();
      ctx.moveTo(hipX, 0);
      ctx.lineTo(kneeX, kneeY);
      ctx.stroke();

      // Team Socks (knee -> ankle)
      ctx.strokeStyle = colors.socks;
      ctx.lineWidth = Math.max(2.8, legW - 0.8);
      ctx.beginPath();
      ctx.moveTo(kneeX, kneeY);
      ctx.lineTo(footX, footY);
      ctx.stroke();

      // Cleat
      ctx.fillStyle = '#090d16';
      ctx.fillRect(Math.round(footX - 2.5), Math.round(footY - 1), 6, 3.5);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(Math.round(footX - 1.5), Math.round(footY - 0.5), 4, 2);
    };

    drawLeg(-waistW * 0.24, strideA, kneeLiftA);
    drawLeg(waistW * 0.24, strideB, kneeLiftB);

    // 3. Tapered Athletic Torso & Curved Shoulder Pads
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.moveTo(-shoulderW / 2 - 1.5, -torsoH + 2);
    ctx.quadraticCurveTo(0, -torsoH - 1.5, shoulderW / 2 + 1.5, -torsoH + 2);
    ctx.lineTo(waistW / 2 + 1.5, 2);
    ctx.lineTo(-waistW / 2 - 1.5, 2);
    ctx.closePath();
    ctx.fill();

    // Jersey Body
    ctx.fillStyle = colors.jersey;
    ctx.beginPath();
    ctx.moveTo(-shoulderW / 2, -torsoH + 2.5);
    ctx.quadraticCurveTo(0, -torsoH - 0.5, shoulderW / 2, -torsoH + 2.5);
    ctx.lineTo(waistW / 2, 1);
    ctx.lineTo(-waistW / 2, 1);
    ctx.closePath();
    ctx.fill();

    // Sculpted Shoulder Pad Yoke & Jersey Collar
    ctx.fillStyle = colors.primary;
    ctx.beginPath();
    ctx.moveTo(-shoulderW / 2 - 0.5, -torsoH + 2.5);
    ctx.quadraticCurveTo(0, -torsoH - 0.5, shoulderW / 2 + 0.5, -torsoH + 2.5);
    ctx.lineTo(shoulderW / 2 - 1, -torsoH + 6);
    ctx.lineTo(-shoulderW / 2 + 1, -torsoH + 6);
    ctx.closePath();
    ctx.fill();

    // Shoulder Cap Stripes & Waist Belt
    ctx.fillStyle = colors.accent;
    ctx.fillRect(-shoulderW / 2 - 0.5, -torsoH + 2.5, 2.5, 3.8);
    ctx.fillRect(shoulderW / 2 - 2, -torsoH + 2.5, 2.5, 3.8);
    ctx.fillRect(-waistW / 2, 0, waistW, 1.5);

    // Crisp Jersey Number with subtle shadow
    ctx.font = 'bold 7.5px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(`${entity.jerseyNumber % 100}`, 0.6, -2.4);
    ctx.fillStyle = colors.text;
    ctx.fillText(`${entity.jerseyNumber % 100}`, 0, -3);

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

    if (celType === 'SPIKE') {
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

    // Forearm (elbow -> hand)
    ctx.strokeStyle = skinColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(elbowX, elbowY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Receiver / Lineman Gloves
    if (entity.hasGloves) {
      ctx.fillStyle = colors.accent;
      ctx.beginPath();
      ctx.arc(handX, handY, 2, 0, Math.PI * 2);
      ctx.fill();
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

    // 6. Crisp 16-Bit Retro Player Name Tag beside/above player
    const rawName = entity.playerRef?.lastName
      ? entity.playerRef.lastName.toUpperCase()
      : `${entity.role} #${entity.jerseyNumber}`;
    const displayName = rawName.length > 10 ? rawName.slice(0, 9) + '.' : rawName;

    ctx.save();
    ctx.font = 'bold 7.5px "Chakra Petch", sans-serif';
    const textW = ctx.measureText(displayName).width;
    const tagW = textW + 6;
    const tagH = 9.5;
    const tagY = headY - 10.5;
    const tagX = -tagW / 2;

    ctx.fillStyle = isUserControlled
      ? 'rgba(2, 6, 23, 0.95)'
      : 'rgba(2, 6, 23, 0.8)';
    ctx.fillRect(tagX, tagY, tagW, tagH);

    ctx.strokeStyle = isUserControlled
      ? (this.isUserOffense() ? '#facc15' : '#38bdf8')
      : isOff
        ? 'rgba(251, 191, 36, 0.6)'
        : 'rgba(56, 189, 248, 0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(tagX, tagY, tagW, tagH);

    ctx.fillStyle = isUserControlled
      ? (this.isUserOffense() ? '#fde047' : '#7dd3fc')
      : '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayName, 0, tagY + tagH / 2 + 0.5);
    ctx.restore();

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

    for (const ft of this.floatingTexts) {
      ctx.globalAlpha = Math.max(0, Math.min(1, (ft.life / ft.maxLife) * 1.4));
      ctx.font = 'bold 10px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#090d16';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
  }

  private drawWeather() {
    const ctx = this.ctx;
    const env = this.getEnv();
    const windLean = (env.windSpeedMph / 18) * env.windDirection;

    if (this.state.weather === 'RAIN') {
      const intensity = env.rainIntensity;
      // Cool overcast storm atmosphere tint
      ctx.fillStyle = `rgba(15, 23, 42, ${(0.12 + intensity * 0.1).toFixed(2)})`;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

      // Multi-layered wind-driven rain streaks
      for (const p of this.weatherParticles) {
        ctx.strokeStyle =
          p.layer === 1
            ? `rgba(224, 242, 254, ${(0.52 + intensity * 0.25).toFixed(2)})`
            : `rgba(148, 197, 233, ${(0.3 + intensity * 0.2).toFixed(2)})`;
        ctx.lineWidth = p.layer === 1 ? 1.8 : 1.1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + windLean * 5.2, p.y + p.size * (0.85 + intensity * 0.3));
        ctx.stroke();
      }

      // Brief storm lightning flash when intensity peaks
      if (env.lightningFlash > 0.02) {
        ctx.fillStyle = `rgba(224, 242, 254, ${(env.lightningFlash * 0.22).toFixed(3)})`;
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      }
    } else if (this.state.weather === 'SNOW' || this.state.stadiumType === 'SNOW_COLISEUM') {
      for (const p of this.weatherParticles) {
        ctx.fillStyle = p.layer === 1 ? 'rgba(255, 255, 255, 0.92)' : 'rgba(226, 232, 240, 0.65)';
        ctx.fillRect(p.x, p.y, p.size, p.size);
      }
    } else if (this.state.weather === 'WINDY') {
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.24)';
      ctx.lineWidth = 1.2;
      for (const p of this.weatherParticles) {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + env.windDirection * p.size, p.y + 1.5);
        ctx.stroke();
      }
    }

    if (this.state.weather === 'NIGHT' || this.state.weather === 'RAIN') {
      // Stadium floodlight tower cones illuminating the turf
      ctx.save();
      const beamPositions = [0.18, 0.5, 0.82];
      for (const bxRatio of beamPositions) {
        const bx = this.canvas.width * bxRatio;
        const beamGrad = ctx.createLinearGradient(bx, 0, bx, this.FIELD_BOTTOM);
        beamGrad.addColorStop(0, 'rgba(248, 250, 252, 0.12)');
        beamGrad.addColorStop(1, 'rgba(248, 250, 252, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(bx - 16, 0);
        ctx.lineTo(bx + 16, 0);
        ctx.lineTo(bx + 125, this.FIELD_BOTTOM);
        ctx.lineTo(bx - 125, this.FIELD_BOTTOM);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    if (this.state.weather === 'NIGHT') {
      const grad = ctx.createRadialGradient(
        this.canvas.width / 2,
        this.canvas.height / 2,
        220,
        this.canvas.width / 2,
        this.canvas.height / 2,
        620
      );
      grad.addColorStop(0, 'rgba(0, 0, 20, 0)');
      grad.addColorStop(1, 'rgba(2, 6, 23, 0.42)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }

    // Dynamic Volumetric Fog Banks & Field-Condition Visibility Haze
    if (env.fogDensity > 0.04) {
      const focusX = Math.max(80, Math.min(this.canvas.width - 80, this.ball.x - this.cameraX));
      const focusY = Math.max(80, Math.min(this.canvas.height - 80, this.ball.y - this.ball.z));

      // Drifting soft fog plumes across the stadium
      for (const bank of this.fogBanks) {
        const g = ctx.createRadialGradient(bank.x, bank.y, bank.width * 0.08, bank.x, bank.y, bank.width * 0.55);
        const a = Math.min(0.45, bank.alpha * env.fogDensity * 1.15);
        g.addColorStop(0, `rgba(226, 232, 240, ${a.toFixed(3)})`);
        g.addColorStop(1, 'rgba(226, 232, 240, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(bank.x, bank.y, bank.width * 0.55, bank.height * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Radial visibility cone centered on active ball carrier / ball flight
      const clearRadius = Math.max(115, 290 - env.fogDensity * 220);
      const outerRadius = Math.max(360, 760 - env.fogDensity * 360);
      const fogVeil = ctx.createRadialGradient(focusX, focusY, clearRadius, focusX, focusY, outerRadius);
      const centerHaze = Math.min(0.24, env.fogDensity * 0.30);
      const edgeHaze = Math.min(0.76, env.fogDensity * 0.92);
      fogVeil.addColorStop(0, `rgba(203, 213, 225, ${centerHaze.toFixed(3)})`);
      fogVeil.addColorStop(0.55, `rgba(203, 213, 225, ${(edgeHaze * 0.65).toFixed(3)})`);
      fogVeil.addColorStop(1, `rgba(148, 163, 184, ${edgeHaze.toFixed(3)})`);
      ctx.fillStyle = fogVeil;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  private drawKickMeter() {
    const ctx = this.ctx;
    const w = 280;
    const h = 28;
    const x = (this.canvas.width - w) / 2;
    const y = this.canvas.height - 84;

    ctx.fillStyle = '#090d16';
    ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 6, y - 6, w + 12, h + 12);

    ctx.fillStyle = '#dc2626';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(x + w * 0.25, y, w * 0.5, h);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(x + w * 0.38, y, w * 0.24, h);

    const needleX = x + this.kickMeterValue * w;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(needleX - 3, y - 6, 6, h + 12);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('TAP SCREEN TO KICK', this.canvas.width / 2, y - 16);
  }

  private drawBroadcastHUD() {
    const ctx = this.ctx;
    const w = this.canvas.width;

    if (this.state.lastPlayResultText && this.state.phase !== 'PLAY_ACTIVE' && this.state.phase !== 'KICK_METER') {
      const boxW = Math.min(w - 24, 520);
      const boxH = 34;
      const bx = (w - boxW) / 2;
      const by = 60;

      ctx.fillStyle = 'rgba(7, 11, 20, 0.94)';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = this.state.phase === 'TOUCHDOWN' ? '#4ade80' : '#facc15';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, boxW, boxH);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(this.state.lastPlayResultText, w / 2, by + 22);
    }
  }

  private getCanvasLocalCoords(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / Math.max(1, rect.width);
    const scaleY = this.canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  private handlePointerDown(e: PointerEvent) {
    if (this.isPaused) return;
    if (this.activePointerId !== null) return;

    const pos = this.getCanvasLocalCoords(e);

    // Custom Route Drawing Mode ("Play A Timeout")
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
        this.activePointerId = e.pointerId;
        this.pointerMode = 'CUSTOM_ROUTE';
        this.drawingReceiverIdx = nearestWr.receiverIdx;
        this.drawnRoutes[nearestWr.receiverIdx] = [{ x: nearestWr.x, y: nearestWr.y }];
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
    this.startedInPrePlay = this.state.phase === 'PRE_PLAY';
    this.aimAtMaxRange = false;

    // Single-Drag Snap + Pull-Back Passing straight from PRE_PLAY!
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

    const dx = pos.x - this.gestureStartX;
    const dy = pos.y - this.gestureStartY;
    const dist = Math.hypot(dx, dy);
    this.gestureMovedMax = Math.max(this.gestureMovedMax, dist);

    if (this.pointerMode === 'AIM_OR_SCRAMBLE') {
      // Pull LEFT/BACK -> Aim Pass; Drag RIGHT -> QB Scramble!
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
      if (dist > 5) {
        this.gestureMoveVec = {
          x: Math.max(-1, Math.min(1, dx / 20)),
          y: Math.max(-1, Math.min(1, dy / 20))
        };
        this.gestureSprint = dist > 14;
        // Dynamically follow thumb beyond 44px so direction reversals are instant
        if (dist > 44) {
          this.gestureStartX = pos.x - (dx / dist) * 44;
          this.gestureStartY = pos.y - (dy / dist) * 44;
        }
      }
    }
  }

  private handlePointerUp(e: PointerEvent) {
    if (e.pointerId !== this.activePointerId) return;
    const pos = this.getCanvasLocalCoords(e);
    const dt = performance.now() - this.gestureStartTime;
    const dx = pos.x - this.gestureStartX;
    const dy = pos.y - this.gestureStartY;
    const dist = Math.hypot(dx, dy);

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

    const wasAimMode = this.pointerMode === 'AIM_OR_SCRAMBLE';
    const fromPrePlay = this.startedInPrePlay;
    this.startedInPrePlay = false;
    this.pointerMode = 'NONE';
    this.gestureMoveVec = { x: 0, y: 0 };
    this.gestureSprint = false;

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

    if (this.state.phase !== 'PLAY_ACTIVE') return;

    // 1. Quick Tap Gesture (dist <= 14px & brief)
    if (this.gestureMovedMax <= 14 && dt < 280) {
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
        } else {
          this.triggerJump();
        }
      }
      return;
    }

    // 2. Quick Directional Swipe Gesture (dt < 260ms & dist > 24px)
    if (!this.gestureSwipeConsumed && dt < 260 && dist > 24) {
      if (this.isUserOffense()) {
        if (dx > 22 && Math.abs(dx) >= Math.abs(dy) * 1.05) {
          this.triggerDive();
        } else if (Math.abs(dy) > 20 && Math.abs(dy) > Math.abs(dx)) {
          this.triggerJuke(Math.sign(dy));
        }
      } else if (this.activeDefender) {
        if (this.activeDefender.isBlocked) {
          const nearBlk = this.entities.find(
            b => b.team === 'OFFENSE' && ['LT', 'LG', 'C', 'RG', 'RT', 'TE'].includes(b.role) && Math.hypot(b.x - this.activeDefender!.x, b.y - this.activeDefender!.y) < 30
          );
          if (nearBlk) {
            this.attemptBlockShed(this.activeDefender, nearBlk);
            return;
          }
        }
        this.executeDefenderDive(this.activeDefender);
      }
    }
  }

  private bindInputs() {
    this.canvas.addEventListener('pointerdown', this.boundPointerDown);
    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
    window.addEventListener('pointercancel', this.boundPointerUp);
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
    this.canvas.removeEventListener('pointerdown', this.boundPointerDown);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    window.removeEventListener('pointercancel', this.boundPointerUp);
    audio.stopCrowdAmbience();
  }
}
