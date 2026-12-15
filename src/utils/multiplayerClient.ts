import {
  MpActionPayload,
  MpChatMessage,
  MpClientMessage,
  MpInputPayload,
  MpLeaderboardPayload,
  MpPlayResultPayload,
  MpPresencePayload,
  MpPublicRoomSummary,
  MpQuickChatCode,
  MpRoomConfig,
  MpRoomView,
  MpRtcSignalPayload,
  MpSeat,
  MpServerMessage,
  MpSnapshotPayload,
} from '../multiplayer/types';
import { DefensiveScheme } from '../types';
import { getApiBaseUrlCandidates } from '../hooks/useOnlineStatus';

export interface MpClientSnapshot {
  connected: boolean;
  connecting: boolean;
  clientId: string | null;
  room: MpRoomView | null;
  seat: MpSeat | null;
  inQueue: boolean;
  pingMs: number | null;
  presence: MpPresencePayload;
  lobbyMessages: MpChatMessage[];
  roomMessages: MpChatMessage[];
  publicRooms: MpPublicRoomSummary[];
  leaderboard: MpLeaderboardPayload;
  lastError: { code: string; message: string } | null;
}

type MessageListener = (msg: MpServerMessage) => void;
type StateListener = (state: MpClientSnapshot) => void;

export function getWsCandidates(): string[] {
  const candidates: string[] = [];
  const apiCandidates = getApiBaseUrlCandidates();
  for (const base of apiCandidates) {
    if (base) {
      candidates.push(base.replace(/^http/i, 'ws') + '/ws/multiplayer');
    }
  }

  if (typeof window !== 'undefined') {
    // Check saved working WebSocket URL first
    try {
      const saved = localStorage.getItem('crazyfootball_mp_working_ws');
      if (saved && saved.trim()) {
        candidates.unshift(saved.trim());
      }
    } catch {
      // ignore
    }

    if (
      window.location.protocol.startsWith('http') &&
      window.location.host &&
      !window.location.host.startsWith('localhost')
    ) {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      candidates.push(`${proto}//${window.location.host}/ws/multiplayer`);
    }

    // Default Cloud Run instances
    candidates.push('wss://ais-dev-mbzr7wmfu3bsq4sjlid4cm-290224212699.us-east1.run.app/ws/multiplayer');
    candidates.push('wss://ais-pre-mbzr7wmfu3bsq4sjlid4cm-290224212699.us-east1.run.app/ws/multiplayer');

    // Localhost fallback
    if (window.location.hostname === 'localhost' && window.location.port) {
      candidates.push(`ws://${window.location.host}/ws/multiplayer`);
    }
  }

  return Array.from(new Set(candidates));
}

function buildWsUrl(): string {
  const list = getWsCandidates();
  return list[0] ?? 'wss://ais-dev-mbzr7wmfu3bsq4sjlid4cm-290224212699.us-east1.run.app/ws/multiplayer';
}

class MultiplayerClient {
  private ws: WebSocket | null = null;
  private messageListeners = new Set<MessageListener>();
  private stateListeners = new Set<StateListener>();
  private shouldReconnect = false;
  private reconnectTimer: number | null = null;
  private reconnectDelayMs = 1200;
  private pingTimer: number | null = null;
  private connectPromise: Promise<void> | null = null;
  private candidateIndex = 0;
  private activeCallsign = '';

  private state: MpClientSnapshot = {
    connected: false,
    connecting: false,
    clientId: null,
    room: null,
    seat: null,
    inQueue: false,
    pingMs: null,
    presence: {
      connectedClients: 0,
      activeRooms: 0,
      activeMatches: 0,
      queuedPlayers: 0,
    },
    lobbyMessages: [],
    roomMessages: [],
    publicRooms: [],
    leaderboard: {
      monthKey: '',
      monthLabel: '',
      entries: [],
      totalPlayers: 0,
      callerRank: null,
      callerEntry: null,
      previousMonthWinner: null,
      unclaimedReward: null,
      recentMatches: [],
    },
    lastError: null,
  };

  public getState(): MpClientSnapshot {
    return this.state;
  }

  public subscribeState(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.state);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  public onMessage(listener: MessageListener): () => void {
    this.messageListeners.add(listener);
    return () => {
      this.messageListeners.delete(listener);
    };
  }

