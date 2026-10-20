export const A4_DEFAULT = 440;
export const A4_MIN = 430;
export const A4_MAX = 450;

const A4_MIDI = 69;

export const SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'] as const;
export const FLAT_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'] as const;

const PARSE_OFFSETS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export interface NoteInfo {
  /** Nearest equal-tempered MIDI note number. */
  midi: number;
  /** Pitch class name, e.g. "A", "C♯". */
  name: string;
  /** Scientific pitch notation octave (A4 = 440 Hz, middle C = C4). */
  octave: number;
  /** Offset from the nearest note in cents, in [-50, 50]. */
  cents: number;
  /** Frequency of the nearest note for the given A4 reference. */
  targetHz: number;
}

export function isValidFrequency(f: number): boolean {
  return typeof f === 'number' && Number.isFinite(f) && f > 0;
}

export function isValidA4(a4: number): boolean {
  return Number.isFinite(a4) && a4 >= A4_MIN && a4 <= A4_MAX;
}

export function clampA4(a4: number): number {
  if (!Number.isFinite(a4)) return A4_DEFAULT;
  return Math.min(A4_MAX, Math.max(A4_MIN, a4));
}

/** Fractional semitones from A4: 12 * log2(f / A4). */
export function semitonesFromA4(f: number, a4: number = A4_DEFAULT): number {
  return 12 * Math.log2(f / a4);
}

export function midiToFrequency(midi: number, a4: number = A4_DEFAULT): number {
  return a4 * Math.pow(2, (midi - A4_MIDI) / 12);
}

/** Signed distance in cents from `reference` to `f` (positive = sharp). */
export function centsBetween(f: number, reference: number): number {
  return 1200 * Math.log2(f / reference);
}

export function midiToName(midi: number, preferFlats = false): string {
  const pc = ((midi % 12) + 12) % 12;
  return (preferFlats ? FLAT_NAMES : SHARP_NAMES)[pc];
}

export function midiToOctave(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

/** Parses notation like "E2", "F#3", "Bb3", "D♯4" into a MIDI number. */
export function parseNote(note: string): number {
  const m = /^([A-Ga-g])([#♯b♭]?)(-?\d+)$/.exec(note.trim());
  if (!m) throw new Error(`Invalid note: ${note}`);
  const base = PARSE_OFFSETS[m[1].toUpperCase()];
  const accidental = m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0;
  const octave = parseInt(m[3], 10);
  return (octave + 1) * 12 + base + accidental;
}

/**
 * Maps a frequency to its nearest equal-tempered note and cents offset.
 * Returns null for non-positive / non-finite frequencies or an out-of-range A4.
 */
export function frequencyToNote(
  f: number,
  a4: number = A4_DEFAULT,
  preferFlats = false,
): NoteInfo | null {
  if (!isValidFrequency(f) || !isValidA4(a4)) return null;
  const exactMidi = A4_MIDI + semitonesFromA4(f, a4);
  const midi = Math.round(exactMidi);
  const cents = (exactMidi - midi) * 100 + 0; // `+ 0` normalises -0
  return {
    midi,
    name: midiToName(midi, preferFlats),
    octave: midiToOctave(midi),
    cents,
    targetHz: midiToFrequency(midi, a4),
  };
}
