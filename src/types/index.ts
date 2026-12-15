export type Position = 
  | 'QB' | 'RB' | 'WR' | 'TE' | 'OL'
  | 'LT' | 'LG' | 'C' | 'RG' | 'RT'
  | 'DE' | 'DT' | 'LB' | 'CB' | 'S'
  | 'K' | 'P';

export type PositionCategory = 'OFFENSE' | 'DEFENSE' | 'SPECIAL';

export type BodyType = 'AGILE' | 'BALANCED' | 'TALL_LEAN' | 'POWER_BUILD' | 'HEAVY_LINEMAN';

export type PlayerPersonality =
  | 'Natural Leader'
  | 'Competitive'
  | 'Quiet Professional'
  | 'Team Player'
  | 'Ambitious Rookie'
  | 'Veteran Leader'
  | 'Inconsistent Performer';

export type StadiumType =
  | 'CLASSIC_OUTDOOR'
  | 'MODERN_DOME'
  | 'SMALL_TOWN'
  | 'CHAMPIONSHIP_COLISEUM'
  | 'SNOW_COLISEUM';

export interface PlayerEquipment {
  helmetStripe: boolean;
  visor: boolean;
  gloves: boolean;
  armSleeves: boolean;
  socksStyle: 'HIGH' | 'LOW';
  cleatColor: string;
}

export interface PlayerAttributes {
  // Common ratings
  speed: number;       // 1 - 99
  strength: number;    // 1 - 99
  agility: number;     // 1 - 99
  awareness: number;   // 1 - 99
  stamina: number;     // 1 - 99
  
  // QB ratings
  throwPower?: number;
  throwAccuracy?: number;
  vision?: number;
  mobility?: number;

  // Skill positions (RB, WR, TE)
  carrying?: number;
  catching?: number;
  routeRunning?: number;
  jumping?: number;

  // Linemen (OL, LT, LG, C, RG, RT, DE, DT)
  passBlock?: number;
  runBlock?: number;
  passRush?: number;
  runDefense?: number;

  // Defense (LB, CB, S)
  tackling?: number;
  coverage?: number;

  // Kicker / Punter
  kickPower?: number;
  kickAccuracy?: number;
}

export interface PlayerStats {
  games: number;
  // Passing
  passYards: number;
  passTds: number;
  passAttempts: number;
  passCompletions: number;
  interceptionsThrown: number;
  sacksTaken: number;
  
  // Rushing
  rushCarries: number;
  rushYards: number;
  rushTds: number;
  fumbles: number;
  
  // Receiving
  receptions: number;
  recYards: number;
  recTds: number;
  targets: number;
  drops: number;

  // Defense
  tackles: number;
  tacklesForLoss: number;
  sacks: number;
  interceptions: number;
  forcedFumbles: number;
  defensiveTds: number;

  // Special Teams
  fgMade: number;
  fgAttempts: number;
  punts: number;
  puntYards: number;
}

export interface PlayerPortrait {
  skinTone: number; // 0 - 4
  hairColor: string;
  hairStyle: number; // 0 - 5
  facialHair: number; // 0 - 4
}

export interface Player {
  id: string;
  firstName: string;
  lastName: string;
  position: Position;
  age: number;
  height: string;     // e.g. "6'2\""
  weight: number;     // lbs
  bodyType: BodyType;
  experience: number; // years in league
  number: number;
  overall: number;    // calculated 40 - 99
  potential: number;  // 50 - 99
  contractYears: number;
  contractSalary: number; // in millions e.g. 12.5
  morale: number;     // 0 - 100
  personality: PlayerPersonality;
  equipment: PlayerEquipment;
  injuryStatus?: {
    type: string;
    weeksRemaining: number;
  };
  portrait: PlayerPortrait;
  attributes: PlayerAttributes;
  seasonStats: PlayerStats;
  careerStats: PlayerStats;
  upgradesUsed?: number;
  maxUpgrades?: number;
  isBenched?: boolean;
}

export const MAX_ROSTER_SIZE = 53;

export interface TeamColors {
  primary: string;
  secondary: string;
  accent: string;
  helmet: string;
  jersey: string;
  pants: string;
  socks: string;
  text: string;
}

export interface FacilityLevels {
  stadium: number;    // 1 - 5
  training: number;   // 1 - 5
  medical: number;    // 1 - 5
  scouting: number;   // 1 - 5
  headquarters: number; // 1 - 5
}

export interface Coach {
  id: string;
  name: string;
  role: 'HEAD_COACH' | 'OFFENSIVE_COORD' | 'DEFENSIVE_COORD' | 'SPECIAL_TEAMS';
  rating: number; // 1 - 5 stars
  perk: string;
  salary: number; // millions
}