  private emitState(patch: Partial<MpClientSnapshot>) {
    this.state = { ...this.state, ...patch };
    for (const cb of this.stateListeners) {
      cb(this.state);
    }
  }

  public clearError() {
    if (this.state.lastError) {
      this.emitState({ lastError: null });
    }
  }

  public connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    if (this.connectPromise) {
      return this.connectPromise;
    }

    this.shouldReconnect = true;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.emitState({ connecting: true, lastError: null });

    const candidates = getWsCandidates();
    const tryUrl = candidates[this.candidateIndex % candidates.length] || buildWsUrl();

    this.connectPromise = new Promise<void>((resolve, reject) => {
      try {
        const ws = new WebSocket(tryUrl);
        this.ws = ws;
        let settled = false;

        ws.onopen = () => {
          this.reconnectDelayMs = 1200;
          this.candidateIndex = 0;
          try {
            localStorage.setItem('crazyfootball_mp_working_ws', tryUrl);
          } catch {
            // ignore
          }
          this.emitState({ connected: true, connecting: false, lastError: null });
          if (this.pingTimer) window.clearInterval(this.pingTimer);
          this.pingTimer = window.setInterval(() => {
            this.send({ type: 'mp:ping', ts: Date.now() });
          }, 15000);
          this.send({ type: 'mp:ping', ts: Date.now() });
          if (!settled) {
            settled = true;
            this.connectPromise = null;
            resolve();
          }
        };

        ws.onmessage = (evt) => {
          let msg: MpServerMessage;
          try {
            msg = JSON.parse(String(evt.data)) as MpServerMessage;
          } catch {
            return;
          }
          this.handleServerMessage(msg);
        };

        ws.onerror = () => {
          if (!settled) {
            settled = true;
            this.connectPromise = null;
            // Advance to next candidate
            this.candidateIndex = (this.candidateIndex + 1) % candidates.length;
            const hasMoreCandidates = this.candidateIndex > 0;
            if (!hasMoreCandidates) {
              this.emitState({
                connecting: false,
                connected: false,
                lastError: {
                  code: 'CONNECT_ERROR',
                  message: 'Unable to reach multiplayer server. Tap retry or check connection.',
                },
              });
            } else {
              this.emitState({ connecting: false, connected: false });
            }
            reject(new Error(`WebSocket connection error to ${tryUrl}`));
          }
        };

        ws.onclose = () => {
          if (this.pingTimer) {
            window.clearInterval(this.pingTimer);
            this.pingTimer = null;
          }
          if (this.ws === ws) {
            this.ws = null;
          }
          this.emitState({ connected: false, connecting: false });
          if (!settled) {
            settled = true;
            this.connectPromise = null;
            reject(new Error(`WebSocket closed before opening (${tryUrl})`));
          }
          if (this.shouldReconnect && (typeof navigator === 'undefined' || navigator.onLine)) {
            const delay = this.reconnectDelayMs;
            this.reconnectDelayMs = Math.min(6000, Math.round(this.reconnectDelayMs * 1.4));
            this.reconnectTimer = window.setTimeout(() => {
              this.connect().catch(() => {});
            }, delay);
          }
        };
      } catch (err) {
        this.connectPromise = null;
        this.candidateIndex = (this.candidateIndex + 1) % candidates.length;
        this.emitState({ connecting: false, connected: false });
        reject(err);
      }
    });

