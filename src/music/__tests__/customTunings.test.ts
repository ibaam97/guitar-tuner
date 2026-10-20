import {
  duplicateName, formatNote, nextCustomId, restoreCustomTunings, standardForCount,
  tensionWarnings, type TuningDraft, validateCustomTuning,
} from '../customTunings';
import { getStrings, getTuning, TUNINGS } from '../tunings';
import { midiToFrequency, parseNote } from '../notes';

const draft: TuningDraft = { name: 'My tuning', instrument: 'guitar', notes: getTuning('standard').notes };

it.each([4, 5, 6, 7, 8])('validates %i targets and stores notes rather than frequencies', (count) => {
  const result = validateCustomTuning({ ...draft, notes: standardForCount(count) }, TUNINGS);
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.error);
  expect(result.value.notes).toHaveLength(count);
  const strings = getStrings({ ...result.value, id: 'custom-1' }, 442);
  for (let i = 0; i < count; i++) {
    expect(typeof result.value.notes[i]).toBe('string');
    expect(strings[i].frequency).toBeCloseTo(midiToFrequency(parseNote(result.value.notes[i]), 442), 6);
    expect(strings[i].stringNumber).toBe(count - i);
  }
});

it.each(['', '   ', 'STANDARD', ' Drop D '])('requires a unique, nonblank name: %j', (name) => {
  expect(validateCustomTuning({ ...draft, name }, TUNINGS).ok).toBe(false);
});

it('trims names and recognises enharmonic notes with octave changes', () => {
  const result = validateCustomTuning({
    ...draft, name: '  My tuning  ', notes: ['B#0', 'Db2', 'F♯3', 'Cb5'],
  }, TUNINGS);
  expect(result).toEqual({
    ok: true, value: { name: 'My tuning', instrument: 'guitar', notes: ['C1', 'C♯2', 'F♯3', 'B4'], preferFlats: false },
  });
  expect(formatNote(24)).toBe('C1');
});

it.each([
  ['E2', 'A2', 'D3'],
  Array(9).fill('E2'),
  ['E2', '', 'D3', 'G3'],
  ['E2', 'H2', 'D3', 'G3'],
  ['E2', 'A', 'D3', 'G3'],
  ['Bb0', 'A1', 'D2', 'G2'],
  ['E2', 'A2', 'D3', 'F5'],
])('rejects missing, malformed or out-of-range targets %j', (notes) => {
  expect(validateCustomTuning({ ...draft, notes }, TUNINGS).ok).toBe(false);
});

it('accepts the exact B0-E5 boundaries and retains physical re-entrant order', () => {
  expect(validateCustomTuning({ ...draft, notes: ['B0', 'E2', 'G3', 'E5'] }, TUNINGS).ok).toBe(true);
  const ukulele = getTuning('ukuleleHighG');
  const result = validateCustomTuning({ ...ukulele, name: 'My uke' }, TUNINGS);
  expect(result.ok).toBe(true);
  if (result.ok) expect(result.value.notes).toEqual(['G4', 'C4', 'E4', 'A4']);
});

it('warns only beyond three semitones using the instrument-specific standard', () => {
  expect(tensionWarnings(['C#2', 'A2', 'D3', 'G3', 'B3', 'E4'])).toEqual([]);
  expect(tensionWarnings(['C2', 'A2', 'D3', 'G3', 'B3', 'E4'])).toHaveLength(1);
  expect(tensionWarnings(['E2', 'A2', 'D3', 'G3', 'B3', 'G#4'])).toHaveLength(1);
  expect(tensionWarnings(getTuning('bassFive').notes, 'bass')).toEqual([]);
  expect(tensionWarnings(getTuning('banjoOpenG').notes, 'banjo')).toEqual([]);
  expect(tensionWarnings(getTuning('violinStandard').notes, 'violin')).toEqual([]);
  expect(validateCustomTuning({ ...draft, notes: ['C2', 'A2', 'D3', 'G3', 'B3', 'E4'] }, TUNINGS).ok).toBe(true);
});

it('allocates unique custom IDs and copy names without changing built-ins', () => {
  const custom = { ...getTuning('standard'), id: 'custom-1' as const, name: 'Standard copy' };
  expect(nextCustomId([custom])).toBe('custom-2');
  expect(duplicateName('Standard', [...TUNINGS, custom])).toBe('Standard copy 2');
  expect(duplicateName('a'.repeat(40), TUNINGS).length).toBe(40);
});

it('restores only valid, unique entries and logs rejected saved data', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  const custom = { ...draft, id: 'custom-1' };
  expect(restoreCustomTunings([
    custom, custom, { ...custom, id: 'standard' }, { ...custom, id: 'custom-2', notes: [2] },
    { ...custom, id: 'custom-3', name: 'Standard' }, { ...custom, id: 'custom-4', instrument: 'piano' },
  ], TUNINGS)).toHaveLength(1);
  expect(warn).toHaveBeenCalledTimes(5);
  warn.mockRestore();
});
