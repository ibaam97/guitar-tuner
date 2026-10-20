/**
 * Median of the values, choosing the lower middle element for even counts.
 * Never averages, so a mix of octave-apart readings cannot produce a
 * frequency halfway between them.
 */
export function median(values: readonly number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

export interface SmootherOptions {
  /** Number of recent readings in the median window. */
  windowSize: number;
  /** Consecutive missing readings after which history is cleared. */
  maxGap: number;
}

export const DEFAULT_SMOOTHER_OPTIONS: SmootherOptions = { windowSize: 5, maxGap: 4 };

/**
 * Median filter over the last N pitch readings. Isolated octave jumps (fewer
 * than half the window) are rejected by the median itself; a sustained change
 * takes over once it is the majority. History is cleared after a gap so a
 * new pluck isn't dragged toward a stale note.
 */
export class PitchSmoother {
  private readonly history: number[] = [];
  private gap = 0;
  private readonly opts: SmootherOptions;

  constructor(options: Partial<SmootherOptions> = {}) {
    this.opts = { ...DEFAULT_SMOOTHER_OPTIONS, ...options };
  }

  /** Adds a reading and returns the smoothed frequency. */
  push(frequency: number): number {
    this.gap = 0;
    this.history.push(frequency);
    if (this.history.length > this.opts.windowSize) this.history.shift();
    return median(this.history);
  }

  /** Records a frame without a usable pitch. Returns true when history was cleared. */
  miss(): boolean {
    this.gap++;
    if (this.gap >= this.opts.maxGap && this.history.length > 0) {
      this.history.length = 0;
      return true;
    }
    return false;
  }

  get count(): number {
    return this.history.length;
  }

  reset(): void {
    this.history.length = 0;
    this.gap = 0;
  }
}