export interface DraftPick {
  id?: string;
  round: number;
  year: number;
  originalTeamId?: string;
}

export type BallStyle =
  | 'CLASSIC'
  | 'RETRO_STRIPE'
  | 'NEON_NIGHT'
  | 'CHAMPIONSHIP_GOLD'
  | 'SNOW_GRIP';

export type UniformStyle = 'PRIMARY' | 'AWAY_WHITE' | 'ALTERNATE' | 'COLOR_RUSH';

export type GameplanType = 'BALANCED' | 'AIR_RAID' | 'GROUND_POUND' | 'BLITZ_HEAVY' | 'PREVENT_SHELL';

export interface PreGameConfig {
  ballStyle: BallStyle;
  homeUniform: UniformStyle;
  awayUniform: UniformStyle;
  weather: WeatherType;
  gameplan?: GameplanType;
  difficulty?: GameDifficulty;
}

export interface Team {
  id: string;
  city: string;
  name: string;
  abbreviation: string;
  conference: 'AFC' | 'NFC';
  division: 'EAST' | 'NORTH' | 'SOUTH' | 'WEST';
  stadiumName: string;
  stadiumType: StadiumType;
  colors: TeamColors;
  logoIcon: string;
  fanApproval: number; // 0 - 100
  chemistry: number;   // 0 - 100
  budget: number;      // in millions
  salaryCap: number;   // default 200 ($200M)
  facilities: FacilityLevels;
  coaches: Coach[];
  roster: Player[];
  draftPicks: DraftPick[];
}

export interface MatchBoxScore {
  homeScore: number;
  awayScore: number;
  homeTotalYards: number;
  awayTotalYards: number;
  homePassYards: number;
  awayPassYards: number;
  homeRushYards: number;
  awayRushYards: number;
  homeTurnovers: number;
  awayTurnovers: number;
  homePasser?: { name: string; number: number; comp: number; att: number; yards: number; tds: number; ints: number };
  awayPasser?: { name: string; number: number; comp: number; att: number; yards: number; tds: number; ints: number };
  homeRusher?: { name: string; number: number; carries: number; yards: number; tds: number };
  awayRusher?: { name: string; number: number; carries: number; yards: number; tds: number };
  homeReceiver?: { name: string; number: number; receptions: number; yards: number; tds: number };
  awayReceiver?: { name: string; number: number; receptions: number; yards: number; tds: number };
  homeDefender?: { name: string; number: number; tackles: number; sacks: number; ints: number };
  awayDefender?: { name: string; number: number; tackles: number; sacks: number; ints: number };
}

export interface GameScheduleMatch {
  id: string;
  week: number;
  homeTeamId: string;
  awayTeamId: string;
  isPlayed: boolean;
  homeScore?: number;
  awayScore?: number;
  isPlayoff?: boolean;
  playoffRound?: 'WILD_CARD' | 'DIVISIONAL' | 'CONFERENCE' | 'CRAZY_BOWL';
  boxScore?: MatchBoxScore;
}

export interface TeamStanding {
  teamId: string;
  wins: number;
  losses: number;
  ties: number;
  pointsFor: number;
  pointsAgainst: number;
  streak: number; // positive for wins, negative for losses
  divisionWins: number;
  divisionLosses: number;
  confWins: number;
  confLosses: number;
}

export type LeagueAwardCategory =
  | 'MVP'
  | 'OPOY'
  | 'DPOY'
  | 'OROY'
  | 'DROY'
  | 'CPOY'
  | 'ROOKIE_OF_YEAR'
  | 'COACH_OF_YEAR'
  | 'SPECIAL_TEAMS_POTY';

export interface LeagueAward {
  season: number;
  award: LeagueAwardCategory;
  winnerName: string;
  winnerTeam: string;
  statsSummary: string;
}

export interface AwardCandidate {
  rank: number;
  id: string;
  name: string;
  position: string;
  teamId: string;
  teamAbbr: string;
  teamName: string;
  teamColors: TeamColors;
  teamRecord: string;
  score: number;
  statsSummary: string;
  portrait?: PlayerPortrait;
  jerseyNumber?: number;
  isCoach?: boolean;
}

export interface AwardRaceCategory {
  category: LeagueAwardCategory;
  title: string;
  subtitle: string;
  candidates: AwardCandidate[];
}

