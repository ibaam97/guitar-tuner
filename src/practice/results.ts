import { drillKey } from './drillKeys';
import type { BlockResult } from './progress';
import type { SessionBlock } from './types';

export interface BlockMetrics {
  hitCount: number;
  missCount: number;
  cleanChangeCount: number;
  strumTimingErrorsMs: readonly number[] | null;
  highestCleanBpm: number | null;
  activeMs: number;
}

/** Shortest active time that gives a meaningful changes-per-minute figure. */
export const MIN_CHANGES_WINDOW_MS = 15000;

const percent = (hits: number, misses: number) => Math.round((hits / (hits + misses)) * 100);

/** Turns a finished block's measurements into a stored result, or null when nothing was measured. */
export function blockResult(block: SessionBlock, metrics: BlockMetrics): BlockResult | null {
  const { drill } = block;
  const key = drillKey(drill);
  if (!key) return null;
  const base = { blockId: block.id, drillKey: key, drillType: drill.type, label: drill.label };
  switch (drill.type) {
    case 'tempoLadder':
      return metrics.highestCleanBpm && metrics.highestCleanBpm > 0
        ? { ...base, value: metrics.highestCleanBpm, unit: 'bpm', higherIsBetter: true }
        : null;
    case 'chordChanges':
      return metrics.activeMs >= MIN_CHANGES_WINDOW_MS
        ? {
            ...base,
            value: Math.round((metrics.cleanChangeCount / (metrics.activeMs / 60000)) * 10) / 10,
            unit: 'perMinute',
            higherIsBetter: true,
          }
        : null;
    case 'chordCheck':
    case 'noteSequence':
      return metrics.hitCount + metrics.missCount > 0
        ? { ...base, value: percent(metrics.hitCount, metrics.missCount), unit: 'percent', higherIsBetter: true }
        : null;
    case 'strumPattern': {
      const errors = metrics.strumTimingErrorsMs;
      if (!errors || errors.length === 0) return null;
      const meanAbs = errors.reduce((sum, error) => sum + Math.abs(error), 0) / errors.length;
      return { ...base, value: Math.round(meanAbs), unit: 'ms', higherIsBetter: false };
    }
    default:
      return null;
  }
}

export function formatResult(result: Pick<BlockResult, 'value' | 'unit'>): string {
  switch (result.unit) {
    case 'bpm':
      return `${result.value} BPM`;
    case 'perMinute':
      return `${result.value} changes/min`;
    case 'percent':
      return `${result.value}% clean`;
    case 'ms':
      return `±${result.value} ms`;
  }
}
