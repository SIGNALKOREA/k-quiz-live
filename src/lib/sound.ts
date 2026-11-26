type BgmMode = "lobby" | "question" | null;
type ActiveBgmMode = Exclude<BgmMode, null>;

class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private currentMode: BgmMode = null;
  private playingMode: BgmMode = null;
  private bgmSource: AudioBufferSourceNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmBuffers: Partial<Record<ActiveBgmMode, AudioBuffer>> = {};
  private onUnlockCallback: (() => void) | null = null;
  private listenersBound = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    return this.ctx;
  }

  bindAutoUnlock(onUnlocked?: () => void) {
    if (typeof window === "undefined") return;
    if (onUnlocked) {
      this.onUnlockCallback = onUnlocked;
    }

    if (this.ctx && this.ctx.state === "running") {
      this.onUnlockCallback?.();
      if (!this.muted && this.currentMode && !this.bgmSource) {
        this.playBgmBuffer(this.currentMode);
      }
      return;
    }

    if (this.listenersBound) return;
    this.listenersBound = true;

    const handleGesture = () => {
      const ctx = this.ensureContext();
      if (!ctx) return;
      ctx
        .resume()
        .then(() => {
          if (ctx.state === "running") {
            this.onUnlockCallback?.();
            if (!this.muted && this.currentMode) {
              this.playBgmBuffer(this.currentMode);
            }
            window.removeEventListener("pointerdown", handleGesture);
            window.removeEventListener("keydown", handleGesture);
            this.listenersBound = false;
          }
        })
        .catch(() => {});
    };

    window.addEventListener("pointerdown", handleGesture);
    window.addEventListener("keydown", handleGesture);
  }

  async unlock(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    if (ctx.state === "running") {
      this.onUnlockCallback?.();
      if (!this.muted && this.currentMode) {
        this.playBgmBuffer(this.currentMode);
      }
      return true;
    }
    return false;
  }

  isLocked(): boolean {
    if (!this.ctx) return true;
    return this.ctx.state !== "running";
  }

  isMuted() {
    return this.muted;
  }

  setMuted(mute: boolean) {
    this.muted = mute;
    if (mute) {
      this.stopBgmSource();
    } else if (this.currentMode) {
      this.unlock().then((ok) => {
        if (ok && !this.muted && this.currentMode) {
          this.playBgmBuffer(this.currentMode);
        }
      });
    }
  }

  // --- 배경음악 오디오 버퍼 생성 (탭 전환 시에도 끊기지 않음) ---
  private addNote(
    data: Float32Array,
    sr: number,
    startSec: number,
    durSec: number,
    freq: number,
    vol: number,
    kind: "lead" | "bass" | "pad"
  ) {
    const total = data.length;
    const startIdx = Math.floor(startSec * sr);
    const len = Math.floor(durSec * sr);
    const attack = Math.max(1, Math.floor(0.01 * sr));

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env =
        i < attack
          ? i / attack
          : Math.exp((-3.2 * (i - attack)) / Math.max(1, len - attack));
      const p = 2 * Math.PI * freq * t;

      let sample = 0;
      if (kind === "lead") {
        const tri = (2 / Math.PI) * Math.asin(Math.sin(p));
        sample = tri * 0.72 + Math.sin(2 * p) * 0.2 + Math.sin(3 * p) * 0.08;
      } else if (kind === "bass") {
        sample = Math.sin(p) * 0.78 + Math.sin(2 * p) * 0.22;
      } else {
        sample = Math.sin(p) * 0.7 + Math.sin(2 * p) * 0.15;
      }

      const idx = (startIdx + i) % total;
      data[idx] += sample * env * vol;
    }
  }

  private addKick(data: Float32Array, sr: number, startSec: number, vol: number) {
    const total = data.length;
    const startIdx = Math.floor(startSec * sr);
    const len = Math.floor(0.14 * sr);
    let phase = 0;

    for (let i = 0; i < len; i++) {
      const progress = i / len;
      const freq = 145 * Math.pow(42 / 145, progress);
      phase += (2 * Math.PI * freq) / sr;
      const env = Math.exp(-5.5 * progress);
      const idx = (startIdx + i) % total;
      data[idx] += Math.sin(phase) * env * vol;
    }
  }

  private addSnare(data: Float32Array, sr: number, startSec: number, vol: number) {
    const total = data.length;
    const startIdx = Math.floor(startSec * sr);
    const len = Math.floor(0.11 * sr);
    let prev = 0;

    for (let i = 0; i < len; i++) {
      const progress = i / len;
      const raw = Math.random() * 2 - 1;
      const hp = raw - prev * 0.7;
      prev = raw;
      const body = Math.sin((2 * Math.PI * 190 * i) / sr) * Math.exp(-10 * progress);
      const env = Math.exp(-6.5 * progress);
      const idx = (startIdx + i) % total;
      data[idx] += (hp * 0.65 + body * 0.35) * env * vol;
    }
  }

  private addHat(data: Float32Array, sr: number, startSec: number, vol: number) {
    const total = data.length;
    const startIdx = Math.floor(startSec * sr);
    const len = Math.floor(0.04 * sr);
    let prev = 0;

    for (let i = 0; i < len; i++) {
      const progress = i / len;
      const raw = Math.random() * 2 - 1;
      const hp = raw - prev;
      prev = raw;
      const env = Math.exp(-8 * progress);
      const idx = (startIdx + i) % total;
      data[idx] += hp * env * vol;
    }
  }

  private getOrCreateBgmBuffer(ctx: AudioContext, mode: ActiveBgmMode): AudioBuffer {
    const cached = this.bgmBuffers[mode];
    if (cached) return cached;

    const sr = ctx.sampleRate;
    const stepSec = mode === "lobby" ? 0.25 : 0.2142857; // lobby: 120BPM, question: 140BPM
    const totalSec = stepSec * 16;
    const totalSamples = Math.floor(sr * totalSec);
    const buffer = ctx.createBuffer(1, totalSamples, sr);
    const data = buffer.getChannelData(0);

    if (mode === "lobby") {
      // 밝고 경쾌한 대기실 루프 (C - Am - F - G)
      const chords = [
        [261.63, 329.63, 392.0],
        [220.0, 261.63, 329.63],
        [174.61, 220.0, 261.63],
        [196.0, 246.94, 293.66],
      ];
      chords.forEach((chord, bar) => {
        chord.forEach((f) => this.addNote(data, sr, bar * 4 * stepSec, stepSec * 3.8, f, 0.08, "pad"));
      });

      const bass = [
        130.81, 0, 196.0, 0, 110.0, 0, 164.81, 0,
        87.31, 0, 130.81, 0, 98.0, 0, 146.83, 0,
      ];
      const melody = [
        523.25, 0, 659.25, 783.99, 659.25, 0, 523.25, 0,
        440.0, 523.25, 659.25, 0, 587.33, 659.25, 783.99, 0,
      ];

      for (let i = 0; i < 16; i++) {
        const t = i * stepSec;
        if (i % 4 === 0) this.addKick(data, sr, t, 0.32);
        if (i % 4 === 2) this.addSnare(data, sr, t, 0.14);
        if (i % 2 === 1) this.addHat(data, sr, t, 0.07);
        if (bass[i] > 0) this.addNote(data, sr, t, stepSec * 1.4, bass[i], 0.24, "bass");
        if (melody[i] > 0) this.addNote(data, sr, t, stepSec * 1.2, melody[i], 0.22, "lead");
      }
    } else {
      // 긴장감 있는 문제 풀이 업비트 루프 (Dm - Bb - C - A)
      const chords = [
        [293.66, 349.23, 440.0],
        [233.08, 293.66, 349.23],
        [261.63, 329.63, 392.0],
        [220.0, 277.18, 329.63],
      ];
      chords.forEach((chord, bar) => {
        chord.forEach((f) => this.addNote(data, sr, bar * 4 * stepSec, stepSec * 3.6, f, 0.07, "pad"));
      });

      const bass = [
        146.83, 146.83, 0, 146.83, 116.54, 116.54, 0, 116.54,
        130.81, 130.81, 0, 130.81, 110.0, 110.0, 130.81, 138.59,
      ];
      const melody = [
        587.33, 0, 698.46, 659.25, 587.33, 0, 466.16, 587.33,
        523.25, 0, 659.25, 587.33, 554.37, 0, 440.0, 554.37,
      ];

      for (let i = 0; i < 16; i++) {
        const t = i * stepSec;
        if (i % 2 === 0) this.addKick(data, sr, t, 0.38);
        if (i % 4 === 2) this.addSnare(data, sr, t, 0.22);
        this.addHat(data, sr, t, i % 2 === 1 ? 0.1 : 0.05);
        if (bass[i] > 0) this.addNote(data, sr, t, stepSec * 0.95, bass[i], 0.28, "bass");
        if (melody[i] > 0) this.addNote(data, sr, t, stepSec * 1.05, melody[i], 0.24, "lead");
      }
    }

    // 클리핑 방지 소프트 리미터
    for (let i = 0; i < totalSamples; i++) {
      data[i] = Math.tanh(data[i] * 1.15) * 0.85;
    }

    this.bgmBuffers[mode] = buffer;
    return buffer;
  }

  private stopBgmSource() {
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
        this.bgmSource.disconnect();
      } catch {
        // 이미 정지된 노드 무시
      }
      this.bgmSource = null;
    }
    if (this.bgmGain) {
      try {
        this.bgmGain.disconnect();
      } catch {
        // 무시
      }
      this.bgmGain = null;
    }
    this.playingMode = null;
  }

  private playBgmBuffer(mode: ActiveBgmMode) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== "running") return;
    if (this.bgmSource && this.playingMode === mode) return;

    this.stopBgmSource();

    const buffer = this.getOrCreateBgmBuffer(ctx, mode);
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();

    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0.45;

    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(0);

    this.bgmSource = source;
    this.bgmGain = gain;
    this.playingMode = mode;
  }

  startBgm(mode: ActiveBgmMode) {
    this.currentMode = mode;
    if (this.muted) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === "running") {
      this.playBgmBuffer(mode);
    } else {
      ctx
        .resume()
        .then(() => {
          if (ctx.state === "running" && !this.muted && this.currentMode === mode) {
            this.onUnlockCallback?.();
            this.playBgmBuffer(mode);
          }
        })
        .catch(() => {});
    }
  }

  stopBgm() {
    this.currentMode = null;
    this.stopBgmSource();
  }

  // --- 효과음 ---
  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = "sine",
    volume = 0.22,
    delay = 0
  ) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== "running") return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playJoin() {
    this.playTone(587.33, 0.12, "triangle", 0.22, 0);
    this.playTone(880, 0.18, "triangle", 0.22, 0.09);
  }

  playClick() {
    this.playTone(660, 0.07, "sine", 0.18, 0);
  }

  playTick(urgent = false) {
    this.playTone(
      urgent ? 1046.5 : 587.33,
      0.08,
      urgent ? "square" : "triangle",
      urgent ? 0.16 : 0.11,
      0
    );
  }

  playCorrect() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.24, "triangle", 0.24, i * 0.07);
    });
  }

  playWrong() {
    this.playTone(250, 0.2, "sawtooth", 0.16, 0);
    this.playTone(180, 0.35, "sawtooth", 0.16, 0.16);
  }

  playLeaderboard() {
    this.playTone(440, 0.12, "triangle", 0.2, 0);
    this.playTone(554.37, 0.12, "triangle", 0.2, 0.09);
    this.playTone(659.25, 0.25, "triangle", 0.22, 0.18);
  }

  playFanfare() {
    const melody = [
      { f: 523.25, d: 0.15, t: 0 },
      { f: 659.25, d: 0.15, t: 0.12 },
      { f: 783.99, d: 0.15, t: 0.24 },
      { f: 1046.5, d: 0.45, t: 0.36 },
      { f: 783.99, d: 0.15, t: 0.58 },
      { f: 1046.5, d: 0.65, t: 0.72 },
    ];
    melody.forEach((m) => this.playTone(m.f, m.d, "triangle", 0.26, m.t));
  }
}

export const sound = new SoundManager();