export interface AudioCalibration {
  schemaVersion: 1;
  offsetMs: number;
  calibratedAtMs: number | null;
}

export const DEFAULT_CALIBRATION: AudioCalibration = {
  schemaVersion: 1,
  offsetMs: 0,
  calibratedAtMs: null,
};

export function parseCalibration(value: unknown): AudioCalibration {
  if (
    typeof value !== 'object' || value === null ||
    !('schemaVersion' in value) || !('offsetMs' in value) ||
    !('calibratedAtMs' in value)
  ) {
    throw new Error('Saved practice calibration is not a valid object.');
  }
  const candidate = value as Record<string, unknown>;
  if (candidate.schemaVersion !== 1) {
    throw new Error(`Unsupported practice calibration schema: ${String(candidate.schemaVersion)}.`);
  }
  if (
    typeof candidate.offsetMs !== 'number' || !Number.isFinite(candidate.offsetMs) ||
    candidate.offsetMs < -500 || candidate.offsetMs > 500
  ) {
    throw new Error('Saved practice calibration offset is outside the supported range.');
  }
  if (
    candidate.calibratedAtMs !== null &&
    (typeof candidate.calibratedAtMs !== 'number' || !Number.isFinite(candidate.calibratedAtMs))
  ) {
    throw new Error('Saved practice calibration timestamp is invalid.');
  }
  return {
    schemaVersion: 1,
    offsetMs: candidate.offsetMs,
    calibratedAtMs: candidate.calibratedAtMs as number | null,
  };
}

export function median(values: readonly number[]): number {
  if (values.length === 0 || values.some((value) => !Number.isFinite(value))) {
    throw new Error('A calibration median needs at least one finite measurement.');
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}
