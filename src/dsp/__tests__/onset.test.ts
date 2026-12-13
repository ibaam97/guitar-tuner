import { OnsetDetector } from '../onset';
import { generateSignal } from '../signals';

describe.each([44100, 48000])('energy onset detection at %i Hz', (sampleRate) => {
  it('detects plucks after silence and does not repeat on sustained energy', () => {
    const detector = new OnsetDetector();
    const hop = 1024;
    const frequency = 110;
    const tone = generateSignal('guitar', {
      frequency,
      sampleRate,
      length: hop,
      amplitude: 0.08,
    });
    const nextPhase = ((hop * frequency) / sampleRate) % 1;
    const continuedTone = generateSignal('guitar', {
      frequency,
      sampleRate,
      length: hop,
      amplitude: 0.08,
      phase: nextPhase,
    });
    const silence = new Float32Array(hop);

    expect(detector.push(silence, 0)).toBeNull();
    expect(detector.push(tone, 21)?.atMs).toBe(21);
    expect(detector.push(continuedTone, 42)).toBeNull();
    detector.push(silence, 63);
    detector.push(silence, 84);
    expect(detector.push(tone, 126)?.atMs).toBe(126);
  });
});