    return this.connectPromise;
  }

  public disconnect() {
    this.shouldReconnect = false;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.connectPromise = null;
    this.emitState({
      connected: false,
      connecting: false,
      room: null,
      seat: null,
      inQueue: false,
      roomMessages: [],
      pingMs: null,
    });
  }

  private handleServerMessage(msg: MpServerMessage) {
    switch (msg.type) {
      case 'mp:welcome':
        this.emitState({ clientId: msg.clientId });
        break;
      case 'mp:pong': {
        const nextPing = Math.max(1, Date.now() - msg.ts);
        const prevPing = this.state.pingMs;
        if (prevPing === null || Math.abs(nextPing - prevPing) >= 15) {
          this.emitState({ pingMs: nextPing });
        }
        break;
      }
      case 'mp:presence':
        this.emitState({ presence: msg.presence });
        break;
      case 'mp:lobby_history':
        this.emitState({ lobbyMessages: msg.messages.slice(-50) });
        break;
      case 'mp:lobby_chat':
        this.emitState({
          lobbyMessages: [...this.state.lobbyMessages, msg.message].slice(-50),
        });
        break;
      case 'mp:room_chat':
        this.emitState({
          roomMessages: [...this.state.roomMessages, msg.message].slice(-60),
        });
        break;
      case 'mp:rooms_list':
        this.emitState({ publicRooms: msg.rooms });
        break;
      case 'mp:leaderboard':
        this.emitState({ leaderboard: msg.leaderboard });
        break;
      case 'mp:room_joined':
        this.emitState({
          room: msg.room,
          seat: msg.seat,
          inQueue: false,
          roomMessages:
            this.state.room?.code === msg.room.code ? this.state.roomMessages : [],
          lastError: null,
        });
        break;
      case 'mp:room_state':
      case 'mp:match_started':
      case 'mp:ledger_sync':
        this.emitState({ room: msg.room });
        break;
      case 'mp:queue_status':
        this.emitState({ inQueue: msg.inQueue });
        break;
      case 'mp:error':
        this.emitState({ lastError: { code: msg.code, message: msg.message } });
        break;
    }

    for (const cb of this.messageListeners) {
      cb(msg);
    }
  }

  private send(msg: MpClientMessage) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(msg));
    } catch {
      // ignore send error on closing socket
    }
  }

  public createRoom(callsign: string, teamId: string, isPublic = false) {
    this.activeCallsign = callsign;
    this.send({ type: 'mp:create_room', callsign, teamId, isPublic });
  }

  public joinRoom(code: string, callsign: string, teamId: string) {
    this.activeCallsign = callsign;
    this.send({ type: 'mp:join_room', code: code.trim().toUpperCase(), callsign, teamId });
  }

  public leaveRoom() {
    this.send({ type: 'mp:leave_room' });
    this.emitState({ room: null, seat: null, roomMessages: [] });
  }

  public selectTeam(teamId: string) {
    this.send({ type: 'mp:select_team', teamId });
  }

  public setConfig(config: Partial<MpRoomConfig>) {
    this.send({ type: 'mp:set_config', config });
  }

  public setReady(ready: boolean) {
    this.send({ type: 'mp:set_ready', ready });
  }

  public startMatch() {
    this.send({ type: 'mp:start_match' });
  }

  public lockOffensePlay(playId: string) {
    this.send({ type: 'mp:lock_play', playId });
  }

  public lockDefenseScheme(scheme: DefensiveScheme) {
    this.send({ type: 'mp:lock_play', scheme });
  }

  public sendInput(input: MpInputPayload) {
    this.send({ type: 'mp:input', input });
  }

  public sendAction(payload: MpActionPayload) {
    this.send({ type: 'mp:action', payload });
  }

  public sendSnapshot(snapshot: MpSnapshotPayload) {
    this.send({ type: 'mp:snapshot', snapshot });
  }

  public reportPlayResult(result: MpPlayResultPayload) {
    this.send({ type: 'mp:play_result', result });
  }

  public sendQuickChat(code: MpQuickChatCode) {
    this.send({ type: 'mp:quick_chat', code });
  }

  public sendLobbyChat(text: string, callsign: string, teamId: string) {
    this.activeCallsign = callsign;
    this.send({ type: 'mp:lobby_chat', text, callsign, teamId });
  }

  public sendRoomChat(text: string) {
    this.send({ type: 'mp:room_chat', text });
  }

  public refreshPublicRooms() {
    this.send({ type: 'mp:list_rooms' });
  }

  public refreshLeaderboard(callsign?: string) {
    if (callsign && callsign.trim()) {
      this.activeCallsign = callsign.trim();
    }
    this.send({ type: 'mp:get_leaderboard', callsign: this.activeCallsign || undefined });
  }

  public sendRtcSignal(signal: MpRtcSignalPayload) {
    this.send({ type: 'mp:rtc_signal', signal });
  }

  public forfeit() {
    this.send({ type: 'mp:forfeit' });
  }

  public voteRematch(vote: boolean) {
    this.send({ type: 'mp:rematch_vote', vote });
  }

  public joinQueue(callsign: string, teamId: string) {
    this.activeCallsign = callsign;
    this.send({ type: 'mp:queue_join', callsign, teamId });
  }

  public leaveQueue() {
    this.send({ type: 'mp:queue_leave' });
  }
}

export const mpClient = new MultiplayerClient();
