// Web Audio API Pro Retro Sports Audio, Organic SFX & Stadium Engine

const MENU_MUSIC_TRACKS = [
  '/assets/aistudio/Friday_Night_Gridiron_2_b8b5ee9a.mp3',
  '/assets/aistudio/Friday_Night_Gridiron_f97b0709.mp3',
  '/assets/aistudio/Cozy_Friday_Night_6b81e25e.mp3',
] as const;

const TOUCHDOWN_SONG_URL = '/assets/aistudio/Touchdown__0215b75f.mp3';
const CROWD_CHEER_URL = '/assets/aistudio/cheer_02729c96.mp3';

class SoundSystem {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private sfxWarmthShelf: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;

  private crowdSource: AudioBufferSourceNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private crowdBoostGain: GainNode | null = null;
  private crowdChatterSource: AudioBufferSourceNode | null = null;
  private crowdChatterFilter: BiquadFilterNode | null = null;
  private crowdChatterGain: GainNode | null = null;
  private crowdSwellLfo: OscillatorNode | null = null;
  private crowdSwellGain: GainNode | null = null;
  private crowdSwellFilterGain: GainNode | null = null;
  private crowdTensionLevel = 0;

  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;

  private isMusicPlaying = false;
  private menuAudioEl: HTMLAudioElement | null = null;
  private menuTrackIdx = 0;
  private tdAudioEl: HTMLAudioElement | null = null;
  private tdCutoffTimer: number | null = null;
  private cheerAudioEl: HTMLAudioElement | null = null;
  private cheerFadeTimer: number | null = null;

  private sfxVol = 0.65;
  private musicVol = 0.30;
  private crowdVol = 0.40;
  private livePaused = false;
  private mediaSessionBound = false;
  private silentAudioEl: HTMLAudioElement | null = null;
  private sfxCooldowns = new Map<string, number>();

  private canPlaySfx(key: string, minGapMs: number): boolean {
    const now = performance.now ? performance.now() : Date.now();
    const last = this.sfxCooldowns.get(key) ?? 0;
    if (now - last < minGapMs) return false;
    this.sfxCooldowns.set(key, now);
    return true;
  }

  public isAllMuted(): boolean {
    return this.sfxVol <= 0 && this.musicVol <= 0 && this.crowdVol <= 0;
  }

