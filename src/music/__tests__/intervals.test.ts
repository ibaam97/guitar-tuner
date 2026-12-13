import { chordRootPitchClass, intervalName, notePitchClass } from '../intervals';
import { parseNote } from '../notes';

describe('intervals', () => {
  it('names intervals above a root across octaves', () => {
    const a = notePitchClass('A');
    expect(['A2', 'C3', 'D3', 'E3', 'G3', 'A3'].map((note) => intervalName(parseNote(note), a)))
      .toEqual(['R', 'b3', '4', '5', 'b7', 'R']);
  });

  it('finds chord roots from symbols and labels', () => {
    expect(chordRootPitchClass('Em')).toBe(4);
    expect(chordRootPitchClass('F#m7')).toBe(6);
    expect(chordRootPitchClass('Bb')).toBe(10);
    expect(chordRootPitchClass('E major')).toBe(4);
    expect(chordRootPitchClass('?')).toBeNull();
  });
});
