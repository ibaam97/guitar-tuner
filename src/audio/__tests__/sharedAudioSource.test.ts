import type { AudioFrame, AudioSource, FrameListener } from '../AudioSource';
import { SharedAudioSource } from '../MultiplexAudioSource';

it('fans out one underlying stream without restarting capture for additional listeners', async () => {
  const capture = { listener: null as FrameListener | null };
  const start = jest.fn(async (listener: FrameListener) => {
    capture.listener = listener;
  });
  const stop = jest.fn(async () => undefined);
  const source: AudioSource = { kind: 'synthetic', start, stop };
  const shared = new SharedAudioSource(source);
  const tunerListener = jest.fn();
  const practiceListener = jest.fn();

  await shared.start(tunerListener);
  const unsubscribe = shared.subscribe(practiceListener);
  await shared.start(tunerListener);
  const frame: AudioFrame = { samples: new Float32Array([0.2]), sampleRate: 48000 };
  capture.listener?.(frame);

  expect(start).toHaveBeenCalledTimes(1);
  expect(tunerListener).toHaveBeenCalledTimes(1);
  expect(practiceListener).toHaveBeenCalledWith(expect.objectContaining({
    samples: frame.samples,
    sampleRate: frame.sampleRate,
    timeMs: expect.any(Number),
  }));
  unsubscribe();
  await shared.stop();
  expect(stop).toHaveBeenCalledTimes(1);
});
