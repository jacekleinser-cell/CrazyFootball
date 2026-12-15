import React, { useEffect, useMemo, useRef, useState } from 'react';
import { INITIAL_TEAMS } from '../data/teams';
import { DIVISION_ORDER } from '../franchise/schedule';
import { calculateTeamRating } from '../franchise/simulation';
import {
  BallStyle,
  Team,
  WeatherType,
} from '../types';
import {
  MpRoomView,
  MpSeat,
} from '../multiplayer/types';
import { mpClient, MpClientSnapshot } from '../utils/multiplayerClient';
import { voiceChat, VoiceChatState } from '../utils/voiceChat';
import { audio } from '../utils/audio';
import { TeamLogo } from './TeamLogo';
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Gift,
  Globe,
  Headphones,
  Link2,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  Play,
  Radio,
  RefreshCw,
  Send,
  Share2,
  Shield,
  Star,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';

interface MultiplayerModalProps {
  isOnline: boolean;
  initialJoinCode?: string | null;
  defaultTeamId?: string;
  onInspectTeam?: (team: Team) => void;
  onLaunchMatch: (room: MpRoomView, localSeat: MpSeat) => void;
  onClose: () => void;
}

const CALLSIGN_KEY = 'crazyfootball_mp_callsign';

function loadCallsign(): string {
  try {
    const saved = localStorage.getItem(CALLSIGN_KEY);
    if (saved && saved.trim()) return saved.trim().slice(0, 18);
  } catch {
    // ignore storage error
  }
  return 'COACH_' + Math.floor(100 + Math.random() * 899);
}

function getTeamById(id?: string): Team {
  return INITIAL_TEAMS.find((t) => t.id === id) || INITIAL_TEAMS[0];
}

function formatMsgTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getTeamStars(team: Team) {
  const offPos = new Set(['QB', 'RB', 'WR', 'TE']);
  const defPos = new Set(['DE', 'DT', 'LB', 'CB', 'S']);
  const active = team.roster.filter((p) => !p.isBenched && !p.injuryStatus);
  const pool = active.length >= 10 ? active : team.roster;
  const offStar = [...pool]
    .filter((p) => offPos.has(p.position))
    .sort((a, b) => b.overall - a.overall)[0];
  const defStar = [...pool]
    .filter((p) => defPos.has(p.position))
    .sort((a, b) => b.overall - a.overall)[0];
  return { offStar, defStar };
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  isOnline,
  initialJoinCode,
  defaultTeamId = 'buf',
  onInspectTeam,
  onLaunchMatch,
  onClose,
}) => {
  const [mpState, setMpState] = useState<MpClientSnapshot>(() => mpClient.getState());
  const [voiceState, setVoiceState] = useState<VoiceChatState>(() => voiceChat.getState());
  const [callsign, setCallsign] = useState<string>(() => loadCallsign());
  const [selectedTeamId, setSelectedTeamId] = useState<string>(defaultTeamId);
  const [joinCodeInput, setJoinCodeInput] = useState<string>(initialJoinCode || '');
  const [createPublic, setCreatePublic] = useState<boolean>(true);
  const [hubTab, setHubTab] = useState<'PLAY' | 'CHAT' | 'LEADERBOARD'>('PLAY');
  const [lobbyChatText, setLobbyChatText] = useState('');
  const [roomChatText, setRoomChatText] = useState('');
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const [lbSubTab, setLbSubTab] = useState<'RANKINGS' | 'RECENT'>('RANKINGS');

  const autoJoinedRef = useRef(false);
  const launchedRef = useRef(false);
  const onLaunchMatchRef = useRef(onLaunchMatch);
  onLaunchMatchRef.current = onLaunchMatch;
  const lobbyChatEndRef = useRef<HTMLDivElement | null>(null);
  const roomChatEndRef = useRef<HTMLDivElement | null>(null);
  const [unreadLobbyCount, setUnreadLobbyCount] = useState(0);
  const seenLobbyCountRef = useRef(mpState.lobbyMessages.length);

  useEffect(() => {
    const unsubClient = mpClient.subscribeState(setMpState);
    const unsubVoice = voiceChat.subscribe(setVoiceState);
    const unsubMsgs = mpClient.onMessage((msg) => {
      if (msg.type === 'mp:match_started') {
        const seat = mpClient.getState().seat || 'HOME';
        launchedRef.current = true;
        voiceChat.bindRoom(seat);
        onLaunchMatchRef.current(msg.room, seat);
      }
    });

    return () => {
      unsubClient();
      unsubVoice();
      unsubMsgs();
      if (!launchedRef.current) {
        const curRoom = mpClient.getState().room;
        if (curRoom && curRoom.status === 'LOBBY') {
          voiceChat.stop();
          mpClient.leaveRoom();
        }
      }
    };
  }, []);

  useEffect(() => {
    if (isOnline) {
      mpClient.connect().catch(() => {});
    }
  }, [isOnline]);

  useEffect(() => {
    if (mpState.connected) {
      mpClient.refreshLeaderboard(callsign);
    }
  }, [mpState.connected, callsign]);

  useEffect(() => {
    if (
      isOnline &&
      mpState.connected &&
      initialJoinCode &&
      !autoJoinedRef.current &&
      !mpState.room
    ) {
      autoJoinedRef.current = true;
      mpClient.joinRoom(initialJoinCode, callsign, selectedTeamId);
    }
  }, [isOnline, mpState.connected, initialJoinCode, mpState.room, callsign, selectedTeamId]);

  useEffect(() => {
    if (mpState.room && mpState.seat) {
      voiceChat.bindRoom(mpState.seat);
    }
  }, [mpState.room?.code, mpState.seat]);

  useEffect(() => {
    if (hubTab === 'CHAT' && !mpState.room) {
      seenLobbyCountRef.current = mpState.lobbyMessages.length;
      setUnreadLobbyCount(0);
    } else if (mpState.lobbyMessages.length > seenLobbyCountRef.current) {
      setUnreadLobbyCount(mpState.lobbyMessages.length - seenLobbyCountRef.current);
    }
    lobbyChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [mpState.lobbyMessages.length, hubTab, mpState.room]);

  useEffect(() => {
    roomChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [mpState.roomMessages.length, mpState.room?.code]);

  const handleCallsignChange = (val: string) => {
    const cleaned = val.slice(0, 18);
    setCallsign(cleaned);
    try {
      localStorage.setItem(CALLSIGN_KEY, cleaned);
    } catch {
      // ignore
    }
  };

  const renderDivisionOptions = () =>
    DIVISION_ORDER.map((div) => (
      <optgroup key={div.label} label={div.label}>
        {INITIAL_TEAMS.filter(
          (t) => t.conference === div.conference && t.division === div.division
        ).map((t) => (
          <option key={t.id} value={t.id}>
            {t.city} {t.name} ({t.abbreviation})
          </option>
        ))}
      </optgroup>
    ));

  const copyFeedback = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedLabel(label);
    audio.playClick();
    window.setTimeout(() => setCopiedLabel(null), 2000);
  };

  const myTeam = useMemo(() => getTeamById(selectedTeamId), [selectedTeamId]);
  const myRatings = useMemo(() => calculateTeamRating(myTeam), [myTeam]);

  const room = mpState.room;
  const seat = mpState.seat;
  const isHost = seat === 'HOME';
  const mySeatPlayer = room && seat ? room.players[seat] : null;
  const homeTeam = room?.players.HOME ? getTeamById(room.players.HOME.teamId) : null;
  const awayTeam = room?.players.AWAY ? getTeamById(room.players.AWAY.teamId) : null;
  const homeRatings = useMemo(() => (homeTeam ? calculateTeamRating(homeTeam) : null), [homeTeam]);
  const awayRatings = useMemo(() => (awayTeam ? calculateTeamRating(awayTeam) : null), [awayTeam]);
  const homeStars = useMemo(() => (homeTeam ? getTeamStars(homeTeam) : null), [homeTeam]);
  const awayStars = useMemo(() => (awayTeam ? getTeamStars(awayTeam) : null), [awayTeam]);

  const shareInvite = (roomCode: string) => {
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      navigator.share({
        title: `Crazy Football Match Invite · Room ${roomCode}`,
        text: `Join my Crazy Football online match! Room code: ${roomCode}`,
        url,
      }).catch(() => {
        copyFeedback(url, 'LINK');
      });
    } else {
      copyFeedback(url, 'LINK');
    }
  };

  const pingBadgeColor =
    mpState.pingMs === null
      ? 'text-slate-400 border-slate-700 bg-slate-900'
      : mpState.pingMs < 85
        ? 'text-emerald-300 border-emerald-500/40 bg-emerald-950/60'
        : mpState.pingMs < 160
          ? 'text-amber-300 border-amber-500/40 bg-amber-950/60'
          : 'text-rose-300 border-rose-500/40 bg-rose-950/60';

  const handleSendLobbyChat = (preset?: string) => {
    const text = (preset ?? lobbyChatText).trim();
    if (!text) return;
    audio.playClick();
    mpClient.sendLobbyChat(text, callsign, selectedTeamId);
    if (!preset) setLobbyChatText('');
  };

  const handleSendRoomChat = (preset?: string) => {
    const text = (preset ?? roomChatText).trim();
    if (!text) return;
    audio.playClick();
    mpClient.sendRoomChat(text);
    if (!preset) setRoomChatText('');
  };

  const handleClose = () => {
    audio.playClick();
    if (mpState.inQueue) mpClient.leaveQueue();
    if (mpState.room) {
      voiceChat.stop();
      mpClient.leaveRoom();
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/92 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="retro-panel bg-slate-900 border-2 border-slate-700 rounded-2xl max-w-5xl w-full max-h-[94vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Broadcast Header */}
        <div className="px-4 py-3 border-b-2 border-slate-800 bg-slate-950/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleClose}
              className="retro-btn-dark min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              title="Back to Menu"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Globe className="w-4 h-4 text-emerald-400" />
                <h2 className="text-lg sm:text-xl font-black font-athletic tracking-wide text-white uppercase">
                  ONLINE MULTIPLAYER HUB
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-[9px] font-pixel text-emerald-300 tracking-wider">
                  100% FREE · NO FEES
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] font-mono">
                {isOnline ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-300 font-bold">
                    {mpState.presence.connectedClients} Players Online · {mpState.presence.activeMatches} Matches
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-rose-400 font-bold">
                    <WifiOff className="w-3.5 h-3.5" />
                    Offline Mode
                  </span>
                )}
                {isOnline && (
                  <div className="inline-flex items-center gap-1.5">
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${pingBadgeColor}`}>
                      {mpState.connected
                        ? mpState.pingMs !== null
                          ? `${mpState.pingMs}ms`
                          : 'CONNECTED'
                        : mpState.connecting
                          ? 'CONNECTING...'
                          : 'DISCONNECTED'}
                    </span>
                    {!mpState.connected && (
                      <button
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          mpClient.connect().catch(() => {});
                        }}
                        className="px-2 py-0.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-athletic font-black text-[10px] uppercase cursor-pointer"
                        title="Retry Connection"
                      >
                        RETRY
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[10px] font-pixel text-slate-400 uppercase hidden sm:inline">
              CALLSIGN
            </label>
            <input
              type="text"
              value={callsign}
              onChange={(e) => handleCallsignChange(e.target.value)}
              maxLength={18}
              disabled={Boolean(room)}
              placeholder="YOUR NAME"
              className="w-36 sm:w-44 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold text-amber-300 uppercase tracking-wider outline-none focus:border-amber-400 disabled:opacity-60"
            />
          </div>
        </div>

        {/* Error Toast */}
        {mpState.lastError && (
          <div className="mx-4 mt-3 px-3 py-2 rounded-xl bg-rose-950/90 border border-rose-500/70 text-rose-100 text-xs font-bold flex flex-wrap items-center justify-between gap-3 shrink-0">
            <span className="truncate">{mpState.lastError.message}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  mpClient.clearError();
                  mpClient.connect().catch(() => {});
                }}
                className="px-2.5 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-athletic font-black text-[10px] uppercase cursor-pointer"
              >
                RETRY
              </button>
              <button
                type="button"
                onClick={() => mpClient.clearError()}
                className="text-[10px] font-pixel text-rose-300 hover:text-white uppercase cursor-pointer"
              >
                DISMISS
              </button>
            </div>
          </div>
        )}

        {/* Offline Gate */}
        {!isOnline ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-slate-800 border-2 border-slate-700 flex items-center justify-center">
              <WifiOff className="w-8 h-8 text-slate-400" />
            </div>
            <div>
              <h3 className="text-xl font-black font-athletic text-white uppercase">
                GO ONLINE FOR MULTIPLAYER
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 max-w-md mt-1">
                Online matches, lobby chat, phone mic voice chat, and the global leaderboard require an active internet connection. Single-player Franchise and Quick Match remain playable offline.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  mpClient.connect().catch(() => {});
                }}
                className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black font-athletic text-xs uppercase cursor-pointer"
              >
                TEST CONNECTION
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black font-athletic text-xs uppercase cursor-pointer"
              >
                RETURN TO MENU
              </button>
            </div>
          </div>
        ) : room ? (
          /* ===================== ACTIVE ROOM VIEW ===================== */
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
            {/* Room Invite Banner */}
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/50 text-amber-300 font-pixel text-xs tracking-widest">
                  ROOM {room.code}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-300">
                  {room.config.isPublic ? 'PUBLIC LOBBY' : 'PRIVATE ROOM'}
                </span>
                <button
                  type="button"
                  onClick={() => copyFeedback(room.code, 'CODE')}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedLabel === 'CODE' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-400" />}
                  <span>{copiedLabel === 'CODE' ? 'Copied Code!' : 'Copy Code'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const url = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
                    copyFeedback(url, 'LINK');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-sky-300 flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedLabel === 'LINK' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
                  <span>{copiedLabel === 'LINK' ? 'Link Copied!' : 'Invite Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => shareInvite(room.code)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-bold text-emerald-300 flex items-center gap-1.5 cursor-pointer"
                  title="Share invite via device share sheet"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  voiceChat.stop();
                  mpClient.leaveRoom();
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-500/50 text-rose-200 text-xs font-bold cursor-pointer"
              >
                Leave Room
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left 7 Cols: Clickable Matchup Cards + Tale of the Tape + Team Picker + Host Settings */}
              <div className="lg:col-span-7 space-y-4">
                {/* Clickable Home vs Away Matchup Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(['HOME', 'AWAY'] as MpSeat[]).map((s) => {
                    const seatPlayer = room.players[s];
                    const team = s === 'HOME' ? homeTeam : awayTeam;
                    const ratings = s === 'HOME' ? homeRatings : awayRatings;
                    const isMe = seat === s;
                    const lbIdx = seatPlayer
                      ? mpState.leaderboard.entries.findIndex(
                          (e) => e.key === seatPlayer.callsign.trim().toLowerCase()
                        )
                      : -1;
                    const lbEntry = lbIdx >= 0 ? mpState.leaderboard.entries[lbIdx] : null;

                    return (
                      <div
                        key={s}
                        className={`p-3.5 rounded-xl border-2 transition ${
                          isMe
                            ? 'bg-slate-950/90 border-amber-400/70'
                            : 'bg-slate-950/60 border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-[10px] font-pixel text-slate-400 uppercase">
                            {s === 'HOME' ? 'HOME · HOST' : 'AWAY · CHALLENGER'}
                          </span>
                          {seatPlayer ? (
                            <span
                              className={`px-2 py-0.5 rounded text-[9px] font-pixel ${
                                seatPlayer.ready
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                                  : 'bg-slate-800 text-slate-300 border border-slate-700'
                              }`}
                            >
                              {seatPlayer.ready ? 'READY' : 'WAITING'}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[9px] font-pixel bg-slate-800 text-amber-300 border border-slate-700">
                              OPEN SLOT
                            </span>
                          )}
                        </div>

                        {seatPlayer && team ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (onInspectTeam) {
                                audio.playClick();
                                onInspectTeam(team);
                              }
                            }}
                            className="w-full text-left p-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 transition group cursor-pointer"
                            title={`Click to view ${team.city} ${team.name} full roster`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <TeamLogo team={team} size={42} className="shrink-0" />
                                <div className="min-w-0">
                                  <div className="text-sm font-black font-athletic text-white group-hover:text-amber-300 truncate transition">
                                    {team.city} {team.name}
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-400 truncate">
                                    {seatPlayer.callsign} {isMe ? '(YOU)' : ''}
                                  </div>
                                  {lbEntry && (
                                    <div className="text-[10px] font-mono text-emerald-300 mt-0.5">
                                      #{lbIdx + 1} · {lbEntry.elo} ELO · {lbEntry.wins}-{lbEntry.losses}
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="text-xs font-black font-mono text-amber-300">
                                  OVR {ratings?.overall}
                                </div>
                                <div className="text-[10px] font-bold text-sky-400 group-hover:underline">
                                  Click Roster
                                </div>
                              </div>
                            </div>
                          </button>
                        ) : (
                          <div className="p-4 rounded-xl bg-slate-900/50 border border-dashed border-slate-700 text-center text-xs text-slate-400">
                            Share code <strong className="text-amber-300 font-mono">{room.code}</strong> or open Lobby for a challenger
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Broadcast Tale of the Tape Scouting Breakdown */}
                {homeTeam && awayTeam && homeRatings && awayRatings && homeStars && awayStars && (
                  <div className="p-3.5 rounded-xl bg-slate-950/85 border border-slate-800 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-pixel text-sky-300 uppercase flex items-center gap-1.5">
                        <Star className="w-3.5 h-3.5 text-amber-400" />
                        <span>TALE OF THE TAPE · {homeTeam.abbreviation} VS {awayTeam.abbreviation}</span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {room.config.quarterLengthMin}m QTR · {room.config.weather} · {room.config.ballStyle.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {([
                        { label: 'OFFENSE', hVal: homeRatings.offense, aVal: awayRatings.offense },
                        { label: 'DEFENSE', hVal: homeRatings.defense, aVal: awayRatings.defense },
                        { label: 'OVERALL', hVal: homeRatings.overall, aVal: awayRatings.overall },
                      ]).map((row) => {
                        const total = Math.max(1, row.hVal + row.aVal);
                        const hPct = Math.round((row.hVal / total) * 100);
                        return (
                          <div key={row.label} className="flex items-center gap-2 text-[11px] font-mono">
                            <span className={`w-8 text-right font-black ${row.hVal >= row.aVal ? 'text-amber-300' : 'text-slate-300'}`}>
                              {row.hVal}
                            </span>
                            <div className="flex-1 h-2.5 rounded-full bg-slate-900 border border-slate-800 overflow-hidden flex">
                              <div
                                className="h-full transition-all"
                                style={{ width: `${hPct}%`, backgroundColor: homeTeam.colors.primary }}
                              />
                              <div
                                className="h-full flex-1 transition-all"
                                style={{ backgroundColor: awayTeam.colors.primary }}
                              />
                            </div>
                            <span className="w-16 text-center text-[9px] font-pixel text-slate-400">
                              {row.label}
                            </span>
                            <span className={`w-8 text-left font-black ${row.aVal >= row.hVal ? 'text-amber-300' : 'text-slate-300'}`}>
                              {row.aVal}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800/80 text-[10px] font-mono">
                      <div className="space-y-0.5 text-slate-300">
                        <div className="text-[9px] font-pixel text-slate-500">{homeTeam.abbreviation} PLAYMAKERS</div>
                        {homeStars.offStar && (
                          <div className="truncate">
                            <span className="text-amber-300 font-bold">{homeStars.offStar.position} #{homeStars.offStar.number}</span> {homeStars.offStar.lastName} ({homeStars.offStar.overall})
                          </div>
                        )}
                        {homeStars.defStar && (
                          <div className="truncate">
                            <span className="text-sky-300 font-bold">{homeStars.defStar.position} #{homeStars.defStar.number}</span> {homeStars.defStar.lastName} ({homeStars.defStar.overall})
                          </div>
                        )}
                      </div>
                      <div className="space-y-0.5 text-right text-slate-300">
                        <div className="text-[9px] font-pixel text-slate-500">{awayTeam.abbreviation} PLAYMAKERS</div>
                        {awayStars.offStar && (
                          <div className="truncate">
                            {awayStars.offStar.lastName} ({awayStars.offStar.overall}) <span className="text-amber-300 font-bold">#{awayStars.offStar.number} {awayStars.offStar.position}</span>
                          </div>
                        )}
                        {awayStars.defStar && (
                          <div className="truncate">
                            {awayStars.defStar.lastName} ({awayStars.defStar.overall}) <span className="text-sky-300 font-bold">#{awayStars.defStar.number} {awayStars.defStar.position}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Team Selector + Inspect Roster Button */}
                {mySeatPlayer && (
                  <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex-1 min-w-[200px]">
                      <label className="text-[10px] font-pixel text-slate-400 uppercase block mb-1">
                        CHANGE YOUR FRANCHISE
                      </label>
                      <select
                        value={mySeatPlayer.teamId}
                        onChange={(e) => {
                          audio.playClick();
                          setSelectedTeamId(e.target.value);
                          mpClient.selectTeam(e.target.value);
                        }}
                        className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold text-white outline-none"
                      >
                        {renderDivisionOptions()}
                      </select>
                    </div>
                    {onInspectTeam && (
                      <button
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          onInspectTeam(getTeamById(mySeatPlayer.teamId));
                        }}
                        className="min-h-[40px] px-4 py-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/50 text-sky-200 text-xs font-black font-athletic flex items-center gap-1.5 cursor-pointer self-end"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>INSPECT ROSTER</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Host Match Settings */}
                <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-pixel text-amber-400 uppercase">
                      MATCH RULES {isHost ? '(HOST CONTROLS)' : '(HOST SETTINGS)'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Quarter</label>
                      <select
                        disabled={!isHost}
                        value={room.config.quarterLengthMin}
                        onChange={(e) => mpClient.setConfig({ quarterLengthMin: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold text-white disabled:opacity-60"
                      >
                        <option value={2}>2 Min</option>
                        <option value={3}>3 Min</option>
                        <option value={4}>4 Min</option>
                        <option value={5}>5 Min</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Weather</label>
                      <select
                        disabled={!isHost}
                        value={room.config.weather}
                        onChange={(e) => mpClient.setConfig({ weather: e.target.value as WeatherType })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold text-white disabled:opacity-60"
                      >
                        <option value="CLEAR">Clear</option>
                        <option value="NIGHT">Night</option>
                        <option value="RAIN">Rain</option>
                        <option value="SNOW">Snow</option>
                        <option value="WINDY">Windy</option>
                        <option value="FOG">Fog</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Ball</label>
                      <select
                        disabled={!isHost}
                        value={room.config.ballStyle}
                        onChange={(e) => mpClient.setConfig({ ballStyle: e.target.value as BallStyle })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold text-white disabled:opacity-60"
                      >
                        <option value="CLASSIC">Classic</option>
                        <option value="RETRO_STRIPE">Retro Stripe</option>
                        <option value="CHAMPIONSHIP_GOLD">Championship Gold</option>
                        <option value="NEON_NIGHT">Neon Night</option>
                        <option value="SNOW_GRIP">Snow Grip</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Listing</label>
                      <select
                        disabled={!isHost}
                        value={room.config.isPublic ? 'PUBLIC' : 'PRIVATE'}
                        onChange={(e) => mpClient.setConfig({ isPublic: e.target.value === 'PUBLIC' })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold text-white disabled:opacity-60"
                      >
                        <option value="PUBLIC">Public</option>
                        <option value="PRIVATE">Private</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Ready & Launch Row */}
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      audio.playSelect();
                      mpClient.setReady(!mySeatPlayer?.ready);
                    }}
                    className={`flex-1 min-h-[48px] px-5 py-3 rounded-xl font-black font-athletic text-sm uppercase border-2 transition cursor-pointer flex items-center justify-center gap-2 ${
                      mySeatPlayer?.ready
                        ? 'bg-emerald-500 border-emerald-300 text-slate-950 shadow-lg'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-white'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                    <span>{mySeatPlayer?.ready ? 'READY FOR KICKOFF ✓' : 'MARK READY'}</span>
                  </button>

                  {isHost && (
                    <button
                      type="button"
                      disabled={!(room.players.HOME?.ready && room.players.AWAY?.ready)}
                      onClick={() => {
                        audio.playSelect();
                        mpClient.startMatch();
                      }}
                      className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black font-athletic text-sm uppercase shadow-xl transition cursor-pointer flex items-center justify-center gap-2"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>KICKOFF MATCH</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Right 5 Cols: Real Device Mic Voice Chat + Room Chat */}
              <div className="lg:col-span-5 flex flex-col gap-3">
                {/* Real Phone / Device Mic Voice Chat */}
                <div className="p-3.5 rounded-xl bg-slate-950 border border-emerald-500/35 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Headphones className="w-4 h-4 text-emerald-400" />
                      <span className="text-[11px] font-pixel text-emerald-300 uppercase">
                        VOICE CHAT (DEVICE MIC)
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                        voiceState.peerConnected
                          ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                          : voiceState.micEnabled
                            ? 'bg-amber-950/70 border-amber-500/40 text-amber-300'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                    >
                      {voiceState.peerConnected
                        ? 'VOICE LINKED'
                        : voiceState.micEnabled
                          ? 'MIC READY'
                          : 'STANDBY'}
                    </span>
                  </div>

                  {voiceState.error && (
                    <div className="text-[11px] text-rose-300 bg-rose-950/70 border border-rose-500/40 rounded-lg px-2.5 py-1.5">
                      {voiceState.error}
                    </div>
                  )}

                  {/* Speaking Bars */}
                  <div className="grid grid-cols-2 gap-2 text-[11px] font-bold">
                    <div
                      className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between ${
                        voiceState.localSpeaking
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      <span className="truncate">You</span>
                      <span>
                        {!voiceState.micEnabled
                          ? 'OFF'
                          : voiceState.micMuted
                            ? 'MUTED'
                            : voiceState.localSpeaking
                              ? 'TALKING'
                              : 'LIVE'}
                      </span>
                    </div>
                    <div
                      className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between ${
                        voiceState.remoteSpeaking
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      <span className="truncate">Opponent</span>
                      <span>
                        {voiceState.speakerMuted
                          ? 'MUTED'
                          : voiceState.remoteSpeaking
                            ? 'TALKING'
                            : voiceState.remoteMicActive
                              ? 'MIC ON'
                              : 'QUIET'}
                      </span>
                    </div>
                  </div>

                  {/* Voice Controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        audio.playClick();
                        if (voiceState.micEnabled) voiceChat.disableMic();
                        else void voiceChat.enableMic(seat || 'HOME');
                      }}
                      className={`flex-1 min-h-[40px] px-3 py-1.5 rounded-lg font-black font-athletic text-xs flex items-center justify-center gap-1.5 border cursor-pointer ${
                        voiceState.micEnabled
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-white'
                      }`}
                    >
                      {voiceState.micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                      <span>{voiceState.micEnabled ? 'MIC: ON' : 'JOIN VOICE MIC'}</span>
                    </button>

                    {voiceState.micEnabled && (
                      <button
                        type="button"
                        onClick={() => voiceChat.toggleMicMute()}
                        className={`min-h-[40px] px-3 py-1.5 rounded-lg font-bold text-xs border cursor-pointer ${
                          voiceState.micMuted
                            ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                            : 'bg-slate-800 border-slate-700 text-slate-200'
                        }`}
                      >
                        {voiceState.micMuted ? 'Unmute' : 'Mute'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => voiceChat.toggleSpeakerMute()}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
                      title={voiceState.speakerMuted ? 'Unmute Opponent Audio' : 'Mute Opponent Audio'}
                    >
                      {voiceState.speakerMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-sky-300" />}
                    </button>

                    {voiceState.micEnabled && (
                      <button
                        type="button"
                        onClick={() => voiceChat.setPttMode(!voiceState.pttMode)}
                        className={`min-h-[40px] px-2.5 py-1.5 rounded-lg text-[10px] font-bold border cursor-pointer ${
                          voiceState.pttMode
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-slate-900 border-slate-700 text-slate-300'
                        }`}
                      >
                        {voiceState.pttMode ? 'PTT ON' : 'OPEN MIC'}
                      </button>
                    )}
                  </div>

                  {voiceState.micEnabled && voiceState.pttMode && (
                    <button
                      type="button"
                      onPointerDown={() => voiceChat.setPttHeld(true)}
                      onPointerUp={() => voiceChat.setPttHeld(false)}
                      onPointerLeave={() => voiceChat.setPttHeld(false)}
                      onPointerCancel={() => voiceChat.setPttHeld(false)}
                      className={`w-full min-h-[44px] rounded-xl font-black font-athletic text-xs uppercase border-2 transition select-none touch-none cursor-pointer ${
                        voiceState.pttHeld
                          ? 'bg-emerald-500 border-emerald-200 text-slate-950'
                          : 'bg-slate-800 border-slate-600 text-slate-200'
                      }`}
                    >
                      {voiceState.pttHeld ? 'TRANSMITTING AUDIO...' : 'HOLD TO TALK'}
                    </button>
                  )}
                </div>

                {/* Room Text Chat */}
                <div className="flex-1 min-h-[210px] max-h-[300px] p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col">
                  <div className="text-[10px] font-pixel text-sky-300 uppercase mb-2 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>ROOM CHAT</span>
                  </div>
                  <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 mb-2">
                    {mpState.roomMessages.length === 0 ? (
                      <div className="text-xs text-slate-500 italic py-4 text-center">
                        Say hello or coordinate rules before kickoff...
                      </div>
                    ) : (
                      mpState.roomMessages.map((m) => {
                        const t = getTeamById(m.teamId);
                        return (
                          <div key={m.id} className="text-xs bg-slate-900/90 border border-slate-800/80 rounded-lg px-2.5 py-1.5">
                            <div className="flex items-center justify-between gap-2 text-[10px] mb-0.5">
                              <span className="font-black text-amber-300 flex items-center gap-1.5">
                                <span
                                  className="px-1 rounded text-[9px] font-mono"
                                  style={{ backgroundColor: t.colors.primary, color: t.colors.text }}
                                >
                                  {t.abbreviation}
                                </span>
                                {m.callsign}
                              </span>
                              <span className="text-slate-500 font-mono">{formatMsgTime(m.createdAt)}</span>
                            </div>
                            <div className="text-slate-100 break-words">{m.text}</div>
                          </div>
                        );
                      })
                    )}
                    <div ref={roomChatEndRef} />
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendRoomChat();
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={roomChatText}
                      onChange={(e) => setRoomChatText(e.target.value)}
                      maxLength={160}
                      placeholder="Message room..."
                      className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none focus:border-sky-400"
                    />
                    <button
                      type="submit"
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* ===================== OUTSIDE ROOM HUB (TABS) ===================== */
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Hub Tab Navigation */}
            <div className="px-4 pt-3 pb-2 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-900/95 shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setHubTab('PLAY');
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black font-athletic uppercase border transition cursor-pointer flex items-center gap-1.5 ${
                    hubTab === 'PLAY'
                      ? 'bg-amber-500 border-amber-300 text-slate-950 shadow'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>PLAY &amp; ROOMS</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setHubTab('CHAT');
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black font-athletic uppercase border transition cursor-pointer flex items-center gap-1.5 ${
                    hubTab === 'CHAT'
                      ? 'bg-sky-500 border-sky-300 text-slate-950 shadow'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>LOBBY CHAT</span>
                  {unreadLobbyCount > 0 ? (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-[10px] font-mono font-black text-white animate-pulse">
                      +{unreadLobbyCount}
                    </span>
                  ) : mpState.lobbyMessages.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-950/60 text-[10px] font-mono text-white">
                      {mpState.lobbyMessages.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setHubTab('LEADERBOARD');
                    mpClient.refreshLeaderboard(callsign);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black font-athletic uppercase border transition cursor-pointer flex items-center gap-1.5 ${
                    hubTab === 'LEADERBOARD'
                      ? 'bg-emerald-500 border-emerald-300 text-slate-950 shadow'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>TOP YOUR CHARTS</span>
                </button>
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                Queue: <strong className="text-amber-300">{mpState.presence.queuedPlayers}</strong> · Open Lobbies: <strong className="text-emerald-300">{mpState.publicRooms.length}</strong>
              </div>
            </div>

            {/* Tab Content */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4">
              {hubTab === 'PLAY' && (
                <div className="space-y-4">
                  {/* Team Picker + Roster Inspect */}
                  <div className="p-4 rounded-xl bg-slate-950/85 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex-1 min-w-[220px]">
                      <label className="text-[10px] font-pixel text-amber-400 uppercase block mb-1">
                        SELECT YOUR TEAM
                      </label>
                      <select
                        value={selectedTeamId}
                        onChange={(e) => {
                          audio.playClick();
                          setSelectedTeamId(e.target.value);
                        }}
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-900 border-2 border-slate-700 text-xs font-bold text-white outline-none"
                      >
                        {renderDivisionOptions()}
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (onInspectTeam) {
                          audio.playClick();
                          onInspectTeam(myTeam);
                        }
                      }}
                      className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 transition cursor-pointer group"
                      title="Inspect full team roster and player ratings"
                    >
                      <TeamLogo team={myTeam} size={42} className="shrink-0" />
                      <div className="text-left">
                        <div className="text-xs font-black text-white group-hover:text-amber-300">
                          {myTeam.city} {myTeam.name}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">
                          OVR {myRatings.overall} · OFF {myRatings.offense} · DEF {myRatings.defense}
                        </div>
                      </div>
                      {onInspectTeam && (
                        <span className="text-[11px] font-bold text-sky-400 ml-2">Roster →</span>
                      )}
                    </button>
                  </div>

                  {/* Matchmaking + Create Room + Join Room */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    {/* Quick Matchmake */}
                    <div className="p-4 rounded-xl bg-slate-950/90 border border-emerald-500/35 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-pixel text-emerald-300 uppercase">QUICK MATCHMAKE</span>
                          <Radio className="w-4 h-4 text-emerald-400" />
                        </div>
                        <p className="text-xs text-slate-400">
                          Pair automatically with the next online opponent looking for a game.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!mpState.connected}
                        onClick={() => {
                          audio.playSelect();
                          if (mpState.inQueue) mpClient.leaveQueue();
                          else mpClient.joinQueue(callsign, selectedTeamId);
                        }}
                        className={`w-full min-h-[44px] rounded-xl font-black font-athletic text-xs uppercase cursor-pointer transition ${
                          mpState.inQueue
                            ? 'bg-rose-600 hover:bg-rose-500 text-white'
                            : 'bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950'
                        }`}
                      >
                        {mpState.inQueue ? 'CANCEL QUEUE (SEARCHING...)' : 'FIND OPPONENT'}
                      </button>
                    </div>

                    {/* Create Room */}
                    <div className="p-4 rounded-xl bg-slate-950/90 border border-amber-500/35 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-pixel text-amber-300 uppercase">CREATE ROOM</span>
                          {createPublic ? <Wifi className="w-4 h-4 text-amber-400" /> : <Lock className="w-4 h-4 text-amber-400" />}
                        </div>
                        <div className="flex items-center gap-2 mt-2">
                          <button
                            type="button"
                            onClick={() => setCreatePublic(true)}
                            className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                              createPublic
                                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                                : 'bg-slate-900 border-slate-700 text-slate-400'
                            }`}
                          >
                            Public Lobby
                          </button>
                          <button
                            type="button"
                            onClick={() => setCreatePublic(false)}
                            className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                              !createPublic
                                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                                : 'bg-slate-900 border-slate-700 text-slate-400'
                            }`}
                          >
                            Private Code
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!mpState.connected}
                        onClick={() => {
                          audio.playSelect();
                          mpClient.createRoom(callsign, selectedTeamId, createPublic);
                        }}
                        className="w-full min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black font-athletic text-xs uppercase cursor-pointer"
                      >
                        HOST NEW ROOM
                      </button>
                    </div>

                    {/* Join Code */}
                    <div className="p-4 rounded-xl bg-slate-950/90 border border-sky-500/35 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-pixel text-sky-300 uppercase">JOIN BY CODE</span>
                          <Shield className="w-4 h-4 text-sky-400" />
                        </div>
                        <input
                          type="text"
                          value={joinCodeInput}
                          onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                          maxLength={8}
                          placeholder="6-CHAR CODE"
                          className="w-full mt-2 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm font-mono font-bold text-center tracking-widest text-white uppercase outline-none focus:border-sky-400"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={!mpState.connected || joinCodeInput.trim().length < 4}
                        onClick={() => {
                          audio.playSelect();
                          mpClient.joinRoom(joinCodeInput, callsign, selectedTeamId);
                        }}
                        className="w-full min-h-[44px] rounded-xl bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black font-athletic text-xs uppercase cursor-pointer"
                      >
                        JOIN ROOM
                      </button>
                    </div>
                  </div>

                  {/* Public Rooms Browser */}
                  <div className="p-4 rounded-xl bg-slate-950/85 border border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-pixel text-slate-200 uppercase">
                        OPEN PUBLIC LOBBIES ({mpState.publicRooms.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          mpClient.refreshPublicRooms();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-300 flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Refresh</span>
                      </button>
                    </div>

                    {mpState.publicRooms.length === 0 ? (
                      <div className="text-xs text-slate-500 text-center py-4 border border-dashed border-slate-800 rounded-xl">
                        No open public lobbies right now — host one above or click Find Opponent.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {mpState.publicRooms.map((r) => {
                          const hTeam = getTeamById(r.hostTeamId);
                          const hOvr = calculateTeamRating(hTeam).overall;
                          return (
                            <div
                              key={r.code}
                              className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-3 relative overflow-hidden"
                              style={{ borderLeftWidth: '4px', borderLeftColor: hTeam.colors.primary }}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => onInspectTeam?.(hTeam)}
                                  className="shrink-0 cursor-pointer hover:scale-105 transition"
                                  title="Inspect host team roster"
                                >
                                  <TeamLogo team={hTeam} size={38} />
                                </button>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-black text-white truncate">
                                      {r.hostCallsign}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-[9px] font-mono font-bold text-amber-300">
                                      {hTeam.abbreviation} {hOvr}
                                    </span>
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                                    {r.code} · {r.quarterLengthMin}m QTR · {r.weather} · {r.playerCount}/2
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={r.playerCount >= 2}
                                onClick={() => {
                                  audio.playSelect();
                                  mpClient.joinRoom(r.code, callsign, selectedTeamId);
                                }}
                                className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black font-athletic text-xs uppercase cursor-pointer shrink-0"
                              >
                                {r.playerCount >= 2 ? 'FULL' : 'JOIN'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {hubTab === 'CHAT' && (
                <div className="h-[430px] flex flex-col p-4 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-800">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-sky-400" />
                      <span className="text-xs font-pixel text-sky-300 uppercase">
                        GLOBAL MULTIPLAYER LOBBY CHAT
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {['Who wants a game?', 'GGs!', 'Ready when you are!', 'Join my room!'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleSendLobbyChat(preset)}
                          className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-300 cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-2 pr-1 mb-3">
                    {mpState.lobbyMessages.length === 0 ? (
                      <div className="text-xs text-slate-500 text-center py-12">
                        No lobby messages yet — say hi to online players!
                      </div>
                    ) : (
                      mpState.lobbyMessages.map((m) => {
                        const t = getTeamById(m.teamId);
                        const isSelf = m.clientId === mpState.clientId;
                        return (
                          <div
                            key={m.id}
                            className={`px-3 py-2 rounded-xl border ${
                              isSelf
                                ? 'bg-sky-950/35 border-sky-500/35'
                                : 'bg-slate-900/90 border-slate-800'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[10px] mb-0.5">
                              <span className="font-black text-amber-300 flex items-center gap-1.5">
                                <span
                                  className="px-1.5 py-0.5 rounded text-[9px] font-mono"
                                  style={{ backgroundColor: t.colors.primary, color: t.colors.text }}
                                >
                                  {t.abbreviation}
                                </span>
                                <span>{m.callsign}</span>
                              </span>
                              <span className="text-slate-500 font-mono">{formatMsgTime(m.createdAt)}</span>
                            </div>
                            <div className="text-xs sm:text-sm text-slate-100 break-words">{m.text}</div>
                          </div>
                        );
                      })
                    )}
                    <div ref={lobbyChatEndRef} />
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendLobbyChat();
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={lobbyChatText}
                      onChange={(e) => setLobbyChatText(e.target.value)}
                      maxLength={160}
                      placeholder="Chat with everyone in the multiplayer lobby..."
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs sm:text-sm text-white outline-none focus:border-sky-400"
                    />
                    <button
                      type="submit"
                      disabled={!mpState.connected}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 text-slate-950 font-black font-athletic text-xs uppercase flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>SEND</span>
                    </button>
                  </form>
                </div>
              )}

              {hubTab === 'LEADERBOARD' && (
                <div className="space-y-3">
                  {/* Monthly Chart Banner */}
                  <div className="p-3.5 rounded-xl bg-gradient-to-r from-emerald-950/80 via-slate-950 to-amber-950/60 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Crown className="w-4 h-4 text-amber-400" />
                        <span className="text-xs sm:text-sm font-black font-athletic text-white uppercase tracking-wide">
                          TOP YOUR CHARTS · {mpState.leaderboard.monthLabel || 'MONTHLY'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 mt-0.5">
                        Showing the Top 50 ranked coaches for this month · Finish #1 to win a one-time Unlimited Everything code!
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-mono text-slate-300">
                        Ranked Coaches: <strong className="text-emerald-300">{mpState.leaderboard.totalPlayers}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          mpClient.refreshLeaderboard(callsign);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Refresh</span>
                      </button>
                    </div>
                  </div>

                  {/* Winner One-Time Reward Code Banner (Only shown to the #1 champion of a finished month!) */}
                  {mpState.leaderboard.unclaimedReward && (
                    <div className="p-4 rounded-xl bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-emerald-500/20 border-2 border-amber-400 shadow-lg flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-amber-300 text-xs font-pixel uppercase">
                          <Gift className="w-4 h-4" />
                          <span>MONTHLY #1 CHAMPION REWARD · {mpState.leaderboard.unclaimedReward.monthLabel}</span>
                        </div>
                        <p className="text-xs text-slate-100">
                          You finished #1 for the month! Copy this one-time code and paste it in <strong className="text-amber-300">Main Menu → Enter Code</strong> for Unlimited Everything on a save slot (valid for 1 redemption only).
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <code className="px-3 py-2 rounded-lg bg-slate-950 border border-amber-400/60 text-amber-300 font-mono font-black text-sm tracking-wider select-all">
                          {mpState.leaderboard.unclaimedReward.code}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            copyFeedback(mpState.leaderboard.unclaimedReward!.code, 'rewardCode')
                          }
                          className="min-h-[38px] px-3 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black font-athletic text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedLabel === 'rewardCode' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedLabel === 'rewardCode' ? 'COPIED!' : 'COPY CODE'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Caller Current Standing + Last Month Winner */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl bg-slate-950 border border-sky-500/35 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[10px] font-pixel text-sky-300 uppercase mb-0.5">
                          YOUR CURRENT STANDING ({callsign})
                        </div>
                        {mpState.leaderboard.callerRank && mpState.leaderboard.callerEntry ? (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                            <span className="text-lg font-black font-athletic text-amber-300">
                              #{mpState.leaderboard.callerRank}
                              <span className="text-xs font-mono text-slate-400 font-normal ml-1">
                                of {mpState.leaderboard.totalPlayers}
                              </span>
                            </span>
                            <span className="font-mono font-bold text-emerald-300">
                              {mpState.leaderboard.callerEntry.elo} ELO
                            </span>
                            <span className="font-mono text-slate-300">
                              {mpState.leaderboard.callerEntry.wins}-{mpState.leaderboard.callerEntry.losses}-{mpState.leaderboard.callerEntry.ties}
                            </span>
                          </div>
                        ) : (
                          <div className="text-xs text-slate-400">
                            Unranked this month — finish 1 multiplayer match to claim your chart position!
                          </div>
                        )}
                      </div>
                      {mpState.leaderboard.callerEntry && (
                        <TeamLogo
                          team={getTeamById(mpState.leaderboard.callerEntry.favoriteTeamId)}
                          size={38}
                          className="shrink-0"
                        />
                      )}
                    </div>

                    {mpState.leaderboard.previousMonthWinner ? (
                      <div className="p-3.5 rounded-xl bg-slate-950 border border-amber-500/35 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-[10px] font-pixel text-amber-300 uppercase mb-0.5">
                            {mpState.leaderboard.previousMonthWinner.monthLabel} #1 CHAMPION
                          </div>
                          <div className="text-sm font-black font-athletic text-white">
                            {mpState.leaderboard.previousMonthWinner.callsign}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {mpState.leaderboard.previousMonthWinner.elo} ELO · {mpState.leaderboard.previousMonthWinner.wins}-{mpState.leaderboard.previousMonthWinner.losses}
                          </div>
                        </div>
                        <TeamLogo
                          team={getTeamById(mpState.leaderboard.previousMonthWinner.teamId)}
                          size={38}
                          className="shrink-0"
                        />
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-[10px] font-pixel text-emerald-300 uppercase mb-0.5">
                            MONTHLY #1 PRIZE
                          </div>
                          <div className="text-xs text-slate-300">
                            Top the chart at month&apos;s end to unlock a one-time Unlimited Everything reward code!
                          </div>
                        </div>
                        <Trophy className="w-7 h-7 text-amber-400 shrink-0" />
                      </div>
                    )}
                  </div>

                  {/* Rankings vs Recent Matches Toggle */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLbSubTab('RANKINGS')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black font-athletic border cursor-pointer ${
                        lbSubTab === 'RANKINGS'
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      TOP 50 CHARTS ({Math.min(50, mpState.leaderboard.entries.length)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLbSubTab('RECENT')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black font-athletic border cursor-pointer ${
                        lbSubTab === 'RECENT'
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      RECENT MATCHES ({mpState.leaderboard.recentMatches.length})
                    </button>
                  </div>

                  {lbSubTab === 'RANKINGS' ? (
                    <div className="rounded-xl bg-slate-950 border border-slate-800 overflow-x-auto">
                      {mpState.leaderboard.entries.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-400">
                          No ranked online matches finished this month yet. Complete a match to claim #1 on Top Your Charts!
                        </div>
                      ) : (
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-800 text-[10px] font-pixel text-slate-400 uppercase bg-slate-900/60">
                              <th className="py-2.5 px-3">RK</th>
                              <th className="py-2.5 px-3">COACH</th>
                              <th className="py-2.5 px-3">TEAM</th>
                              <th className="py-2.5 px-3 text-right">ELO</th>
                              <th className="py-2.5 px-3 text-right">W-L-T</th>
                              <th className="py-2.5 px-3 text-right">WIN%</th>
                              <th className="py-2.5 px-3 text-right">PF/PA</th>
                              <th className="py-2.5 px-3 text-right">STREAK</th>
                            </tr>
                          </thead>
                          <tbody>
                            {mpState.leaderboard.entries.slice(0, 50).map((entry, idx) => {
                              const team = getTeamById(entry.favoriteTeamId);
                              const isCaller =
                                entry.key === callsign.trim().toLowerCase();
                              const winPct =
                                entry.gamesPlayed > 0
                                  ? Math.round((entry.wins / entry.gamesPlayed) * 100)
                                  : 0;
                              return (
                                <tr
                                  key={entry.key}
                                  className={`border-b border-slate-800/70 ${
                                    isCaller
                                      ? 'bg-emerald-500/10 hover:bg-emerald-500/15'
                                      : 'hover:bg-slate-900/50'
                                  }`}
                                >
                                  <td className="py-2 px-3 font-mono font-bold text-amber-300">
                                    {idx === 0 ? '👑 #1' : `#${idx + 1}`}
                                  </td>
                                  <td className="py-2 px-3 font-black text-white">
                                    <span>{entry.callsign}</span>
                                    {isCaller && (
                                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[9px] font-pixel">
                                        YOU
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 px-3">
                                    <button
                                      type="button"
                                      onClick={() => onInspectTeam?.(team)}
                                      className="inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                                      title="Inspect team roster"
                                    >
                                      <TeamLogo team={team} size={22} />
                                      <span className="font-mono font-bold text-[11px] text-slate-300">
                                        {team.abbreviation}
                                      </span>
                                    </button>
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono font-black text-emerald-300">
                                    {entry.elo}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono text-slate-200">
                                    {entry.wins}-{entry.losses}-{entry.ties}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono text-slate-300">
                                    {winPct}%
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono text-slate-400">
                                    {entry.pointsFor}/{entry.pointsAgainst}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono text-amber-300">
                                    {entry.streak > 0 ? `W${entry.streak}` : '-'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {mpState.leaderboard.recentMatches.length === 0 ? (
                        <div className="p-8 rounded-xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-400">
                          No completed online matches recorded yet.
                        </div>
                      ) : (
                        mpState.leaderboard.recentMatches.map((m) => {
                          const hT = getTeamById(m.homeTeamId);
                          const aT = getTeamById(m.awayTeamId);
                          return (
                            <div
                              key={m.id}
                              className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs"
                            >
                              <div className="flex items-center gap-2 font-bold">
                                <TeamLogo team={hT} size={22} />
                                <span className={m.winnerSeat === 'HOME' ? 'text-emerald-300' : 'text-slate-200'}>
                                  {m.homeCallsign}
                                </span>
                                <span className="font-mono font-black text-amber-300 px-1.5">
                                  {m.homeScore} - {m.awayScore}
                                </span>
                                <span className={m.winnerSeat === 'AWAY' ? 'text-emerald-300' : 'text-slate-200'}>
                                  {m.awayCallsign}
                                </span>
                                <TeamLogo team={aT} size={22} />
                              </div>
                              <div className="text-[11px] text-slate-400 font-mono">
                                {m.endReason} · {formatMsgTime(m.completedAt)}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
