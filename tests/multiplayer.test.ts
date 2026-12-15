import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocket } from 'ws';
import type { MpServerMessage } from '../src/multiplayer/types.js';

const { createApiApp } = await import('../server');
const { attachMultiplayerWebSocket, multiplayerHub } = await import('../server/multiplayer');

interface TestClient {
  ws: WebSocket;
  queue: MpServerMessage[];
  waiters: Array<{
    pred: (m: MpServerMessage) => boolean;
    resolve: (m: MpServerMessage) => void;
    reject: (e: Error) => void;
  }>;
  next(pred: (m: MpServerMessage) => boolean, label?: string, timeoutMs?: number): Promise<MpServerMessage>;
  send(msg: unknown): void;
  close(): Promise<void>;
}

async function connectTestClient(url: string): Promise<TestClient> {
  const ws = new WebSocket(url);
  const queue: MpServerMessage[] = [];
  const waiters: TestClient['waiters'] = [];

  ws.on('message', (raw) => {
    const parsed = JSON.parse(String(raw)) as MpServerMessage;
    const idx = waiters.findIndex((w) => w.pred(parsed));
    if (idx >= 0) {
      const [w] = waiters.splice(idx, 1);
      w.resolve(parsed);
    } else {
      queue.push(parsed);
    }
  });

  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', (err) => reject(err));
  });

  const client: TestClient = {
    ws,
    queue,
    waiters,
    next(pred, label = 'WS message', timeoutMs = 2500) {
      const queuedIdx = queue.findIndex(pred);
      if (queuedIdx >= 0) {
        return Promise.resolve(queue.splice(queuedIdx, 1)[0]);
      }
      return new Promise<MpServerMessage>((resolve, reject) => {
        const err = new Error(`Timed out waiting for ${label}`);
        const timer = setTimeout(() => {
          const i = waiters.findIndex((w) => w.resolve === resolve);
          if (i >= 0) waiters.splice(i, 1);
          reject(err);
        }, timeoutMs);
        waiters.push({
          pred,
          resolve: (m) => {
            clearTimeout(timer);
            resolve(m);
          },
          reject: (e) => {
            clearTimeout(timer);
            reject(e);
          },
        });
      });
    },
    send(msg) {
      ws.send(JSON.stringify(msg));
    },
    async close() {
      if (ws.readyState === WebSocket.CLOSED) return;
      await new Promise<void>((resolve) => {
        ws.once('close', () => resolve());
        ws.close();
      });
    },
  };

  await client.next((m) => m.type === 'mp:welcome');
  return client;
}

