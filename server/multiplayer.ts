import type http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';
import type { BallStyle, DefensiveScheme, WeatherType } from '../src/types/index.js';
import {
  MP_DEFENSIVE_SCHEMES,
  MP_QUICK_CHAT_LABELS,
  MpActionName,
  MpChatMessage,
  MpClientMessage,
  MpLeaderboardEntry,
  MpLeaderboardPayload,
  MpLedgerState,
  MpMatchHistoryEntry,
  MpMonthlyRewardInfo,
  MpMonthlyWinnerSummary,
  MpPlayerSeat,
  MpPresencePayload,
  MpPublicRoomSummary,
  MpQuickChatCode,
  MpRoomConfig,
  MpRoomView,
  MpSeat,
  MpServerMessage,
  VALID_TEAM_IDS,
} from '../src/multiplayer/types.js';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const VALID_WEATHERS: WeatherType[] = ['CLEAR', 'NIGHT', 'RAIN', 'SNOW', 'WINDY', 'FOG'];
const VALID_BALL_STYLES: BallStyle[] = ['CLASSIC', 'RETRO_STRIPE', 'NEON_NIGHT', 'CHAMPIONSHIP_GOLD', 'SNOW_GRIP'];
const VALID_QUICK_CHAT_CODES = new Set<string>(Object.keys(MP_QUICK_CHAT_LABELS));

const OFFENSIVE_ACTIONS = new Set<MpActionName>([
  'THROW_RECEIVER',
  'THROW_BALL',
  'JUKE',
  'STIFF_ARM',
  'PUMP',
  'SCRAMBLE',
  'ROLLOUT',
  'CYCLE_TRAJECTORY',
  'HOT_ROUTE',
  'KICK_PRESS',
  'CHOOSE_XP',
]);

const DEFENSIVE_ACTIONS = new Set<MpActionName>([
  'SWITCH_DEFENDER',
  'SHED_BLOCK',
  'HIT_STICK',
  'BALL_HAWK',
]);

const NEUTRAL_ACTIONS = new Set<MpActionName>([
  'JUMP',
  'DIVE',
  'SLIDE',
  'TIMEOUT',
  'RESUME_HALFTIME',
]);

interface InternalClient {
  id: string;
  ws: WebSocket;
  callsign: string;
  teamId: string;
  roomCode: string | null;
  seat: MpSeat | null;
  lastChatAt: number;
  alive: boolean;
}

interface InternalRoom {
  code: string;
  status: MpRoomView['status'];
  config: MpRoomConfig;
  players: {
    HOME: MpPlayerSeat | null;
    AWAY: MpPlayerSeat | null;
  };
  ledger: MpLedgerState;
  secretOffensePlayId: string | null;
  secretDefenseScheme: DefensiveScheme | null;
  createdAt: number;
  matchRecorded: boolean;
  disconnectTimers: {
    HOME?: ReturnType<typeof setTimeout>;
    AWAY?: ReturnType<typeof setTimeout>;
  };
}

interface QueueEntry {
  clientId: string;
  callsign: string;
  teamId: string;
  joinedAt: number;
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeCallsign(raw: unknown): string {
  const cleaned = sanitizeText(raw, 18);
  return cleaned || 'PLAYER';
}

function normalizeTeamId(raw: unknown, fallback = 'buf'): string {
  if (typeof raw === 'string') {
    const id = raw.trim().toLowerCase();
    if ((VALID_TEAM_IDS as readonly string[]).includes(id)) {
      return id;
    }
  }
  return fallback;
}

function pickAlternateTeam(takenTeamId: string): string {
  const candidates = VALID_TEAM_IDS.filter((id) => id !== takenTeamId);
  return candidates[0] || 'kc';
}

function createInitialLedger(quarterLengthMin: number): MpLedgerState {
  return {
    playSeq: 0,
    quarter: 1,
    timeRemaining: Math.max(60, Math.round(quarterLengthMin * 60)),
    homeScore: 0,
    awayScore: 0,
    possession: 'HOME',
    down: 1,
    distance: 10,
    lineOfScrimmage: 25,
    firstDownLine: 35,
    homeTimeouts: 3,
    awayTimeouts: 3,
    extraPointMode: false,
    offenseLocked: false,
    defenseLocked: false,
    phase: 'PRE_PLAY',
    winnerSeat: null,
    endReason: null,
  };
}

function getMonthKey(ts = Date.now()): string {
  const d = new Date(ts);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function getMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr) || new Date().getUTCFullYear();
  const month = Number(mStr) || 1;
  const names = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  return `${names[(month - 1 + 12) % 12]} ${year}`;
}

function normalizeCallsignKey(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().toLowerCase();
}

function sortLeaderboardEntries(entries: Iterable<MpLeaderboardEntry>): MpLeaderboardEntry[] {
  return Array.from(entries).sort((a, b) => {
    if (b.elo !== a.elo) return b.elo - a.elo;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (a.losses !== b.losses) return a.losses - b.losses;
    return (b.pointsFor - b.pointsAgainst) - (a.pointsFor - a.pointsAgainst);
  });
}

interface StoredMonthlyRewardRecord {
  monthKey: string;
  winnerKey: string;
  winnerCallsign: string;
  winnerTeamId: string;
  winnerElo: number;
  winnerWins: number;
  winnerLosses: number;
  code: string;
  redeemed: boolean;
  redeemedAt?: number;
  createdAt: number;
}

interface PersistedLeaderboardFile {
  monthlyBuckets?: Record<string, MpLeaderboardEntry[]>;
  monthlyRewards?: Record<string, StoredMonthlyRewardRecord>;
  entries?: MpLeaderboardEntry[];
  recentMatches?: MpMatchHistoryEntry[];
}

function isRunningUnderTest(): boolean {
  return (
    process.env.NODE_ENV === 'test' ||
    process.argv.some((a) => a.includes('.test.') || a === '--test')
  );
}

export class MultiplayerHub {
  private wss: WebSocketServer | null = null;
  private clients = new Map<string, InternalClient>();
  private rooms = new Map<string, InternalRoom>();
  private queue: QueueEntry[] = [];
  private lobbyMessages: MpChatMessage[] = [];
  private monthlyBuckets = new Map<string, Map<string, MpLeaderboardEntry>>();
  private monthlyRewards = new Map<string, StoredMonthlyRewardRecord>();
  private recentMatches: MpMatchHistoryEntry[] = [];
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private leaderboardPath = path.join(process.cwd(), 'data', 'mp-leaderboard.json');

  constructor() {
    this.loadLeaderboard();
  }

