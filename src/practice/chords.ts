import { parseNote } from '../music/notes';
import type { TuningPreset } from '../music/tunings';

const OPEN_CHORD_VOICINGS: Readonly<Record<string, readonly (number | null)[]>> = {
  E: [0, 2, 2, 1, 0, 0],
  Em: [0, 2, 2, 0, 0, 0],
  A: [null, 0, 2, 2, 2, 0],
  Am: [null, 0, 2, 2, 1, 0],
  D: [null, null, 0, 2, 3, 2],
  Dm: [null, null, 0, 2, 3, 1],
  G: [3, 2, 0, 0, 0, 3],
  C: [null, 3, 2, 0, 1, 0],
  F: [null, null, 3, 2, 1, 1],
};

export function adaptVoicing(
  voicing: readonly (number | null)[],
  stringCount: number,
): (number | null)[] | null {
  if (voicing.length === stringCount) return [...voicing];
  if (voicing.length === 6 && stringCount > 6) {
    return [...Array<number | null>(stringCount - 6).fill(null), ...voicing];
  }
  if (voicing.length === 6 && stringCount < 6) {
    return voicing.slice(6 - stringCount);
  }
  return null;
}

export function resolveVoicing(
  voicing: readonly (number | null)[],
  tuning: TuningPreset,
): number[] | null {
  const adapted = adaptVoicing(voicing, tuning.notes.length);
  if (!adapted) return null;
  return adapted.flatMap((fret, index) => (
    fret === null ? [] : [parseNote(tuning.notes[index]) + fret]
  ));
}

export function namedChordVoicing(
  chord: string,
  tuning: TuningPreset,
): (number | null)[] | null {
  const voicing = OPEN_CHORD_VOICINGS[chord];
  return voicing ? adaptVoicing(voicing, tuning.notes.length) : null;
}

export function resolveNamedChord(chord: string, tuning: TuningPreset): number[] | null {
  const voicing = namedChordVoicing(chord, tuning);
  return voicing ? resolveVoicing(voicing, tuning) : null;
}

export function pitchClassName(pitchClass: number, preferFlats = false): string {
  const sharpNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const flatNames = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const names = preferFlats ? flatNames : sharpNames;
  return names[((pitchClass % 12) + 12) % 12];
}
