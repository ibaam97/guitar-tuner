import { generateSignal, type Waveform } from '../dsp/signals';
import { type AudioSource, type FrameListener, HOP_SIZE, PREFERRED_SAMPLE_RATE } from './AudioSource';

export interface SyntheticSettings {
  frequency: number;
  waveform: Waveform;
  amplitude: number;
}

/**
 * Deterministic tone generator used only in E2E builds (EXPO_PUBLIC_E2E=1) so
 * Maestro can drive the full detection pipeline without a real microphone.
 */
export class SyntheticAudioSource implements AudioSource {
  readonly kind = 'synthetic' as const;
  private timer: ReturnType<typeof setInterval> | null = null;
  private phase = 0;

  constructor(
    private settings: SyntheticSettings = { frequency: 0, waveform: 'guitar', amplitude: 0.4 },
    private readonly sampleRate = PREFERRED_SAMPLE_RATE,
  ) {}

  update(next: Partial<SyntheticSettings>): void {
    this.settings = { ...this.settings, ...next };
  }

  async start(onFrame: FrameListener): Promise<void> {
    if (this.timer) return;
    const intervalMs = (HOP_SIZE / this.sampleRate) * 1000;
    this.timer = setInterval(() => {
      const { frequency, waveform, amplitude } = this.settings;
      const samples =
        frequency > 0
          ? generateSignal(waveform, {
              frequency,
              sampleRate: this.sampleRate,
              length: HOP_SIZE,
              amplitude,
              phase: this.phase,
            })
          : new Float32Array(HOP_SIZE);
      this.phase = (this.phase + (HOP_SIZE * frequency) / this.sampleRate) % 1;
      onFrame({ samples, sampleRate: this.sampleRate });
    }, intervalMs);
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
