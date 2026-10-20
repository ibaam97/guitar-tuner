import { AudioManager, AudioRecorder } from 'react-native-audio-api';

import { HOP_SIZE, PREFERRED_SAMPLE_RATE } from '../AudioSource';
import { MicAudioSource } from '../MicAudioSource';

type ReadyEvent = {
  buffer: { sampleRate: number; getChannelData: (channel: number) => Float32Array };
};

const mockRecorder = {
  onAudioReady: jest.fn((_options: object, _callback: (event: ReadyEvent) => void) => ({ status: 'success' })),
  onError: jest.fn(),
  clearOnAudioReady: jest.fn(),
  clearOnError: jest.fn(),
  start: jest.fn().mockResolvedValue({ status: 'success' }),
  stop: jest.fn().mockResolvedValue({ status: 'success' }),
  isRecording: jest.fn(() => true),
};

jest.mock('react-native-audio-api', () => ({
  AudioRecorder: jest.fn(() => mockRecorder),
  AudioManager: { setAudioSessionActivity: jest.fn().mockResolvedValue(true) },
}));
jest.mock('../session', () => ({ configureAudioSession: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
});

it('requests low-latency mono PCM and forwards the actual sample rate without restarting the mic', async () => {
  const source = new MicAudioSource();
  const onFrame = jest.fn();
  await source.start(onFrame);
  await source.start(onFrame);

  expect(AudioRecorder).toHaveBeenCalledTimes(1);
  expect(mockRecorder.start).toHaveBeenCalledTimes(1);
  expect(mockRecorder.onAudioReady).toHaveBeenCalledTimes(1);
  const [options, onReady] = mockRecorder.onAudioReady.mock.calls[0];
  expect(options).toEqual({ sampleRate: PREFERRED_SAMPLE_RATE, bufferLength: 1024, channelCount: 1 });
  expect(HOP_SIZE).toBe(1024);

  const samples = new Float32Array(HOP_SIZE);
  onReady({ buffer: { sampleRate: 44100, getChannelData: () => samples } });
  onReady({ buffer: { sampleRate: 48000, getChannelData: () => samples } });
  expect(onFrame.mock.calls).toEqual([
    [{ samples, sampleRate: 44100 }],
    [{ samples, sampleRate: 48000 }],
  ]);
  expect(mockRecorder.stop).not.toHaveBeenCalled();
  await source.stop();
});

it('clears callbacks and stops the native stream before deactivating the session', async () => {
  const source = new MicAudioSource();
  await source.start(jest.fn());
  await source.stop();
  expect(mockRecorder.clearOnAudioReady).toHaveBeenCalledTimes(1);
  expect(mockRecorder.clearOnError).toHaveBeenCalledTimes(1);
  expect(mockRecorder.stop).toHaveBeenCalledTimes(1);
  expect(AudioManager.setAudioSessionActivity).toHaveBeenLastCalledWith(false);
  expect(mockRecorder.stop.mock.invocationCallOrder[0]).toBeLessThan(
    jest.mocked(AudioManager.setAudioSessionActivity).mock.invocationCallOrder[1],
  );
});
