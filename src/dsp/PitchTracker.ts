import { DEFAULT_PITCH_OPTIONS, detectPitch, type PitchOptions, WINDOW_SIZE } from './pitch';
import { RingBuffer } from './RingBuffer';
import { PitchSmoother } from './smoothing';

export const PITCH_HOLD_MS = 1500;
type TrackingOptions = Pick<PitchOptions, 'clarityThreshold' | 'rmsThreshold'>;

/** Streaming MPM with a lower sustain gate so a decaying pluck stays tracked. */
export class PitchTracker {
  private readonly ring = new RingBuffer(WINDOW_SIZE);
  private readonly scratch = new Float32Array(WINDOW_SIZE);
  private readonly smoother = new PitchSmoother();
  private lastPitchAt: number | null = null;
  private sampleRate: number | null = null;
  private currentFrequency: number | null = null;
  private options: TrackingOptions = {
    clarityThreshold: DEFAULT_PITCH_OPTIONS.clarityThreshold,
    rmsThreshold: DEFAULT_PITCH_OPTIONS.rmsThreshold,
  };

  get frequency(): number | null {
    return this.currentFrequency;
  }

  configure(options: TrackingOptions): void {
    if (
      this.options.clarityThreshold === options.clarityThreshold &&
      this.options.rmsThreshold === options.rmsThreshold
    ) return;
    this.options = { ...options };
    // A stricter gate must not retain a pitch accepted by the previous settings.
    this.reset();
  }

  push(samples: Float32Array, sampleRate: number, now: number): number | null {
    if (this.sampleRate !== sampleRate) {
      this.reset();
      this.sampleRate = sampleRate;
    }
    this.ring.push(samples);
    if (!this.ring.isFull) return null;

    const tracking = this.lastPitchAt !== null && now - this.lastPitchAt < PITCH_HOLD_MS;
    const result = detectPitch(this.ring.read(this.scratch), sampleRate, {
      clarityThreshold: this.options.clarityThreshold,
      rmsThreshold: tracking ? this.options.rmsThreshold / 2 : this.options.rmsThreshold,
    });
    if (result.kind === 'pitch') {
      this.lastPitchAt = now;
      this.currentFrequency = this.smoother.push(result.frequency);
    } else {
      this.smoother.miss();
      if (this.lastPitchAt !== null && now - this.lastPitchAt >= PITCH_HOLD_MS) {
        this.lastPitchAt = null;
        this.currentFrequency = null;
        this.smoother.reset();
      }
    }
    return this.currentFrequency;
  }

  reset(): void {
    this.ring.reset();
    this.smoother.reset();
    this.lastPitchAt = null;
    this.sampleRate = null;
    this.currentFrequency = null;
  }
}
