// Lightweight Web Audio API Sound Effects Engine (Zero external MP3s)

const MUTED_STORAGE_KEY = 'arena_os_muted';
const SFX_VOLUME_STORAGE_KEY = 'arena_os_sfx_volume';

class ArenaSoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  /** User-facing normalized volume 0..1 */
  private normalizedVolume: number = 0.72;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const savedMuted = window.localStorage.getItem(MUTED_STORAGE_KEY);
        if (savedMuted === 'true') this.muted = true;
      } catch {
        // Ignore storage restrictions in private browsing
      }
      try {
        const savedVol = window.localStorage.getItem(SFX_VOLUME_STORAGE_KEY);
        if (savedVol !== null) {
          const parsed = Number(savedVol);
          if (Number.isFinite(parsed)) {
            this.normalizedVolume = Math.max(0, Math.min(1, parsed));
          }
        }
      } catch {
        // Ignore storage restrictions in private browsing
      }
    }
  }

  private get gainScale(): number {
    return this.normalizedVolume * 0.42;
  }

  /** Creates/resumes the shared AudioContext on user gesture (even if FX are muted) */
  public unlock(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Exposes the shared AudioContext for the adaptive duel music engine */
  public getSharedContext(): AudioContext | null {
    return this.unlock();
  }

  public isContextRunning(): boolean {
    return this.ctx?.state === 'running';
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || this.normalizedVolume <= 0.001 || typeof window === 'undefined') {
      return null;
    }
    return this.unlock();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(MUTED_STORAGE_KEY, String(muted));
      } catch {
        // Ignore storage restrictions in private browsing
      }
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.playClick();
    }
    return this.muted;
  }

  public getVolume(): number {
    return this.normalizedVolume;
  }

  public setVolume(value: number): number {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0.72));
    this.normalizedVolume = clamped;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(SFX_VOLUME_STORAGE_KEY, String(clamped));
      } catch {
        // Ignore storage restrictions in private browsing
      }
    }
    return this.normalizedVolume;
  }

  public playClick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.045);
    gain.gain.setValueAtTime(this.gainScale * 0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playPointPing(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.06);
    gain.gain.setValueAtTime(this.gainScale * 0.55, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playServeSwap(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [620, 780].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + i * 0.08;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(this.gainScale * 0.4, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.07);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.08);
    });
  }

  public playMatchPointPulse(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.35);
    gain.gain.setValueAtTime(this.gainScale * 0.75, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playVictoryChord(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.07;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(this.gainScale * 0.45, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.52);
    });
  }

  /** Full celebratory triumph fanfare played on decisive match finish */
  public playVictoryFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = this.gainScale;

    // Warm low impact root (A2 -> E2)
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(110, now);
    subOsc.frequency.exponentialRampToValueAtTime(55, now + 0.75);
    subGain.gain.setValueAtTime(vol * 0.7, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    subOsc.connect(subGain);
    subGain.connect(ctx.destination);
    subOsc.start(now);
    subOsc.stop(now + 0.88);

    // Filtered triumphant rising triad + octave resolve (A4 -> C#5 -> E5 -> A5)
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, now);
    filter.connect(ctx.destination);

    const sequence = [
      { freq: 440, start: 0.0, dur: 0.24, gain: 0.42 },
      { freq: 554.37, start: 0.11, dur: 0.24, gain: 0.44 },
      { freq: 659.25, start: 0.22, dur: 0.26, gain: 0.48 },
      { freq: 880, start: 0.34, dur: 0.95, gain: 0.52 },
      { freq: 659.25, start: 0.34, dur: 0.9, gain: 0.3 },
      { freq: 554.37, start: 0.34, dur: 0.9, gain: 0.28 },
    ];

    sequence.forEach((n) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = now + n.start;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol * n.gain, t0 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + n.dur);
      osc.connect(g);
      g.connect(filter);
      osc.start(t0);
      osc.stop(t0 + n.dur + 0.03);
    });
  }
}

export const soundEngine = new ArenaSoundEngine();
