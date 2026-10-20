import { centsBetween, isValidFrequency } from './notes';
import type { GuitarString } from './tunings';

export interface StringMatch {
  string: GuitarString;
  /** Offset of the played frequency from the target string, in cents (may exceed ±50). */
  cents: number;
}

/** Closest string measured on a log (cents) scale, so octave spacing is treated fairly. */
export function findClosestString(f: number, strings: readonly GuitarString[]): StringMatch | null {
  if (!isValidFrequency(f) || strings.length === 0) return null;
  let best: StringMatch | null = null;
  for (const s of strings) {
    const cents = centsBetween(f, s.frequency);
    if (best === null || Math.abs(cents) < Math.abs(best.cents)) {
      best = { string: s, cents };
    }
  }
  return best;
}

/** Uses the locked string when provided, otherwise auto-selects the closest string. */
export function matchString(
  f: number,
  strings: readonly GuitarString[],
  lockedIndex: number | null,
): StringMatch | null {
  if (!isValidFrequency(f)) return null;
  if (lockedIndex !== null) {
    const locked = strings[lockedIndex];
    if (locked) return { string: locked, cents: centsBetween(f, locked.frequency) };
  }
  return findClosestString(f, strings);
}
