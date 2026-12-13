import { rms } from '../../dsp/rms';
import { SyntheticAudioSource } from '../SyntheticAudioSource';

describe('SyntheticAudioSource', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('plays scheduled multi-note chords through its single frame stream', async () => {
    const source = new SyntheticAudioSource({ frequency: 0, waveform: 'guitar', amplitude: 0.4 });
    const frames: Float32Array[] = [];
    source.playChord([82.41, 123.47, 164.81], performance.now() + 30, 80);
    await source.start((frame) => frames.push(frame.samples));

    jest.advanceTimersByTime(140);
    await source.stop();

    expect(frames.some((samples) => rms(samples) > 0.003)).toBe(true);
    expect(frames.some((samples) => rms(samples) === 0)).toBe(true);
  });

  it('plays looped notes at the requested tempo and supports explicit silence', async () => {
    const source = new SyntheticAudioSource({ frequency: 0, waveform: 'guitar', amplitude: 0.4 });
    const frames: Float32Array[] = [];
    source.playNoteSequence([110, 220], 60, 0, performance.now() + 30, 1, true);
    await source.start((frame) => frames.push(frame.samples));

    jest.advanceTimersByTime(500);
    source.silence();
    jest.advanceTimersByTime(60);
    await source.stop();

    expect(frames.some((samples) => rms(samples) > 0.003)).toBe(true);
    expect(frames.slice(-2).every((samples) => rms(samples) === 0)).toBe(true);
  });

  it('keeps phase continuous while generating scheduled single-note frames', async () => {
    const source = new SyntheticAudioSource({ frequency: 0, waveform: 'sine', amplitude: 0.4 });
    const frames: Float32Array[] = [];
    source.playNoteSequence([1000], 60, 0, performance.now() + 30, 1, true);
    await source.start((frame) => frames.push(frame.samples));

    jest.advanceTimersByTime(140);
    await source.stop();

    const activeFrames = frames.filter((samples) => rms(samples) > 0.003);
    expect(activeFrames.length).toBeGreaterThan(2);
    expect(activeFrames[0][0]).toBeCloseTo(0);
    expect(Math.abs(activeFrames[1][0])).toBeGreaterThan(0.1);
  });
});
