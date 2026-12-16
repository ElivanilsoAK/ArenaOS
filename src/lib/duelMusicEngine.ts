// Adaptive Multi-Layer Duel Music Engine (100% Web Audio API — Zero external MP3s)
import { soundEngine } from './soundEngine';

export type DuelMusicStyle = 'arena_pulse' | 'tactical_tension' | 'epic_final';

export interface DuelMusicStyleOption {
  id: DuelMusicStyle;
  label: string;
  subtitle: string;
  baseBpm: number;
}

export const DUEL_MUSIC_STYLES: DuelMusicStyleOption[] = [
  {
    id: 'arena_pulse',
    label: 'Pulso da Arena',
    subtitle: 'Batida eletrônica envolvente com linha de baixo rítmica',
    baseBpm: 118,
  },
  {
    id: 'tactical_tension',
    label: 'Tensão Tática',
    subtitle: 'Percussão minimalista e pulso grave de concentração',
    baseBpm: 98,
  },
  {
    id: 'epic_final',
    label: 'Final Épica',
    subtitle: 'Ritmo acelerado com camadas harmônicas de decisão',
    baseBpm: 128,
  },
];

export interface DuelMusicMatchState {
  matchId: string | null;
  status: 'idle' | 'pending' | 'live' | 'finished';
  streakCount: number;
  isCriticalPoint: boolean;
}

export interface DuelMusicSnapshot {
  enabled: boolean;
  style: DuelMusicStyle;
  volume: number;
  isPlaying: boolean;
  needsUnlock: boolean;
  intensity: 'idle' | 'base' | 'streak' | 'climax';
}

const PREFS_STORAGE_KEY = 'arena_os_duel_music_v1';
const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.14;

interface StoredPrefs {
  enabled?: boolean;
  style?: DuelMusicStyle;
  volume?: number;
}

type SnapshotListener = (snapshot: DuelMusicSnapshot) => void;

class DuelMusicEngine {
  private enabled: boolean = true;
  private style: DuelMusicStyle = 'arena_pulse';
  /** Normalized 0..1 slider value */
  private volume: number = 0.48;

  private matchState: DuelMusicMatchState = {
    matchId: null,
    status: 'idle',
    streakCount: 0,
    isCriticalPoint: false,
  };

  private activeOnPage: boolean = false;
  private pageHidden: boolean = false;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private schedulerTimer: number | null = null;
  private nextStepTime: number = 0;
  private currentStep: number = 0;
  private isPlaying: boolean = false;

