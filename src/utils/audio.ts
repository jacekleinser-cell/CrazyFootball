// Web Audio API Pro Retro Sports Audio, Organic SFX & Stadium Engine

class SoundSystem {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;

  private crowdSource: AudioBufferSourceNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private crowdBoostGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;

  // Lookahead Sequencer State
  private isMusicPlaying = false;
  private schedulerTimer: number | null = null;
  private nextNoteTime = 0;
  private currentStep = 0;
  private readonly tempo = 92; // Relaxed Lo-Fi stadium synth groove

  private sfxVol = 0.65;
  private musicVol = 0.30;
  private crowdVol = 0.40;
  private mediaSessionBound = false;
  private silentAudioEl: HTMLAudioElement | null = null;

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
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      // Master bus compressor for tight, punchy sports broadcast mix
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(14, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(5, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.16, this.ctx.currentTime);

      // Warm console low-shelf / lowpass shaping (removes digital harshness)
      this.masterFilter = this.ctx.createBiquadFilter();
      this.masterFilter.type = 'lowpass';
      this.masterFilter.frequency.setValueAtTime(6800, this.ctx.currentTime);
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

      this.sfxGain.connect(this.masterFilter);
      this.musicGain.connect(this.masterFilter);
      this.crowdGain.connect(this.masterFilter);

      this.masterFilter.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Pre-generate white noise & warm pink noise buffers
      const len = this.ctx.sampleRate * 3;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const whiteData = this.noiseBuffer.getChannelData(0);

      this.pinkNoiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const pinkData = this.pinkNoiseBuffer.getChannelData(0);

      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        whiteData[i] = w;
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.96300 * b1 + w * 0.2965164;
        b2 = 0.57000 * b2 + w * 1.0526913;
        pinkData[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.1848) * 0.14));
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
    } else if (this.musicVol <= 0) {
      this.stopMenuMusic();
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
        else this.musicGain.gain.setTargetAtTime(this.musicVol, now, 0.02);
      }
      if (this.crowdGain) {
        this.crowdGain.gain.cancelScheduledValues(now);
        if (this.crowdVol === 0) this.crowdGain.gain.setValueAtTime(0, now);
        else this.crowdGain.gain.setTargetAtTime(this.crowdVol, now, 0.04);
      }
      if (allMuted && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      } else if (!allMuted && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
  }

  public isMusicActive(): boolean {
    return this.isMusicPlaying;
  }

  // Soft tactile felt UI tap (gentle low thump, zero harsh beep)
  public playClick() {
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.018);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(750, now);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.025);
  }

  // Gentle warm two-note Rhodes confirm
  public playSelect() {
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
      filter.frequency.setValueAtTime(1200, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  public playDefenseSwitch() {
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.045);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  // Center ball snap thump + crisp lineman pad clack
  public playSnap() {
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.085);
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);

    // Linemen firing off the line (deep filtered punch)
    if (this.pinkNoiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520, now + 0.03);
      bp.Q.setValueAtTime(1.1, now + 0.03);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.32, now + 0.03);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.sfxGain);
      noise.start(now + 0.03);
      noise.stop(now + 0.15);
    }
  }

  // Authentic Referee Pea Whistle (warm, non-piercing, brief)
  public playWhistle() {
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const duration = 0.21;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(34, now);
    lfoGain.gain.setValueAtTime(32, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);
    lfoGain.connect(osc2.frequency);

    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(1680, now);
    osc2.frequency.setValueAtTime(1790, now);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1740, now);
    filter.Q.setValueAtTime(2.0, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.02);
    gain.gain.setValueAtTime(0.048, now + duration - 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    lfo.start(now);
    osc1.start(now);
    osc2.start(now);
    lfo.stop(now + duration + 0.02);
    osc1.stop(now + duration + 0.02);
    osc2.stop(now + duration + 0.02);
  }

  // Natural Football Throw (crisp spiral air-whistle on pinpoint darts, subtle flutter on wobble throws)
  public playThrow(quality: 'PINPOINT' | 'NORMAL' | 'WOBBLE' = 'NORMAL') {
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0 || !this.pinkNoiseBuffer) return;

    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.pinkNoiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const peakFreq = quality === 'PINPOINT' ? 1480 : quality === 'WOBBLE' ? 880 : 1150;
    filter.frequency.setValueAtTime(360, now);
    filter.frequency.exponentialRampToValueAtTime(peakFreq, now + 0.055);
    filter.frequency.exponentialRampToValueAtTime(360, now + 0.17);
    filter.Q.setValueAtTime(quality === 'PINPOINT' ? 2.5 : 1.7, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(quality === 'PINPOINT' ? 0.44 : 0.38, now + 0.032);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.19);

    if (quality === 'PINPOINT') {
      const zip = this.ctx.createOscillator();
      const zGain = this.ctx.createGain();
      zip.type = 'sine';
      zip.frequency.setValueAtTime(520, now + 0.01);
      zip.frequency.exponentialRampToValueAtTime(860, now + 0.09);
      zGain.gain.setValueAtTime(0.001, now + 0.01);
      zGain.gain.linearRampToValueAtTime(0.075, now + 0.035);
      zGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      zip.connect(zGain);
      zGain.connect(this.sfxGain);
      zip.start(now + 0.01);
      zip.stop(now + 0.12);
    }
  }

  // Crisp Leather Glove Catch Pop
  public playCatch() {
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.07);
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.09);

    if (this.noiseBuffer) {
      const snap = this.ctx.createBufferSource();
      snap.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1250, now);
      bp.Q.setValueAtTime(1.4, now);
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(0.28, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
      snap.connect(bp);
      bp.connect(sGain);
      sGain.connect(this.sfxGain);
      snap.start(now);
      snap.stop(now + 0.045);
    }
  }

  public playIncomplete() {
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    // Leather ball bouncing off turf
    [0, 0.11].forEach((offset, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140 - i * 20, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.07);
      gain.gain.setValueAtTime(0.28 / (i + 1), t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.09);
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
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;

    // 1. Chest/Turf Sub Thud
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125 * Math.min(1.15, power), now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.19);
    subGain.gain.setValueAtTime(Math.min(0.85, 0.62 * power), now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.22);

    // 2. Shoulder Pad Plastic Clack (two rapid staggered clicks)
    if (this.noiseBuffer) {
      [0, 0.028].forEach((offset, idx) => {
        if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
        const t = now + offset;
        const clack = this.ctx.createBufferSource();
        clack.buffer = this.noiseBuffer;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(idx === 0 ? 1100 : 760, t);
        bp.Q.setValueAtTime(1.5, t);

        const cGain = this.ctx.createGain();
        cGain.gain.setValueAtTime(Math.min(0.65, (idx === 0 ? 0.45 : 0.35) * power), t);
        cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);

        clack.connect(bp);
        bp.connect(cGain);
        cGain.connect(this.sfxGain);
        clack.start(t);
        clack.stop(t + 0.075);
      });
    }

    // 3. Turf hit wash
    if (this.pinkNoiseBuffer) {
      const turf = this.ctx.createBufferSource();
      turf.buffer = this.pinkNoiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, now + 0.04);
      const tGain = this.ctx.createGain();
      tGain.gain.setValueAtTime(0.32 * Math.min(1.3, power), now + 0.04);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      turf.connect(lp);
      lp.connect(tGain);
      tGain.connect(this.sfxGain);
      turf.start(now + 0.04);
      turf.stop(now + 0.25);
    }
  }

  // Crisp Cleat Turf-Cut Sound (no goofy cartoon slide whistle!)
  public playJuke() {
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    if (this.pinkNoiseBuffer) {
      [0, 0.055].forEach((offset, idx) => {
        if (!this.ctx || !this.sfxGain || !this.pinkNoiseBuffer) return;
        const t = now + offset;
        const scrunch = this.ctx.createBufferSource();
        scrunch.buffer = this.pinkNoiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(idx === 0 ? 900 : 1250, t);
        bp.Q.setValueAtTime(1.6, t);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.32, t);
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
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    // Foot spring thump
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(195, now + 0.08);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);

    // Air lift whoosh
    if (this.pinkNoiseBuffer) {
      const air = this.ctx.createBufferSource();
      air.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(600, now);
      bp.frequency.exponentialRampToValueAtTime(1400, now + 0.12);
      bp.Q.setValueAtTime(1.4, now);
      const aGain = this.ctx.createGain();
      aGain.gain.setValueAtTime(0.22, now);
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
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);

    if (this.noiseBuffer) {
      const slap = this.ctx.createBufferSource();
      slap.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(850, now);
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(0.32, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      slap.connect(bp);
      bp.connect(sGain);
      sGain.connect(this.sfxGain);
      slap.start(now);
      slap.stop(now + 0.06);
    }
  }

  // Dive lunge + turf skid
  public playDive() {
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.14);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);

    if (this.pinkNoiseBuffer) {
      const slide = this.ctx.createBufferSource();
      slide.buffer = this.pinkNoiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(750, now + 0.05);
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(0.28, now + 0.05);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      slide.connect(lp);
      lp.connect(sGain);
      sGain.connect(this.sfxGain);
      slide.start(now + 0.05);
      slide.stop(now + 0.25);
    }
  }

  // Punchy Stadium Organ First Down Riff
  public playFirstDown() {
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
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    this.triggerCrowdRoar(0.75);
    const now = this.ctx.currentTime;
    this.playWarmOrgan(392.0, now, 0.11, 0.14);
    this.playWarmOrgan(523.25, now + 0.09, 0.22, 0.17);
  }

  // Heavy Quarterback Sack Crunch + Stadium Hype Sting
  public playSack(byUserDefense = false) {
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

  // Referee Penalty Flag: Double Sharp Pea-Whistle + Cloth Flag Toss
  public playPenaltyFlag() {
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    [0, 0.16].forEach((offset) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + offset;
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(2850, t);
      osc2.frequency.setValueAtTime(3020, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.015);
      gain.gain.setValueAtTime(0.14, t + 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(this.sfxGain);
      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + 0.14);
      osc2.stop(t + 0.14);
    });
  }

  // Booth Review / Red Challenge Flag Chime
  public playChallengeHorn() {
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    this.playWarmOrgan(440, now, 0.16, 0.18);
    this.playWarmOrgan(554.37, now + 0.14, 0.24, 0.2);
  }

  // Review Verdict (Overturned vs Stands)
  public playReviewVerdict(inUserFavor: boolean) {
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    if (inUserFavor) {
      this.triggerCrowdRoar(0.95);
      this.playWarmOrgan(392.0, now, 0.12, 0.18);
      this.playWarmOrgan(523.25, now + 0.11, 0.34, 0.22);
    } else {
      this.playCrowdGroan();
      this.playWarmOrgan(311.13, now, 0.14, 0.16);
      this.playWarmOrgan(246.94, now + 0.13, 0.32, 0.18);
    }
  }

  // Chain Gang Links Clink
  public playChainMeasure() {
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    [0, 0.12, 0.24].forEach((offset, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1600 + i * 240, t);
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.055);
    });
  }

  // Stadium 3rd/4th Down "STOMP - STOMP - CLAP" Build-Up
  public playThirdDownChant() {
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
      g.gain.setValueAtTime(0.38, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.crowdGain);
      osc.start(t);
      osc.stop(t + 0.15);
    });
    if (this.noiseBuffer) {
      const t = now + 0.44;
      const clap = this.ctx.createBufferSource();
      clap.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1150, t);
      bp.Q.setValueAtTime(0.9, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.26, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      clap.connect(bp);
      bp.connect(g);
      g.connect(this.crowdGain);
      clap.start(t);
      clap.stop(t + 0.13);
    }
  }

  // Full Stadium Brass & Organ Touchdown Anthem + Cheering Crowd + Stadium Horn
  public playTouchdownFanfare() {
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    this.triggerCrowdRoar(1.0);
    const now = this.ctx.currentTime;

    // Warm low stadium airhorn blast under the anthem
    const horn = this.ctx.createOscillator();
    const hornSub = this.ctx.createOscillator();
    const hornFilter = this.ctx.createBiquadFilter();
    const hornGain = this.ctx.createGain();
    horn.type = 'sawtooth';
    hornSub.type = 'triangle';
    horn.frequency.setValueAtTime(130.81, now);
    hornSub.frequency.setValueAtTime(196.0, now);
    hornFilter.type = 'lowpass';
    hornFilter.frequency.setValueAtTime(720, now);
    hornGain.gain.setValueAtTime(0.001, now);
    hornGain.gain.linearRampToValueAtTime(0.14, now + 0.06);
    hornGain.gain.setValueAtTime(0.11, now + 0.42);
    hornGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    horn.connect(hornFilter);
    hornSub.connect(hornFilter);
    hornFilter.connect(hornGain);
    hornGain.connect(this.sfxGain);
    horn.start(now);
    hornSub.start(now);
    horn.stop(now + 0.75);
    hornSub.stop(now + 0.75);

    const melody = [
      { f: 261.63, t: 0.0, d: 0.12 },  // C4
      { f: 329.63, t: 0.11, d: 0.12 }, // E4
      { f: 392.0, t: 0.22, d: 0.12 },  // G4
      { f: 523.25, t: 0.34, d: 0.24 }, // C5
      { f: 392.0, t: 0.59, d: 0.13 },  // G4
      { f: 523.25, t: 0.74, d: 0.65 }, // C5
    ];

    melody.forEach((n) => {
      this.playWarmOrgan(n.f, now + n.t, n.d, 0.22);
      this.playWarmOrgan(n.f * 1.5, now + n.t, n.d, 0.08);
    });

    this.playWarmBass(130.81, now, 0.34, 0.28);
    this.playWarmBass(98.0, now + 0.34, 0.38, 0.28);
    this.playWarmBass(130.81, now + 0.74, 0.65, 0.32);
  }

  // Heavy Pigskin Kick Boot with crisp leather transient
  public playFieldGoalKick() {
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.19);
    gain.gain.setValueAtTime(0.74, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);

    if (this.noiseBuffer) {
      const snap = this.ctx.createBufferSource();
      snap.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(980, now);
      bp.Q.setValueAtTime(1.5, now);
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(0.42, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      snap.connect(bp);
      bp.connect(sGain);
      sGain.connect(this.sfxGain);
      snap.start(now);
      snap.stop(now + 0.06);
    }

    if (this.pinkNoiseBuffer) {
      const thump = this.ctx.createBufferSource();
      thump.buffer = this.pinkNoiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(580, now);
      const tGain = this.ctx.createGain();
      tGain.gain.setValueAtTime(0.38, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      thump.connect(lp);
      lp.connect(tGain);
      tGain.connect(this.sfxGain);
      thump.start(now);
      thump.stop(now + 0.1);
    }
  }

  public playFieldGoalGood() {
    this.initContext();
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;

    this.triggerCrowdRoar(0.85);
    const now = this.ctx.currentTime;
    [392.0, 493.88, 587.33, 783.99].forEach((freq, idx) => {
      this.playWarmOrgan(freq, now + idx * 0.085, 0.32, 0.17);
    });
  }

  public playInterception(byUserDefense = false) {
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
          { f: 587.33, t: 0.24, d: 0.40 },
        ]
      : [
          { f: 349.23, t: 0.0, d: 0.14 },
          { f: 311.13, t: 0.14, d: 0.14 },
          { f: 261.63, t: 0.28, d: 0.42 },
        ];
    notes.forEach((n) => {
      this.playWarmOrgan(n.f, now + n.t, n.d, 0.18);
    });
  }

  // Warm Stadium Organ / Brass Pad (no shrill sawtooth buzz)
  private playWarmOrgan(freq: number, startTime: number, duration: number, volume = 0.18) {
    if (!this.ctx || !this.sfxGain) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 2.002, startTime); // rich octave overtone

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, startTime);
    filter.frequency.exponentialRampToValueAtTime(1100, startTime + duration);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.02);
    gain.gain.setValueAtTime(volume * 0.85, startTime + duration * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    if (this.delayNode) gain.connect(this.delayNode);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.02);
    osc2.stop(startTime + duration + 0.02);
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

  // Distant Warm Stadium Crowd Ambience + Dynamic Roar Swells
  public startCrowdAmbience() {
    if (this.isAllMuted() || this.crowdVol <= 0) return;
    this.initContext();
    if (!this.ctx || !this.crowdGain || !this.pinkNoiseBuffer || this.crowdSource) return;

    this.crowdSource = this.ctx.createBufferSource();
    this.crowdSource.buffer = this.pinkNoiseBuffer;
    this.crowdSource.loop = true;

    this.crowdFilter = this.ctx.createBiquadFilter();
    this.crowdFilter.type = 'lowpass';
    this.crowdFilter.frequency.setValueAtTime(320, this.ctx.currentTime);
    this.crowdFilter.Q.setValueAtTime(0.4, this.ctx.currentTime);

    this.crowdBoostGain = this.ctx.createGain();
    this.crowdBoostGain.gain.setValueAtTime(0.18, this.ctx.currentTime);

    this.crowdSource.connect(this.crowdFilter);
    this.crowdFilter.connect(this.crowdBoostGain);
    this.crowdBoostGain.connect(this.crowdGain);
    this.crowdSource.start();
  }

  public triggerCrowdRoar(intensity = 0.85) {
    if (this.isAllMuted() || this.crowdVol <= 0) return;
    if (!this.ctx || !this.crowdFilter || !this.crowdBoostGain) return;
    const now = this.ctx.currentTime;
    const peakFreq = 520 + intensity * 380;
    const peakGain = 0.26 + intensity * 0.34;

    this.crowdFilter.frequency.cancelScheduledValues(now);
    this.crowdFilter.frequency.setValueAtTime(this.crowdFilter.frequency.value, now);
    this.crowdFilter.frequency.linearRampToValueAtTime(peakFreq, now + 0.30);
    this.crowdFilter.frequency.exponentialRampToValueAtTime(340, now + 2.6);

    this.crowdBoostGain.gain.cancelScheduledValues(now);
    this.crowdBoostGain.gain.setValueAtTime(this.crowdBoostGain.gain.value, now);
    this.crowdBoostGain.gain.linearRampToValueAtTime(peakGain, now + 0.22);
    this.crowdBoostGain.gain.exponentialRampToValueAtTime(0.18, now + 2.6);

    // Layered multi-band cheering voice swell + stadium applause burst
    if (this.pinkNoiseBuffer && this.crowdGain) {
      const cheer = this.ctx.createBufferSource();
      cheer.buffer = this.pinkNoiseBuffer;
      const formant = this.ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(760, now);
      formant.frequency.linearRampToValueAtTime(1180, now + 0.35);
      formant.frequency.exponentialRampToValueAtTime(620, now + 1.9);
      formant.Q.setValueAtTime(0.75, now);

      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.001, now);
      cGain.gain.linearRampToValueAtTime(0.28 * intensity, now + 0.18);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 2.0);

      cheer.connect(formant);
      formant.connect(cGain);
      cGain.connect(this.crowdGain);
      cheer.start(now);
      cheer.stop(now + 2.05);
    }

    // Extra clap shimmer on big touchdowns/stops
    if (intensity >= 0.7 && this.noiseBuffer && this.crowdGain) {
      for (let i = 0; i < 4; i++) {
        const ct = now + 0.08 + i * 0.19;
        const clap = this.ctx.createBufferSource();
        clap.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1600 + i * 180, ct);
        bp.Q.setValueAtTime(0.85, ct);
        const cg = this.ctx.createGain();
        cg.gain.setValueAtTime(0.001, ct);
        cg.gain.linearRampToValueAtTime(0.11 * intensity, ct + 0.04);
        cg.gain.exponentialRampToValueAtTime(0.001, ct + 0.32);
        clap.connect(bp);
        bp.connect(cg);
        cg.connect(this.crowdGain);
        clap.start(ct);
        clap.stop(ct + 0.34);
      }
    }
  }

  public playCrowdGroan() {
    if (this.isAllMuted() || this.crowdVol <= 0) return;
    this.initContext();
    if (!this.ctx || !this.crowdGain || !this.pinkNoiseBuffer) return;

    const now = this.ctx.currentTime;
    const groan = this.ctx.createBufferSource();
    groan.buffer = this.pinkNoiseBuffer;
    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(520, now);
    formant.frequency.exponentialRampToValueAtTime(210, now + 1.05);
    formant.Q.setValueAtTime(1.8, now);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.15);

    groan.connect(formant);
    formant.connect(g);
    g.connect(this.crowdGain);
    groan.start(now);
    groan.stop(now + 1.2);
  }

  public stopCrowdAmbience() {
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

  // --- RELAXED LO-FI STADIUM SYNTH GROOVE (92 BPM, ZERO HARSH CHIPTUNE BEEPS) ---
  public startMenuMusic() {
    if (this.isMusicPlaying || this.isAllMuted() || this.musicVol <= 0) return;
    this.initContext();
    if (!this.ctx || !this.musicGain) return;

    this.isMusicPlaying = true;
    this.currentStep = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.05;

    this.schedulerTimer = window.setInterval(() => {
      this.scheduleMusicAhead();
    }, 30);
  }

  private scheduleMusicAhead() {
    if (!this.ctx || !this.musicGain || !this.isMusicPlaying) return;
    const secondsPer16th = 60 / this.tempo / 4;

    while (this.nextNoteTime < this.ctx.currentTime + 0.16) {
      this.scheduleStep(this.currentStep, this.nextNoteTime);
      this.nextNoteTime += secondsPer16th;
      this.currentStep = (this.currentStep + 1) % 128;
    }
  }

  private scheduleStep(step: number, time: number) {
    if (!this.ctx || !this.musicGain || this.musicVol <= 0) return;

    const barStep = step % 16;
    const loopStep = step % 64;

    // 1. Mellow Boom-Bap Percussion (Soft Kick, Brushed Snare, Subtle Warm Shaker)
    if (barStep === 0 || barStep === 10 || (step % 32 === 22)) {
      this.playMusicKick(time);
    }
    if (barStep === 8) {
      this.playMusicSnare(time);
    }
    if (barStep === 4 || barStep === 12) {
      this.playMusicHat(time, 0.018);
    }

    // 2. Smooth Sub-Warm Bassline (Fmaj7 -> Em7 -> Dm9 -> Cmaj7)
    const bassPattern: Record<number, number> = {
      0: 87.31, 6: 87.31, 10: 98.0,   // F2 -> G2
      16: 82.41, 22: 82.41, 26: 98.0, // E2 -> G2
      32: 73.42, 38: 73.42, 42: 87.31,// D2 -> F2
      48: 65.41, 54: 65.41, 60: 73.42 // C2 -> D2
    };
    const bassFreq = bassPattern[loopStep];
    if (bassFreq) {
      this.playMusicBass(bassFreq, time, 0.34);
    }

    // 3. Lush Warm Fender-Rhodes Pad Chords (every bar beat 1)
    const chordRoots: Record<number, number[]> = {
      0: [174.61, 220.0, 261.63, 329.63],  // Fmaj7
      16: [164.81, 196.0, 246.94, 293.66], // Em7
      32: [146.83, 174.61, 220.0, 261.63], // Dm7
      48: [130.81, 164.81, 196.0, 246.94]  // Cmaj7
    };
    const chord = chordRoots[loopStep];
    if (chord) {
      chord.forEach((f) => this.playMusicChordKey(f, time, 1.15));
    }

    // 4. Gentle Rhodes Bell Melody (plays gently in bars 5-8 of 8-bar phrase so intro stays uncluttered)
    if (step >= 64) {
      const melodyPattern: Record<number, { f: number; d: number }> = {
        0: { f: 523.25, d: 0.42 },  // C5
        6: { f: 493.88, d: 0.28 },  // B4
        10: { f: 440.0, d: 0.45 },  // A4
        16: { f: 392.0, d: 0.45 },  // G4
        24: { f: 440.0, d: 0.36 },  // A4
        32: { f: 349.23, d: 0.48 }, // F4
        40: { f: 392.0, d: 0.34 },  // G4
        48: { f: 329.63, d: 0.65 }, // E4
      };
      const lead = melodyPattern[loopStep];
      if (lead) {
        this.playMusicLead(lead.f, time, lead.d);
      }
    }
  }

  private playMusicKick(time: number) {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, time);
    osc.frequency.exponentialRampToValueAtTime(38, time + 0.11);
    gain.gain.setValueAtTime(0.24, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.15);
  }

  private playMusicSnare(time: number) {
    if (!this.ctx || !this.musicGain || !this.pinkNoiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.pinkNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(880, time);
    bp.Q.setValueAtTime(0.9, time);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.065, time);
    nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.085);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.musicGain);
    noise.start(time);
    noise.stop(time + 0.09);
  }

  private playMusicHat(time: number, vol = 0.018) {
    if (!this.ctx || !this.musicGain || !this.pinkNoiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.pinkNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, time);
    bp.Q.setValueAtTime(1.2, time);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.032);
    noise.connect(bp);
    bp.connect(gain);
    gain.connect(this.musicGain);
    noise.start(time);
    noise.stop(time + 0.04);
  }

  private playMusicBass(freq: number, time: number, duration: number) {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260, time);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.19, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  private playMusicChordKey(freq: number, time: number, duration: number) {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, time);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.032, time + 0.06);
    gain.gain.setValueAtTime(0.024, time + duration * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + duration + 0.03);
  }

  private playMusicLead(freq: number, time: number, duration: number) {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, time);
    filter.frequency.exponentialRampToValueAtTime(520, time + duration);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.055, time + 0.03);
    gain.gain.setValueAtTime(0.04, time + duration * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);

    osc.start(time);
    osc.stop(time + duration + 0.03);
  }

  public playError() {
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(90, now + 0.18);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.24);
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
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }
}

export const audio = new SoundSystem();
