import { chordRootPitchClass, intervalName, notePitchClass } from '../music/intervals';
import { midiToName, midiToOctave, parseNote } from '../music/notes';
import type { TuningPreset } from '../music/tunings';
import { adaptVoicing } from './chords';
import { resolvePosition } from './noteSequence';
import type { FretboardPosition, NoteSequenceDrill } from './types';

export interface LabeledPosition extends FretboardPosition {
  label: string;
  interval?: string;
  root?: boolean;
}

const mod12 = (value: number) => ((value % 12) + 12) % 12;

/**
 * Root pitch class for a sequence in the selected tuning. The drill's root is written for the
 * notated (standard) pitches, so it follows the first position spelled with that root.
 */
export function sequenceRootPitchClass(drill: NoteSequenceDrill, tuning: TuningPreset): number | null {
  const first = drill.notes[0];
  if (!first) return null;
  const rootPitchClass = notePitchClass(drill.root ?? first.note);
  const anchor = drill.notes.find((position) => notePitchClass(position.note) === rootPitchClass) ?? first;
  try {
    const resolvedMidi = resolvePosition(anchor, tuning, 440).midi;
    const notatedMidi = parseNote(`${anchor.note}${anchor.octave}`);
    return mod12(rootPitchClass + resolvedMidi - notatedMidi);
  } catch {
    return null;
  }
}

/** Fretboard markers for a chord voicing listed from the lowest string to the highest. */
export function chordShapeMarkers(
  voicing: readonly (number | null)[],
  chord: string,
  tuning: TuningPreset,
): LabeledPosition[] {
  const adapted = adaptVoicing(voicing, tuning.notes.length);
  if (!adapted) return [];
  const rootPitchClass = chordRootPitchClass(chord);
  return adapted.flatMap((fret, index) => {
    if (fret === null) return [];
    const midi = parseNote(tuning.notes[index]) + fret;
    const interval = rootPitchClass === null ? undefined : intervalName(midi, rootPitchClass);
    const note = midiToName(midi, tuning.preferFlats);
    return [{
      note,
      octave: midiToOctave(midi),
      string: tuning.notes.length - index,
      fret,
      label: `${note}${midiToOctave(midi)}`,
      interval,
      root: interval === 'R',
    }];
  });
}