  private listeners = new Set<SnapshotListener>();
  private visibilityBound: boolean = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.loadPrefs();
      this.pageHidden = document.hidden;
      this.bindVisibilityListener();
    }
  }

  private loadPrefs(): void {
    try {
      const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredPrefs;
      if (typeof parsed.enabled === 'boolean') {
        this.enabled = parsed.enabled;
      }
      if (
        parsed.style === 'arena_pulse' ||
        parsed.style === 'tactical_tension' ||
        parsed.style === 'epic_final'
      ) {
        this.style = parsed.style;
      }
      if (typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)) {
        this.volume = Math.max(0, Math.min(1, parsed.volume));
      }
    } catch {
      // Ignore private browsing or corrupted storage
    }
  }

  private savePrefs(): void {
    if (typeof window === 'undefined') return;
    try {
      const payload: StoredPrefs = {
        enabled: this.enabled,
        style: this.style,
        volume: this.volume,
      };
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage write errors gracefully
    }
  }

  private bindVisibilityListener(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      this.pageHidden = document.hidden;
      if (this.pageHidden) {
        this.pauseLoop(0.18);
      } else {
        this.reconcilePlayback();
      }
    });
  }

  public subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  public getSnapshot(): DuelMusicSnapshot {
    const intensity: DuelMusicSnapshot['intensity'] = !this.isPlaying
      ? 'idle'
      : this.matchState.isCriticalPoint
        ? 'climax'
        : this.matchState.streakCount >= 3
          ? 'streak'
          : 'base';

    const needsUnlock =
      this.activeOnPage &&
      this.enabled &&
      this.matchState.status === 'live' &&
      !soundEngine.isContextRunning();

    return {
      enabled: this.enabled,
      style: this.style,
      volume: this.volume,
      isPlaying: this.isPlaying,
      needsUnlock,
      intensity,
    };
  }

  public attachBroadcastPage(): void {
    this.activeOnPage = true;
    this.reconcilePlayback();
    this.emit();
  }

  public detachBroadcastPage(): void {
    this.activeOnPage = false;
    this.pauseLoop(0.15);
    this.matchState = {
      matchId: null,
      status: 'idle',
      streakCount: 0,
      isCriticalPoint: false,
    };
    this.emit();
  }

  public unlockAndResume(): void {
    const ctx = soundEngine.unlock();
    if (!ctx) return;
    this.initBus(ctx);
    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          this.reconcilePlayback();
          this.emit();
        })
        .catch(() => {});
    } else {
      this.reconcilePlayback();
      this.emit();
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.savePrefs();
    if (enabled) {
      this.unlockAndResume();
    } else {
      this.pauseLoop(0.2);
    }
    this.emit();
  }

  public setStyle(style: DuelMusicStyle): void {
    this.style = style;
    this.savePrefs();
    if (this.enabled) {
      this.unlockAndResume();
    }
    this.emit();
  }

  public setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0.48));
    this.savePrefs();
    this.applyMasterVolume(0.08);
    this.emit();
  }

  public updateMatchState(next: DuelMusicMatchState): void {
    const prev = this.matchState;
    this.matchState = next;

    // Decisive finish: immediately stop duel music and trigger victory fanfare
    const justFinishedSameMatch =
      prev.matchId !== null &&
      prev.matchId === next.matchId &&
      prev.status === 'live' &&
      next.status === 'finished';

    if (justFinishedSameMatch) {
      this.pauseLoop(0.08);
      soundEngine.playVictoryFanfare();
      this.emit();
      return;
    }

    // Starting or switching to a new live duel resets phrase gently
    if (prev.matchId !== next.matchId && next.status === 'live') {
      this.currentStep = 0;
    }

    this.reconcilePlayback();
    this.emit();
  }

  private getTargetGain(): number {
    // Keep background duel music balanced beneath point SFX
    const climaxLift = this.matchState.isCriticalPoint ? 1.1 : 1.0;
    return Math.min(0.42, this.volume * 0.34 * climaxLift);
  }

  private initBus(ctx: AudioContext): void {
    if (this.ctx === ctx && this.masterGain && this.masterFilter) return;
    this.ctx = ctx;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, ctx.currentTime);
    compressor.knee.setValueAtTime(18, ctx.currentTime);
    compressor.ratio.setValueAtTime(4, ctx.currentTime);
    compressor.attack.setValueAtTime(0.005, ctx.currentTime);
    compressor.release.setValueAtTime(0.15, ctx.currentTime);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(6400, ctx.currentTime);
    filter.Q.setValueAtTime(0.7, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);

    gain.connect(filter);
    filter.connect(compressor);
    compressor.connect(ctx.destination);

    this.masterGain = gain;
    this.masterFilter = filter;

    // Pre-allocate short white noise buffer for crisp percussion transients
    const bufferSize = Math.floor(ctx.sampleRate * 0.35);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private applyMasterVolume(rampSeconds = 0.25): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.isPlaying ? Math.max(0.0001, this.getTargetGain()) : 0.0001;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(target, now, Math.max(0.02, rampSeconds / 3));
  }

  private reconcilePlayback(): void {
    const shouldPlay =
      this.activeOnPage &&
      this.enabled &&
      !this.pageHidden &&
      this.volume > 0.005 &&
      this.matchState.status === 'live';

    if (!shouldPlay) {
      if (this.isPlaying) {
        this.pauseLoop(0.22);
      }
      return;
    }

    const ctx = soundEngine.getSharedContext();
    if (!ctx) return;
    this.initBus(ctx);

    if (ctx.state !== 'running') {
      // Wait for user interaction unlock
      if (this.isPlaying) {
        this.pauseLoop(0.05);
      }
      return;
    }

    if (!this.isPlaying) {
      this.startLoop();
    } else {
      this.applyMasterVolume(0.25);
    }
  }

  private startLoop(): void {
    if (!this.ctx || !this.masterGain) return;
    this.isPlaying = true;
    this.nextStepTime = this.ctx.currentTime + 0.06;
    this.applyMasterVolume(0.45);

    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
    }
    this.schedulerTimer = window.setInterval(() => this.schedulerTick(), LOOKAHEAD_MS);
    this.emit();
  }

  private pauseLoop(fadeOutSec = 0.2): void {
    const wasPlaying = this.isPlaying;
    this.isPlaying = false;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, Math.max(0.015, fadeOutSec / 3));
    }
    if (wasPlaying) {
      this.emit();
    }
  }

  private getCurrentBpm(): number {
    const spec =
      DUEL_MUSIC_STYLES.find((s) => s.id === this.style) ?? DUEL_MUSIC_STYLES[0];
    // +15% BPM surge on SET POINT, MATCH POINT, or VAI A 2 (Deuce)
    return this.matchState.isCriticalPoint
      ? Math.round(spec.baseBpm * 1.15)
      : spec.baseBpm;
  }

  private schedulerTick(): void {
    if (!this.isPlaying || !this.ctx || !this.masterGain) return;
    if (this.ctx.state !== 'running') return;

    const secondsPer16th = 60 / this.getCurrentBpm() / 4;
    while (this.nextStepTime < this.ctx.currentTime + SCHEDULE_AHEAD_SEC) {
      this.scheduleStep(this.currentStep, this.nextStepTime, secondsPer16th);
      this.nextStepTime += secondsPer16th;
      this.currentStep = (this.currentStep + 1) % 32; // 2-bar loop (32 sixteenth steps)
    }
  }

  private scheduleStep(step: number, time: number, stepDur: number): void {
    const streakActive = this.matchState.streakCount >= 3;
    const climaxActive = this.matchState.isCriticalPoint;

    if (this.style === 'arena_pulse') {
      this.scheduleArenaPulse(step, time, stepDur, streakActive, climaxActive);
    } else if (this.style === 'tactical_tension') {
      this.scheduleTacticalTension(step, time, stepDur, streakActive, climaxActive);
    } else {
      this.scheduleEpicFinal(step, time, stepDur, streakActive, climaxActive);
    }

    // Continuous deep sub-tension pulse during SET POINT / MATCH POINT / VAI A 2
    if (climaxActive && step % 2 === 0) {
      const accent = step % 4 === 0 ? 0.34 : 0.18;
      this.playSubTensionPulse(time, stepDur * 1.85, 55, accent);
    }
  }

  // ---------------------------------------------------------------------------
  // Style 1: PULSO DA ARENA (Modern electronic groove + rhythmic bass)
  // ---------------------------------------------------------------------------
  private scheduleArenaPulse(
    step: number,
    time: number,
    stepDur: number,
    streak: boolean,
    climax: boolean
  ): void {
    const barStep = step % 16;

    // Four-on-the-floor punchy electronic kick
    if (barStep === 0 || barStep === 4 || barStep === 8 || barStep === 12) {
      this.playKick(time, 0.72, 138, 44);
    } else if (climax && barStep === 14) {
      this.playKick(time, 0.45, 128, 44);
    }

    // Crisp snare/clap on beats 2 & 4
    if (barStep === 4 || barStep === 12) {
      this.playSnare(time, 0.28);
    }

    // Off-beat hi-hat groove (intensifies on streak/climax)
    if (barStep % 4 === 2) {
      this.playHiHat(time, 0.16, 0.045);
    } else if ((streak || climax) && barStep % 2 === 1) {
      this.playHiHat(time, 0.09, 0.028);
    }

    // Rhythmic A-minor electronic bassline
    const bassPattern: Record<number, number> = {
      0: 55.0, // A1
      3: 55.0,
      6: 65.41, // C2
      8: 73.42, // D2
      10: 65.41, // C2
      12: 82.41, // E2
      14: 73.42, // D2
      16: 55.0, // A1
      19: 55.0,
      22: 65.41, // C2
      24: 98.0, // G2
      26: 82.41, // E2
      28: 73.42, // D2
      30: 65.41, // C2
    };
    const bassFreq = bassPattern[step];
    if (bassFreq) {
      this.playBassNote(time, bassFreq, stepDur * 1.75, 0.36, 480);
    }

    // Streak layer (3+ points): shimmering rhythmic synth arpeggio
    if (streak || climax) {
      const arpNotes = [220, 261.63, 329.63, 392.0, 440.0, 392.0, 329.63, 261.63];
      if (step % 2 === 0) {
        const note = arpNotes[(step / 2) % arpNotes.length];
        this.playSynthPluck(time, note, stepDur * 1.4, streak ? 0.16 : 0.12, 'triangle');
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Style 2: TENSÃO TÁTICA (Minimalist percussion + focused low pulse)
  // ---------------------------------------------------------------------------
  private scheduleTacticalTension(
    step: number,
    time: number,
    stepDur: number,
    streak: boolean,
    climax: boolean
  ): void {
    const barStep = step % 16;

    // Deep heartbeat-style minimal kick
    if (barStep === 0 || barStep === 6 || barStep === 10) {
      this.playKick(time, 0.62, 98, 38);
    }

    // Dry woody rim-click focus tick
    if (barStep === 4 || barStep === 12 || (climax && barStep === 14)) {
      this.playRimClick(time, 0.24);
    }

    // Minimal dark bass pulse (D minor)
    const bassPattern: Record<number, number> = {
      0: 73.42, // D2
      4: 73.42,
      8: 65.41, // C2
      12: 58.27, // Bb1
      16: 73.42, // D2
      20: 73.42,
      24: 87.31, // F2
      28: 82.41, // E2
    };
    const bassFreq = bassPattern[step];
    if (bassFreq) {
      this.playBassNote(time, bassFreq, stepDur * 2.6, 0.34, 340);
    }

    // Subtle concentration motif
    if (step === 2 || step === 14 || step === 18 || step === 26) {
      const motif = step === 26 ? 329.63 : 293.66; // E4 / D4
      this.playSynthPluck(time, motif, stepDur * 2.2, 0.12, 'sine');
    }

    // Streak layer (3+): crisp tactical shaker + syncopated high pluck
    if (streak || climax) {
      if (barStep % 2 === 0) {
        this.playHiHat(time, 0.08, 0.022);
      }
      if (barStep === 3 || barStep === 7 || barStep === 11 || barStep === 15) {
        const notes = [440, 523.25, 587.33, 523.25];
        this.playSynthPluck(
          time,
          notes[Math.floor(barStep / 4) % notes.length],
          stepDur * 1.2,
          0.11,
          'triangle'
        );
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Style 3: FINAL ÉPICA (Fast championship drive + harmonic layers)
  // ---------------------------------------------------------------------------
  private scheduleEpicFinal(
    step: number,
    time: number,
    stepDur: number,
    streak: boolean,
    climax: boolean
  ): void {
    const barStep = step % 16;

    // Driving championship stadium drums
    if (barStep === 0 || barStep === 3 || barStep === 6 || barStep === 8 || barStep === 11) {
      this.playKick(time, 0.7, 146, 46);
    }
    if (barStep === 4 || barStep === 12) {
      this.playSnare(time, 0.32);
    }
    if (barStep % 2 === 0) {
      this.playHiHat(time, 0.12, 0.032);
    }

    // Harmonic bass progression: Em -> C -> G -> D (8 steps each)
    const chordIndex = Math.floor(step / 8) % 4;
    const bassRoots = [82.41, 65.41, 98.0, 73.42]; // E2, C2, G2, D2
    if (step % 2 === 0) {
      const root = bassRoots[chordIndex];
      const freq = step % 4 === 2 ? root * 2 : root;
      this.playBassNote(time, freq, stepDur * 1.6, 0.34, 620);
    }

    // Warm harmonic pad swell on each chord change
    if (step % 8 === 0) {
      const chords: number[][] = [
        [164.81, 196.0, 246.94], // Em
        [130.81, 164.81, 196.0], // C
        [196.0, 246.94, 293.66], // G
        [146.83, 185.0, 220.0], // D
      ];
      this.playHarmonicPad(time, chords[chordIndex], stepDur * 7.6, 0.09);
    }

    // Streak (3+) or Climax: heroic rising arpeggio + extra percussion
    if (streak || climax) {
      const arps: number[][] = [
        [329.63, 392.0, 493.88, 659.25], // Em
        [261.63, 329.63, 392.0, 523.25], // C
        [392.0, 493.88, 587.33, 783.99], // G
        [293.66, 369.99, 440.0, 587.33], // D
      ];
      const seq = arps[chordIndex];
      const note = seq[step % seq.length];
      if (step % 2 === 0 || climax) {
        this.playSynthPluck(time, note, stepDur * 1.25, 0.13, 'sawtooth');
      }
      if (barStep % 4 === 3) {
        this.playRimClick(time, 0.15);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Lightweight Synthesized Instruments (Zero Allocations Outside Audio Nodes)
  // ---------------------------------------------------------------------------
  private playKick(time: number, level: number, startHz: number, endHz: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, time);
    osc.frequency.exponentialRampToValueAtTime(endHz, time + 0.085);
    gain.gain.setValueAtTime(level, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.18);
  }

  private playSnare(time: number, level: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1650, time);
    filter.Q.setValueAtTime(0.9, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(level, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(time);
    src.stop(time + 0.12);
  }

  private playHiHat(time: number, level: number, dur: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(7200, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(level, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  private playRimClick(time: number, level: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1120, time);
    osc.frequency.exponentialRampToValueAtTime(420, time + 0.025);
    gain.gain.setValueAtTime(level, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.032);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.04);
  }

  private playBassNote(
    time: number,
    freq: number,
    dur: number,
    level: number,
    cutoffHz: number
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, cutoffHz * 0.4), time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private playSynthPluck(
    time: number,
    freq: number,
    dur: number,
    level: number,
    wave: OscillatorType
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, time);
    filter.frequency.exponentialRampToValueAtTime(600, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private playHarmonicPad(
    time: number,
    freqs: number[],
    dur: number,
    levelPerVoice: number
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1150, time);
    filter.connect(this.masterGain);

    freqs.forEach((freq) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(levelPerVoice, time + Math.min(0.18, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.03);
    });
  }

  private playSubTensionPulse(
    time: number,
    dur: number,
    freq: number,
    level: number
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }
}

export const duelMusicEngine = new DuelMusicEngine();
