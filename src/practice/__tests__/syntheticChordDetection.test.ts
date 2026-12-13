import { CHORD_WINDOW_SIZE, matchChord } from '../../dsp/chromagram';
import { OnsetDetector } from '../../dsp/onset';
import { RingBuffer } from '../../dsp/RingBuffer';
import { SyntheticAudioSource } from '../../audio/SyntheticAudioSource';

describe('synthetic chord detection', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('matches a scheduled six-string E-major strum after the rolling window fills', async () => {
    const source = new SyntheticAudioSource();
    const samples = new RingBuffer(CHORD_WINDOW_SIZE);
    const detector = new OnsetDetector();
    const matches: ReturnType<typeof matchChord>[] = [];
    let pending = false;
    source.playChord([82.41, 123.47, 164.81, 207.65, 246.94, 329.63], performance.now() + 200);
    await source.start((frame) => {
      samples.push(frame.samples);
      if (detector.push(frame.samples, frame.timeMs ?? performance.now())) {
        samples.reset();
        samples.push(frame.samples);
        pending = true;
      }
      if (pending && samples.isFull) {
        pending = false;
        matches.push(matchChord(samples.read(), frame.sampleRate, [40, 47, 52, 56, 59, 64]));
      }
    });

    jest.advanceTimersByTime(450);
    await source.stop();

    expect(matches[0]?.clean).toBe(true);
  });
});
