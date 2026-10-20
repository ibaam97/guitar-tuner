import { PitchDetector } from 'pitchy';

import { rms as computeRms } from './rms';

export const WINDOW_SIZE = 4096;

export interface PitchOptions {
  /** Minimum MPM clarity (0–1) to accept a reading. */
  clarityThreshold: number;
  /** Minimum RMS amplitude (full scale = 1.0) to attempt detection. */
  rmsThreshold: number;
  /** Lowest frequency reported; below this is treated as out of range. */
  minFrequency: number;
  /** Highest frequency reported. */
  maxFrequency: number;
}

export const DEFAULT_PITCH_OPTIONS: PitchOptions = {
  clarityThreshold: 0.9,
  rmsThreshold: 0.003,
  minFrequency: 28,
  maxFrequency: 1500,
};

export type PitchResult =
  | { kind: 'pitch'; frequency: number; clarity: number; rms: number }
  | { kind: 'silent'; rms: number }
  | { kind: 'unclear'; clarity: number; rms: number }
  | { kind: 'out-of-range'; frequency: number; clarity: number; rms: number };

const detectors = new Map<number, PitchDetector<Float32Array>>();

function getDetector(size: number): PitchDetector<Float32Array> {
  let d = detectors.get(size);
  if (!d) {
    d = PitchDetector.forFloat32Array(size);
    // Volume gating is handled by our own RMS gate.
    d.minVolumeAbsolute = 0;
    detectors.set(size, d);
  }
  return d;
}

/**
 * Runs the McLeod Pitch Method on a window of mono samples and applies the
 * RMS, clarity and frequency-range gates.
 */
export function detectPitch(
  samples: Float32Array,
  sampleRate: number,
  options: Partial<PitchOptions> = {},
): PitchResult {
  const opts = { ...DEFAULT_PITCH_OPTIONS, ...options };
  const level = computeRms(samples);
  if (samples.length < 2 || !(sampleRate > 0) || level < opts.rmsThreshold) {
    return { kind: 'silent', rms: level };
  }

  const [frequency, clarity] = getDetector(samples.length).findPitch(samples, sampleRate);
  if (!Number.isFinite(frequency) || !Number.isFinite(clarity) || clarity < opts.clarityThreshold) {
    return { kind: 'unclear', clarity: Number.isFinite(clarity) ? clarity : 0, rms: level };
  }
  if (frequency < opts.minFrequency || frequency > opts.maxFrequency) {
    return { kind: 'out-of-range', frequency, clarity, rms: level };
  }
  return { kind: 'pitch', frequency, clarity, rms: level };
}