test('multiplayer HTTP status, room lifecycle, hidden play locks, RBAC enforcement, input clamping, score ledger, and rematch', async () => {
  const app = createApiApp();
  const httpServer = http.createServer(app);
  attachMultiplayerWebSocket(httpServer);

  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => resolve());
  });

  const { port } = httpServer.address() as AddressInfo;
  const baseHttp = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}/ws/multiplayer`;

  let host: TestClient | null = null;
  let guest: TestClient | null = null;
  let q1: TestClient | null = null;
  let q2: TestClient | null = null;

  try {
    // 1. Verify status endpoints
    const statusRes = await fetch(`${baseHttp}/api/multiplayer/status`);
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as {
      online: boolean;
      connectedClients: number;
      activeRooms: number;
    };
    assert.equal(statusJson.online, true);

    host = await connectTestClient(wsUrl);
    guest = await connectTestClient(wsUrl);

    // 2. Host creates room & Guest joins with conflicting team -> auto-resolved cleanly
    host.send({ type: 'mp:create_room', callsign: 'CoachHost', teamId: 'buf' });
    const hostJoined = await host.next((m) => m.type === 'mp:room_joined');
    assert.equal(hostJoined.type, 'mp:room_joined');
    assert.equal(hostJoined.seat, 'HOME');
    assert.equal(hostJoined.room.code.length, 6);
    const roomCode = hostJoined.room.code;
    const guestTeamAttempt = 'buf';

    guest.send({ type: 'mp:join_room', code: roomCode, callsign: 'CoachGuest', teamId: guestTeamAttempt });
    const guestJoined = await guest.next((m) => m.type === 'mp:room_joined');
    assert.equal(guestJoined.type, 'mp:room_joined');
    assert.equal(guestJoined.seat, 'AWAY');
    assert.notEqual(guestJoined.room.players.AWAY?.teamId, 'buf');

    // Drain room_state on Host
    await host.next((m) => m.type === 'mp:room_state' && m.room.players.AWAY !== null);

    // 3. Team conflict & host-only config checks
    guest.send({ type: 'mp:select_team', teamId: 'buf' });
    const teamTakenErr = await guest.next((m) => m.type === 'mp:error');
    assert.equal(teamTakenErr.type, 'mp:error');
    assert.equal(teamTakenErr.code, 'TEAM_TAKEN');

    guest.send({ type: 'mp:select_team', teamId: 'dal' });
    await guest.next((m) => m.type === 'mp:room_state' && m.room.players.AWAY?.teamId === 'dal');

    guest.send({ type: 'mp:set_config', config: { quarterLengthMin: 5 } });
    const hostOnlyCfgErr = await guest.next((m) => m.type === 'mp:error');
    assert.equal(hostOnlyCfgErr.type, 'mp:error');
    assert.equal(hostOnlyCfgErr.code, 'HOST_ONLY');

    host.send({
      type: 'mp:set_config',
      config: { quarterLengthMin: 3, weather: 'RAIN', ballStyle: 'NEON_NIGHT' },
    });
    const cfgSync = await guest.next(
      (m) => m.type === 'mp:room_state' && m.room.config.quarterLengthMin === 3
    );
    assert.equal(cfgSync.type, 'mp:room_state');
    assert.equal(cfgSync.room.config.weather, 'RAIN');

    // 4. Start match requires both ready & host seat
    guest.send({ type: 'mp:start_match' });
    const guestStartErr = await guest.next((m) => m.type === 'mp:error');
    assert.equal(guestStartErr.type, 'mp:error');
    assert.equal(guestStartErr.code, 'HOST_ONLY');

    host.send({ type: 'mp:start_match' });
    const notReadyErr = await host.next((m) => m.type === 'mp:error');
    assert.equal(notReadyErr.type, 'mp:error');
    assert.equal(notReadyErr.code, 'NOT_READY');

    host.send({ type: 'mp:set_ready', ready: true });
    guest.send({ type: 'mp:set_ready', ready: true });
    await host.next((m) => m.type === 'mp:room_state' && Boolean(m.room.players.AWAY?.ready));

    host.send({ type: 'mp:start_match' });
    const hostStarted = await host.next((m) => m.type === 'mp:match_started');
    const guestStarted = await guest.next((m) => m.type === 'mp:match_started');
    assert.equal(hostStarted.type, 'mp:match_started');
    assert.equal(guestStarted.type, 'mp:match_started');
    assert.equal(hostStarted.room.status, 'PRE_PLAY');

    // 5. Hidden simultaneous play & scheme lock-in + snap reveal
    host.send({ type: 'mp:lock_play', playId: 'play-pa-deep' });
    const lockVisible = await guest.next(
      (m) => m.type === 'mp:room_state' && m.room.ledger.offenseLocked
    );
    assert.equal(lockVisible.type, 'mp:room_state');
    assert.equal(lockVisible.room.ledger.defenseLocked, false);
    assert.equal(JSON.stringify(lockVisible).includes('play-pa-deep'), false);

    // Host cannot impersonate defense lock
    host.send({ type: 'mp:lock_play', scheme: 'COVER_2_ZONE' });
    const wrongSideLock = await host.next((m) => m.type === 'mp:error');
    assert.equal(wrongSideLock.type, 'mp:error');
    assert.equal(wrongSideLock.code, 'INVALID_PLAY'); // host is offenseSeat, so missing playId rejects

    guest.send({ type: 'mp:lock_play', scheme: 'NOT_A_SCHEME' as never });
    const badSchemeErr = await guest.next((m) => m.type === 'mp:error');
    assert.equal(badSchemeErr.type, 'mp:error');
    assert.equal(badSchemeErr.code, 'INVALID_SCHEME');

    guest.send({ type: 'mp:lock_play', scheme: 'COVER_3_SKY' });
    const hostSnap = await host.next((m) => m.type === 'mp:play_snap');
    const guestSnap = await guest.next((m) => m.type === 'mp:play_snap');
    assert.equal(hostSnap.type, 'mp:play_snap');
    assert.equal(guestSnap.type, 'mp:play_snap');
    assert.equal(hostSnap.offensePlayId, 'play-pa-deep');
    assert.equal(guestSnap.defenseScheme, 'COVER_3_SKY');

    // 6. RBAC on offensive vs defensive actions + input clamping
    guest.send({ type: 'mp:action', payload: { action: 'THROW_RECEIVER', receiverIndex: 0 } });
    const wrongSideAct = await guest.next((m) => m.type === 'mp:error');
    assert.equal(wrongSideAct.type, 'mp:error');
    assert.equal(wrongSideAct.code, 'WRONG_SIDE');

    host.send({ type: 'mp:action', payload: { action: 'THROW_RECEIVER', receiverIndex: 1 } });
    const relayedAct = await guest.next((m) => m.type === 'mp:remote_action');
    assert.equal(relayedAct.type, 'mp:remote_action');
    assert.equal(relayedAct.payload.action, 'THROW_RECEIVER');
    assert.equal(relayedAct.payload.receiverIndex, 1);

    guest.send({ type: 'mp:input', input: { moveX: 99, moveY: -42, sprint: true } });
    const clampedInput = await host.next((m) => m.type === 'mp:remote_input');
    assert.equal(clampedInput.type, 'mp:remote_input');
    assert.equal(clampedInput.input.moveX, 1);
    assert.equal(clampedInput.input.moveY, -1);
    assert.equal(clampedInput.input.sprint, true);

    // 7. Server-authoritative score ledger & host-only result validation
    guest.send({
      type: 'mp:play_result',
      result: {
        playSeq: 1,
        nextStatus: 'EXTRA_POINT',
        quarter: 1,
        timeRemaining: 165,
        homeScore: 6,
        awayScore: 0,
        possession: 'HOME',
        down: 1,
        distance: 10,
        lineOfScrimmage: 98,
        firstDownLine: 100,
        homeTimeouts: 3,
        awayTimeouts: 3,
        extraPointMode: true,
        pointsScored: 6,
        scoringSide: 'HOME',
        summary: 'Touchdown',
      },
    });
    const guestResultErr = await guest.next((m) => m.type === 'mp:error');
    assert.equal(guestResultErr.type, 'mp:error');
    assert.equal(guestResultErr.code, 'HOST_ONLY');

    // Bad score delta rejected
    host.send({
      type: 'mp:play_result',
      result: {
        playSeq: 1,
        nextStatus: 'EXTRA_POINT',
        quarter: 1,
        timeRemaining: 165,
        homeScore: 9,
        awayScore: 0,
        possession: 'HOME',
        down: 1,
        distance: 10,
        lineOfScrimmage: 98,
        firstDownLine: 100,
        homeTimeouts: 3,
        awayTimeouts: 3,
        extraPointMode: true,
        pointsScored: 9 as never,
        scoringSide: 'HOME',
        summary: 'Cheated 9 pts',
      },
    });
    const badDeltaErr = await host.next((m) => m.type === 'mp:error');
    assert.equal(badDeltaErr.type, 'mp:error');
    assert.equal(badDeltaErr.code, 'INVALID_SCORE_DELTA');

    // Valid touchdown ledger sync
    host.send({
      type: 'mp:play_result',
      result: {
        playSeq: 1,
        nextStatus: 'EXTRA_POINT',
        quarter: 1,
        timeRemaining: 165,
        homeScore: 6,
        awayScore: 0,
        possession: 'HOME',
        down: 1,
        distance: 10,
        lineOfScrimmage: 98,
        firstDownLine: 100,
        homeTimeouts: 3,
        awayTimeouts: 3,
        extraPointMode: true,
        pointsScored: 6,
        scoringSide: 'HOME',
        summary: 'Pass Touchdown',
      },
    });
    const ledgerSync = await guest.next((m) => m.type === 'mp:ledger_sync');
    assert.equal(ledgerSync.type, 'mp:ledger_sync');
    assert.equal(ledgerSync.room.ledger.homeScore, 6);
    assert.equal(ledgerSync.room.status, 'EXTRA_POINT');

    // 8. Quick chat, forfeit & 2-player rematch voting
    guest.send({ type: 'mp:quick_chat', code: 'NICE_PLAY' });
    const chatMsg = await host.next((m) => m.type === 'mp:quick_chat');
    assert.equal(chatMsg.type, 'mp:quick_chat');
    assert.equal(chatMsg.code, 'NICE_PLAY');

    guest.send({ type: 'mp:forfeit' });
    const gameOverMsg = await host.next(
      (m) => m.type === 'mp:ledger_sync' && m.room.status === 'GAME_OVER'
    );
    assert.equal(gameOverMsg.type, 'mp:ledger_sync');
    assert.equal(gameOverMsg.room.ledger.winnerSeat, 'HOME');

    host.send({ type: 'mp:rematch_vote', vote: true });
    guest.send({ type: 'mp:rematch_vote', vote: true });
    const rematchStarted = await host.next((m) => m.type === 'mp:match_started');
    assert.equal(rematchStarted.type, 'mp:match_started');
    assert.equal(rematchStarted.room.ledger.homeScore, 0);
    assert.equal(rematchStarted.room.ledger.awayScore, 0);

    // 9. Matchmaking auto-pair check
    q1 = await connectTestClient(wsUrl);
    q2 = await connectTestClient(wsUrl);
    q1.send({ type: 'mp:queue_join', callsign: 'QueueA', teamId: 'sf' });
    await q1.next((m) => m.type === 'mp:queue_status' && m.inQueue === true);
    q2.send({ type: 'mp:queue_join', callsign: 'QueueB', teamId: 'sf' });
    const q1Match = await q1.next((m) => m.type === 'mp:room_joined');
    const q2Match = await q2.next((m) => m.type === 'mp:room_joined');
    assert.equal(q1Match.type, 'mp:room_joined');
    assert.equal(q2Match.type, 'mp:room_joined');
    assert.equal(q1Match.room.code, q2Match.room.code);
    assert.notEqual(q1Match.room.players.HOME?.teamId, q2Match.room.players.AWAY?.teamId);

    // 10. Public open rooms vs private rooms (WS + HTTP)
    const pubHost = await connectTestClient(wsUrl);
    const privHost = await connectTestClient(wsUrl);
    try {
      pubHost.send({ type: 'mp:create_room', callsign: 'PublicHost', teamId: 'kc', isPublic: true });
      const pubJoined = await pubHost.next((m) => m.type === 'mp:room_joined');
      assert.equal(pubJoined.type, 'mp:room_joined');

      privHost.send({ type: 'mp:create_room', callsign: 'SecretHost', teamId: 'phi', isPublic: false });
      const privJoined = await privHost.next((m) => m.type === 'mp:room_joined');
      assert.equal(privJoined.type, 'mp:room_joined');

      q1.send({ type: 'mp:list_rooms' });
      const wsRooms = await q1.next(
        (m) => m.type === 'mp:rooms_list' && m.rooms.some((r) => r.code === pubJoined.room.code)
      );
      assert.equal(wsRooms.type, 'mp:rooms_list');
      assert.equal(wsRooms.rooms.some((r) => r.code === pubJoined.room.code), true);
      assert.equal(wsRooms.rooms.some((r) => r.code === privJoined.room.code), false);

      const httpRoomsRes = await fetch(`${baseHttp}/api/multiplayer/rooms`);
      assert.equal(httpRoomsRes.status, 200);
      const httpRoomsJson = (await httpRoomsRes.json()) as { rooms: Array<{ code: string }> };
      assert.equal(httpRoomsJson.rooms.some((r) => r.code === pubJoined.room.code), true);
      assert.equal(httpRoomsJson.rooms.some((r) => r.code === privJoined.room.code), false);

      // 11. Global lobby chat, XSS angle-bracket stripping & lobby history on fresh connect
      q1.send({
        type: 'mp:lobby_chat',
        callsign: 'LobbyFan',
        teamId: 'kc',
        text: '<script>alert(1)</script> Lets run squads!',
      });
      const lobbyRecv = await pubHost.next((m) => m.type === 'mp:lobby_chat');
      assert.equal(lobbyRecv.type, 'mp:lobby_chat');
      assert.equal(lobbyRecv.message.text.includes('<'), false);
      assert.equal(lobbyRecv.message.text.includes('>'), false);
      assert.equal(lobbyRecv.message.text.includes('Lets run squads!'), true);

      const lateWatcher = await connectTestClient(wsUrl);
      try {
        const hist = await lateWatcher.next((m) => m.type === 'mp:lobby_history');
        assert.equal(hist.type, 'mp:lobby_history');
        assert.equal(hist.messages.some((m) => m.text.includes('Lets run squads!')), true);

        // 12. Room chat stays isolated inside room & WebRTC signals relay strictly to opponent
        q2.send({ type: 'mp:room_chat', text: 'Ready for kickoff!' });
        const roomChatRecv = await q1.next((m) => m.type === 'mp:room_chat');
        assert.equal(roomChatRecv.type, 'mp:room_chat');
        assert.equal(roomChatRecv.message.text, 'Ready for kickoff!');
        assert.equal(
          lateWatcher.queue.some((m) => m.type === 'mp:room_chat'),
          false
        );

        q1.send({
          type: 'mp:rtc_signal',
          signal: { kind: 'mic_state', micActive: true, muted: false },
        });
        const rtcRecv = await q2.next((m) => m.type === 'mp:rtc_signal');
        assert.equal(rtcRecv.type, 'mp:rtc_signal');
        assert.equal(rtcRecv.fromSeat, 'HOME');
        assert.equal(rtcRecv.signal.kind, 'mic_state');
        assert.equal(rtcRecv.signal.micActive, true);
        assert.equal(
          lateWatcher.queue.some((m) => m.type === 'mp:rtc_signal'),
          false
        );
      } finally {
        await lateWatcher.close();
      }

      // 13. Leaderboard reflects completed match from section 8 (CoachHost beat CoachGuest)
      pubHost.send({ type: 'mp:get_leaderboard' });
      const lbWs = await pubHost.next(
        (m) => m.type === 'mp:leaderboard' && m.leaderboard.entries.some((e) => e.callsign === 'CoachHost')
      );
      assert.equal(lbWs.type, 'mp:leaderboard');
      const hostLb = lbWs.leaderboard.entries.find((e) => e.callsign === 'CoachHost');
      const guestLb = lbWs.leaderboard.entries.find((e) => e.callsign === 'CoachGuest');
      assert.ok(hostLb && hostLb.wins >= 1 && hostLb.elo > 1000);
      assert.ok(guestLb && guestLb.losses >= 1 && guestLb.elo < 1000);
      assert.equal(
        lbWs.leaderboard.recentMatches.some((r) => r.winnerSeat === 'HOME' && r.homeCallsign === 'CoachHost'),
        true
      );

      const lbRes = await fetch(`${baseHttp}/api/multiplayer/leaderboard`);
      assert.equal(lbRes.status, 200);
      const lbJson = (await lbRes.json()) as { entries: Array<{ callsign: string }> };
      assert.equal(lbJson.entries.some((e) => e.callsign === 'CoachHost'), true);
    } finally {
      await Promise.all([pubHost.close(), privHost.close()]);
    }
  } finally {
    await Promise.all([
      host?.close(),
      guest?.close(),
      q1?.close(),
      q2?.close(),
    ]);
    multiplayerHub.closeAll();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  }
});

test('Top Your Charts monthly leaderboard caps at Top 50, reports caller rank outside Top 50, and enforces strictly 1-time #1 reward redemption', async () => {
  const app = createApiApp();
  const httpServer = http.createServer(app);
  attachMultiplayerWebSocket(httpServer);

  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => resolve());
  });

  const { port } = httpServer.address() as AddressInfo;
  const baseHttp = `http://127.0.0.1:${port}`;

  try {
    const novTs = Date.UTC(2025, 10, 15, 12, 0, 0); // 2025-11
    for (let i = 0; i < 65; i++) {
      const winnerCallsign = `RankUser_${String(i).padStart(2, '0')}`;
      const loserCallsign = `Challenger_${String(i).padStart(2, '0')}`;
      multiplayerHub.recordCompletedMatch(
        {
          code: `M_${i}`,
          status: 'GAME_OVER',
          config: { quarterLengthMin: 3, weather: 'CLEAR', ballStyle: 'CLASSIC', isPublic: false },
          players: {
            HOME: {
              clientId: `h-${i}`,
              callsign: winnerCallsign,
              teamId: 'buf',
              ready: true,
              connected: true,
              rematchVote: false,
            },
            AWAY: {
              clientId: `a-${i}`,
              callsign: loserCallsign,
              teamId: 'kc',
              ready: true,
              connected: true,
              rematchVote: false,
            },
          },
          ledger: {
            playSeq: 1,
            quarter: 4,
            timeRemaining: 0,
            homeScore: 28 + (65 - i),
            awayScore: 10,
            possession: 'HOME',
            down: 1,
            distance: 10,
            lineOfScrimmage: 50,
            firstDownLine: 60,
            homeTimeouts: 3,
            awayTimeouts: 3,
            extraPointMode: false,
            offenseLocked: false,
            defenseLocked: false,
            phase: 'GAME_OVER',
            winnerSeat: 'HOME',
            endReason: 'Final',
          },
          secretOffensePlayId: null,
          secretDefenseScheme: null,
          createdAt: novTs,
          matchRecorded: false,
          disconnectTimers: {},
        },
        novTs
      );
    }

    // Give RankUser_00 a 2nd win so they are definitively #1 in 2025-11
    multiplayerHub.recordCompletedMatch(
      {
        code: 'M_TOP',
        status: 'GAME_OVER',
        config: { quarterLengthMin: 3, weather: 'CLEAR', ballStyle: 'CLASSIC', isPublic: false },
        players: {
          HOME: { clientId: 'h-0', callsign: 'RankUser_00', teamId: 'buf', ready: true, connected: true, rematchVote: false },
          AWAY: { clientId: 'a-64', callsign: 'Challenger_64', teamId: 'kc', ready: true, connected: true, rematchVote: false },
        },
        ledger: {
          playSeq: 1,
          quarter: 4,
          timeRemaining: 0,
          homeScore: 35,
          awayScore: 7,
          possession: 'HOME',
          down: 1,
          distance: 10,
          lineOfScrimmage: 50,
          firstDownLine: 60,
          homeTimeouts: 3,
          awayTimeouts: 3,
          extraPointMode: false,
          offenseLocked: false,
          defenseLocked: false,
          phase: 'GAME_OVER',
          winnerSeat: 'HOME',
          endReason: 'Final',
        },
        secretOffensePlayId: null,
        secretDefenseScheme: null,
        createdAt: novTs + 5000,
        matchRecorded: false,
        disconnectTimers: {},
      },
      novTs + 5000
    );

    // 1. Inspect November 2025 leaderboard: strictly Top 50 out of 130 coaches, Challenger_64 rank > 50
    const novLb = multiplayerHub.getLeaderboard('Challenger_64', '2025-11');
    assert.equal(novLb.monthKey, '2025-11');
    assert.equal(novLb.entries.length, 50);
    assert.equal(novLb.totalPlayers, 130);
    assert.ok(novLb.callerRank && novLb.callerRank > 50);
    assert.equal(novLb.entries[0].callsign, 'RankUser_00');

    // 2. Roll into December 2025: #1 finisher gets unique reward code; non-winner does NOT see it
    const nonWinnerLbRes = await fetch(`${baseHttp}/api/multiplayer/leaderboard?callsign=Challenger_64`);
    const nonWinnerLb = (await nonWinnerLbRes.json()) as {
      previousMonthWinner: { callsign: string; monthKey: string } | null;
      unclaimedReward: { code: string } | null;
    };
    assert.equal(nonWinnerLb.previousMonthWinner?.callsign, 'RankUser_00');
    assert.equal(nonWinnerLb.unclaimedReward, null);

    const champLbRes = await fetch(`${baseHttp}/api/multiplayer/leaderboard?callsign=RankUser_00`);
    const champLb = (await champLbRes.json()) as {
      unclaimedReward: { code: string; redeemed: boolean } | null;
    };
    assert.ok(champLb.unclaimedReward?.code.startsWith('MPTOP1-202511-'));
    const oneTimeCode = champLb.unclaimedReward!.code;

    // 3. Redeem once succeeds (200), 2nd redeem fails (400), and code no longer shows as unclaimed
    const firstRedeem = await fetch(`${baseHttp}/api/multiplayer/redeem-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: oneTimeCode }),
    });
    assert.equal(firstRedeem.status, 200);
    const firstJson = (await firstRedeem.json()) as { ok: boolean };
    assert.equal(firstJson.ok, true);

    const secondRedeem = await fetch(`${baseHttp}/api/multiplayer/redeem-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: oneTimeCode }),
    });
    assert.equal(secondRedeem.status, 400);
    const secondJson = (await secondRedeem.json()) as { ok: boolean; error: string };
    assert.equal(secondJson.ok, false);
    assert.match(secondJson.error, /already redeemed/i);

    const postRedeemLbRes = await fetch(`${baseHttp}/api/multiplayer/leaderboard?callsign=RankUser_00`);
    const postRedeemLb = (await postRedeemLbRes.json()) as { unclaimedReward: unknown };
    assert.equal(postRedeemLb.unclaimedReward, null);
  } finally {
    multiplayerHub.closeAll();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  }
});
