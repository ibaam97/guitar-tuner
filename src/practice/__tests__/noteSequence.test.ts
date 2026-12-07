import { getTuning } from '../../music/tunings';
import { expandSequence, isCleanSequenceRun, matchNoteHit, resolvePosition } from '../noteSequence';
import type { NoteHit } from '../noteSequence';
import type { NoteSequenceDrill } from '../types';

const drill: NoteSequenceDrill = {
  type: 'noteSequence',
  label: 'Scale',
  notes: [
    { note: 'A', octave: 2, string: 6, fret: 5 },
    { note: 'C', octave: 3, string: 6, fret: 8 },
  ],
  loop: true,
  direction: 'up-and-down',
  subdivision: 'eighth',
};

describe('note sequence matching', () => {
  it('resolves fretted positions using the selected instrument tuning', () => {
    expect(resolvePosition(drill.notes[0], getTuning('standard'), 440))
      .toMatchObject({ midi: 45, displayNote: 'A', displayOctave: 2 });
    expect(resolvePosition(drill.notes[0], getTuning('dStandard'), 440))
      .toMatchObject({ midi: 43, displayNote: 'G', displayOctave: 2 });
  });

  it('expands directions without duplicating turning points', () => {
    expect(expandSequence(drill).map((position) => position.fret)).toEqual([5, 8, 5]);
  });

  it('accepts in-tune notes, accounts for calibration, and rejects octave errors', () => {
    expect(matchNoteHit(110, 110, 170, 100, 70).hit).toBe(true);
    expect(matchNoteHit(220, 110, 170, 100, 70).hit).toBe(false);
  });

  it('requires all notes and average timing under the clean-run threshold', () => {
    const hits: NoteHit[] = [
      { hit: true, centsOff: 2, timingErrorMs: -10 },
      { hit: true, centsOff: -3, timingErrorMs: 20 },
    ];
    expect(isCleanSequenceRun(hits)).toBe(true);
    expect(isCleanSequenceRun([{ ...hits[0], timingErrorMs: 40 }])).toBe(false);
    expect(isCleanSequenceRun([{ ...hits[0], hit: false }])).toBe(false);
  });
});
