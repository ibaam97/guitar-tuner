import { midiToFrequency } from '../../music/notes';
import { CHORD_WINDOW_SIZE, computeChromagram, matchChord } from '../chromagram';
import { generateSignal } from '../signals';

const RATES = [44100, 48000];
const C_MAJOR_OPEN = [48, 52, 55, 60, 64];
const E_MAJOR_OPEN = [40, 47, 52, 56, 59, 64];

function synthesizeChord(notes: readonly number[], sampleRate: number): Float32Array {
  const result = new Float32Array(CHORD_WINDOW_SIZE);
  for (const midi of notes) {
    const signal = generateSignal('guitar', {
      frequency: midiToFrequency(midi),
      sampleRate,
      length: CHORD_WINDOW_SIZE,
      amplitude: 0.3 / notes.length,
    });
    for (let index = 0; index < result.length; index += 1) result[index] += signal[index];
  }
  return result;
}

describe.each(RATES)('chord chroma at %i Hz', (sampleRate) => {
  it('recognizes an open chord and identifies a missing chord tone', () => {
    const complete = synthesizeChord(C_MAJOR_OPEN, sampleRate);
    const fullMatch = matchChord(complete, sampleRate, C_MAJOR_OPEN);
    expect(fullMatch.clean).toBe(true);

    const missingE = synthesizeChord(C_MAJOR_OPEN.filter((note) => note % 12 !== 4), sampleRate);
    const partialMatch = matchChord(missingE, sampleRate, C_MAJOR_OPEN);
    expect(partialMatch.clean).toBe(false);
    expect(partialMatch.missingPitchClasses).toContain(4);
  });

  it('recognizes an open E major chord across a full six-string voicing', () => {
    const complete = synthesizeChord(E_MAJOR_OPEN, sampleRate);
    expect(matchChord(complete, sampleRate, E_MAJOR_OPEN).clean).toBe(true);
  });

  it('reports low confidence for silence', () => {
    expect(matchChord(new Float32Array(CHORD_WINDOW_SIZE), sampleRate, C_MAJOR_OPEN))
      .toMatchObject({ clean: false, confidenceLow: true });
  });
});

it('rejects invalid analysis window sizes', () => {
  expect(() => computeChromagram(new Float32Array(4096), 48000)).toThrow(/8192/);
});
