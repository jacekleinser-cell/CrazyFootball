import type { BallStyle, DefensiveScheme, WeatherType } from '../types/index.js';

export const VALID_TEAM_IDS = [
  'buf', 'mia', 'ne', 'nyj',
  'bal', 'cin', 'cle', 'pit',
  'hou', 'ind', 'jax', 'ten',
  'den', 'kc', 'lv', 'lac',
  'dal', 'nyg', 'phi', 'was',
  'chi', 'det', 'gb', 'min',
  'atl', 'car', 'no', 'tb',
  'ari', 'la', 'sf', 'sea',
] as const;

export const MP_DEFENSIVE_SCHEMES: readonly DefensiveScheme[] = [
  'COVER_1_PRESS',
  'COVER_1_ROBBER',
  'COVER_2_ZONE',
  'COVER_2_MAN',
  'COVER_3_SKY',
  'COVER_3_MATCH',
  'TAMPA_2',
  'QUARTERS_4',
  'COVER_6_HALF',
  'NICKEL_BLITZ',
  'DOUBLE_A_GAP',
  'CORNER_CAT_BLITZ',
  'FIRE_ZONE_BLITZ',
  'NICKEL_COVER_3',
  'DIME_PASS_SHELL',
  'PREVENT_DEEP',
  'ZERO_BLITZ',
  'GOAL_LINE',
] as const;

export type MpSeat = 'HOME' | 'AWAY';

export type MpRoomStatus =
  | 'LOBBY'
  | 'PRE_PLAY'
  | 'PLAY_ACTIVE'
  | 'EXTRA_POINT'
  | 'HALFTIME'
  | 'GAME_OVER';

export interface MpPlayerSeat {
  clientId: string;
  callsign: string;
  teamId: string;
  ready: boolean;
  connected: boolean;
  rematchVote: boolean;
}

export interface MpRoomConfig {
  quarterLengthMin: number;
  weather: WeatherType;
  ballStyle: BallStyle;
  isPublic: boolean;
}

export interface MpLedgerState {
  playSeq: number;
  quarter: number;
  timeRemaining: number;
  homeScore: number;
  awayScore: number;
  possession: MpSeat;
  down: number;
  distance: number;
  lineOfScrimmage: number;
  firstDownLine: number;
  homeTimeouts: number;
  awayTimeouts: number;
  extraPointMode: boolean;
  offenseLocked: boolean;
  defenseLocked: boolean;
  phase: MpRoomStatus;
  winnerSeat: MpSeat | null;
  endReason: string | null;
}

export interface MpRoomView {
  code: string;
  status: MpRoomStatus;
  hostSeat: 'HOME';
  config: MpRoomConfig;
  players: {
    HOME: MpPlayerSeat | null;
    AWAY: MpPlayerSeat | null;
  };
  ledger: MpLedgerState;
  createdAt: number;
}

export interface MpPublicRoomSummary {
  code: string;
  hostCallsign: string;
  hostTeamId: string;
  guestCallsign: string | null;
  guestTeamId: string | null;
  status: MpRoomStatus;
  quarterLengthMin: number;
  weather: WeatherType;
  playerCount: number;
  createdAt: number;
}

export interface MpInputPayload {
  moveX: number;
  moveY: number;
  sprint: boolean;
}

export type MpActionName =
  | 'THROW_RECEIVER'
  | 'THROW_BALL'
  | 'JUMP'
  | 'DIVE'
  | 'SLIDE'
  | 'JUKE'
  | 'STIFF_ARM'
  | 'PUMP'
  | 'SCRAMBLE'
  | 'ROLLOUT'
  | 'CYCLE_TRAJECTORY'
  | 'HOT_ROUTE'
  | 'SWITCH_DEFENDER'
  | 'SHED_BLOCK'
  | 'HIT_STICK'
  | 'BALL_HAWK'
  | 'KICK_PRESS'
  | 'CHOOSE_XP'
  | 'TIMEOUT'
  | 'RESUME_HALFTIME';

export interface MpActionPayload {
  action: MpActionName;
  receiverIndex?: number;
  passType?: 'BULLET' | 'NORMAL' | 'LOB';
  targetX?: number;
  targetY?: number;
  jukeDir?: -1 | 1;
  rollDir?: -1 | 1;
  hotRouteIdx?: number;
  xpChoice?: 'KICK' | 'TWO_PT';
}

