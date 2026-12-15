import { MpRtcSignalPayload, MpSeat } from '../multiplayer/types';
import { mpClient } from './multiplayerClient';

export interface VoiceChatState {
  supported: boolean;
  micEnabled: boolean;
  micMuted: boolean;
  pttMode: boolean;
  pttHeld: boolean;
  speakerMuted: boolean;
  peerConnected: boolean;
  localSpeaking: boolean;
  remoteSpeaking: boolean;
  remoteMicActive: boolean;
  error: string | null;
}

type VoiceListener = (state: VoiceChatState) => void;

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

class VoiceChatController {
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private remoteAudioEl: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private remoteAnalyser: AnalyserNode | null = null;
  private meterTimer: number | null = null;
  private pendingIce: RTCIceCandidateInit[] = [];
  private makingOffer = false;
  private localSeat: MpSeat = 'HOME';
  private unsubSignal: (() => void) | null = null;
  private listeners = new Set<VoiceListener>();

  private state: VoiceChatState = {
    supported:
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof RTCPeerConnection !== 'undefined',
    micEnabled: false,
    micMuted: false,
    pttMode: false,
    pttHeld: false,
    speakerMuted: false,
    peerConnected: false,
    localSpeaking: false,
    remoteSpeaking: false,
    remoteMicActive: false,
    error: null,
  };

  public getState(): VoiceChatState {
    return this.state;
  }

  public subscribe(listener: VoiceListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(patch: Partial<VoiceChatState>) {
    this.state = { ...this.state, ...patch };
    for (const cb of this.listeners) {
      cb(this.state);
    }
  }

  public bindRoom(localSeat: MpSeat) {
    this.localSeat = localSeat;
    if (this.unsubSignal) return;
    this.unsubSignal = mpClient.onMessage((msg) => {
      if (msg.type === 'mp:rtc_signal') {
        void this.handleSignal(msg.signal);
      } else if (msg.type === 'mp:opponent_status' && !msg.connected) {
        this.emit({ peerConnected: false, remoteSpeaking: false, remoteMicActive: false });
      }
    });
  }

  public async enableMic(localSeat?: MpSeat): Promise<boolean> {
    if (localSeat) this.localSeat = localSeat;
    if (!this.state.supported) {
      this.emit({
        error: 'Microphone voice chat requires HTTPS or app mic permissions on this device.',
      });
      return false;
    }

    this.bindRoom(this.localSeat);
    this.emit({ error: null });

    try {
      if (!this.localStream) {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
      }

      this.emit({ micEnabled: true, micMuted: false });
      this.applyTrackEnabled();
      this.setupLocalAnalyser();
      this.ensurePeerConnection();
      mpClient.sendRtcSignal({ kind: 'mic_state', micActive: true, muted: this.state.micMuted });
      await this.negotiateOffer();
      return true;
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Microphone permission denied. Allow mic access in device/browser settings.'
          : 'Could not access device microphone.';
      this.emit({ error: msg, micEnabled: false });
      return false;
    }
  }

  public disableMic() {
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
      this.localStream = null;
    }
    this.localAnalyser = null;
    this.emit({ micEnabled: false, micMuted: false, pttHeld: false, localSpeaking: false });
    mpClient.sendRtcSignal({ kind: 'mic_state', micActive: false, muted: true });
  }

  public setMicMuted(muted: boolean) {
    this.emit({ micMuted: muted });
    this.applyTrackEnabled();
    mpClient.sendRtcSignal({
      kind: 'mic_state',
      micActive: this.state.micEnabled,
      muted,
    });
  }

  public toggleMicMute() {
    this.setMicMuted(!this.state.micMuted);
  }

  public setPttMode(pttMode: boolean) {
    this.emit({ pttMode, pttHeld: false });
    this.applyTrackEnabled();
  }

  public setPttHeld(held: boolean) {
    this.emit({ pttHeld: held });
    this.applyTrackEnabled();
  }

  public setSpeakerMuted(speakerMuted: boolean) {
    this.emit({ speakerMuted });
    if (this.remoteAudioEl) {
      this.remoteAudioEl.muted = speakerMuted;
    }
  }

  public toggleSpeakerMute() {
    this.setSpeakerMuted(!this.state.speakerMuted);
  }

  private applyTrackEnabled() {
    if (!this.localStream) return;
    const active =
      this.state.micEnabled &&
      !this.state.micMuted &&
      (!this.state.pttMode || this.state.pttHeld);
    for (const track of this.localStream.getAudioTracks()) {
      track.enabled = active;
    }
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!this.audioCtx) {
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private setupLocalAnalyser() {
    const ctx = this.ensureAudioContext();
    if (!ctx || !this.localStream) return;
    try {
      const src = ctx.createMediaStreamSource(this.localStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      this.localAnalyser = analyser;
      this.startMeterLoop();
    } catch {
      // ignore unsupported analyser
    }
  }

  private setupRemoteAnalyser(stream: MediaStream) {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      this.remoteAnalyser = analyser;
      this.startMeterLoop();
    } catch {
      // ignore unsupported analyser
    }
  }

  private startMeterLoop() {
    if (this.meterTimer) return;
    const buf = new Uint8Array(128);
    const readLevel = (analyser: AnalyserNode | null): boolean => {
      if (!analyser) return false;
      analyser.getByteTimeDomainData(buf);
      let peak = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = Math.abs(buf[i] - 128);
        if (v > peak) peak = v;
      }
      return peak > 6;
    };

    this.meterTimer = window.setInterval(() => {
      const micOpen =
        this.state.micEnabled &&
        !this.state.micMuted &&
        (!this.state.pttMode || this.state.pttHeld);
      const localSpeaking = micOpen ? readLevel(this.localAnalyser) : false;
      const remoteSpeaking = !this.state.speakerMuted ? readLevel(this.remoteAnalyser) : false;
      if (
        localSpeaking !== this.state.localSpeaking ||
        remoteSpeaking !== this.state.remoteSpeaking
      ) {
        this.emit({ localSpeaking, remoteSpeaking });
      }
    }, 110);
  }