  public ensureMediaSessionBound() {
    if (this.mediaSessionBound) return;
    try {
      if (typeof window !== 'undefined' && 'mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: 'CRAZYFOOTBALL',
          artist: 'Stadium Atmosphere & Game FX',
          album: 'CRAZYFOOTBALL'
        });
        // Tiny silent WAV data URI to maintain active media audio stream
        const silentWavUri = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQQAAAAAAA==';
        if (!this.silentAudioEl) {
          const audioEl = document.createElement('audio');
          audioEl.src = silentWavUri;
          audioEl.loop = true;
          audioEl.volume = 0.001;
          audioEl.style.display = 'none';
          document.body.appendChild(audioEl);
          this.silentAudioEl = audioEl;
        }
        this.silentAudioEl.play().catch(() => {});
        this.mediaSessionBound = true;
      }
    } catch {
      // ignore
    }
  }

  private initContext() {
    if (this.isAllMuted()) return;
    this.ensureMediaSessionBound();
    if (!this.ctx) {
      const AudioCtx =
        typeof window !== 'undefined'
          ? window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
          : undefined;
      if (typeof AudioCtx !== 'function') return;
      this.ctx = new AudioCtx();

      // Transparent broadcast leveling compressor (preserves natural chest dynamics)
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-18, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(16, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(2.2, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.015, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.20, this.ctx.currentTime);

      // Warm console low-shelf / lowpass shaping for SFX, music, & crowd ONLY (crisp highs without harshness)
      this.sfxWarmthShelf = this.ctx.createBiquadFilter();
      this.sfxWarmthShelf.type = 'lowshelf';
      this.sfxWarmthShelf.frequency.setValueAtTime(145, this.ctx.currentTime);
      this.sfxWarmthShelf.gain.setValueAtTime(2.5, this.ctx.currentTime);

      this.masterFilter = this.ctx.createBiquadFilter();
      this.masterFilter.type = 'lowpass';
      this.masterFilter.frequency.setValueAtTime(11800, this.ctx.currentTime);
      this.masterFilter.Q.setValueAtTime(0.45, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.isAllMuted() ? 0 : 0.9, this.ctx.currentTime);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(this.sfxVol, this.ctx.currentTime);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.setValueAtTime(this.musicVol, this.ctx.currentTime);

      this.crowdGain = this.ctx.createGain();
      this.crowdGain.gain.setValueAtTime(this.crowdVol, this.ctx.currentTime);

      // Subtle stadium/console stereo-feel delay bus for brass & lead depth
      this.delayNode = this.ctx.createDelay(0.5);
      this.delayNode.delayTime.setValueAtTime(0.24, this.ctx.currentTime);
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.setValueAtTime(1800, this.ctx.currentTime);
      this.delayFeedback = this.ctx.createGain();
      this.delayFeedback.gain.setValueAtTime(0.22, this.ctx.currentTime);

      this.delayNode.connect(delayFilter);
      delayFilter.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);
      delayFilter.connect(this.masterFilter);

      this.sfxGain.connect(this.sfxWarmthShelf);
      this.musicGain.connect(this.sfxWarmthShelf);
      this.crowdGain.connect(this.sfxWarmthShelf);
      this.sfxWarmthShelf.connect(this.masterFilter);

      this.masterFilter.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Pre-generate white noise (3s) & seamless 6s crossfaded pink noise buffers
      const whiteLen = this.ctx.sampleRate * 3;
      this.noiseBuffer = this.ctx.createBuffer(1, whiteLen, this.ctx.sampleRate);
      const whiteData = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < whiteLen; i++) {
        whiteData[i] = Math.random() * 2 - 1;
      }

      const pinkLen = this.ctx.sampleRate * 6;
      const rawPink = new Float32Array(pinkLen);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < pinkLen; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.96300 * b1 + w * 0.2965164;
        b2 = 0.57000 * b2 + w * 1.0526913;
        rawPink[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.1848) * 0.14));
      }
      // Circular equal-power overlap-add across loop boundary for click-free infinite stadium loop
      this.pinkNoiseBuffer = this.ctx.createBuffer(1, pinkLen, this.ctx.sampleRate);
      const pinkData = this.pinkNoiseBuffer.getChannelData(0);
      const fadeLen = Math.min(Math.floor(this.ctx.sampleRate * 0.25), Math.floor(pinkLen / 6));
      for (let i = 0; i < pinkLen; i++) {
        if (i < fadeLen) {
          const t = i / fadeLen;
          const tailIdx = pinkLen - fadeLen + i;
          pinkData[i] = rawPink[i] * Math.sin(t * Math.PI * 0.5) + rawPink[tailIdx] * Math.cos(t * Math.PI * 0.5);
        } else if (i >= pinkLen - fadeLen) {
          const t = (i - (pinkLen - fadeLen)) / fadeLen;
          pinkData[i] = rawPink[i] * Math.cos(t * Math.PI * 0.5) + rawPink[i - (pinkLen - fadeLen)] * Math.sin(t * Math.PI * 0.5);
        } else {
          pinkData[i] = rawPink[i];
        }
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setVolumes(sfx: number, music: number, crowd: number) {
    this.sfxVol = Math.max(0, Math.min(1, sfx / 100));
    this.musicVol = Math.max(0, Math.min(1, music / 100));
    this.crowdVol = Math.max(0, Math.min(1, crowd / 100));
    const allMuted = this.isAllMuted();

    if (allMuted) {
      this.stopMenuMusic();
      this.stopCrowdAmbience();
      this.stopTouchdownSong();
      this.stopCrowdCheerAudio();
    } else if (this.musicVol <= 0) {
      this.stopMenuMusic();
    }

    if (this.menuAudioEl) {
      this.menuAudioEl.volume = Math.max(0, Math.min(1, this.musicVol));
      if (this.musicVol <= 0 && !this.menuAudioEl.paused) {
        this.menuAudioEl.pause();
      }
    }
    if (this.tdAudioEl && this.sfxVol <= 0 && this.crowdVol <= 0) {
      this.stopTouchdownSong();
    }
    if (this.cheerAudioEl) {
      if (this.crowdVol <= 0) {
        this.stopCrowdCheerAudio();
      } else {
        this.cheerAudioEl.volume = Math.max(0, Math.min(1, this.crowdVol * 0.85));
      }
    }

    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.masterGain) {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(allMuted ? 0 : 0.9, now);
      }
      if (this.sfxGain) {
        this.sfxGain.gain.cancelScheduledValues(now);
        if (this.sfxVol === 0) this.sfxGain.gain.setValueAtTime(0, now);
        else this.sfxGain.gain.setTargetAtTime(this.sfxVol, now, 0.02);
      }
      if (this.musicGain) {
        this.musicGain.gain.cancelScheduledValues(now);
        if (this.musicVol === 0) this.musicGain.gain.setValueAtTime(0, now);
        else this.musicGain.gain.setTargetAtTime(this.musicVol, now, 0.03);
      }
      if (this.crowdGain) {
        this.crowdGain.gain.cancelScheduledValues(now);
        if (this.crowdVol === 0) this.crowdGain.gain.setValueAtTime(0, now);
        else this.crowdGain.gain.setTargetAtTime(this.crowdVol, now, 0.05);
      }
      if (allMuted && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      } else if (!allMuted && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
  }

  public setMixerVolumes(opts: {
    sfx?: number;
    music?: number;
    crowd?: number;
  }) {
    this.setVolumes(
      opts.sfx ?? Math.round(this.sfxVol * 100),
      opts.music ?? Math.round(this.musicVol * 100),
      opts.crowd ?? Math.round(this.crowdVol * 100)
    );
  }

  public unlock() {
    this.ensureMediaSessionBound();
    this.initContext();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public isMusicActive(): boolean {
    return this.isMusicPlaying && this.musicVol > 0;
  }

  public pauseLiveAudio() {
    this.livePaused = true;
    this.stopCrowdAmbience();
    if (this.tdAudioEl && !this.tdAudioEl.paused) {
      try { this.tdAudioEl.pause(); } catch { /* ignore */ }
    }
    if (this.cheerAudioEl && !this.cheerAudioEl.paused) {
      try { this.cheerAudioEl.pause(); } catch { /* ignore */ }
    }
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.crowdGain) {
        this.crowdGain.gain.cancelScheduledValues(now);
        this.crowdGain.gain.setTargetAtTime(0, now, 0.02);
      }
      if (this.sfxGain) {
        this.sfxGain.gain.cancelScheduledValues(now);
        this.sfxGain.gain.setTargetAtTime(0, now, 0.025);
      }
    }
  }

  public resumeLiveAudio() {
    this.livePaused = false;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.sfxGain) {
        this.sfxGain.gain.cancelScheduledValues(now);
        this.sfxGain.gain.setTargetAtTime(this.sfxVol, now, 0.02);
      }
      if (this.crowdGain) {
        this.crowdGain.gain.cancelScheduledValues(now);
        this.crowdGain.gain.setTargetAtTime(this.crowdVol, now, 0.05);
      }
    }
    this.startCrowdAmbience();
  }

  public resetLivePauseState() {
    this.livePaused = false;
    this.stopTouchdownSong();
    this.stopCrowdCheerAudio();
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.sfxGain) {
        this.sfxGain.gain.cancelScheduledValues(now);
        this.sfxGain.gain.setValueAtTime(this.sfxVol, now);
      }
      if (this.crowdGain) {
        this.crowdGain.gain.cancelScheduledValues(now);
        this.crowdGain.gain.setValueAtTime(this.crowdVol, now);
      }
    }
  }

  private pitchJitter(spread = 0.05): number {
    return 1 + (Math.random() * 2 - 1) * spread;
  }

  // Soft tactile felt UI tap (gentle low thump, zero harsh beep)
  public playClick() {
    if (!this.canPlaySfx('click', 40)) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.018);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, now);

    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.025);
  }

  // Gentle warm two-note Rhodes confirm
  public playSelect() {
    if (!this.canPlaySfx('select', 60)) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    [329.63, 440.0].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.045;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1050, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.075, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  public playDefenseSwitch() {
    if (!this.canPlaySfx('defSwitch', 80)) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.032);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  // Center ball snap thump + crisp leather pop + warm lineman pad rush (zero screechy sawtooth)
  public playSnap() {
    if (this.livePaused) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const jit = this.pitchJitter(0.04);

    // Warm low quarterback "HUT" chest cadence
    const cadence = this.ctx.createOscillator();
    const cadenceFilter = this.ctx.createBiquadFilter();
    const cadenceGain = this.ctx.createGain();
    cadence.type = 'triangle';
    cadence.frequency.setValueAtTime(118 * jit, now);
    cadence.frequency.exponentialRampToValueAtTime(148 * jit, now + 0.032);
    cadence.frequency.exponentialRampToValueAtTime(98 * jit, now + 0.085);
    cadenceFilter.type = 'lowpass';
    cadenceFilter.frequency.setValueAtTime(480 * jit, now);
    cadenceGain.gain.setValueAtTime(0.001, now);
    cadenceGain.gain.linearRampToValueAtTime(0.085, now + 0.015);
    cadenceGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    cadence.connect(cadenceFilter);
    cadenceFilter.connect(cadenceGain);
    cadenceGain.connect(this.sfxGain);
    cadence.start(now);
    cadence.stop(now + 0.095);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145 * jit, now);
    osc.frequency.exponentialRampToValueAtTime(42 * jit, now + 0.095);
    gain.gain.setValueAtTime(0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.105);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.115);

    // Soft pigskin leather snap
    if (this.pinkNoiseBuffer) {
      const slap = this.ctx.createBufferSource();
      slap.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(940 * jit, now);
      bp.Q.setValueAtTime(0.85, now);
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(0.18, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      slap.connect(bp);
      bp.connect(sGain);
      sGain.connect(this.sfxGain);
      slap.start(now);
      slap.stop(now + 0.055);
    }

    // Linemen firing off the line (warm low pad surge)
    if (this.pinkNoiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'lowpass';
      bp.frequency.setValueAtTime(460 * jit, now + 0.025);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.22, now + 0.025);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.155);

      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.sfxGain);
      noise.start(now + 0.025);
      noise.stop(now + 0.165);
    }
  }

  // Smooth Crisp Referee Whistle (warm 1640Hz pea trill without ear-piercing screech)
  public playWhistle() {
    if (this.livePaused || !this.canPlaySfx('whistle', 260)) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const duration = 0.21;
    const jit = this.pitchJitter(0.025);

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const amLfo = this.ctx.createOscillator();
    const amDepth = this.ctx.createGain();
    const modGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const envGain = this.ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(1640 * jit, now);
    osc2.frequency.setValueAtTime(1745 * jit, now);

    modGain.gain.setValueAtTime(0.82, now);
    amLfo.type = 'sine';
    amLfo.frequency.setValueAtTime(34, now);
    amDepth.gain.setValueAtTime(0.14, now);
    amLfo.connect(amDepth);
    amDepth.connect(modGain.gain);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2100, now);

    envGain.gain.setValueAtTime(0.001, now);
    envGain.gain.linearRampToValueAtTime(0.042, now + 0.025);
    envGain.gain.setValueAtTime(0.036, now + duration - 0.06);
    envGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(modGain);
    modGain.connect(envGain);
    envGain.connect(this.sfxGain);

    amLfo.start(now);
    osc1.start(now);
    osc2.start(now);
    amLfo.stop(now + duration + 0.02);
    osc1.stop(now + duration + 0.02);
    osc2.stop(now + duration + 0.02);
  }

  // Natural Football Throw (smooth air-whoosh without sci-fi chirps)
  public playThrow(quality: 'PINPOINT' | 'NORMAL' | 'WOBBLE' = 'NORMAL') {
    if (this.livePaused || !this.canPlaySfx('throw', 120)) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0 || !this.pinkNoiseBuffer) return;

    const now = this.ctx.currentTime;
    const jit = this.pitchJitter(0.05);
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.pinkNoiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const peakFreq = (quality === 'PINPOINT' ? 1020 : quality === 'WOBBLE' ? 680 : 880) * jit;
    filter.frequency.setValueAtTime(310 * jit, now);
    filter.frequency.exponentialRampToValueAtTime(peakFreq, now + 0.055);
    filter.frequency.exponentialRampToValueAtTime(320 * jit, now + 0.16);
    filter.Q.setValueAtTime(1.15, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(quality === 'PINPOINT' ? 0.36 : 0.31, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.18);
  }

  // Warm Leather Glove Catch Pop (filtered pink noise, zero white static)
  public playCatch() {
    if (this.livePaused || !this.canPlaySfx('catch', 110)) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const jit = this.pitchJitter(0.05);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210 * jit, now);
    osc.frequency.exponentialRampToValueAtTime(52 * jit, now + 0.075);
    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.095);

    if (this.pinkNoiseBuffer) {
      [0, 0.016].forEach((offset, idx) => {
        if (!this.ctx || !this.sfxGain || !this.pinkNoiseBuffer) return;
        const t = now + offset;
        const snap = this.ctx.createBufferSource();
        snap.buffer = this.pinkNoiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime((idx === 0 ? 960 : 720) * jit, t);
        bp.Q.setValueAtTime(0.95, t);
        const sGain = this.ctx.createGain();
        sGain.gain.setValueAtTime(idx === 0 ? 0.24 : 0.16, t);
        sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
        snap.connect(bp);
        bp.connect(sGain);
        sGain.connect(this.sfxGain);
        snap.start(t);
        snap.stop(t + 0.048);
      });
    }
  }

  public playIncomplete() {
    if (this.livePaused) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    const jit = this.pitchJitter(0.05);
    // Leather ball bouncing off turf
    [0, 0.11].forEach((offset, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime((152 - i * 24) * jit, t);
      osc.frequency.exponentialRampToValueAtTime(46 * jit, t + 0.075);
      gain.gain.setValueAtTime(0.32 / (i + 1), t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.095);
    });
  }

  // Heavy Football Armor & Pad Tackle Crunch
  public playTackle() {
    this.playHitImpact(1.0);
  }

  // Bone-Rattling Hit-Stick Dive Tackle Crunch
  public playBigHit() {
    this.playHitImpact(1.45);
  }

  private playHitImpact(power: number) {
    if (this.livePaused || !this.canPlaySfx('hitImpact', 120)) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const jit = this.pitchJitter(0.04);
    const p = Math.min(1.25, Math.max(0.85, power));

    // 1. Thick Chest/Turf Sub Thud (punchy, never clipping)
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(118 * p * jit, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.19);
    subGain.gain.setValueAtTime(0.38 * p, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.22);

    // 2. Warm Shoulder Pad Thump (pink noise filtered cleanly around mid-chest)
    if (this.pinkNoiseBuffer) {
      [0, 0.022].forEach((offset, idx) => {
        if (!this.ctx || !this.sfxGain || !this.pinkNoiseBuffer) return;
        const t = now + offset;
        const clack = this.ctx.createBufferSource();
        clack.buffer = this.pinkNoiseBuffer;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime((idx === 0 ? 740 : 490) * jit, t);
        bp.Q.setValueAtTime(1.1, t);

        const cGain = this.ctx.createGain();
        cGain.gain.setValueAtTime((idx === 0 ? 0.24 : 0.18) * p, t);
        cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.068);

        clack.connect(bp);
        bp.connect(cGain);
        cGain.connect(this.sfxGain);
        clack.start(t);
        clack.stop(t + 0.075);
      });
    }

    // 3. Controlled pad-knock resonance on big hits
    if (power >= 1.15) {
      const shell = this.ctx.createOscillator();
      const shellFilter = this.ctx.createBiquadFilter();
      const shellGain = this.ctx.createGain();
      shell.type = 'triangle';
      shell.frequency.setValueAtTime(480 * jit, now);
      shell.frequency.exponentialRampToValueAtTime(190 * jit, now + 0.06);
      shellFilter.type = 'lowpass';
      shellFilter.frequency.setValueAtTime(900, now);
      shellGain.gain.setValueAtTime(0.11, now);
      shellGain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
      shell.connect(shellFilter);
      shellFilter.connect(shellGain);
      shellGain.connect(this.sfxGain);
      shell.start(now);
      shell.stop(now + 0.075);
    }

    // 4. Turf hit body thud
    if (this.pinkNoiseBuffer) {
      const turf = this.ctx.createBufferSource();
      turf.buffer = this.pinkNoiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(360 * jit, now + 0.03);
      const tGain = this.ctx.createGain();
      tGain.gain.setValueAtTime(0.20 * p, now + 0.03);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      turf.connect(lp);
      lp.connect(tGain);
      tGain.connect(this.sfxGain);
      turf.start(now + 0.03);
      turf.stop(now + 0.23);
    }
  }

  // Crisp Cleat Turf-Cut Sound
  public playJuke() {
    if (this.livePaused || !this.canPlaySfx('juke', 130)) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const jit = this.pitchJitter(0.05);
    if (this.pinkNoiseBuffer) {
      [0, 0.055].forEach((offset, idx) => {
        if (!this.ctx || !this.sfxGain || !this.pinkNoiseBuffer) return;
        const t = now + offset;
        const scrunch = this.ctx.createBufferSource();
        scrunch.buffer = this.pinkNoiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime((idx === 0 ? 780 : 980) * jit, t);
        bp.Q.setValueAtTime(1.1, t);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.24, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.048);
        scrunch.connect(bp);
        bp.connect(gain);
        gain.connect(this.sfxGain);
        scrunch.start(t);
        scrunch.stop(t + 0.055);
      });
    }
  }

  // Athletic Jump / Hurdle Push-Off
  public playJump() {
    if (this.livePaused) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const jit = this.pitchJitter(0.05);
    // Foot spring thump
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115 * jit, now);
    osc.frequency.exponentialRampToValueAtTime(205 * jit, now + 0.08);
    gain.gain.setValueAtTime(0.27, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.105);

    // Air lift whoosh
    if (this.pinkNoiseBuffer) {
      const air = this.ctx.createBufferSource();
      air.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(640 * jit, now);
      bp.frequency.exponentialRampToValueAtTime(1480 * jit, now + 0.12);
      bp.Q.setValueAtTime(1.4, now);
      const aGain = this.ctx.createGain();
      aGain.gain.setValueAtTime(0.24, now);
      aGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      air.connect(bp);
      bp.connect(aGain);
      aGain.connect(this.sfxGain);
      air.start(now);
      air.stop(now + 0.14);
    }
  }

  // Stiff arm / broken tackle heavy shove
  public playStiffArm() {
    if (this.livePaused || !this.canPlaySfx('stiffArm', 140)) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const jit = this.pitchJitter(0.05);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160 * jit, now);
    osc.frequency.exponentialRampToValueAtTime(42 * jit, now + 0.115);
    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.125);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.135);

    if (this.pinkNoiseBuffer) {
      const slap = this.ctx.createBufferSource();
      slap.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(780 * jit, now);
      bp.Q.setValueAtTime(1.0, now);
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(0.24, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.058);
      slap.connect(bp);
      bp.connect(sGain);
      sGain.connect(this.sfxGain);
      slap.start(now);
      slap.stop(now + 0.064);
    }
  }

  // Dive lunge + turf skid
  public playDive() {
    if (this.livePaused) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const jit = this.pitchJitter(0.05);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(172 * jit, now);
    osc.frequency.exponentialRampToValueAtTime(48 * jit, now + 0.14);
    gain.gain.setValueAtTime(0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.155);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.165);

    if (this.pinkNoiseBuffer) {
      const slide = this.ctx.createBufferSource();
      slide.buffer = this.pinkNoiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(780 * jit, now + 0.045);
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(0.31, now + 0.045);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      slide.connect(lp);
      lp.connect(sGain);
      sGain.connect(this.sfxGain);
      slide.start(now + 0.045);
      slide.stop(now + 0.26);
    }
  }

  // Punchy Stadium Organ First Down Riff
  public playFirstDown() {
    if (this.livePaused) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    this.triggerCrowdRoar(0.55);
    const now = this.ctx.currentTime;
    const riff = [
      { f: 392.0, t: 0.0, d: 0.1 },   // G4
      { f: 493.88, t: 0.09, d: 0.1 }, // B4
      { f: 587.33, t: 0.18, d: 0.24 }, // D5
    ];
    riff.forEach((n) => {
      this.playWarmOrgan(n.f, now + n.t, n.d, 0.16);
    });
  }

  // Big Gain / Chunk Play Crowd Surge & Brass Stab
  public playBigPlay() {
    if (this.livePaused) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    this.triggerCrowdRoar(0.75);
    const now = this.ctx.currentTime;
    this.playWarmOrgan(392.0, now, 0.11, 0.14);
    this.playWarmOrgan(523.25, now + 0.09, 0.22, 0.17);
  }

  // Heavy Quarterback Sack Crunch + Stadium Hype Sting
  public playSack(byUserDefense = false) {
    if (this.livePaused) return;
    this.playHitImpact(1.4);
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    if (byUserDefense) {
      this.triggerCrowdRoar(0.88);
      const now = this.ctx.currentTime;
      this.playWarmOrgan(293.66, now + 0.08, 0.12, 0.15);
      this.playWarmOrgan(440.0, now + 0.18, 0.26, 0.18);
    } else {
      this.playCrowdGroan();
    }
  }

  // Smooth Double Referee Whistle + Penalty Flag Cloth Toss
  public playPenaltyFlag() {
    if (this.livePaused || !this.canPlaySfx('penaltyFlag', 300)) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    const jit = this.pitchJitter(0.025);
    [0, 0.16].forEach((offset) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + offset;
      const dur = 0.125;
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const amLfo = this.ctx.createOscillator();
      const amDepth = this.ctx.createGain();
      const modGain = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(1640 * jit, t);
      osc2.frequency.setValueAtTime(1745 * jit, t);

      modGain.gain.setValueAtTime(0.82, t);
      amLfo.type = 'sine';
      amLfo.frequency.setValueAtTime(34, t);
      amDepth.gain.setValueAtTime(0.14, t);
      amLfo.connect(amDepth);
      amDepth.connect(modGain.gain);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2100, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.042, t + 0.02);
      gain.gain.setValueAtTime(0.036, t + 0.085);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc1.connect(lp);
      osc2.connect(lp);
      lp.connect(modGain);
      modGain.connect(gain);
      gain.connect(this.sfxGain);

      amLfo.start(t);
      osc1.start(t);
      osc2.start(t);
      amLfo.stop(t + dur + 0.015);
      osc1.stop(t + dur + 0.015);
      osc2.stop(t + dur + 0.015);
    });

    if (this.pinkNoiseBuffer) {
      const flag = this.ctx.createBufferSource();
      flag.buffer = this.pinkNoiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(680, now + 0.04);
      const fg = this.ctx.createGain();
      fg.gain.setValueAtTime(0.09, now + 0.04);
      fg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      flag.connect(lp);
      lp.connect(fg);
      fg.connect(this.sfxGain);
      flag.start(now + 0.04);
      flag.stop(now + 0.17);
    }
  }

  // Booth Review / Red Challenge Flag Chime
  public playChallengeHorn() {
    if (this.livePaused) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    this.playWarmOrgan(440, now, 0.16, 0.13);
    this.playWarmOrgan(554.37, now + 0.14, 0.24, 0.14);
  }

  // Review Verdict (Overturned vs Stands)
  public playReviewVerdict(inUserFavor: boolean) {
    if (this.livePaused) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    if (inUserFavor) {
      this.triggerCrowdRoar(0.95);
      this.playWarmOrgan(392.0, now, 0.12, 0.13);
      this.playWarmOrgan(523.25, now + 0.11, 0.34, 0.15);
    } else {
      this.playCrowdGroan();
      this.playWarmOrgan(311.13, now, 0.14, 0.12);
      this.playWarmOrgan(246.94, now + 0.13, 0.32, 0.13);
    }
  }

  // Subtle Chain Gang Links Click
  public playChainMeasure() {
    if (this.livePaused || !this.canPlaySfx('chain', 350)) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    const jit = this.pitchJitter(0.04);
    [0, 0.12, 0.24].forEach((offset, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      const ring = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      ring.type = 'sine';
      osc.frequency.setValueAtTime((880 + i * 110) * jit, t);
      ring.frequency.setValueAtTime((1320 + i * 140) * jit, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1600, t);
      g.gain.setValueAtTime(0.045, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.connect(lp);
      ring.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      ring.start(t);
      osc.stop(t + 0.055);
      ring.stop(t + 0.055);
    });
  }

  // Stadium 3rd/4th Down "STOMP - STOMP - CLAP" Build-Up (warm pink palm wash)
  public playThirdDownChant() {
    if (this.livePaused || !this.canPlaySfx('thirdDown', 800)) return;
    this.initContext();
    if (!this.ctx || !this.crowdGain || this.crowdVol <= 0) return;
    const now = this.ctx.currentTime;
    [0, 0.22].forEach((offset) => {
      if (!this.ctx || !this.crowdGain) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(92, t);
      osc.frequency.exponentialRampToValueAtTime(36, t + 0.12);
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.crowdGain);
      osc.start(t);
      osc.stop(t + 0.15);
    });
    if (this.pinkNoiseBuffer) {
      const t = now + 0.44;
      const clap = this.ctx.createBufferSource();
      clap.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(760, t);
      bp.Q.setValueAtTime(0.85, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      clap.connect(bp);
      bp.connect(g);
      g.connect(this.crowdGain);
      clap.start(t);
      clap.stop(t + 0.14);
    }
  }

  // Two-Minute Warning / Quarter-End Stadium Warm Horn
  public playTwoMinuteHorn() {
    if (this.livePaused || !this.canPlaySfx('horn', 600)) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const f1 = this.ctx.createOscillator();
    const f2 = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    f1.type = 'triangle';
    f2.type = 'sine';
    f1.frequency.setValueAtTime(185.0, now);
    f2.frequency.setValueAtTime(277.18, now);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(380, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.095, now + 0.04);
    gain.gain.setValueAtTime(0.08, now + 0.34);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);

    f1.connect(lp);
    f2.connect(lp);
    lp.connect(gain);
    gain.connect(this.sfxGain);

    f1.start(now);
    f2.start(now);
    f1.stop(now + 0.58);
    f2.stop(now + 0.58);
  }

  // Authentic Metallic Goalpost Upright "DOINK!" Clang
  public playUprightDoink() {
    if (this.livePaused) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    this.playCrowdGroan();
    const now = this.ctx.currentTime;
    const partials = [
      { f: 318, dur: 0.48, vol: 0.20 },
      { f: 684, dur: 0.38, vol: 0.13 }
    ];
    partials.forEach((p) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(p.f, now);
      g.gain.setValueAtTime(p.vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + p.dur);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + p.dur + 0.02);
    });
  }

  // Touchdown Anthem: strictly plays first 7.0 seconds of custom Touchdown track (tap screen cancels cleanly)
  public stopTouchdownSong() {
    if (this.tdCutoffTimer !== null) {
      clearTimeout(this.tdCutoffTimer);
      this.tdCutoffTimer = null;
    }
    if (this.tdAudioEl) {
      try {
        this.tdAudioEl.pause();
        this.tdAudioEl.currentTime = 0;
      } catch {
        // ignore
      }
    }
  }

  public playTouchdownSong() {
    if (this.livePaused || this.isAllMuted() || (this.sfxVol <= 0 && this.crowdVol <= 0)) return;
    this.initContext();
    this.triggerCrowdRoar(0.88);
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;

    this.stopTouchdownSong();

    if (!this.tdAudioEl) {
      const el = new Audio(TOUCHDOWN_SONG_URL);
      el.preload = 'auto';
      el.ontimeupdate = () => {
        if (el.currentTime >= 7.0) {
          this.stopTouchdownSong();
        }
      };
      el.onended = () => {
        this.stopTouchdownSong();
      };
      this.tdAudioEl = el;
    }

    const el = this.tdAudioEl;
    el.volume = Math.max(0.15, Math.min(1, Math.max(this.sfxVol, this.crowdVol * 0.85)));
    try {
      el.currentTime = 0;
    } catch {
      // ignore before metadata
    }
    el.play().catch(() => {});

    this.tdCutoffTimer = window.setTimeout(() => {
      this.stopTouchdownSong();
    }, 7000);
  }

  public playTouchdownFanfare() {
    this.playTouchdownSong();
  }

  // Heavy Pigskin Kick Boot with crisp stitched-leather transient
  public playFieldGoalKick() {
    if (this.livePaused || !this.canPlaySfx('kick', 180)) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const jit = this.pitchJitter(0.05);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(192 * jit, now);
    osc.frequency.exponentialRampToValueAtTime(38 * jit, now + 0.2);
    gain.gain.setValueAtTime(0.68, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.23);

    if (this.pinkNoiseBuffer) {
      const snap = this.ctx.createBufferSource();
      snap.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(860 * jit, now);
      bp.Q.setValueAtTime(1.0, now);
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(0.32, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.058);
      snap.connect(bp);
      bp.connect(sGain);
      sGain.connect(this.sfxGain);
      snap.start(now);
      snap.stop(now + 0.065);
    }

    if (this.pinkNoiseBuffer) {
      const thump = this.ctx.createBufferSource();
      thump.buffer = this.pinkNoiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(620 * jit, now);
      const tGain = this.ctx.createGain();
      tGain.gain.setValueAtTime(0.42, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      thump.connect(lp);
      lp.connect(tGain);
      tGain.connect(this.sfxGain);
      thump.start(now);
      thump.stop(now + 0.105);
    }
  }

  public playFieldGoalGood() {
    if (this.livePaused) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    this.triggerCrowdRoar(0.88);
    const now = this.ctx.currentTime;
    [392.0, 493.88, 587.33, 783.99].forEach((freq, idx) => {
      this.playWarmOrgan(freq, now + idx * 0.085, 0.34, 0.18);
    });
  }

  public playInterception(byUserDefense = false) {
    if (this.livePaused) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    if (byUserDefense) {
      this.triggerCrowdRoar(0.95);
    } else {
      this.playCrowdGroan();
    }
    const now = this.ctx.currentTime;
    const notes = byUserDefense
      ? [
          { f: 392.0, t: 0.0, d: 0.12 },
          { f: 493.88, t: 0.12, d: 0.12 },
          { f: 587.33, t: 0.24, d: 0.42 },
        ]
      : [
          { f: 349.23, t: 0.0, d: 0.14 },
          { f: 311.13, t: 0.14, d: 0.14 },
          { f: 261.63, t: 0.28, d: 0.44 },
        ];
    notes.forEach((n) => {
      this.playWarmOrgan(n.f, now + n.t, n.d, 0.19);
    });
  }

  // Warm Rhodes-Style Stadium Organ Pad (zero sawtooth buzz, zero vibrato warble, zero echo)
  private playWarmOrgan(freq: number, startTime: number, duration: number, volume = 0.12) {
    if (!this.ctx || !this.sfxGain) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const oscSub = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const voiceMix = this.ctx.createGain();
    const gain = this.ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    oscSub.type = 'sine';

    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 1.5, startTime);
    oscSub.frequency.setValueAtTime(freq * 0.5, startTime);

    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();
    const gSub = this.ctx.createGain();
    g1.gain.setValueAtTime(0.62, startTime);
    g2.gain.setValueAtTime(0.18, startTime);
    gSub.gain.setValueAtTime(0.26, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1450, startTime);
    filter.frequency.exponentialRampToValueAtTime(780, startTime + duration);

    voiceMix.gain.setValueAtTime(1.0, startTime);

    const safeVol = Math.min(0.14, volume * 0.85);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(safeVol, startTime + 0.025);
    gain.gain.setValueAtTime(safeVol * 0.8, startTime + duration * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc1.connect(g1);
    osc2.connect(g2);
    oscSub.connect(gSub);
    g1.connect(voiceMix);
    g2.connect(voiceMix);
    gSub.connect(voiceMix);
    voiceMix.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc1.start(startTime);
    osc2.start(startTime);
    oscSub.start(startTime);
    osc1.stop(startTime + duration + 0.02);
    osc2.stop(startTime + duration + 0.02);
    oscSub.stop(startTime + duration + 0.02);
  }

  private playWarmBass(freq: number, startTime: number, duration: number, volume = 0.25) {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    sub.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    sub.frequency.setValueAtTime(freq * 0.5, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(380, startTime);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(startTime);
    sub.start(startTime);
    osc.stop(startTime + duration + 0.02);
    sub.stop(startTime + duration + 0.02);
  }

  // Natural Warm Stadium Bowl Crowd: Dual Detuned Pink-Noise Choir Channels (zero TV static hiss!)
  public startCrowdAmbience() {
    if (this.livePaused || this.isAllMuted() || this.crowdVol <= 0) return;
    this.initContext();
    if (!this.ctx || !this.crowdGain || !this.pinkNoiseBuffer || this.crowdSource) return;

    const now = this.ctx.currentTime;
    this.crowdSource = this.ctx.createBufferSource();
    this.crowdSource.buffer = this.pinkNoiseBuffer;
    this.crowdSource.loop = true;

    this.crowdFilter = this.ctx.createBiquadFilter();
    this.crowdFilter.type = 'lowpass';
    this.crowdFilter.frequency.setValueAtTime(320, now);
    this.crowdFilter.Q.setValueAtTime(0.42, now);

    this.crowdBoostGain = this.ctx.createGain();
    this.crowdBoostGain.gain.setValueAtTime(0.18, now);

    // Warm mid-bowl murmur channel (pink noise offset halfway so channels stay spacious & organic)
    this.crowdChatterSource = this.ctx.createBufferSource();
    this.crowdChatterSource.buffer = this.pinkNoiseBuffer;
    this.crowdChatterSource.loop = true;

    this.crowdChatterFilter = this.ctx.createBiquadFilter();
    this.crowdChatterFilter.type = 'bandpass';
    this.crowdChatterFilter.frequency.setValueAtTime(480, now);
    this.crowdChatterFilter.Q.setValueAtTime(0.65, now);

    this.crowdChatterGain = this.ctx.createGain();
    this.crowdChatterGain.gain.setValueAtTime(0.055, now);

    // Slow 0.16 Hz organic crowd wave swell
    this.crowdSwellLfo = this.ctx.createOscillator();
    this.crowdSwellLfo.type = 'sine';
    this.crowdSwellLfo.frequency.setValueAtTime(0.16, now);

    this.crowdSwellGain = this.ctx.createGain();
    this.crowdSwellGain.gain.setValueAtTime(0.024, now);
    this.crowdSwellFilterGain = this.ctx.createGain();
    this.crowdSwellFilterGain.gain.setValueAtTime(38, now);

    this.crowdSwellLfo.connect(this.crowdSwellGain);
    this.crowdSwellGain.connect(this.crowdBoostGain.gain);
    this.crowdSwellLfo.connect(this.crowdSwellFilterGain);
    this.crowdSwellFilterGain.connect(this.crowdFilter.frequency);

    this.crowdSource.connect(this.crowdFilter);
    this.crowdFilter.connect(this.crowdBoostGain);
    this.crowdBoostGain.connect(this.crowdGain);

    this.crowdChatterSource.connect(this.crowdChatterFilter);
    this.crowdChatterFilter.connect(this.crowdChatterGain);
    this.crowdChatterGain.connect(this.crowdGain);

    this.crowdSwellLfo.start(now);
    this.crowdSource.start(now);
    this.crowdChatterSource.start(now, 2.7);
  }

  public setCrowdTension(level: number) {
    const clamped = Math.max(0, Math.min(1, level));
    if (Math.abs(clamped - this.crowdTensionLevel) < 0.05) return;
    this.crowdTensionLevel = clamped;
    if (this.livePaused || this.isAllMuted() || this.crowdVol <= 0) return;
    if (!this.ctx || !this.crowdFilter || !this.crowdBoostGain) return;
    const now = this.ctx.currentTime;
    const baseFreq = 320 + clamped * 210;
    const baseGain = 0.18 + clamped * 0.12;
    this.crowdFilter.frequency.setTargetAtTime(baseFreq, now, 0.35);
    this.crowdBoostGain.gain.setTargetAtTime(baseGain, now, 0.35);
    if (this.crowdChatterFilter && this.crowdChatterGain) {
      this.crowdChatterFilter.frequency.setTargetAtTime(480 + clamped * 220, now, 0.35);
      this.crowdChatterGain.gain.setTargetAtTime(0.055 + clamped * 0.075, now, 0.35);
    }
  }

  public triggerCrowdRoar(intensity = 0.85) {
    if (this.livePaused || this.isAllMuted() || this.crowdVol <= 0) return;
    if (!this.ctx || !this.crowdFilter || !this.crowdBoostGain) return;
    const now = this.ctx.currentTime;
    const isTdEruption = intensity >= 0.95;
    const decaySec = isTdEruption ? 3.8 : 2.4;
    const peakFreq = 620 + intensity * 420;
    const peakGain = 0.34 + intensity * 0.30;

    this.crowdFilter.frequency.cancelScheduledValues(now);
    this.crowdFilter.frequency.setValueAtTime(this.crowdFilter.frequency.value, now);
    this.crowdFilter.frequency.linearRampToValueAtTime(peakFreq, now + 0.28);
    this.crowdFilter.frequency.exponentialRampToValueAtTime(360, now + decaySec);

    this.crowdBoostGain.gain.cancelScheduledValues(now);
    this.crowdBoostGain.gain.setValueAtTime(this.crowdBoostGain.gain.value, now);
    this.crowdBoostGain.gain.linearRampToValueAtTime(peakGain, now + 0.22);
    this.crowdBoostGain.gain.exponentialRampToValueAtTime(0.24, now + decaySec);

    if (this.crowdChatterFilter && this.crowdChatterGain) {
      this.crowdChatterFilter.frequency.cancelScheduledValues(now);
      this.crowdChatterFilter.frequency.setValueAtTime(this.crowdChatterFilter.frequency.value, now);
      this.crowdChatterFilter.frequency.linearRampToValueAtTime(980, now + 0.30);
      this.crowdChatterFilter.frequency.exponentialRampToValueAtTime(620, now + decaySec);

      this.crowdChatterGain.gain.cancelScheduledValues(now);
      this.crowdChatterGain.gain.setValueAtTime(this.crowdChatterGain.gain.value, now);
      this.crowdChatterGain.gain.linearRampToValueAtTime(0.24 * intensity, now + 0.25);
      this.crowdChatterGain.gain.exponentialRampToValueAtTime(0.11, now + decaySec);
    }

    // Warm, full stadium cheer wave swells (filtered pink noise — deep bowl roar + gentle crowd vocal swell)
    const spawnCheerWave = (startOffset: number, dur: number, amp: number, fLow: number, fPeak: number) => {
      if (!this.ctx || !this.pinkNoiseBuffer || !this.crowdGain) return;
      const t = now + startOffset;
      const cheer = this.ctx.createBufferSource();
      cheer.buffer = this.pinkNoiseBuffer;
      const formant = this.ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(fLow, t);
      formant.frequency.linearRampToValueAtTime(fPeak, t + 0.35);
      formant.frequency.exponentialRampToValueAtTime(fLow * 0.9, t + dur);
      formant.Q.setValueAtTime(0.55, t);

      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.001, t);
      cGain.gain.linearRampToValueAtTime(amp, t + 0.22);
      cGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

      cheer.connect(formant);
      formant.connect(cGain);
      cGain.connect(this.crowdGain);
      cheer.start(t, (startOffset * 1.7) % 3);
      cheer.stop(t + dur + 0.05);
    };

    if (this.pinkNoiseBuffer && this.crowdGain) {
      spawnCheerWave(0.0, isTdEruption ? 2.8 : 1.9, 0.28 * intensity, 420, 860);
      spawnCheerWave(0.08, isTdEruption ? 2.6 : 1.7, 0.16 * intensity, 760, 1280);
      if (isTdEruption) {
        spawnCheerWave(1.25, 2.5, 0.24, 480, 940);
      }
    }

    // Warm soft applause wash (filtered pink noise, zero harsh white-noise static)
    if (intensity >= 0.75 && this.pinkNoiseBuffer && this.crowdGain) {
      const clapWaveCount = isTdEruption ? 4 : 2;
      for (let i = 0; i < clapWaveCount; i++) {
        const ct = now + 0.14 + i * 0.48;
        const clap = this.ctx.createBufferSource();
        clap.buffer = this.pinkNoiseBuffer;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1450 + i * 120, ct);
        const cg = this.ctx.createGain();
        cg.gain.setValueAtTime(0.001, ct);
        cg.gain.linearRampToValueAtTime((isTdEruption ? 0.065 : 0.045) * intensity, ct + 0.08);
        cg.gain.exponentialRampToValueAtTime(0.001, ct + 0.55);
        clap.connect(lp);
        lp.connect(cg);
        cg.connect(this.crowdGain);
        clap.start(ct, (i * 1.1) % 3);
        clap.stop(ct + 0.58);
      }
    }
  }

  public playCrowdGroan() {
    if (this.livePaused || this.isAllMuted() || this.crowdVol <= 0) return;
    this.initContext();
    if (!this.ctx || !this.crowdGain || !this.pinkNoiseBuffer) return;

    const now = this.ctx.currentTime;
    const groan = this.ctx.createBufferSource();
    groan.buffer = this.pinkNoiseBuffer;
    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(420, now);
    formant.frequency.exponentialRampToValueAtTime(190, now + 1.0);
    formant.Q.setValueAtTime(1.4, now);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);

    groan.connect(formant);
    formant.connect(g);
    g.connect(this.crowdGain);
    groan.start(now);
    groan.stop(now + 1.1);
  }

  public stopCrowdAmbience() {
    if (this.crowdSwellLfo) {
      try {
        this.crowdSwellLfo.stop();
        this.crowdSwellLfo.disconnect();
      } catch {
        // ignored
      }
      this.crowdSwellLfo = null;
    }
    if (this.crowdSwellGain) {
      try { this.crowdSwellGain.disconnect(); } catch { /* ignored */ }
      this.crowdSwellGain = null;
    }
    if (this.crowdSwellFilterGain) {
      try { this.crowdSwellFilterGain.disconnect(); } catch { /* ignored */ }
      this.crowdSwellFilterGain = null;
    }
    if (this.crowdChatterSource) {
      try {
        this.crowdChatterSource.stop();
        this.crowdChatterSource.disconnect();
      } catch {
        // ignored
      }
      this.crowdChatterSource = null;
    }
    if (this.crowdChatterFilter) {
      try { this.crowdChatterFilter.disconnect(); } catch { /* ignored */ }
      this.crowdChatterFilter = null;
    }
    if (this.crowdChatterGain) {
      try { this.crowdChatterGain.disconnect(); } catch { /* ignored */ }
      this.crowdChatterGain = null;
    }
    if (this.crowdSource) {
      try {
        this.crowdSource.stop();
        this.crowdSource.disconnect();
      } catch {
        // ignored
      }
      this.crowdSource = null;
    }
  }

  public stopCrowdCheerAudio() {
    if (this.cheerFadeTimer !== null) {
      clearTimeout(this.cheerFadeTimer);
      this.cheerFadeTimer = null;
    }
    if (this.cheerAudioEl) {
      try {
        this.cheerAudioEl.pause();
        this.cheerAudioEl.currentTime = 0;
      } catch {
        // ignored
      }
    }
  }

  // --- CUSTOM ORGANIC STADIUM CROWD CHEERING SYNTHESIS (SACKS, BIG PLAYS, 1ST DOWNS) ---
  public playCrowdCheer(
    intensity = 0.90,
    eventKind: 'SACK' | 'BIG_PLAY' | 'FIRST_DOWN' | 'TOUCHDOWN' | 'GENERAL' = 'GENERAL'
  ) {
    if (this.livePaused || this.isAllMuted() || this.crowdVol <= 0) return;
    this.initContext();
    if (!this.ctx || !this.crowdGain || !this.pinkNoiseBuffer) return;
    if (!this.canPlaySfx('crowdCheer', 1600)) return;

    const now = this.ctx.currentTime;
    const safeIntensity = Math.max(0.35, Math.min(1.25, intensity));
    const effectiveVol = this.crowdVol * safeIntensity;
    const isSack = eventKind === 'SACK';
    const isBigPlay = eventKind === 'BIG_PLAY' || eventKind === 'TOUCHDOWN';

    // 1. Visceral Stadium Floor Thump / Sub-Bass Boom (For Sacks & Monster Hits)
    if (isSack) {
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(74, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.38);
      oscGain.gain.setValueAtTime(0.001, now);
      oscGain.gain.linearRampToValueAtTime(0.38 * effectiveVol, now + 0.02);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(oscGain);
      oscGain.connect(this.crowdGain);
      osc.start(now);
      osc.stop(now + 0.48);
    }

    // 2. High-Fidelity Multi-Section Stadium Formant Waves ("YEEAAHH!" / "WHOOO!")
    const spawnCheerFormant = (
      startOffset: number,
      dur: number,
      amp: number,
      fStart: number,
      fPeak: number,
      fEnd: number,
      qVal = 0.85
    ) => {
      if (!this.ctx || !this.pinkNoiseBuffer || !this.crowdGain) return;
      const t = now + startOffset;
      const src = this.ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(fStart, t);
      filter.frequency.linearRampToValueAtTime(fPeak, t + Math.min(0.32, dur * 0.25));
      filter.frequency.exponentialRampToValueAtTime(Math.max(120, fEnd), t + dur);
      filter.Q.setValueAtTime(qVal, t);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(amp * effectiveVol, t + Math.min(0.24, dur * 0.18));
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.crowdGain);
      src.start(t, (startOffset * 1.6) % 3);
      src.stop(t + dur + 0.06);
    };

    if (isSack) {
      // Explosive, aggressive defensive eruption (fast attack, intense mid roar)
      spawnCheerFormant(0.00, 2.4, 0.44, 340, 780, 280, 0.95);
      spawnCheerFormant(0.04, 2.2, 0.36, 680, 1380, 520, 1.15);
      spawnCheerFormant(0.09, 1.8, 0.22, 1250, 2400, 850, 1.35);
      spawnCheerFormant(0.25, 2.0, 0.28, 420, 960, 360, 0.85);
    } else if (isBigPlay) {
      // Escalating crescendo: Crowd builds as play develops, then explodes!
      spawnCheerFormant(0.00, 3.4, 0.38, 280, 720, 310, 0.80);
      spawnCheerFormant(0.12, 3.2, 0.42, 620, 1420, 640, 1.05);
      spawnCheerFormant(0.22, 2.8, 0.30, 1100, 2600, 950, 1.25);
      // Secondary shockwave when play finishes in open field
      spawnCheerFormant(0.65, 2.4, 0.32, 450, 1100, 390, 0.90);
    } else {
      // First Down / General positive play affirmation
      spawnCheerFormant(0.00, 2.1, 0.32, 360, 740, 320, 0.85);
      spawnCheerFormant(0.06, 1.9, 0.25, 720, 1350, 580, 1.05);
      spawnCheerFormant(0.14, 1.6, 0.16, 1180, 2100, 880, 1.20);
    }

    // 3. Dense Stadium Applause / Clapping Waves (Prickly granular bursts)
    const clapBursts = isBigPlay ? 5 : isSack ? 4 : 3;
    for (let i = 0; i < clapBursts; i++) {
      const ct = now + 0.16 + i * 0.42;
      const clapSrc = this.ctx.createBufferSource();
      clapSrc.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400 + (i % 3) * 350, ct);
      bp.Q.setValueAtTime(0.7, ct);

      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.001, ct);
      cg.gain.linearRampToValueAtTime(0.08 * effectiveVol, ct + 0.06);
      cg.gain.exponentialRampToValueAtTime(0.001, ct + 0.42);

      clapSrc.connect(bp);
      bp.connect(cg);
      cg.connect(this.crowdGain);
      clapSrc.start(ct, (i * 0.9) % 3);
      clapSrc.stop(ct + 0.45);
    }

    // Pulse ambient roar background
    this.triggerCrowdRoar(Math.min(0.96, safeIntensity * 0.92));
  }

  // --- CONTINUOUS 3-TRACK STADIUM MENU SOUNDTRACK (LOOPS TRACKS 1 -> 2 -> 3 FOREVER) ---
  public startMenuMusic() {
    if (this.isAllMuted() || this.musicVol <= 0) return;
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;

    this.ensureMediaSessionBound();
    if (!this.menuAudioEl) {
      const el = new Audio(MENU_MUSIC_TRACKS[this.menuTrackIdx]);
      el.preload = 'auto';
      el.onended = () => {
        if (!this.isMusicPlaying || this.musicVol <= 0) return;
        this.menuTrackIdx = (this.menuTrackIdx + 1) % MENU_MUSIC_TRACKS.length;
        el.src = MENU_MUSIC_TRACKS[this.menuTrackIdx];
        el.volume = Math.max(0, Math.min(1, this.musicVol));
        el.play().catch(() => {
          this.isMusicPlaying = false;
        });
      };
      this.menuAudioEl = el;
    }

    const el = this.menuAudioEl;
    const expectedSrc = MENU_MUSIC_TRACKS[this.menuTrackIdx];
    if (!el.src || !el.src.includes(expectedSrc)) {
      el.src = expectedSrc;
    }
    el.volume = Math.max(0, Math.min(1, this.musicVol));

    if (this.isMusicPlaying && !el.paused) return;

    this.isMusicPlaying = true;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Browser blocked autoplay until first tap — App gesture listener will call startMenuMusic again
        this.isMusicPlaying = false;
      });
    }
  }

  public playError() {
    if (!this.canPlaySfx('error', 200)) return;
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.linearRampToValueAtTime(98, now + 0.16);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(360, now);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playSuccess() {
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      gain.gain.setValueAtTime(0.15, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.22);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.25);
    });
  }

  public playLevelUp() {
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.18, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.28);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.3);
    });
  }

  public stopMenuMusic() {
    this.isMusicPlaying = false;
    if (this.menuAudioEl && !this.menuAudioEl.paused) {
      try {
        this.menuAudioEl.pause();
      } catch {
        // ignored
      }
    }
  }
}

export const audio = new SoundSystem();
