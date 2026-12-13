import { generateSignal, type Waveform } from '../dsp/signals';
import { type AudioSource, type FrameListener, HOP_SIZE, PREFERRED_SAMPLE_RATE } from './AudioSource';

export interface SyntheticSettings {
  frequency: number;
  waveform: Waveform;
  amplitude: number;
}

type SyntheticPlayback =
  | {
      kind: 'sequence';
      frequencies: readonly number[];
      bpm: number;
      offsetMs: number;
      startAtMs: number;
      subdivisionsPerBeat: number;
      loop: boolean;
    }
  | {
      kind: 'pattern';
      pattern: readonly ('down' | 'up' | 'rest')[];
      frequency: number;
      bpm: number;
      offsetMs: number;
      startAtMs: number;
      subdivisionsPerBeat: number;
      bars: number;
    }
  | {
      kind: 'chord';
      frequencies: readonly number[];
      startAtMs: number;
      durationMs: number;
    };

/**
 * Deterministic tone generator used only in E2E builds (EXPO_PUBLIC_E2E=1) so
 * Maestro can drive the full detection pipeline without a real microphone.
 */
export class SyntheticAudioSource implements AudioSource {
  readonly kind = 'synthetic' as const;
  private timer: ReturnType<typeof setInterval> | null = null;
  private phase = 0;
  private readonly phases = new Map<number, number>();
  private playback: SyntheticPlayback | null = null;

  constructor(
    private settings: SyntheticSettings = { frequency: 0, waveform: 'guitar', amplitude: 0.4 },
    private readonly sampleRate = PREFERRED_SAMPLE_RATE,
  ) {}

  update(next: Partial<SyntheticSettings>): void {
    this.playback = null;
    this.settings = { ...this.settings, ...next };
  }

  playNoteSequence(
    frequencies: readonly number[],
    bpm: number,
    offsetMs: number,
    startAtMs: number,
    subdivisionsPerBeat = 1,
    loop = false,
  ): void {
    this.validateFrequencies(frequencies);
    if (!Number.isFinite(bpm) || bpm < 30 || bpm > 300) {
      throw new Error('Synthetic sequence tempo must be between 30 and 300 BPM.');
    }
    if (
      !Number.isFinite(offsetMs)
      || !Number.isFinite(startAtMs)
      || ![1, 2, 3].includes(subdivisionsPerBeat)
    ) {
      throw new Error('Synthetic sequence timing values are invalid.');
    }
    this.settings = { ...this.settings, frequency: 0 };
    this.playback = {
      kind: 'sequence',
      frequencies: [...frequencies],
      bpm,
      offsetMs,
      startAtMs,
      subdivisionsPerBeat,
      loop,
    };
  }

  playChord(frequencies: readonly number[], startAtMs: number, durationMs = 1200): void {
    this.validateFrequencies(frequencies);
    if (!Number.isFinite(startAtMs) || !Number.isFinite(durationMs) || durationMs <= 0) {
      throw new Error('Synthetic chord timing values are invalid.');
    }
    this.settings = { ...this.settings, frequency: 0 };
    this.playback = {
      kind: 'chord',
      frequencies: [...frequencies],
      startAtMs,
      durationMs,
    };
  }

  playStrumPattern(
    pattern: readonly ('down' | 'up' | 'rest')[],
    bpm: number,
    offsetMs: number,
    startAtMs: number,
    subdivisionsPerBeat: number,
    bars: number,
  ): void {
    if (
      pattern.length === 0
      || pattern.some((stroke) => !['down', 'up', 'rest'].includes(stroke))
      || !Number.isFinite(bpm)
      || bpm < 30
      || bpm > 300
      || !Number.isFinite(offsetMs)
      || !Number.isFinite(startAtMs)
      || ![1, 2, 3].includes(subdivisionsPerBeat)
      || !Number.isInteger(bars)
      || bars <= 0
    ) {
      throw new Error('Synthetic strum-pattern timing or pattern is invalid.');
    }
    this.settings = { ...this.settings, frequency: 0 };
    this.playback = {
      kind: 'pattern',
      pattern: [...pattern],
      frequency: 110,
      bpm,
      offsetMs,
      startAtMs,
      subdivisionsPerBeat,
      bars,
    };
  }

