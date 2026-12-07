export interface AudioFrame {
  /** Mono PCM samples in [-1, 1]. May be a view the source reuses — copy before storing. */
  samples: Float32Array;
  sampleRate: number;
  /** Monotonic time when this PCM hop reached JavaScript. */
  timeMs?: number;
}

export type FrameListener = (frame: AudioFrame) => void;
export type ErrorListener = (message: string) => void;

export interface AudioSource {
  readonly kind: 'mic' | 'synthetic';
  start(onFrame: FrameListener, onError?: ErrorListener): Promise<void>;
  stop(): Promise<void>;
}

/** Samples delivered per callback; detection runs once per hop over a 4096 window. */
export const HOP_SIZE = 1024;
export const PREFERRED_SAMPLE_RATE = 48000;