export type MpEntityTuple = [
  number, // x
  number, // y
  number, // z
  number, // vx
  number, // vy
  number, // facing
  number, // animFrame
  number, // flags (1=hasBall, 2=diving, 4=hurdling, 8=sliding)
  number, // jerseyNumber
  number, // teamCode (0=HOME, 1=AWAY)
  number, // roleCode
  number  // timerPacked
];

export interface MpSnapshotPayload {
  seq: number;
  phase: string;
  quarter: number;
  timeRemaining: number;
  playClock: number;
  homeScore: number;
  awayScore: number;
  possession: MpSeat;
  down: number;
  distance: number;
  lineOfScrimmage: number;
  firstDownLine: number;
  cameraX: number;
  isClockStopped: boolean;
  extraPointMode: boolean;
  activePenaltyText: string | null;
  lastPlayResultText: string | null;
  selectedPlayId: string;
  defensiveScheme: DefensiveScheme;
  kickMeter: {
    active: boolean;
    mode: 'AIM' | 'POWER';
    cursor: number;
    targetMin: number;
    targetMax: number;
    accuracyConfirmed: boolean;
    lockedPower: number;
  } | null;
  ball: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    isInAir: boolean;
    isKick: boolean;
    isLiveFumble: boolean;
    carrierId: string | null;
    targetReceiverId: string | null;
    spinAngle: number;
  };
  entities: MpEntityTuple[];
  activeDefenderId: string | null;
  sfxPulse: string | null;
}

export interface MpPlayResultPayload {
  playSeq: number;
  nextStatus: 'PRE_PLAY' | 'EXTRA_POINT' | 'HALFTIME' | 'GAME_OVER';
  quarter: number;
  timeRemaining: number;
  homeScore: number;
  awayScore: number;
  possession: MpSeat;
  down: number;
  distance: number;
  lineOfScrimmage: number;
  firstDownLine: number;
  homeTimeouts: number;
  awayTimeouts: number;
  extraPointMode: boolean;
  pointsScored: 0 | 1 | 2 | 3 | 6 | 7 | 8;
  scoringSide: MpSeat | null;
  summary: string;
}

export type MpQuickChatCode =
  | 'GG'
  | 'NICE'
  | 'NICE_PLAY'
  | 'LOCK_IN'
  | 'BIG_HIT'
  | 'NO_WAY'
  | 'REMATCH';

export const MP_QUICK_CHAT_LABELS: Record<MpQuickChatCode, string> = {
  GG: 'GG!',
  NICE: 'Nice Play!',
  NICE_PLAY: 'Nice Play!',
  LOCK_IN: 'Lock In!',
  BIG_HIT: 'BIG HIT!',
  NO_WAY: 'No Way!',
  REMATCH: 'Rematch?',
};

export interface MpChatMessage {
  id: string;
  scope: 'LOBBY' | 'ROOM';
  roomCode?: string;
  clientId: string;
  callsign: string;
  teamId?: string;
  text: string;
  createdAt: number;
}

export interface MpLeaderboardEntry {
  key: string;
  callsign: string;
  elo: number;
  wins: number;
  losses: number;
  ties: number;
  gamesPlayed: number;
  pointsFor: number;
  pointsAgainst: number;
  streak: number;
  bestStreak: number;
  favoriteTeamId: string;
  updatedAt: number;
}

export interface MpMatchHistoryEntry {
  id: string;
  roomCode: string;
  homeCallsign: string;
  homeTeamId: string;
  homeScore: number;
  awayCallsign: string;
  awayTeamId: string;
  awayScore: number;
  winnerSeat: MpSeat | null;
  endReason: string;
  completedAt: number;
}

export interface MpMonthlyWinnerSummary {
  monthKey: string;
  monthLabel: string;
  callsign: string;
  teamId: string;
  elo: number;
  wins: number;
  losses: number;
}

export interface MpMonthlyRewardInfo {
  monthKey: string;
  monthLabel: string;
  code: string;
  redeemed: boolean;
  winnerCallsign: string;
}

