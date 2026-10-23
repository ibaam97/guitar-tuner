export interface ReferenceNote {
  frequency: number;
  startSeconds: number;
  durationSeconds: number;
  gain: number;
}

export interface TuningPlayback {
  notes: readonly ReferenceNote[];
  durationSeconds: number;
}

export function tuningPlayback(frequencies: readonly number[]): TuningPlayback {
  if (frequencies.length < 4 || frequencies.length > 8) {
    throw new Error('Tuning playback requires 4-8 targets.');
  }
  if (frequencies.some((frequency) => !Number.isFinite(frequency) || frequency <= 0)) {
    throw new Error('Every playback frequency must be a positive, finite number.');
  }
  const chordStart = frequencies.length + 0.25;
  return {
    notes: [
      ...frequencies.map((frequency, index) => ({
        frequency, startSeconds: index, durationSeconds: 0.8, gain: 0.6,
      })),
      ...frequencies.map((frequency) => ({
        frequency, startSeconds: chordStart, durationSeconds: 2, gain: 0.6 / frequencies.length,
      })),
    ],
    durationSeconds: chordStart + 2.05,
  };
}
