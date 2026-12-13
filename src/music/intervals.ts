import { parseNote } from './notes';

export const FRETBOARD_LABEL_MODES = ['notes', 'intervals', 'both'] as const;
export type FretboardLabelMode = typeof FRETBOARD_LABEL_MODES[number];

export function isFretboardLabelMode(value: unknown): value is FretboardLabelMode {
  return FRETBOARD_LABEL_MODES.includes(value as FretboardLabelMode);
}

const INTERVAL_NAMES = ['R', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'] as const;

const mod12 = (value: number) => ((value % 12) + 12) % 12;

/** Interval of a note above a root, folded into one octave (e.g. "R", "b3", "5"). */
export function intervalName(midi: number, rootPitchClass: number): string {
  return INTERVAL_NAMES[mod12(midi - rootPitchClass)];
}

/** Pitch class (0 = C) of a bare note name such as "A", "F#" or "Bb". */
export function notePitchClass(note: string): number {
  return mod12(parseNote(`${note.trim()}4`));
}

/** Root pitch class of a chord symbol or label such as "Em", "F#m7" or "E major". */
export function chordRootPitchClass(chord: string): number | null {
  const match = /^([A-Ga-g])([#♯b♭]?)/.exec(chord.trim());
  return match ? notePitchClass(`${match[1].toUpperCase()}${match[2]}`) : null;
}