  private getOrCreateMonthMap(monthKey: string): Map<string, MpLeaderboardEntry> {
    let bucket = this.monthlyBuckets.get(monthKey);
    if (!bucket) {
      bucket = new Map<string, MpLeaderboardEntry>();
      this.monthlyBuckets.set(monthKey, bucket);
    }
    return bucket;
  }

  private loadLeaderboard() {
    if (isRunningUnderTest()) return;
    try {
      if (!fs.existsSync(this.leaderboardPath)) return;
      const raw = fs.readFileSync(this.leaderboardPath, 'utf-8');
      const parsed = JSON.parse(raw) as PersistedLeaderboardFile;

      if (parsed.monthlyBuckets && typeof parsed.monthlyBuckets === 'object') {
        for (const [mKey, list] of Object.entries(parsed.monthlyBuckets)) {
          if (!Array.isArray(list)) continue;
          const bucket = this.getOrCreateMonthMap(mKey);
          for (const entry of list) {
            if (entry && typeof entry.key === 'string') {
              bucket.set(entry.key, entry);
            }
          }
        }
      } else if (Array.isArray(parsed.entries)) {
        const currentBucket = this.getOrCreateMonthMap(getMonthKey());
        for (const entry of parsed.entries) {
          if (entry && typeof entry.key === 'string') {
            currentBucket.set(entry.key, entry);
          }
        }
      }

      if (parsed.monthlyRewards && typeof parsed.monthlyRewards === 'object') {
        for (const [mKey, rec] of Object.entries(parsed.monthlyRewards)) {
          if (rec && typeof rec.code === 'string' && typeof rec.winnerKey === 'string') {
            this.monthlyRewards.set(mKey, rec);
          }
        }
      }

      if (Array.isArray(parsed.recentMatches)) {
        this.recentMatches = parsed.recentMatches.slice(0, 25);
      }

      this.finalizeCompletedMonths(getMonthKey());
    } catch {
      // Ignore corrupt or missing leaderboard file
    }
  }

  private saveLeaderboard() {
    if (isRunningUnderTest()) return;
    try {
      const dir = path.dirname(this.leaderboardPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const monthlyBuckets: Record<string, MpLeaderboardEntry[]> = {};
      for (const [mKey, bucket] of this.monthlyBuckets.entries()) {
        monthlyBuckets[mKey] = sortLeaderboardEntries(bucket.values());
      }
      const monthlyRewards: Record<string, StoredMonthlyRewardRecord> = {};
      for (const [mKey, rec] of this.monthlyRewards.entries()) {
        monthlyRewards[mKey] = rec;
      }
      const currentMonthEntries = monthlyBuckets[getMonthKey()]?.slice(0, 50) || [];
      const payload: PersistedLeaderboardFile = {
        monthlyBuckets,
        monthlyRewards,
        entries: currentMonthEntries,
        recentMatches: this.recentMatches.slice(0, 25),
      };
      fs.writeFileSync(this.leaderboardPath, JSON.stringify(payload, null, 2), 'utf-8');
    } catch {
      // Ignore disk write failure on read-only environments
    }
  }

  public finalizeCompletedMonths(activeMonthKey = getMonthKey()): boolean {
    let createdAny = false;
    for (const [mKey, bucket] of this.monthlyBuckets.entries()) {
      if (mKey >= activeMonthKey) continue;
      if (this.monthlyRewards.has(mKey)) continue;
      const sorted = sortLeaderboardEntries(bucket.values());
      const champ = sorted[0];
      if (!champ) continue;
      const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
      const compactMonth = mKey.replace('-', '');
      this.monthlyRewards.set(mKey, {
        monthKey: mKey,
        winnerKey: champ.key,
        winnerCallsign: champ.callsign,
        winnerTeamId: champ.favoriteTeamId,
        winnerElo: champ.elo,
        winnerWins: champ.wins,
        winnerLosses: champ.losses,
        code: `MPTOP1-${compactMonth}-${suffix}`,
        redeemed: false,
        createdAt: Date.now(),
      });
      createdAny = true;
    }
    if (createdAny) {
      this.saveLeaderboard();
    }
    return createdAny;
  }

  public redeemMonthlyCode(rawCode: string): {
    ok: boolean;
    error?: string;
    monthKey?: string;
    monthLabel?: string;
    winnerCallsign?: string;
  } {
    const normalized = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';
    if (!normalized) {
      return { ok: false, error: 'Enter a valid reward code.' };
    }
    for (const rec of this.monthlyRewards.values()) {
      if (rec.code.toUpperCase() === normalized) {
        if (rec.redeemed) {
          return {
            ok: false,
            error: `Code for ${getMonthLabel(rec.monthKey)} was already redeemed once and cannot be reused.`,
          };
        }
        rec.redeemed = true;
        rec.redeemedAt = Date.now();
        this.saveLeaderboard();
        for (const c of this.clients.values()) {
          this.send(c.ws, { type: 'mp:leaderboard', leaderboard: this.getLeaderboard(c.callsign) });
        }
        return {
          ok: true,
          monthKey: rec.monthKey,
          monthLabel: getMonthLabel(rec.monthKey),
          winnerCallsign: rec.winnerCallsign,
        };
      }
    }
    return { ok: false, error: 'Monthly #1 champion code is invalid or unknown.' };
  }

  public attach(httpServer: http.Server): WebSocketServer {
    const wss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });
    this.wss = wss;

    httpServer.on('upgrade', (req, socket, head) => {
      socket.on('error', () => {
        // Quietly absorb client handshake disconnects
      });
      const rawPath = (req.url || '').split('?')[0];
      const urlPath = rawPath.replace(/\/+/g, '/').replace(/\/+$/, '');
      if (urlPath !== '/ws/multiplayer' && !urlPath.endsWith('/ws/multiplayer')) {
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    });

    wss.on('connection', (ws) => {
      this.handleConnection(ws);
    });

    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = setInterval(() => {
      for (const [id, client] of this.clients) {
        if (!client.alive) {
          try {
            client.ws.terminate();
          } catch {
            // ignore
          }
          this.handleDisconnect(id);
          continue;
        }
        client.alive = false;
        try {
          client.ws.ping();
        } catch {
          // ignore
        }
      }
    }, 25000);
    this.heartbeatTimer.unref?.();

    return wss;
  }

