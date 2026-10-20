import { frequencyToNote, isValidFrequency } from './notes';
import { matchString } from './stringMatch';
import type { GuitarString } from './tunings';

export const IN_TUNE_CENTS = 5;

export interface ReadingConfig {
  a4: number;
  chromatic: boolean;
  strings: readonly GuitarString[];
  lockedString: number | null;
  preferFlats?: boolean;
}

export interface TunerReading {
  frequency: number;
  /** Note shown to the user: the target string in preset mode, nearest note in chromatic. */
  noteName: string;
  octave: number;
  /** Offset from the target in cents. Can exceed ±50 when tuning toward a locked/distant string. */
  cents: number;
  targetHz: number;
  /** Target string index (0 = lowest string) in preset mode, null in chromatic. */
  stringIndex: number | null;
  inTune: boolean;
}

export function computeReading(frequency: number, config: ReadingConfig): TunerReading | null {
  if (!isValidFrequency(frequency)) return null;

  if (config.chromatic || config.strings.length === 0) {
    const note = frequencyToNote(frequency, config.a4, config.preferFlats);
    if (!note) return null;
    return {
      frequency,
      noteName: note.name,
      octave: note.octave,
      cents: note.cents,
      targetHz: note.targetHz,
      stringIndex: null,
      inTune: Math.abs(note.cents) <= IN_TUNE_CENTS,
    };
  }

  const match = matchString(frequency, config.strings, config.lockedString);
  if (!match) return null;
  return {
    frequency,
    noteName: match.string.name,
    octave: match.string.octave,
    cents: match.cents,
    targetHz: match.string.frequency,
    stringIndex: match.string.index,
    inTune: Math.abs(match.cents) <= IN_TUNE_CENTS,
  };
}

/** Whether two readings would render identically (avoids needless re-renders). */
export function sameDisplay(a: TunerReading | null, b: TunerReading | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.noteName === b.noteName &&
    a.octave === b.octave &&
    a.stringIndex === b.stringIndex &&
    a.inTune === b.inTune &&
    Math.round(a.cents) === Math.round(b.cents) &&
    Math.round(a.frequency * 10) === Math.round(b.frequency * 10)
  );
}

/**
 * Edge detector with hysteresis for the "came into tune" haptic: fires once on
 * entering ±enter cents and re-arms only after leaving ±exit cents or changing target.
 */
export class InTuneTrigger {
  private inside = false;
  private target: string | null = null;

  constructor(
    private readonly enter = IN_TUNE_CENTS,
    private readonly exit = 8,
  ) {}

  update(cents: number, targetKey: string): boolean {
    if (targetKey !== this.target) {
      this.target = targetKey;
      this.inside = false;
    }
    const abs = Math.abs(cents);
    if (!this.inside && abs <= this.enter) {
      this.inside = true;
      return true;
    }
    if (this.inside && abs > this.exit) this.inside = false;
    return false;
  }

  reset(): void {
    this.inside = false;
    this.target = null;
  }
}