export interface MpLeaderboardPayload {
  monthKey: string;
  monthLabel: string;
  entries: MpLeaderboardEntry[];
  totalPlayers: number;
  callerRank?: number | null;
  callerEntry?: MpLeaderboardEntry | null;
  previousMonthWinner?: MpMonthlyWinnerSummary | null;
  unclaimedReward?: MpMonthlyRewardInfo | null;
  recentMatches: MpMatchHistoryEntry[];
}

export interface MpRtcSignalPayload {
  kind: 'offer' | 'answer' | 'ice' | 'mic_state';
  sdp?: { type: string; sdp?: string };
  candidate?: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null };
  micActive?: boolean;
  muted?: boolean;
}

export interface MpPresencePayload {
  connectedClients: number;
  activeRooms: number;
  activeMatches: number;
  queuedPlayers: number;
}

export type MpClientMessage =
  | { type: 'mp:ping'; ts?: number }
  | { type: 'mp:create_room'; callsign?: string; teamId?: string; isPublic?: boolean }
  | { type: 'mp:join_room'; code: string; callsign?: string; teamId?: string }
  | { type: 'mp:leave_room' }
  | { type: 'mp:select_team'; teamId: string }
  | { type: 'mp:set_config'; config: Partial<MpRoomConfig> }
  | { type: 'mp:set_ready'; ready: boolean }
  | { type: 'mp:start_match' }
  | { type: 'mp:lock_play'; playId?: string; scheme?: DefensiveScheme }
  | { type: 'mp:input'; input: MpInputPayload }
  | { type: 'mp:action'; payload: MpActionPayload }
  | { type: 'mp:snapshot'; snapshot: MpSnapshotPayload }
  | { type: 'mp:play_result'; result: MpPlayResultPayload }
  | { type: 'mp:quick_chat'; code: MpQuickChatCode }
  | { type: 'mp:lobby_chat'; text: string; callsign?: string; teamId?: string }
  | { type: 'mp:room_chat'; text: string }
  | { type: 'mp:list_rooms' }
  | { type: 'mp:get_leaderboard'; callsign?: string }
  | { type: 'mp:rtc_signal'; signal: MpRtcSignalPayload }
  | { type: 'mp:forfeit' }
  | { type: 'mp:rematch_vote'; vote: boolean }
  | { type: 'mp:queue_join'; callsign?: string; teamId?: string }
  | { type: 'mp:queue_leave' };

export type MpServerMessage =
  | { type: 'mp:welcome'; clientId: string }
  | { type: 'mp:pong'; ts: number }
  | { type: 'mp:presence'; presence: MpPresencePayload }
  | { type: 'mp:lobby_history'; messages: MpChatMessage[] }
  | { type: 'mp:lobby_chat'; message: MpChatMessage }
  | { type: 'mp:room_chat'; message: MpChatMessage }
  | { type: 'mp:rooms_list'; rooms: MpPublicRoomSummary[] }
  | { type: 'mp:leaderboard'; leaderboard: MpLeaderboardPayload }
  | { type: 'mp:rtc_signal'; fromSeat: MpSeat; callsign: string; signal: MpRtcSignalPayload }
  | { type: 'mp:room_joined'; room: MpRoomView; seat: MpSeat }
  | { type: 'mp:room_state'; room: MpRoomView }
  | { type: 'mp:match_started'; room: MpRoomView }
  | { type: 'mp:play_snap'; playSeq: number; possession: MpSeat; offensePlayId: string; defenseScheme: DefensiveScheme }
  | { type: 'mp:remote_input'; fromSeat: MpSeat; input: MpInputPayload }
  | { type: 'mp:remote_action'; fromSeat: MpSeat; payload: MpActionPayload }
  | { type: 'mp:snapshot'; snapshot: MpSnapshotPayload }
  | { type: 'mp:ledger_sync'; room: MpRoomView; summary?: string }
  | { type: 'mp:quick_chat'; fromSeat: MpSeat; callsign: string; code: MpQuickChatCode }
  | { type: 'mp:opponent_status'; connected: boolean; graceSeconds?: number }
  | { type: 'mp:queue_status'; inQueue: boolean; position?: number }
  | { type: 'mp:error'; code: string; message: string };
