import { getStrings, getTuning } from '../../music/tunings';
import { tuningPlayback } from '../tuningPlayback';

it.each(['standard', 'bassFive', 'eightStandard', 'ukuleleHighG', 'banjoOpenG'])(
  'plays %s in physical order followed by all targets together',
  (id) => {
    const frequencies = getStrings(getTuning(id), 442).map((string) => string.frequency);
    const plan = tuningPlayback(frequencies);
    const count = frequencies.length;
    expect(plan.notes).toHaveLength(count * 2);
    expect(plan.notes.slice(0, count).map((note) => note.frequency)).toEqual(frequencies);
    expect(plan.notes.slice(0, count).map((note) => note.startSeconds)).toEqual(frequencies.map((_, index) => index));
    const chord = plan.notes.slice(count);
    expect(chord.map((note) => note.frequency)).toEqual(frequencies);
    expect(new Set(chord.map((note) => note.startSeconds)).size).toBe(1);
    expect(chord[0].startSeconds).toBeGreaterThan(plan.notes[count - 1].startSeconds + plan.notes[count - 1].durationSeconds);
    expect(chord.reduce((total, note) => total + note.gain, 0)).toBeCloseTo(0.6);
    expect(plan.durationSeconds).toBeGreaterThan(chord[0].startSeconds + chord[0].durationSeconds);
  },
);

it.each([[], [110, 220, 330], Array(9).fill(110), [110, 220, NaN, 440], [0, 220, 330, 440], [110, 220, Infinity, 440]])(
  'rejects invalid playback input %j',
  (...frequencies) => {
    expect(() => tuningPlayback(frequencies)).toThrow();
  },
);