  private ensurePeerConnection(): RTCPeerConnection {
    if (this.pc && this.pc.signalingState !== 'closed') {
      if (this.localStream) {
        const senders = this.pc.getSenders();
        for (const track of this.localStream.getAudioTracks()) {
          if (!senders.some((s) => s.track === track)) {
            this.pc.addTrack(track, this.localStream);
          }
        }
      }
      return this.pc;
    }

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.pc = pc;

    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    } else {
      // Receive-only transceiver so listener hears opponent even before enabling their own mic
      try {
        pc.addTransceiver('audio', { direction: 'recvonly' });
      } catch {
        // ignore if unsupported
      }
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        mpClient.sendRtcSignal({
          kind: 'ice',
          candidate: {
            candidate: e.candidate.candidate,
            sdpMid: e.candidate.sdpMid,
            sdpMLineIndex: e.candidate.sdpMLineIndex,
          },
        });
      }
    };

    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      this.emit({ peerConnected: s === 'connected' });
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0] || new MediaStream([e.track]);
      this.remoteStream = stream;
      if (!this.remoteAudioEl) {
        const el = document.createElement('audio');
        el.autoplay = true;
        (el as HTMLAudioElement & { playsInline: boolean }).playsInline = true;
        this.remoteAudioEl = el;
      }
      this.remoteAudioEl.muted = this.state.speakerMuted;
      this.remoteAudioEl.srcObject = stream;
      void this.remoteAudioEl.play().catch(() => {});
      this.setupRemoteAnalyser(stream);
      this.emit({ peerConnected: true });
    };

    return pc;
  }

  private async negotiateOffer() {
    const pc = this.ensurePeerConnection();
    try {
      this.makingOffer = true;
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      mpClient.sendRtcSignal({
        kind: 'offer',
        sdp: { type: offer.type, sdp: offer.sdp },
      });
    } catch {
      // ignore aborted offer
    } finally {
      this.makingOffer = false;
    }
  }

  private async handleSignal(signal: MpRtcSignalPayload) {
    if (signal.kind === 'mic_state') {
      this.emit({ remoteMicActive: Boolean(signal.micActive && !signal.muted) });
      if (signal.micActive && !this.pc && !this.makingOffer) {
        // Ensure we create peer connection so we can hear opponent immediately
        this.ensurePeerConnection();
      }
      return;
    }

    const pc = this.ensurePeerConnection();
    const polite = this.localSeat === 'AWAY';

    try {
      if (signal.kind === 'offer' && signal.sdp) {
        const offerCollision = this.makingOffer || pc.signalingState !== 'stable';
        if (offerCollision && !polite) {
          return;
        }
        if (offerCollision) {
          await pc.setLocalDescription({ type: 'rollback' } as RTCSessionDescriptionInit);
        }
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp as RTCSessionDescriptionInit));
        for (const cand of this.pendingIce) {
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        this.pendingIce = [];
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        mpClient.sendRtcSignal({
          kind: 'answer',
          sdp: { type: answer.type, sdp: answer.sdp },
        });
      } else if (signal.kind === 'answer' && signal.sdp) {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp as RTCSessionDescriptionInit));
          for (const cand of this.pendingIce) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
          this.pendingIce = [];
        }
      } else if (signal.kind === 'ice' && signal.candidate) {
        if (pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch(() => {});
        } else {
          this.pendingIce.push(signal.candidate);
        }
      }
    } catch {
      // ignore transient ICE/SDP negotiation race
    }
  }

  public stop() {
    if (this.unsubSignal) {
      this.unsubSignal();
      this.unsubSignal = null;
    }
    if (this.meterTimer) {
      window.clearInterval(this.meterTimer);
      this.meterTimer = null;
    }
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
      this.localStream = null;
    }
    if (this.pc) {
      try {
        this.pc.close();
      } catch {
        // ignore
      }
      this.pc = null;
    }
    if (this.remoteAudioEl) {
      this.remoteAudioEl.srcObject = null;
      this.remoteAudioEl = null;
    }
    this.remoteStream = null;
    this.localAnalyser = null;
    this.remoteAnalyser = null;
    this.pendingIce = [];
    this.emit({
      micEnabled: false,
      micMuted: false,
      pttHeld: false,
      peerConnected: false,
      localSpeaking: false,
      remoteSpeaking: false,
      remoteMicActive: false,
      error: null,
    });
  }
}

export const voiceChat = new VoiceChatController();
