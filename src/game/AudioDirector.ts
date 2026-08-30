export type SfxCue =
  | "ui"
  | "build"
  | "upgrade"
  | "sell"
  | "crossbow"
  | "rune"
  | "bombard"
  | "hit"
  | "leak"
  | "hero"
  | "lightning"
  | "reinforce"
  | "wave";

export type VoiceCue = "intro" | "wave-alert" | "reinforce" | "lightning" | "victory" | "defeat";

const AUDIO_STORAGE_KEY = "mistpine-defense-audio";
const MUSIC_LEVEL = .17;

const VOICE_FILES: Record<VoiceCue, string> = {
  intro: "intro.mp3",
  "wave-alert": "wave-alert.mp3",
  reinforce: "reinforce.mp3",
  lightning: "lightning.mp3",
  victory: "victory.mp3",
  defeat: "defeat.mp3",
};

const THROTTLE_MS: Partial<Record<SfxCue, number>> = {
  crossbow: 55,
  rune: 70,
  bombard: 100,
  hit: 65,
};

/**
 * Tiny procedural audio engine. Long-form music and frequent combat sounds stay
 * in Web Audio so the browser build does not decode dozens of separate samples.
 * Edge TTS voice files are kept as short, infrequent HTMLAudio callouts.
 */
export class AudioDirector {
  private context?: AudioContext;
  private master?: GainNode;
  private music?: GainNode;
  private sfx?: GainNode;
  private noise?: AudioBuffer;
  private scheduler?: number;
  private nextBeat = 0;
  private beat = 0;
  private paused = false;
  private currentVoice?: HTMLAudioElement;
  private readonly lastCueAt = new Map<SfxCue, number>();
  private enabled = localStorage.getItem(AUDIO_STORAGE_KEY) !== "off";

  get isEnabled(): boolean {
    return this.enabled;
  }

  async unlock(): Promise<void> {
    if (!this.enabled) return;
    if (!this.context) this.createGraph();
    if (!this.context) return;
    if (this.context.state !== "running") await this.context.resume();
    if (this.scheduler === undefined) this.startMusic();
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    localStorage.setItem(AUDIO_STORAGE_KEY, this.enabled ? "on" : "off");
    if (this.enabled) {
      void this.unlock();
      this.applyLevels();
    } else {
      this.currentVoice?.pause();
      this.setGain(this.master, 0, .035);
    }
    return this.enabled;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.applyLevels();
  }

  playVoice(cue: VoiceCue): void {
    if (!this.enabled) return;
    this.currentVoice?.pause();
    const url = `${import.meta.env.BASE_URL}assets/audio/voice/${VOICE_FILES[cue]}`;
    const voice = new Audio(url);
    voice.preload = "auto";
    voice.volume = cue === "wave-alert" ? .72 : .66;
    this.currentVoice = voice;
    void voice.play().catch(() => undefined);
  }

  play(cue: SfxCue): void {
    if (!this.enabled || !this.context || !this.sfx || this.context.state !== "running") return;
    const nowMs = performance.now();
    const throttle = THROTTLE_MS[cue] ?? 0;
    if (nowMs - (this.lastCueAt.get(cue) ?? -Infinity) < throttle) return;
    this.lastCueAt.set(cue, nowMs);

    const now = this.context.currentTime;
    switch (cue) {
      case "ui":
        this.tone(now, 520, 680, .065, "sine", .055);
        break;
      case "build":
        this.noiseHit(now, .18, .12, 720);
        this.tone(now, 145, 92, .2, "triangle", .11);
        break;
      case "upgrade":
        [392, 523, 659].forEach((frequency, index) => this.tone(now + index * .07, frequency, frequency * 1.025, .2, "sine", .07));
        break;
      case "sell":
        this.tone(now, 430, 165, .25, "triangle", .09);
        break;
      case "crossbow":
        this.noiseHit(now, .07, .04, 1900);
        this.tone(now, 1040, 310, .095, "square", .035);
        break;
      case "rune":
        this.tone(now, 380, 940, .22, "sine", .065);
        this.tone(now + .03, 760, 1180, .16, "triangle", .035);
        break;
      case "bombard":
        this.noiseHit(now, .42, .16, 320);
        this.tone(now, 88, 42, .38, "sine", .16);
        break;
      case "hit":
        this.noiseHit(now, .06, .028, 1400);
        break;
      case "leak":
        this.tone(now, 150, 58, .62, "sawtooth", .11);
        break;
      case "hero":
        this.noiseHit(now, .28, .09, 980);
        this.tone(now, 260, 620, .2, "triangle", .075);
        break;
      case "lightning":
        this.noiseHit(now, .55, .17, 2300);
        this.tone(now, 1500, 74, .45, "sawtooth", .085);
        break;
      case "reinforce":
        this.tone(now, 196, 220, .32, "triangle", .09);
        this.tone(now + .08, 294, 330, .34, "triangle", .08);
        break;
      case "wave":
        this.tone(now, 110, 106, 1.25, "sine", .15);
        this.tone(now, 220, 211, .95, "triangle", .075);
        this.noiseHit(now, .42, .055, 470);
        break;
    }
  }

