import { parseNote } from '../../music/notes';
import { getTuning } from '../../music/tunings';
import { namedChordVoicing, resolveNamedChord, resolveVoicing } from '../chords';

it('derives chord pitch classes from the selected tuning and fretboard voicing', () => {
  const standard = getTuning('standard');
  const dropD = getTuning('dropD');
  const eMajor = [0, 2, 2, 1, 0, 0];

  expect(resolveVoicing(eMajor, standard)).toEqual([40, 47, 52, 56, 59, 64]);
  expect(resolveNamedChord('E', dropD)?.[0]).toBe(parseNote('D2'));
});

it('adapts six-string chord shapes and exposes the easy F voicing', () => {
  expect(namedChordVoicing('F', getTuning('standard'))).toEqual([null, null, 3, 2, 1, 1]);
  expect(namedChordVoicing('E', getTuning('sevenStandard'))).toHaveLength(7);
  expect(resolveNamedChord('unknown', getTuning('standard'))).toBeNull();
});
