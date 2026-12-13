import type { StrumPatternDrill } from './types';

export interface StrumPatternScore {
  matched: number;
  missed: number;
  extra: number;
  timingErrorsMs: number[];
  averageErrorMs: number;
  timingSpreadMs: number;
}

export interface ChordChangeState {
  lastChordIndex: 0 | 1 | null;
  cleanChanges: number;
}

export const initialChordChangeState: ChordChangeState = {
  lastChordIndex: null,
  cleanChanges: 0,
};

export function expectedStrumTimes(
  drill: StrumPatternDrill,
  startAtMs: number,
): number[] {
  if (
    !Number.isFinite(startAtMs)
    || !Number.isFinite(drill.bpm)
    || drill.bpm <= 0
    || !Number.isInteger(drill.bars)
    || drill.bars <= 0
    || drill.pattern.length === 0
  ) {
    throw new Error('A strum schedule needs a start time, valid tempo, bars and pattern.');
  }
  const slotMs = (60_000 / drill.bpm) * (4 / drill.pattern.length);
  const times: number[] = [];
  for (let bar = 0; bar < drill.bars; bar += 1) {
    for (let slot = 0; slot < drill.pattern.length; slot += 1) {
      if (drill.pattern[slot] !== 'rest') times.push(startAtMs + (bar * drill.pattern.length + slot) * slotMs);
    }
  }
  return times;
}

export function scoreStrumPattern(
  expectedAtMs: readonly number[],
  actualAtMs: readonly number[],
  offsetMs = 0,
  toleranceMs = 150,
): StrumPatternScore {
  if (
    !Number.isFinite(offsetMs)
    || !Number.isFinite(toleranceMs)
    || toleranceMs <= 0
    || [...expectedAtMs, ...actualAtMs].some((time) => !Number.isFinite(time))
  ) {
    throw new Error('Strum scoring needs finite times and a positive tolerance.');
  }

  const expected = [...expectedAtMs].sort((a, b) => a - b);
  const actual = [...actualAtMs].map((time) => time - offsetMs).sort((a, b) => a - b);
  const matchedExpected = new Set<number>();
  const timingErrorsMs: number[] = [];
  let extra = 0;

  for (const onset of actual) {
    let closestIndex = -1;
    let closestError = Number.POSITIVE_INFINITY;
    for (let index = 0; index < expected.length; index += 1) {
      if (matchedExpected.has(index)) continue;
      const error = onset - expected[index];
      if (Math.abs(error) < Math.abs(closestError)) {
        closestIndex = index;
        closestError = error;
      }
    }
    if (closestIndex >= 0 && Math.abs(closestError) <= toleranceMs) {
      matchedExpected.add(closestIndex);
      timingErrorsMs.push(closestError);
    } else {
      extra += 1;
    }
  }

  const averageErrorMs = timingErrorsMs.length === 0
    ? 0
    : timingErrorsMs.reduce((sum, error) => sum + error, 0) / timingErrorsMs.length;
  const timingSpreadMs = timingErrorsMs.length === 0
    ? 0
    : Math.sqrt(
      timingErrorsMs.reduce((sum, error) => sum + (error - averageErrorMs) ** 2, 0)
        / timingErrorsMs.length,
    );
  return {
    matched: matchedExpected.size,
    missed: expected.length - matchedExpected.size,
    extra,
    timingErrorsMs,
    averageErrorMs,
    timingSpreadMs,
  };
}

export function recordChordChange(
  state: ChordChangeState,
  chordIndex: 0 | 1 | null,
): ChordChangeState {
  if (chordIndex === null) return { ...state, lastChordIndex: null };
  return {
    lastChordIndex: chordIndex,
    cleanChanges: state.cleanChanges + (
      state.lastChordIndex !== null && state.lastChordIndex !== chordIndex ? 1 : 0
    ),
  };
}
