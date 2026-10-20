import { DEFAULT_PITCH_OPTIONS } from './pitch';

export const CLARITY_MIN = 0.8;
export const CLARITY_MAX = 0.99;
export const CLARITY_STEP = 0.01;
export const DEFAULT_MIC_SENSITIVITY = 'normal';

export const MIC_SENSITIVITY = {
  low: { label: 'Low', rmsThreshold: 0.006 },
  normal: { label: 'Normal', rmsThreshold: DEFAULT_PITCH_OPTIONS.rmsThreshold },
  high: { label: 'High', rmsThreshold: 0.001 },
} as const;

export type MicSensitivity = keyof typeof MIC_SENSITIVITY;
export const MIC_SENSITIVITY_LEVELS: readonly MicSensitivity[] = ['low', 'normal', 'high'];

export function isMicSensitivity(value: unknown): value is MicSensitivity {
  return value === 'low' || value === 'normal' || value === 'high';
}

export function clampClarity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_PITCH_OPTIONS.clarityThreshold;
  return Math.min(CLARITY_MAX, Math.max(CLARITY_MIN, Math.round(value * 100) / 100));
}
