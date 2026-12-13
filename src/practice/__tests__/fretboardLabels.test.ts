import { getTuning } from '../../music/tunings';
import { chordShapeMarkers, sequenceRootPitchClass } from '../fretboardLabels';
import type { NoteSequenceDrill } from '../types';

const standard = getTuning('standard');
const dropD = getTuning('dropD');

const sequence = (notes: NoteSequenceDrill['notes'], root?: string): NoteSequenceDrill => ({
  type: 'noteSequence',
  label: 'Test',
  notes,
  loop: true,
  direction: 'up',
  subdivision: 'quarter',
  ...(root ? { root } : {}),
});

describe('sequenceRootPitchClass', () => {
  it('uses the drill root, defaulting to the first note', () => {
    const notes = [
      { note: 'C', octave: 3, string: 5, fret: 3 },
      { note: 'A', octave: 2, string: 6, fret: 5 },
    ];
    expect(sequenceRootPitchClass(sequence(notes), standard)).toBe(0);
    expect(sequenceRootPitchClass(sequence(notes, 'A'), standard)).toBe(9);
  });

  it('follows the root position when the selected tuning changes its pitch', () => {
    const notes = [{ note: 'A', octave: 2, string: 6, fret: 5 }];
    expect(sequenceRootPitchClass(sequence(notes, 'A'), dropD)).toBe(7);
  });
});

describe('chordShapeMarkers', () => {
  it('labels sounding strings of a chord shape with intervals', () => {
    const markers = chordShapeMarkers([null, 0, 2, 2, 1, 0], 'Am', standard);
    expect(markers.map((marker) => [marker.string, marker.label, marker.interval])).toEqual([
      [5, 'A2', 'R'],
      [4, 'E3', '5'],
      [3, 'A3', 'R'],
      [2, 'C4', 'b3'],
      [1, 'E4', '5'],
    ]);
    expect(markers.filter((marker) => marker.root)).toHaveLength(2);
  });
});