export type DefensiveScheme =
  | 'COVER_1_PRESS'
  | 'COVER_1_ROBBER'
  | 'COVER_2_ZONE'
  | 'COVER_2_MAN'
  | 'COVER_3_SKY'
  | 'COVER_3_MATCH'
  | 'TAMPA_2'
  | 'QUARTERS_4'
  | 'COVER_6_HALF'
  | 'NICKEL_BLITZ'
  | 'DOUBLE_A_GAP'
  | 'CORNER_CAT_BLITZ'
  | 'FIRE_ZONE_BLITZ'
  | 'NICKEL_COVER_3'
  | 'DIME_PASS_SHELL'
  | 'PREVENT_DEEP'
  | 'ZERO_BLITZ'
  | 'GOAL_LINE';

export interface ChampionshipHistory {
  season: number;
  championTeamId: string;
  runnerUpTeamId: string;
  championScore: number;
  runnerUpScore: number;
  mvpName: string;
}

export interface HallOfFameEntry {
  id: string;
  playerName: string;
  position: Position;
  teamId: string;
  teamName: string;
  teamAbbr: string;
  teamColors: TeamColors;
  inductedSeason: number;
  yearsPlayed: number;
  championships: number;
  mvps: number;
  allProSelections?: number;
  height?: string;
  weight?: number;
  archetype?: string;
  attributes?: PlayerAttributes;
  portrait: PlayerPortrait;
  jerseyNumber: number;
  overallPeak: number;
  careerHighlight: string;
  careerStats: PlayerStats;
}

export interface RivalryRecord {
  key: string;
  teamAId: string;
  teamBId: string;
  rivalryName: string;
  trophyName: string;
  intensity: number; // 1 - 100
  winsA: number;
  winsB: number;
  ties: number;
  lastWinnerId?: string;
  lastScore?: string;
}

export type WeatherType = 'CLEAR' | 'CLOUDY' | 'RAIN' | 'SNOW' | 'WINDY' | 'NIGHT' | 'FOG';

export type FieldCondition = 'DRY_TURF' | 'DAMP' | 'WET_SLIPPERY' | 'MUDDY' | 'FROZEN' | 'MISTY';

export interface MatchEnvironmentState {
  fieldCondition: FieldCondition;
  fogDensity: number;        // 0.0 - 0.85
  rainIntensity: number;     // 0.0 - 1.0
  windSpeedMph: number;      // 0 - 25
  windDirection: -1 | 1;     // crosswind (-1 topward, +1 bottomward)
  windAlongX: number;        // -1.0 (headwind) to +1.0 (tailwind)
  turfGrip: number;          // 0.76 - 1.0
  visibilityPct: number;     // 40 - 100
  lightningFlash: number;    // 0.0 - 1.0 brief storm flash
  ballFocusPctX?: number;    // 0 - 100 viewport focus X for fog cutout
  ballFocusPctY?: number;    // 0 - 100 viewport focus Y for fog cutout
}

export type GameDifficulty = 'Rookie' | 'Pro' | 'All-Star' | 'Legend' | 'Easy' | 'Normal' | 'Hard' | 'Expert';

export type ControlLayoutMode = 'DOCK_OUTSIDE' | 'ERGONOMIC_SPLIT' | 'OVERLAY_CORNERS' | 'CUSTOM';

export type OffenseButtonId =
  | 'STICK'
  | 'WR1'
  | 'WR2'
  | 'TE'
  | 'WR3'
  | 'PUMP'
  | 'QBRUN'
  | 'TRAJ'
  | 'HURDLE'
  | 'JUKE_UP'
  | 'JUKE_DN'
  | 'STIFF_ARM'
  | 'SLIDE';

export type DefenseButtonId =
  | 'STICK'
  | 'SWITCH'
  | 'PICK'
  | 'SHED'
  | 'HIT';

export interface ControlClusterOffset {
  xPct: number; // 0 - 100
  yPct: number; // 0 - 100
}

export interface ControlLayoutConfig {
  mode: ControlLayoutMode;
  buttonScale: number;    // 0.8 - 1.35
  buttonOpacity: number;  // 0.45 - 1.0
  leftHanded: boolean;
  showThumbstick: boolean;
  floatingThumbstick?: boolean;
  leftCluster: ControlClusterOffset;
  rightCluster: ControlClusterOffset;
  offenseButtons?: Partial<Record<OffenseButtonId, ControlClusterOffset>>;
  defenseButtons?: Partial<Record<DefenseButtonId, ControlClusterOffset>>;
}