  destroy(): void {
    if (this.scheduler !== undefined) window.clearInterval(this.scheduler);
    this.scheduler = undefined;
    this.currentVoice?.pause();
    void this.context?.close();
    this.context = undefined;
  }

  private createGraph(): void {
    this.context = new AudioContext({ latencyHint: "interactive" });
    this.master = this.context.createGain();
    this.music = this.context.createGain();
    this.sfx = this.context.createGain();
    this.music.connect(this.master);
    this.sfx.connect(this.master);
    this.master.connect(this.context.destination);
    this.noise = this.createNoiseBuffer();
    this.applyLevels();
  }

  private applyLevels(): void {
    const masterLevel = this.enabled ? .72 : 0;
    this.setGain(this.master, masterLevel, .045);
    this.setGain(this.music, this.paused ? .035 : MUSIC_LEVEL, .18);
    this.setGain(this.sfx, .78, .04);
  }

  private setGain(node: GainNode | undefined, level: number, fade: number): void {
    if (!node || !this.context) return;
    node.gain.cancelScheduledValues(this.context.currentTime);
    node.gain.setTargetAtTime(level, this.context.currentTime, fade);
  }

  private startMusic(): void {
    if (!this.context) return;
    this.nextBeat = this.context.currentTime + .08;
    this.beat = 0;
    const schedule = () => this.scheduleMusic();
    schedule();
    this.scheduler = window.setInterval(schedule, 110);
  }

  private scheduleMusic(): void {
    if (!this.context || !this.music || this.context.state !== "running") return;
    const secondsPerBeat = 60 / 72;
    if (this.nextBeat < this.context.currentTime - .4) this.nextBeat = this.context.currentTime + .05;
    while (this.nextBeat < this.context.currentTime + .75) {
      this.scheduleBeat(this.beat, this.nextBeat);
      this.beat = (this.beat + 1) % 32;
      this.nextBeat += secondsPerBeat;
    }
  }

  private scheduleBeat(beat: number, when: number): void {
    const melody: Array<number | null> = [
      293.66, null, 440, 392, 349.23, null, 293.66, 261.63,
      293.66, null, 392, 440, 523.25, 440, 392, null,
      349.23, null, 440, 392, 293.66, null, 261.63, 293.66,
      392, null, 349.23, 293.66, 261.63, null, 293.66, null,
    ];
    const note = melody[beat];
    if (note) this.tone(when, note, note * .996, .54, "triangle", .055, this.music);
    if (beat % 8 === 0) {
      this.tone(when, beat % 16 === 0 ? 73.42 : 98, beat % 16 === 0 ? 72.8 : 97.2, 5.6, "sine", .055, this.music);
      this.tone(when, 146.83, 145.8, 4.8, "triangle", .025, this.music);
    }
    if (beat % 4 === 0) this.noiseHit(when, .24, .018, 260, this.music);
    if (beat === 7 || beat === 23) this.tone(when, 783.99, 776, 1.3, "sine", .025, this.music);
  }

  private tone(
    when: number,
    from: number,
    to: number,
    duration: number,
    type: OscillatorType,
    level: number,
    destination = this.sfx,
  ): void {
    if (!this.context || !destination) return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(1, from), when);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), when + duration);
    gain.gain.setValueAtTime(.0001, when);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0002, level), when + Math.min(.035, duration * .18));
    gain.gain.exponentialRampToValueAtTime(.0001, when + duration);
    oscillator.connect(gain).connect(destination);
    oscillator.start(when);
    oscillator.stop(when + duration + .02);
  }

  private noiseHit(when: number, duration: number, level: number, cutoff: number, destination = this.sfx): void {
    if (!this.context || !this.noise || !destination) return;
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    source.buffer = this.noise;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoff, when);
    gain.gain.setValueAtTime(Math.max(.0002, level), when);
    gain.gain.exponentialRampToValueAtTime(.0001, when + duration);
    source.connect(filter).connect(gain).connect(destination);
    source.start(when, 0, duration);
  }

  private createNoiseBuffer(): AudioBuffer | undefined {
    if (!this.context) return undefined;
    const frameCount = Math.floor(this.context.sampleRate * .65);
    const buffer = this.context.createBuffer(1, frameCount, this.context.sampleRate);
    const channel = buffer.getChannelData(0);
    let previous = 0;
    for (let index = 0; index < frameCount; index += 1) {
      const white = Math.random() * 2 - 1;
      previous = previous * .62 + white * .38;
      channel[index] = previous;
    }
    return buffer;
  }
}
