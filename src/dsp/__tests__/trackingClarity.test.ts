import { DEFAULT_PITCH_OPTIONS, detectPitch, WINDOW_SIZE } from '../pitch';
import { PitchTracker } from '../PitchTracker';
import { generateNoise, generateSignal } from '../signals';

it.each([44100, 48000])('applies the selected clarity gate to actual MPM output at %i Hz', (sampleRate) => {
  const samples = generateSignal('guitar', { frequency: 110, sampleRate, length: WINDOW_SIZE, amplitude: 0.4 });
  const noise = generateNoise(WINDOW_SIZE, 0.06);
  for (let i = 0; i < samples.length; i++) samples[i] += noise[i];
  const result = detectPitch(samples, sampleRate, { clarityThreshold: 0.8 });
  expect(result.kind).toBe('pitch');
  if (result.kind !== 'pitch') throw new Error('The noisy test tone must have measurable pitch clarity');
  expect(result.clarity).toBeGreaterThan(0.8);
  expect(result.clarity).toBeLessThan(0.99);

  const tracker = new PitchTracker();
  tracker.configure({ rmsThreshold: DEFAULT_PITCH_OPTIONS.rmsThreshold, clarityThreshold: 0.8 });
  expect(tracker.push(samples, sampleRate, 100)).not.toBeNull();
  tracker.configure({ rmsThreshold: DEFAULT_PITCH_OPTIONS.rmsThreshold, clarityThreshold: 0.99 });
  expect(tracker.frequency).toBeNull();
  expect(tracker.push(samples, sampleRate, 200)).toBeNull();
  tracker.configure({ rmsThreshold: DEFAULT_PITCH_OPTIONS.rmsThreshold, clarityThreshold: 0.8 });
  expect(tracker.push(samples, sampleRate, 300)).not.toBeNull();
});