  public closeAll() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const room of this.rooms.values()) {
      if (room.disconnectTimers.HOME) clearTimeout(room.disconnectTimers.HOME);
      if (room.disconnectTimers.AWAY) clearTimeout(room.disconnectTimers.AWAY);
    }
    for (const client of this.clients.values()) {
      try {
        client.ws.close();
      } catch {
        // ignore
      }
    }
    this.clients.clear();
    this.rooms.clear();
    this.queue = [];
    if (this.wss) {
      try {
        this.wss.close();
      } catch {
        // ignore
      }
      this.wss = null;
    }
  }

  public getStats(): MpPresencePayload & { connectedClients: number; activeRooms: number; activeMatches: number; queuedPlayers: number } {
    let activeMatches = 0;
    for (const room of this.rooms.values()) {
      if (room.status !== 'LOBBY' && room.status !== 'GAME_OVER') {
        activeMatches += 1;
      }
    }
    return {
      connectedClients: this.clients.size,
      activeRooms: this.rooms.size,
      activeMatches,
      queuedPlayers: this.queue.length,
    };
  }

  public getPublicRooms(): MpPublicRoomSummary[] {
    const out: MpPublicRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (!room.config.isPublic) continue;
      if (room.status !== 'LOBBY') continue;
      const home = room.players.HOME;
      if (!home) continue;
      const away = room.players.AWAY;
      out.push({
        code: room.code,
        hostCallsign: home.callsign,
        hostTeamId: home.teamId,
        guestCallsign: away?.callsign || null,
        guestTeamId: away?.teamId || null,
        status: room.status,
        quarterLengthMin: room.config.quarterLengthMin,
        weather: room.config.weather,
        playerCount: (home ? 1 : 0) + (away ? 1 : 0),
        createdAt: room.createdAt,
      });
    }
    return out.sort((a, b) => b.createdAt - a.createdAt).slice(0, 24);
  }

  public getLeaderboard(callerCallsign?: string, monthKeyOverride?: string): MpLeaderboardPayload {
    const activeMonthKey = monthKeyOverride || getMonthKey();
    this.finalizeCompletedMonths(activeMonthKey);

    const bucket = this.monthlyBuckets.get(activeMonthKey);
    const sorted = bucket ? sortLeaderboardEntries(bucket.values()) : [];
    const top50 = sorted.slice(0, 50);

    const callerKey = normalizeCallsignKey(callerCallsign);
    let callerRank: number | null = null;
    let callerEntry: MpLeaderboardEntry | null = null;
    if (callerKey) {
      const idx = sorted.findIndex((e) => e.key === callerKey);
      if (idx >= 0) {
        callerRank = idx + 1;
        callerEntry = sorted[idx];
      }
    }

    // Identify the most recently finalized month's #1 winner & unclaimed code (only exposed to the matching winner)
    const pastRewardKeys = Array.from(this.monthlyRewards.keys())
      .filter((k) => k < activeMonthKey)
      .sort()
      .reverse();
    let previousMonthWinner: MpMonthlyWinnerSummary | null = null;
    let unclaimedReward: MpMonthlyRewardInfo | null = null;

    if (pastRewardKeys.length > 0) {
      const latestRec = this.monthlyRewards.get(pastRewardKeys[0])!;
      previousMonthWinner = {
        monthKey: latestRec.monthKey,
        monthLabel: getMonthLabel(latestRec.monthKey),
        callsign: latestRec.winnerCallsign,
        teamId: latestRec.winnerTeamId,
        elo: latestRec.winnerElo,
        wins: latestRec.winnerWins,
        losses: latestRec.winnerLosses,
      };
    }

    if (callerKey) {
      for (const mKey of pastRewardKeys) {
        const rec = this.monthlyRewards.get(mKey)!;
        if (rec.winnerKey === callerKey && !rec.redeemed) {
          unclaimedReward = {
            monthKey: rec.monthKey,
            monthLabel: getMonthLabel(rec.monthKey),
            code: rec.code,
            redeemed: rec.redeemed,
            winnerCallsign: rec.winnerCallsign,
          };
          break;
        }
      }
    }

    return {
      monthKey: activeMonthKey,
      monthLabel: getMonthLabel(activeMonthKey),
      entries: top50,
      totalPlayers: sorted.length,
      callerRank,
      callerEntry,
      previousMonthWinner,
      unclaimedReward,
      recentMatches: this.recentMatches.slice(0, 25),
    };
  }

  private send(ws: WebSocket, msg: MpServerMessage) {
    if (ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // ignore closed socket error
    }
  }

  private sendError(client: InternalClient, code: string, message: string) {
    this.send(client.ws, { type: 'mp:error', code, message });
  }

  private toRoomView(room: InternalRoom): MpRoomView {
    return {
      code: room.code,
      status: room.status,
      hostSeat: 'HOME',
      config: { ...room.config },
      players: {
        HOME: room.players.HOME ? { ...room.players.HOME } : null,
        AWAY: room.players.AWAY ? { ...room.players.AWAY } : null,
      },
      ledger: { ...room.ledger },
      createdAt: room.createdAt,
    };
  }

  private broadcastRoom(room: InternalRoom, msg: MpServerMessage, excludeClientId?: string) {
    for (const seat of ['HOME', 'AWAY'] as MpSeat[]) {
      const seatPlayer = room.players[seat];
      if (!seatPlayer || seatPlayer.clientId === excludeClientId) continue;
      const target = this.clients.get(seatPlayer.clientId);
      if (target) this.send(target.ws, msg);
    }
  }

  private broadcastAll(msg: MpServerMessage) {
    for (const client of this.clients.values()) {
      this.send(client.ws, msg);
    }
  }

  private broadcastPresence() {
    this.broadcastAll({ type: 'mp:presence', presence: this.getStats() });
  }

  private broadcastPublicRooms() {
    this.broadcastAll({ type: 'mp:rooms_list', rooms: this.getPublicRooms() });
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 25; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += ROOM_CODE_CHARS[crypto.randomInt(0, ROOM_CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return String(Date.now()).slice(-6).toUpperCase();
  }

  private handleConnection(ws: WebSocket) {
    const clientId = crypto.randomUUID();
    const client: InternalClient = {
      id: clientId,
      ws,
      callsign: 'PLAYER',
      teamId: 'buf',
      roomCode: null,
      seat: null,
      lastChatAt: 0,
      alive: true,
    };
    this.clients.set(clientId, client);

    ws.on('pong', () => {
      client.alive = true;
    });

    ws.on('message', (raw) => {
      client.alive = true;
      let parsed: MpClientMessage;
      try {
        parsed = JSON.parse(String(raw)) as MpClientMessage;
      } catch {
        this.sendError(client, 'BAD_JSON', 'Malformed WebSocket payload.');
        return;
      }
      if (!parsed || typeof parsed.type !== 'string') {
        this.sendError(client, 'BAD_MESSAGE', 'Missing message type.');
        return;
      }
      this.handleMessage(client, parsed);
    });

    ws.on('close', () => {
      this.handleDisconnect(clientId);
    });

    ws.on('error', () => {
      this.handleDisconnect(clientId);
    });

    this.send(ws, { type: 'mp:welcome', clientId });
    this.send(ws, { type: 'mp:lobby_history', messages: this.lobbyMessages });
    this.send(ws, { type: 'mp:leaderboard', leaderboard: this.getLeaderboard() });
    this.send(ws, { type: 'mp:rooms_list', rooms: this.getPublicRooms() });
    this.broadcastPresence();
  }

  private removeFromQueue(client: InternalClient) {
    const prevLen = this.queue.length;
    this.queue = this.queue.filter((q) => q.clientId !== client.id);
    if (this.queue.length !== prevLen) {
      this.send(client.ws, { type: 'mp:queue_status', inQueue: false });
      this.broadcastPresence();
    }
  }

  private leaveCurrentRoom(client: InternalClient) {
    if (!client.roomCode || !client.seat) return;
    const room = this.rooms.get(client.roomCode);
    const prevSeat = client.seat;
    client.roomCode = null;
    client.seat = null;
    if (!room) return;

    if (room.disconnectTimers[prevSeat]) {
      clearTimeout(room.disconnectTimers[prevSeat]);
      delete room.disconnectTimers[prevSeat];
    }

    if (room.status === 'LOBBY' || room.status === 'GAME_OVER') {
      room.players[prevSeat] = null;
      if (!room.players.HOME && !room.players.AWAY) {
        this.rooms.delete(room.code);
      } else if (prevSeat === 'HOME' && room.players.AWAY) {
        // Promote AWAY to HOME in lobby
        room.players.HOME = { ...room.players.AWAY, ready: false, rematchVote: false };
        room.players.AWAY = null;
        const promoted = this.clients.get(room.players.HOME.clientId);
        if (promoted) {
          promoted.seat = 'HOME';
          this.send(promoted.ws, { type: 'mp:room_joined', room: this.toRoomView(room), seat: 'HOME' });
        }
      } else {
        this.broadcastRoom(room, { type: 'mp:room_state', room: this.toRoomView(room) });
      }
    } else {
      // Mid-match intentional leave awards forfeit victory to remaining player
      const otherSeat: MpSeat = prevSeat === 'HOME' ? 'AWAY' : 'HOME';
      const leaver = room.players[prevSeat];
      if (leaver) leaver.connected = false;
      room.status = 'GAME_OVER';
      room.ledger.phase = 'GAME_OVER';
      room.ledger.winnerSeat = otherSeat;
      room.ledger.endReason = `${leaver?.callsign || prevSeat} left the match`;
      this.recordCompletedMatch(room);
      this.broadcastRoom(room, {
        type: 'mp:ledger_sync',
        room: this.toRoomView(room),
        summary: room.ledger.endReason,
      });
      room.players[prevSeat] = null;
      if (!room.players.HOME && !room.players.AWAY) {
        this.rooms.delete(room.code);
      }
    }
    this.broadcastPresence();
    this.broadcastPublicRooms();
  }

  private handleDisconnect(clientId: string) {
    const client = this.clients.get(clientId);
    if (!client) return;
    this.clients.delete(clientId);
    this.queue = this.queue.filter((q) => q.clientId !== clientId);

    if (client.roomCode && client.seat) {
      const room = this.rooms.get(client.roomCode);
      const seat = client.seat;
      if (room && room.players[seat]) {
        if (room.status === 'LOBBY') {
          this.leaveCurrentRoom(client);
        } else if (room.status === 'GAME_OVER') {
          room.players[seat] = null;
          if (!room.players.HOME && !room.players.AWAY) {
            this.rooms.delete(room.code);
          } else {
            this.broadcastRoom(room, { type: 'mp:room_state', room: this.toRoomView(room) });
          }
        } else {
          room.players[seat]!.connected = false;
          this.broadcastRoom(room, {
            type: 'mp:opponent_status',
            connected: false,
            graceSeconds: 20,
          });
          this.broadcastRoom(room, { type: 'mp:room_state', room: this.toRoomView(room) });

          if (room.disconnectTimers[seat]) clearTimeout(room.disconnectTimers[seat]);
          room.disconnectTimers[seat] = setTimeout(() => {
            const activeRoom = this.rooms.get(room.code);
            if (!activeRoom) return;
            const seatPlayer = activeRoom.players[seat];
            if (!seatPlayer || seatPlayer.connected || activeRoom.status === 'GAME_OVER') return;
            const winnerSeat: MpSeat = seat === 'HOME' ? 'AWAY' : 'HOME';
            activeRoom.status = 'GAME_OVER';
            activeRoom.ledger.phase = 'GAME_OVER';
            activeRoom.ledger.winnerSeat = winnerSeat;
            activeRoom.ledger.endReason = `${seatPlayer.callsign} disconnected (20s timeout)`;
            this.recordCompletedMatch(activeRoom);
            this.broadcastRoom(activeRoom, {
              type: 'mp:ledger_sync',
              room: this.toRoomView(activeRoom),
              summary: activeRoom.ledger.endReason,
            });
            this.broadcastPresence();
          }, 20000);
          room.disconnectTimers[seat]?.unref?.();
        }
      }
    }

    this.broadcastPresence();
    this.broadcastPublicRooms();
  }

  public recordCompletedMatch(room: InternalRoom, timestampOverride?: number) {
    if (room.matchRecorded) return;
    const home = room.players.HOME;
    const away = room.players.AWAY;
    if (!home || !away) return;
    room.matchRecorded = true;

    const homeKey = home.callsign.trim().toLowerCase();
    const awayKey = away.callsign.trim().toLowerCase();
    const now = typeof timestampOverride === 'number' ? timestampOverride : Date.now();
    const monthKey = getMonthKey(now);
    const monthBucket = this.getOrCreateMonthMap(monthKey);

    const getOrCreate = (key: string, callsign: string, teamId: string): MpLeaderboardEntry => {
      const existing = monthBucket.get(key);
      if (existing) return existing;
      const fresh: MpLeaderboardEntry = {
        key,
        callsign,
        elo: 1000,
        wins: 0,
        losses: 0,
        ties: 0,
        gamesPlayed: 0,
        pointsFor: 0,
        pointsAgainst: 0,
        streak: 0,
        bestStreak: 0,
        favoriteTeamId: teamId,
        updatedAt: now,
      };
      monthBucket.set(key, fresh);
      return fresh;
    };

    const homeEntry = getOrCreate(homeKey, home.callsign, home.teamId);
    const awayEntry = getOrCreate(awayKey, away.callsign, away.teamId);
    homeEntry.callsign = home.callsign;
    awayEntry.callsign = away.callsign;
    homeEntry.favoriteTeamId = home.teamId;
    awayEntry.favoriteTeamId = away.teamId;

    let winnerSeat = room.ledger.winnerSeat;
    if (!winnerSeat) {
      if (room.ledger.homeScore > room.ledger.awayScore) winnerSeat = 'HOME';
      else if (room.ledger.awayScore > room.ledger.homeScore) winnerSeat = 'AWAY';
    }

    const homeActual = winnerSeat === 'HOME' ? 1 : winnerSeat === 'AWAY' ? 0 : 0.5;
    const awayActual = 1 - homeActual;

    const expHome = 1 / (1 + Math.pow(10, (awayEntry.elo - homeEntry.elo) / 400));
    const expAway = 1 - expHome;
    const K = 32;

    if (homeKey !== awayKey) {
      homeEntry.elo = Math.max(400, Math.round(homeEntry.elo + K * (homeActual - expHome)));
      awayEntry.elo = Math.max(400, Math.round(awayEntry.elo + K * (awayActual - expAway)));
    }

    homeEntry.gamesPlayed += 1;
    awayEntry.gamesPlayed += 1;
    homeEntry.pointsFor += room.ledger.homeScore;
    homeEntry.pointsAgainst += room.ledger.awayScore;
    awayEntry.pointsFor += room.ledger.awayScore;
    awayEntry.pointsAgainst += room.ledger.homeScore;
    homeEntry.updatedAt = now;
    awayEntry.updatedAt = now;

    if (winnerSeat === 'HOME') {
      homeEntry.wins += 1;
      homeEntry.streak += 1;
      homeEntry.bestStreak = Math.max(homeEntry.bestStreak, homeEntry.streak);
      awayEntry.losses += 1;
      awayEntry.streak = 0;
    } else if (winnerSeat === 'AWAY') {
      awayEntry.wins += 1;
      awayEntry.streak += 1;
      awayEntry.bestStreak = Math.max(awayEntry.bestStreak, awayEntry.streak);
      homeEntry.losses += 1;
      homeEntry.streak = 0;
    } else {
      homeEntry.ties += 1;
      awayEntry.ties += 1;
      homeEntry.streak = 0;
      awayEntry.streak = 0;
    }

    this.recentMatches.unshift({
      id: `${room.code}-${now}`,
      roomCode: room.code,
      homeCallsign: home.callsign,
      homeTeamId: home.teamId,
      homeScore: room.ledger.homeScore,
      awayCallsign: away.callsign,
      awayTeamId: away.teamId,
      awayScore: room.ledger.awayScore,
      winnerSeat,
      endReason: room.ledger.endReason || 'Final Whistle',
      completedAt: now,
    });
    this.recentMatches = this.recentMatches.slice(0, 25);

    this.saveLeaderboard();
    for (const c of this.clients.values()) {
      this.send(c.ws, { type: 'mp:leaderboard', leaderboard: this.getLeaderboard(c.callsign) });
    }
  }

  private getClientRoom(client: InternalClient): { room: InternalRoom; seat: MpSeat } | null {
    if (!client.roomCode || !client.seat) {
      this.sendError(client, 'NOT_IN_ROOM', 'Join or create a room first.');
      return null;
    }
    const room = this.rooms.get(client.roomCode);
    if (!room) {
      client.roomCode = null;
      client.seat = null;
      this.sendError(client, 'ROOM_NOT_FOUND', 'Room no longer exists.');
      return null;
    }
    return { room, seat: client.seat };
  }

  private handleMessage(client: InternalClient, msg: MpClientMessage) {
    switch (msg.type) {
      case 'mp:ping': {
        this.send(client.ws, { type: 'mp:pong', ts: Number(msg.ts) || Date.now() });
        return;
      }

      case 'mp:list_rooms': {
        this.send(client.ws, { type: 'mp:rooms_list', rooms: this.getPublicRooms() });
        return;
      }

      case 'mp:get_leaderboard': {
        if (typeof msg.callsign === 'string' && msg.callsign.trim()) {
          client.callsign = sanitizeCallsign(msg.callsign);
        }
        this.send(client.ws, {
          type: 'mp:leaderboard',
          leaderboard: this.getLeaderboard(client.callsign),
        });
        return;
      }

      case 'mp:lobby_chat': {
        const now = Date.now();
        if (now - client.lastChatAt < 500) {
          this.sendError(client, 'RATE_LIMIT', 'Slow down a moment before sending another message.');
          return;
        }
        const text = sanitizeText(msg.text, 160);
        if (!text) return;
        client.lastChatAt = now;
        const callsign = msg.callsign ? sanitizeCallsign(msg.callsign) : client.callsign;
        client.callsign = callsign;
        const teamId = msg.teamId ? normalizeTeamId(msg.teamId, client.teamId) : client.teamId;
        client.teamId = teamId;

        const chatMsg: MpChatMessage = {
          id: crypto.randomUUID(),
          scope: 'LOBBY',
          clientId: client.id,
          callsign,
          teamId,
          text,
          createdAt: now,
        };
        this.lobbyMessages.push(chatMsg);
        if (this.lobbyMessages.length > 50) {
          this.lobbyMessages.shift();
        }
        this.broadcastAll({ type: 'mp:lobby_chat', message: chatMsg });
        return;
      }

      case 'mp:room_chat': {
        const ctx = this.getClientRoom(client);
        if (!ctx) return;
        const now = Date.now();
        if (now - client.lastChatAt < 450) {
          this.sendError(client, 'RATE_LIMIT', 'Slow down a moment before sending another message.');
          return;
        }
        const text = sanitizeText(msg.text, 160);
        if (!text) return;
        client.lastChatAt = now;
        const seatPlayer = ctx.room.players[ctx.seat];
        const chatMsg: MpChatMessage = {
          id: crypto.randomUUID(),
          scope: 'ROOM',
          roomCode: ctx.room.code,
          clientId: client.id,
          callsign: seatPlayer?.callsign || client.callsign,
          teamId: seatPlayer?.teamId || client.teamId,
          text,
          createdAt: now,
        };
        this.broadcastRoom(ctx.room, { type: 'mp:room_chat', message: chatMsg });
        return;
      }

      case 'mp:rtc_signal': {
        const ctx = this.getClientRoom(client);
        if (!ctx) return;
        const sig = msg.signal;
        if (!sig || !['offer', 'answer', 'ice', 'mic_state'].includes(sig.kind)) return;
        const senderCallsign = ctx.room.players[ctx.seat]?.callsign || client.callsign;
        this.broadcastRoom(
          ctx.room,
          {
            type: 'mp:rtc_signal',
            fromSeat: ctx.seat,
            callsign: senderCallsign,
            signal: sig,
          },
          client.id
        );
        return;
      }

      case 'mp:create_room': {
        this.removeFromQueue(client);
        this.leaveCurrentRoom(client);
        const callsign = sanitizeCallsign(msg.callsign);
        const teamId = normalizeTeamId(msg.teamId, 'buf');
        client.callsign = callsign;
        client.teamId = teamId;

        const code = this.generateRoomCode();
        const config: MpRoomConfig = {
          quarterLengthMin: 3,
          weather: 'CLEAR',
          ballStyle: 'CLASSIC',
          isPublic: msg.isPublic === true,
        };
        const room: InternalRoom = {
          code,
          status: 'LOBBY',
          config,
          players: {
            HOME: {
              clientId: client.id,
              callsign,
              teamId,
              ready: false,
              connected: true,
              rematchVote: false,
            },
            AWAY: null,
          },
          ledger: createInitialLedger(config.quarterLengthMin),
          secretOffensePlayId: null,
          secretDefenseScheme: null,
          createdAt: Date.now(),
          matchRecorded: false,
          disconnectTimers: {},
        };
        this.rooms.set(code, room);
        client.roomCode = code;
        client.seat = 'HOME';
        this.send(client.ws, { type: 'mp:room_joined', room: this.toRoomView(room), seat: 'HOME' });
        this.broadcastPresence();
        this.broadcastPublicRooms();
        return;
      }

      case 'mp:join_room': {
        const code = sanitizeText(msg.code, 10).toUpperCase();
        const room = this.rooms.get(code);
        if (!room) {
          this.sendError(client, 'ROOM_NOT_FOUND', `Room ${code} was not found.`);
          return;
        }
        if (room.players.AWAY && room.players.HOME) {
          this.sendError(client, 'ROOM_FULL', `Room ${code} is already full.`);
          return;
        }
        this.removeFromQueue(client);
        this.leaveCurrentRoom(client);

        const callsign = sanitizeCallsign(msg.callsign);
        let teamId = normalizeTeamId(msg.teamId, 'kc');
        const seat: MpSeat = !room.players.HOME ? 'HOME' : 'AWAY';
        const otherSeat: MpSeat = seat === 'HOME' ? 'AWAY' : 'HOME';
        const otherTeam = room.players[otherSeat]?.teamId;
        if (otherTeam && teamId === otherTeam) {
          teamId = pickAlternateTeam(otherTeam);
        }

        client.callsign = callsign;
        client.teamId = teamId;
        client.roomCode = room.code;
        client.seat = seat;

        room.players[seat] = {
          clientId: client.id,
          callsign,
          teamId,
          ready: false,
          connected: true,
          rematchVote: false,
        };

        const view = this.toRoomView(room);
        this.send(client.ws, { type: 'mp:room_joined', room: view, seat });
        this.broadcastRoom(room, { type: 'mp:room_state', room: view }, client.id);
        this.broadcastPresence();
        this.broadcastPublicRooms();
        return;
      }

      case 'mp:leave_room': {
        this.leaveCurrentRoom(client);
        return;
      }

      case 'mp:queue_join': {
        this.leaveCurrentRoom(client);
        const callsign = sanitizeCallsign(msg.callsign);
        const teamId = normalizeTeamId(msg.teamId, 'buf');
        client.callsign = callsign;
        client.teamId = teamId;

        // Deduplicate
        this.queue = this.queue.filter((q) => q.clientId !== client.id);

        if (this.queue.length > 0) {
          const opponentEntry = this.queue.shift()!;
          const opponentClient = this.clients.get(opponentEntry.clientId);
          if (opponentClient) {
            const code = this.generateRoomCode();
            const homeTeamId = opponentEntry.teamId;
            const awayTeamId = teamId === homeTeamId ? pickAlternateTeam(homeTeamId) : teamId;
            const config: MpRoomConfig = {
              quarterLengthMin: 3,
              weather: 'CLEAR',
              ballStyle: 'CLASSIC',
              isPublic: false,
            };
            const room: InternalRoom = {
              code,
              status: 'LOBBY',
              config,
              players: {
                HOME: {
                  clientId: opponentClient.id,
                  callsign: opponentEntry.callsign,
                  teamId: homeTeamId,
                  ready: false,
                  connected: true,
                  rematchVote: false,
                },
                AWAY: {
                  clientId: client.id,
                  callsign,
                  teamId: awayTeamId,
                  ready: false,
                  connected: true,
                  rematchVote: false,
                },
              },
              ledger: createInitialLedger(config.quarterLengthMin),
              secretOffensePlayId: null,
              secretDefenseScheme: null,
              createdAt: Date.now(),
              matchRecorded: false,
              disconnectTimers: {},
            };
            this.rooms.set(code, room);
            opponentClient.roomCode = code;
            opponentClient.seat = 'HOME';
            client.roomCode = code;
            client.seat = 'AWAY';

            const view = this.toRoomView(room);
            this.send(opponentClient.ws, { type: 'mp:queue_status', inQueue: false });
            this.send(client.ws, { type: 'mp:queue_status', inQueue: false });
            this.send(opponentClient.ws, { type: 'mp:room_joined', room: view, seat: 'HOME' });
            this.send(client.ws, { type: 'mp:room_joined', room: view, seat: 'AWAY' });
            this.broadcastPresence();
            return;
          }
        }

        this.queue.push({
          clientId: client.id,
          callsign,
          teamId,
          joinedAt: Date.now(),
        });
        this.send(client.ws, { type: 'mp:queue_status', inQueue: true, position: this.queue.length });
        this.broadcastPresence();
        return;
      }

      case 'mp:queue_leave': {
        this.removeFromQueue(client);
        return;
      }

      case 'mp:select_team': {
        const ctx = this.getClientRoom(client);
        if (!ctx) return;
        const { room, seat } = ctx;
        if (room.status !== 'LOBBY') {
          this.sendError(client, 'MATCH_STARTED', 'Teams are locked after kickoff.');
          return;
        }
        const teamId = normalizeTeamId(msg.teamId, '');
        if (!teamId) {
          this.sendError(client, 'INVALID_TEAM', 'Unknown NFL team selected.');
          return;
        }
        const otherSeat: MpSeat = seat === 'HOME' ? 'AWAY' : 'HOME';
        if (room.players[otherSeat]?.teamId === teamId) {
          this.sendError(client, 'TEAM_TAKEN', 'Your opponent has already claimed that team.');
          return;
        }
        if (room.players[seat]) {
          room.players[seat]!.teamId = teamId;
          room.players[seat]!.ready = false;
        }
        client.teamId = teamId;
        this.broadcastRoom(room, { type: 'mp:room_state', room: this.toRoomView(room) });
        this.broadcastPublicRooms();
        return;
      }

      case 'mp:set_config': {
        const ctx = this.getClientRoom(client);
        if (!ctx) return;
        const { room, seat } = ctx;
        if (seat !== 'HOME') {
          this.sendError(client, 'HOST_ONLY', 'Only the HOME host can change match settings.');
          return;
        }
        if (room.status !== 'LOBBY') {
          this.sendError(client, 'MATCH_STARTED', 'Settings cannot be changed during play.');
          return;
        }
        const cfg = msg.config || {};
        if (typeof cfg.quarterLengthMin === 'number') {
          const allowed = [2, 3, 4, 5].includes(cfg.quarterLengthMin)
            ? cfg.quarterLengthMin
            : Math.max(1, Math.min(8, Math.round(cfg.quarterLengthMin)));
          room.config.quarterLengthMin = allowed;
          room.ledger.timeRemaining = allowed * 60;
        }
        if (cfg.weather && VALID_WEATHERS.includes(cfg.weather)) {
          room.config.weather = cfg.weather;
        }
        if (cfg.ballStyle && VALID_BALL_STYLES.includes(cfg.ballStyle)) {
          room.config.ballStyle = cfg.ballStyle;
        }
        if (typeof cfg.isPublic === 'boolean') {
          room.config.isPublic = cfg.isPublic;
        }
        this.broadcastRoom(room, { type: 'mp:room_state', room: this.toRoomView(room) });
        this.broadcastPublicRooms();
        return;
      }

      case 'mp:set_ready': {
        const ctx = this.getClientRoom(client);
        if (!ctx) return;
        const { room, seat } = ctx;
        if (!room.players[seat]) return;
        room.players[seat]!.ready = Boolean(msg.ready);
        this.broadcastRoom(room, { type: 'mp:room_state', room: this.toRoomView(room) });
        return;
      }

      case 'mp:start_match': {
        const ctx = this.getClientRoom(client);
        if (!ctx) return;
        const { room, seat } = ctx;
        if (seat !== 'HOME') {
          this.sendError(client, 'HOST_ONLY', 'Only the host can start the match.');
          return;
        }
        if (!room.players.HOME || !room.players.AWAY) {
          this.sendError(client, 'NEED_OPPONENT', 'Waiting for an opponent to join before kickoff.');
          return;
        }
        if (!room.players.HOME.ready || !room.players.AWAY.ready) {
          this.sendError(client, 'NOT_READY', 'Both coaches must mark READY before kickoff.');
          return;
        }
        room.status = 'PRE_PLAY';
        room.ledger = createInitialLedger(room.config.quarterLengthMin);
        room.secretOffensePlayId = null;
        room.secretDefenseScheme = null;
        room.matchRecorded = false;
        this.broadcastRoom(room, { type: 'mp:match_started', room: this.toRoomView(room) });
        this.broadcastPresence();
        this.broadcastPublicRooms();
        return;
      }

      case 'mp:lock_play': {
        const ctx = this.getClientRoom(client);
        if (!ctx) return;
        const { room, seat } = ctx;
        if (!['PRE_PLAY', 'EXTRA_POINT', 'HALFTIME'].includes(room.status)) {
          this.sendError(client, 'NOT_PRE_PLAY', 'Plays can only be locked before the snap.');
          return;
        }

        const offenseSeat = room.ledger.possession;
        if (seat === offenseSeat) {
          const playId = typeof msg.playId === 'string' ? msg.playId.trim() : '';
          if (!playId || playId.length > 64) {
            this.sendError(client, 'INVALID_PLAY', 'Select a valid offensive play before locking in.');
            return;
          }
          room.secretOffensePlayId = playId;
          room.ledger.offenseLocked = true;
        } else {
          const scheme = msg.scheme;
          if (!scheme || !(MP_DEFENSIVE_SCHEMES as readonly string[]).includes(scheme)) {
            this.sendError(client, 'INVALID_SCHEME', 'Select a valid defensive scheme before locking in.');
            return;
          }
          room.secretDefenseScheme = scheme;
          room.ledger.defenseLocked = true;
        }

        this.broadcastRoom(room, { type: 'mp:room_state', room: this.toRoomView(room) });

        if (
          room.ledger.offenseLocked &&
          room.ledger.defenseLocked &&
          room.secretOffensePlayId &&
          room.secretDefenseScheme
        ) {
          const offensePlayId = room.secretOffensePlayId;
          const defenseScheme = room.secretDefenseScheme;
          room.secretOffensePlayId = null;
          room.secretDefenseScheme = null;
          room.ledger.offenseLocked = false;
          room.ledger.defenseLocked = false;
          room.ledger.playSeq += 1;
          room.status = 'PLAY_ACTIVE';
          room.ledger.phase = 'PLAY_ACTIVE';

          this.broadcastRoom(room, {
            type: 'mp:play_snap',
            playSeq: room.ledger.playSeq,
            possession: room.ledger.possession,
            offensePlayId,
            defenseScheme,
          });
        }
        return;
      }

      case 'mp:input': {
        const ctx = this.getClientRoom(client);
        if (!ctx) return;
        const { room, seat } = ctx;
        const raw = msg.input || { moveX: 0, moveY: 0, sprint: false };
        const clamped = {
          moveX: Math.max(-1, Math.min(1, Number(raw.moveX) || 0)),
          moveY: Math.max(-1, Math.min(1, Number(raw.moveY) || 0)),
          sprint: Boolean(raw.sprint),
        };
        this.broadcastRoom(
          room,
          { type: 'mp:remote_input', fromSeat: seat, input: clamped },
          client.id
        );
        return;
      }

      case 'mp:action': {
        const ctx = this.getClientRoom(client);
        if (!ctx) return;
        const { room, seat } = ctx;
        const payload = msg.payload;
        if (!payload || typeof payload.action !== 'string') {
          this.sendError(client, 'INVALID_ACTION', 'Missing action payload.');
          return;
        }
        const action = payload.action;
        const isOffense = seat === room.ledger.possession;

        if (OFFENSIVE_ACTIONS.has(action)) {
          if (!isOffense) {
            this.sendError(client, 'WRONG_SIDE', 'Only the offense can trigger offensive actions.');
            return;
          }
        } else if (DEFENSIVE_ACTIONS.has(action)) {
          if (isOffense) {
            this.sendError(client, 'WRONG_SIDE', 'Only the defense can trigger defensive actions.');
            return;
          }
        } else if (!NEUTRAL_ACTIONS.has(action)) {
          this.sendError(client, 'INVALID_ACTION', 'Unknown action.');
          return;
        }

        this.broadcastRoom(
          room,
          { type: 'mp:remote_action', fromSeat: seat, payload },
          client.id
        );
        return;
      }

      case 'mp:snapshot': {
        const ctx = this.getClientRoom(client);
        if (!ctx) return;
        if (ctx.seat !== 'HOME') return; // Only authoritative host broadcasts snapshots
        this.broadcastRoom(
          ctx.room,
          { type: 'mp:snapshot', snapshot: msg.snapshot },
          client.id
        );
        return;
      }

      case 'mp:play_result': {
        const ctx = this.getClientRoom(client);
        if (!ctx) return;
        const { room, seat } = ctx;
        if (seat !== 'HOME') {
          this.sendError(client, 'HOST_ONLY', 'Only the host can commit play results.');
          return;
        }
        const r = msg.result;
        if (!r || ![0, 1, 2, 3, 6, 7, 8].includes(Number(r.pointsScored))) {
          this.sendError(client, 'INVALID_SCORE_DELTA', 'Score delta is outside football scoring rules.');
          return;
        }

        const expectedHome =
          room.ledger.homeScore + (r.scoringSide === 'HOME' ? Number(r.pointsScored) : 0);
        const expectedAway =
          room.ledger.awayScore + (r.scoringSide === 'AWAY' ? Number(r.pointsScored) : 0);
        if (Number(r.homeScore) !== expectedHome || Number(r.awayScore) !== expectedAway) {
          this.sendError(client, 'INVALID_SCORE_DELTA', 'Reported score does not match ledger delta.');
          return;
        }

        const nextStatus =
          r.nextStatus === 'EXTRA_POINT' ||
          r.nextStatus === 'HALFTIME' ||
          r.nextStatus === 'GAME_OVER' ||
          r.nextStatus === 'PRE_PLAY'
            ? r.nextStatus
            : 'PRE_PLAY';

        room.status = nextStatus;
        room.secretOffensePlayId = null;
        room.secretDefenseScheme = null;
        room.ledger = {
          ...room.ledger,
          quarter: Math.max(1, Number(r.quarter) || room.ledger.quarter),
          timeRemaining: Math.max(0, Number(r.timeRemaining) || 0),
          homeScore: expectedHome,
          awayScore: expectedAway,
          possession: r.possession === 'AWAY' ? 'AWAY' : 'HOME',
          down: Math.max(1, Math.min(4, Number(r.down) || 1)),
          distance: Math.max(1, Number(r.distance) || 10),
          lineOfScrimmage: Math.max(1, Math.min(99, Number(r.lineOfScrimmage) || 25)),
          firstDownLine: Math.max(1, Math.min(100, Number(r.firstDownLine) || 35)),
          homeTimeouts: Math.max(0, Math.min(3, Number(r.homeTimeouts) ?? room.ledger.homeTimeouts)),
          awayTimeouts: Math.max(0, Math.min(3, Number(r.awayTimeouts) ?? room.ledger.awayTimeouts)),
          extraPointMode: Boolean(r.extraPointMode),
          offenseLocked: false,
          defenseLocked: false,
          phase: nextStatus,
          winnerSeat:
            nextStatus === 'GAME_OVER'
              ? expectedHome > expectedAway
                ? 'HOME'
                : expectedAway > expectedHome
                  ? 'AWAY'
                  : null
              : null,
          endReason: nextStatus === 'GAME_OVER' ? sanitizeText(r.summary, 120) || 'Final Whistle' : null,
        };

        if (nextStatus === 'GAME_OVER') {
          this.recordCompletedMatch(room);
          this.broadcastPresence();
        }

        this.broadcastRoom(room, {
          type: 'mp:ledger_sync',
          room: this.toRoomView(room),
          summary: sanitizeText(r.summary, 120),
        });
        return;
      }

      case 'mp:quick_chat': {
        const ctx = this.getClientRoom(client);
        if (!ctx) return;
        const code = msg.code;
        if (!VALID_QUICK_CHAT_CODES.has(code)) return;
        const callsign = ctx.room.players[ctx.seat]?.callsign || client.callsign;
        this.broadcastRoom(ctx.room, {
          type: 'mp:quick_chat',
          fromSeat: ctx.seat,
          callsign,
          code: code as MpQuickChatCode,
        });
        return;
      }

      case 'mp:forfeit': {
        const ctx = this.getClientRoom(client);
        if (!ctx) return;
        const { room, seat } = ctx;
        if (room.status === 'GAME_OVER') return;
        const winnerSeat: MpSeat = seat === 'HOME' ? 'AWAY' : 'HOME';
        const loserCallsign = room.players[seat]?.callsign || seat;
        room.status = 'GAME_OVER';
        room.ledger.phase = 'GAME_OVER';
        room.ledger.winnerSeat = winnerSeat;
        room.ledger.endReason = `${loserCallsign} forfeited the match`;
        this.recordCompletedMatch(room);
        this.broadcastRoom(room, {
          type: 'mp:ledger_sync',
          room: this.toRoomView(room),
          summary: room.ledger.endReason,
        });
        this.broadcastPresence();
        return;
      }

      case 'mp:rematch_vote': {
        const ctx = this.getClientRoom(client);
        if (!ctx) return;
        const { room, seat } = ctx;
        if (!room.players[seat]) return;
        room.players[seat]!.rematchVote = Boolean(msg.vote);
        this.broadcastRoom(room, { type: 'mp:room_state', room: this.toRoomView(room) });

        if (room.players.HOME?.rematchVote && room.players.AWAY?.rematchVote) {
          room.players.HOME.rematchVote = false;
          room.players.AWAY.rematchVote = false;
          room.status = 'PRE_PLAY';
          room.secretOffensePlayId = null;
          room.secretDefenseScheme = null;
          room.matchRecorded = false;
          room.ledger = createInitialLedger(room.config.quarterLengthMin);
          this.broadcastRoom(room, { type: 'mp:match_started', room: this.toRoomView(room) });
          this.broadcastPresence();
        }
        return;
      }
    }
  }
}

export const multiplayerHub = new MultiplayerHub();

export function attachMultiplayerWebSocket(httpServer: http.Server): WebSocketServer {
  return multiplayerHub.attach(httpServer);
}