  silence(): void {
    this.update({ frequency: 0 });
  }

  async start(onFrame: FrameListener): Promise<void> {
    if (this.timer) return;
    const intervalMs = (HOP_SIZE / this.sampleRate) * 1000;
    this.timer = setInterval(() => {
      const { frequency, waveform, amplitude } = this.settings;
      const now = performance.now();
      const frequencies = this.frequenciesAt(now, frequency);
      let samples: Float32Array;
      if (frequencies.length > 1) {
        samples = this.generateMixedSignal(frequencies, amplitude);
      } else if (frequencies.length === 1) {
        const activeFrequency = frequencies[0];
        samples = generateSignal(waveform, {
          frequency: activeFrequency,
          sampleRate: this.sampleRate,
          length: HOP_SIZE,
          amplitude,
          phase: this.phase,
        });
        this.phase = (this.phase + (HOP_SIZE * activeFrequency) / this.sampleRate) % 1;
      } else {
        samples = new Float32Array(HOP_SIZE);
      }
      onFrame({ samples, sampleRate: this.sampleRate, timeMs: now });
    }, intervalMs);
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.playback = null;
  }

  private frequenciesAt(now: number, fallbackFrequency: number): readonly number[] {
    const playback = this.playback;
    if (!playback) return fallbackFrequency > 0 ? [fallbackFrequency] : [];
    if (playback.kind === 'chord') {
      if (now < playback.startAtMs) return [];
      if (now >= playback.startAtMs + playback.durationMs) {
        this.playback = null;
        return [];
      }
      return playback.frequencies;
    }

    const elapsedMs = now - playback.startAtMs - playback.offsetMs;
    if (elapsedMs < 0) return [];
    if (playback.kind === 'pattern') {
      const slotMs = (60_000 / playback.bpm) * (4 / playback.pattern.length);
      const slot = Math.floor(elapsedMs / slotMs);
      if (slot >= playback.pattern.length * playback.bars) {
        this.playback = null;
        return [];
      }
      if (playback.pattern[slot % playback.pattern.length] === 'rest') return [];
      if (elapsedMs % slotMs > Math.min(140, Math.max(55, slotMs * 0.55))) return [];
      return [playback.frequency];
    }

    const stepMs = 60_000 / (playback.bpm * playback.subdivisionsPerBeat);
    const index = Math.floor(elapsedMs / stepMs);
    if (index >= playback.frequencies.length && !playback.loop) {
      this.playback = null;
      return [];
    }
    if (elapsedMs % stepMs > Math.min(260, Math.max(140, stepMs * 0.8))) return [];
    return [playback.frequencies[index % playback.frequencies.length]];
  }

  private generateMixedSignal(frequencies: readonly number[], amplitude: number): Float32Array {
    const mixed = new Float32Array(HOP_SIZE);
    for (const frequency of frequencies) {
      const phase = this.phases.get(frequency) ?? 0;
      const partial = generateSignal('guitar', {
        frequency,
        sampleRate: this.sampleRate,
        length: HOP_SIZE,
        amplitude: amplitude / frequencies.length,
        phase,
      });
      for (let index = 0; index < mixed.length; index += 1) mixed[index] += partial[index];
      this.phases.set(frequency, (phase + (HOP_SIZE * frequency) / this.sampleRate) % 1);
    }
    return mixed;
  }

  private validateFrequencies(frequencies: readonly number[]): void {
    if (frequencies.length === 0 || frequencies.some((frequency) => (
      !Number.isFinite(frequency) || frequency <= 0 || frequency > 5000
    ))) {
      throw new Error('Synthetic playback needs one or more frequencies between 0 and 5000 Hz.');
    }
  }
}