export interface GameSettings {
  difficulty: GameDifficulty;
  quarterLength: number; // minutes: 1, 2, 3, 5
  soundVolume: number;   // 0 - 100
  musicVolume: number;   // 0 - 100
  crowdVolume: number;   // 0 - 100
  weatherFrequency: 'Low' | 'Normal' | 'High';
  crtFilter: boolean;
  showPassGuide: boolean;
  onScreenControls: boolean;
  gameSpeed: number;     // 0.85, 1.0, 1.15
  alternateFieldSides?: boolean; // true = switch sides between possessions; false = single-direction left-to-right
  cpuDefenseOdds?: number;  // 60 - 140 (100 = default)
  cpuOffenseOdds?: number;  // 60 - 140 (100 = default)
  leagueParityOdds?: number; // 60 - 140 (100 = default)
  controlLayout?: ControlLayoutConfig;
}

export interface SavedMatchSnapshot {
  quarter: number;
  timeRemaining: number;
  quarterLengthMin?: number;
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
  possession: 'HOME' | 'AWAY';
  down: number;
  distance: number;
  lineOfScrimmage: number;
  firstDownLine: number;
  extraPointMode?: 'PAT' | 'TWO_PT' | null;
  clockStoppedForStoppage?: boolean;
  twoMinuteWarnedQ2?: boolean;
  twoMinuteWarnedQ4?: boolean;
  weather: WeatherType;
  ballStyle?: BallStyle;
  gameplan?: GameplanType;
  teamStats?: {
    userYards: number;
    cpuYards: number;
    userFirstDowns: number;
    cpuFirstDowns: number;
    userTurnovers: number;
    cpuTurnovers: number;
  };
  homeTeamRoster?: Player[];
  awayTeamRoster?: Player[];
  driveYards?: number;
  currentDrivePlays?: number;
  lastPlayResultText?: string;
  firstHalfReceiver?: 'HOME' | 'AWAY';
  overtimeState?: {
    period: number;
    firstPossessor: 'HOME' | 'AWAY';
    homePossessed: boolean;
    awayPossessed: boolean;
    isPlayoff: boolean;
  };
}

export interface RetiredPlayerSummary {
  playerId: string;
  playerName: string;
  position: Position;
  teamId: string;
  teamAbbr: string;
  age: number;
  experience: number;
  overall: number;
  hofInducted: boolean;
  careerLine: string;
}

export interface OffseasonRosterMove {
  playerName: string;
  position: Position;
  action: 'RE-SIGNED' | 'SIGNED_FA' | 'DEPARTED_FA';
  salary: number;
  years: number;
  overall: number;
}

export interface OffseasonReport {
  seasonEnded: number;
  nextSeason: number;
  userRetirements: RetiredPlayerSummary[];
  notableLeagueRetirements: RetiredPlayerSummary[];
  totalLeagueRetirements: number;
  hofInductees: {
    playerName: string;
    position: Position;
    teamAbbr: string;
    championships: number;
    mvps: number;
    overallPeak: number;
    highlight: string;
  }[];
  userContractMoves: OffseasonRosterMove[];
  userTopProgressions: {
    playerName: string;
    position: Position;
    oldOverall: number;
    newOverall: number;
    delta: number;
    age: number;
  }[];
}

export interface SavedDraftProspect {
  id: string;
  firstName: string;
  lastName: string;
  college: string;
  position: Position;
  age: number;
  height: string;
  weight: number;
  bodyType: BodyType;
  personality: PlayerPersonality;
  equipment: PlayerEquipment;
  projectedRound: number;
  scoutGrade: string;
  isScouted: boolean;
  overall: number;
  potential: number;
  attributes: PlayerAttributes;
  portrait: PlayerPortrait;
}

export interface SavedDraftLogEntry {
  overallPick: number;
  pickNumber?: number;
  round: number;
  pickInRound?: number;
  teamId?: string;
  teamAbbr: string;
  playerName: string;
  position: string;
  college?: string;
  overall: number;
  isUser: boolean;
}

