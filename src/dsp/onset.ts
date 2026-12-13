import { rms } from './rms';

export interface OnsetEvent {
  atMs: number;
  strength: number;
}

export interface OnsetDetectorOptions {
  minimumRms: number;
  minimumRise: number;
  riseRatio: number;
  floorRatio: number;
  refractoryMs: number;
}

export const DEFAULT_ONSET_OPTIONS: OnsetDetectorOptions = {
  minimumRms: 0.003,
  minimumRise: 0.0015,
  riseRatio: 0.45,
  floorRatio: 2.5,
  refractoryMs: 90,
};

/** Adaptive energy-rise detector for plucked strings and strums. */
export class OnsetDetector {
  private options: OnsetDetectorOptions;
  private noiseFloor = 0.0005;
  private previousRms = 0;
  private lastOnsetAtMs = Number.NEGATIVE_INFINITY;

  constructor(options: Partial<OnsetDetectorOptions> = {}) {
    this.options = { ...DEFAULT_ONSET_OPTIONS, ...options };
    if (Object.values(this.options).some((value) => !Number.isFinite(value) || value <= 0)) {
      throw new Error('Onset detector options must be positive finite numbers.');
    }
  }

  push(samples: Float32Array, atMs: number): OnsetEvent | null {
    if (!Number.isFinite(atMs)) throw new Error('Onset timestamps must be finite.');
    const level = rms(samples);
    const rise = level - this.previousRms;
    const threshold = Math.max(this.options.minimumRms, this.noiseFloor * this.options.floorRatio);
    const onset = level >= threshold
      && rise >= Math.max(this.options.minimumRise, this.previousRms * this.options.riseRatio)
      && atMs - this.lastOnsetAtMs >= this.options.refractoryMs;

    this.noiseFloor += (level - this.noiseFloor) * (level < this.noiseFloor ? 0.12 : 0.015);
    this.previousRms = level;

    if (!onset) return null;
    this.lastOnsetAtMs = atMs;
    return { atMs, strength: rise };
  }

  reset(): void {
    this.noiseFloor = 0.0005;
    this.previousRms = 0;
    this.lastOnsetAtMs = Number.NEGATIVE_INFINITY;
  }
}
