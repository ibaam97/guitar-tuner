import { centsBetween, midiToFrequency } from '../../music/notes';
import { detectPitch, WINDOW_SIZE } from '../pitch';
import { generateSignal } from '../signals';

describe.each([44100, 48000])('instrument range at %i Hz', (sampleRate) => {
  it.each([23, 28, 30, 35, 36, 55, 76])('detects MIDI %i with correct octave at the A4 limits', (midi) => {
    for (const a4 of [430, 450]) {
      const frequency = midiToFrequency(midi, a4);
      const result = detectPitch(generateSignal('guitar', { frequency, sampleRate, length: WINDOW_SIZE }), sampleRate);
      expect(result.kind).toBe('pitch');
      if (result.kind === 'pitch') expect(Math.abs(centsBetween(result.frequency, frequency))).toBeLessThan(5);
    }
  });
});