export interface CareerSaveData {
  version: number;
  slotId: number;
  userTeamId: string;
  coachName: string;
  crazers?: number;
  unlimitedCrazers?: boolean;
  magicCodeUnlocked?: boolean;
  magicCodeToken?: string;
  practiceState?: {
    week: number;
    repsUsed: number;
    playerXp: Record<string, number>;
  };
  season: number;
  week: number; // 0=Season-Start Draft, 1 to 18 Regular Season, 19=WildCard, 20=Divisional, 21=Conf, 22=CrazyBowl, 23=Offseason
  phase: 'REGULAR_SEASON' | 'PLAYOFFS' | 'CHAMPIONSHIP' | 'OFFSEASON' | 'DRAFT';
  teams: Team[];
  schedule: GameScheduleMatch[];
  standings: Record<string, TeamStanding>;
  history: ChampionshipHistory[];
  awards: LeagueAward[];
  hallOfFame?: HallOfFameEntry[];
  offseasonReport?: OffseasonReport;
  rivalries?: Record<string, RivalryRecord>;
  lastSeasonStandings?: Record<string, TeamStanding>;
  lastSeasonDraftOrder?: string[];
  activeDraftState?: {
    season: number;
    currentPickIndex: number;
    prospects: SavedDraftProspect[];
    history: SavedDraftLogEntry[];
    userDraftedRookies?: Player[];
    starterIds?: string[];
    boostedIds?: string[];
    slotOverrides?: Record<number, string>;
  };
  freeAgentPool?: {
    season: number;
    week: number;
    players: Player[];
  };
  rewardedDivChampionSeason?: number;
  rewardedCrazyBowlSeason?: number;
  firstRoundPicksBoughtSeason?: number;
  firstRoundPicksBoughtCount?: number;
  shownPlayoffClinchSeason?: number;
  needsFirstGameGuide?: boolean;
  inProgressMatch?: {
    matchId: string;
    week: number;
    homeTeamId: string;
    awayTeamId: string;
    isPlayoff?: boolean;
    weather?: WeatherType;
    ballStyle?: BallStyle;
    gameplan?: GameplanType;
    difficulty?: GameDifficulty;
    liveState?: SavedMatchSnapshot;
  };
  weeklyStarterUpdates?: {
    id: string;
    week: number;
    teamId: string;
    teamAbbr: string;
    position: Position;
    playerInName: string;
    playerInNumber: number;
    playerInOverall: number;
    playerOutName?: string;
    reason: string;
    headline: string;
  }[];
  recentNews?: {
    id: string;
    week: number;
    category: 'INJURY' | 'RECOVERY' | 'UPSET' | 'MILESTONE' | 'STARTER';
    text: string;
  }[];
  settings: GameSettings;
  createdAt: string;
  lastPlayedAt: string;
}

export type PlayRouteType = 
  | 'STREAK'
  | 'SLANT'
  | 'OUT'
  | 'IN'
  | 'POST'
  | 'CORNER'
  | 'CURL'
  | 'HITCH'
  | 'COMEBACK'
  | 'WHEEL'
  | 'SEAM'
  | 'SCREEN'
  | 'DRAG'
  | 'FADE'
  | 'DIG'
  | 'FLAT'
  | 'TEXAS'
  | 'CUSTOM';

export interface CustomRouteOffset {
  dx: number; // pixel offset from receiver start X
  dy: number; // pixel offset from receiver start Y
}

export interface DefenseZoneDrop {
  defenderSlotIndex: number; // 0..6 (0-3 DBs, 4-5 LBs)
  dxFromLos: number;         // yard pixels ahead/behind LOS
  yNorm: number;             // 0..1 vertical field ratio
  radiusPx: number;
}

export interface DefenseBlitzLane {
  defenderSlotIndex: number;
  targetDxFromLos: number;   // negative into offense backfield
  targetY: number;           // field Y pixel
}

export interface CustomDefenseSchemeConfig {
  scheme: DefensiveScheme;
  coverageDepth: 'PRESS' | 'BALANCED' | 'CUSHION';
  shadeDirection: 'INSIDE' | 'BALANCED' | 'OUTSIDE';
  qbSpyEnabled: boolean;
  blitzLanes: DefenseBlitzLane[];
  zoneDrops: DefenseZoneDrop[];
}

export interface AutoCoachCallInfo {
  side: 'OFFENSE' | 'DEFENSE';
  playName: string;
  fieldZone: string;
  reason: string;
}

export interface OffensivePlay {
  id: string;
  name: string;
  type: 'PASS' | 'RUN';
  formation: 'SHOTGUN' | 'I_FORMATION' | 'SINGLEBACK';
  description: string;
  routes: {
    receiverIndex: number;
    route: PlayRouteType;
  }[];
  customWaypoints?: Record<number, CustomRouteOffset[]>;
  motionTarget?: 'NONE' | 'WR1' | 'WR2' | 'TE' | 'WR3';
  isPlayAction?: boolean;
  isFlipped?: boolean;
  isRunLeft?: boolean;
  isRunInside?: boolean;
  isQbBootleg?: boolean;
  isAlwaysWorks?: boolean;
}

export type TrainingFocus = 'PASSING' | 'SPEED' | 'STRENGTH' | 'CATCHING' | 'DEFENSE' | 'TACTICAL';
