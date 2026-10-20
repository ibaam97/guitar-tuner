import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { AudioContext } from 'react-native-audio-api';

import { disposeReferenceTone, playReferenceTone } from '../referenceTone';
import { configureAudioSession } from '../session';

jest.mock('expo-device', () => ({ __esModule: true, isDevice: false }));
jest.mock('react-native-audio-api', () => ({ AudioContext: jest.fn(() => mockContext) }));
jest.mock('../session', () => ({ configureAudioSession: jest.fn() }));

function makeContext() {
  const osc = {
    type: 'sine',
    frequency: { setValueAtTime: jest.fn() },
    connect: jest.fn(),
    start: jest.fn(),
    stop: jest.fn(),
  };
  const gain = {
    gain: {
      setValueAtTime: jest.fn(),
      exponentialRampToValueAtTime: jest.fn(),
    },
    connect: jest.fn(),
    disconnect: jest.fn(),
  };
  return {
    state: 'suspended',
    currentTime: 10,
    destination: {},
    resume: jest.fn().mockResolvedValue(undefined),
    close: jest.fn().mockResolvedValue(undefined),
    createOscillator: jest.fn(() => osc),
    createGain: jest.fn(() => gain),
    osc,
    gain,
  };
}

let mockContext: ReturnType<typeof makeContext>;

beforeEach(() => {
  jest.clearAllMocks();
  mockContext = makeContext();
});

afterEach(async () => {
  await disposeReferenceTone();
  jest.restoreAllMocks();
});

it('rejects on an iOS simulator before configuring a session or creating an AudioContext', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  jest.replaceProperty(Device, 'isDevice', false);

  await expect(playReferenceTone(110)).rejects.toThrow(
    'Reference tones are unavailable in the iOS simulator. Use a physical device.',
  );
  await expect(playReferenceTone(82.41)).rejects.toThrow('iOS simulator');
  expect(configureAudioSession).not.toHaveBeenCalled();
  expect(AudioContext).not.toHaveBeenCalled();
});

it.each([
  ['ios', true],
  ['android', true],
  ['android', false],
] as const)('preserves native tone playback on %s (physical device: %s)', async (os, isDevice) => {
  jest.replaceProperty(Platform, 'OS', os);
  jest.replaceProperty(Device, 'isDevice', isDevice);
  const context = mockContext;

  await playReferenceTone(110);

  expect(configureAudioSession).toHaveBeenCalledTimes(1);
  expect(context.resume).toHaveBeenCalledTimes(1);
  expect(context.osc.type).toBe('triangle');
  expect(context.osc.frequency.setValueAtTime).toHaveBeenCalledWith(110, 10);
  expect(context.osc.connect).toHaveBeenCalledWith(context.gain);
  expect(context.gain.connect).toHaveBeenCalledWith(context.destination);
  expect(context.osc.start).toHaveBeenCalledWith(10);
  expect(context.osc.stop).toHaveBeenCalledWith(12.05);
});

it('propagates a native resume rejection rather than reporting successful playback', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  jest.replaceProperty(Device, 'isDevice', true);
  const context = mockContext;
  context.resume.mockRejectedValueOnce(new Error('Session unavailable'));

  await expect(playReferenceTone(110)).rejects.toThrow('Session unavailable');
  expect(context.createOscillator).not.toHaveBeenCalled();
});
