import { getTuning } from '../../music/tunings';
import { expandSequence, isCleanSequenceRun, matchNoteHit, resolvePosition, sequenceCue } from '../noteSequence';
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

  it('alternates demonstrations and replies in four-note phrases, including a short last phrase', () => {
    const cues = Array.from({ length: 14 }, (_, slot) => sequenceCue(slot, 6, 'echo'));
    expect(cues.map((cue) => cue.index)).toEqual([0, 1, 2, 3, 0, 1, 2, 3, 4, 5, 4, 5, 0, 1]);
    expect(cues.filter((cue) => !cue.listening).map((cue) => cue.index)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(sequenceCue(0, 1, 'echo')).toEqual({ index: 0, listening: true });
    expect(sequenceCue(1, 1, 'echo')).toEqual({ index: 0, listening: false });
  });

  it('keeps note demonstrations unscored and click practice playable', () => {
    expect(sequenceCue(5, 4, 'notes')).toEqual({ index: 1, listening: true });
    expect(sequenceCue(5, 4, 'click')).toEqual({ index: 1, listening: false });
    expect(() => sequenceCue(0, 0, 'echo')).toThrow();
    expect(() => sequenceCue(-1, 4, 'echo')).toThrow();
  });
});
