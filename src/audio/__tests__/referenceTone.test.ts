import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { AudioContext } from 'react-native-audio-api';

import { disposeReferenceTone, playReferenceTone, playTuningReference, stopReferenceTone } from '../referenceTone';
import { configureAudioSession } from '../session';

jest.mock('expo-device', () => ({ __esModule: true, isDevice: false }));
jest.mock('react-native-audio-api', () => ({ AudioContext: jest.fn(() => mockContext) }));
jest.mock('../session', () => ({ configureAudioSession: jest.fn() }));

function makeOscillator() {
  return {
    type: 'sine',
    frequency: { setValueAtTime: jest.fn() },
    connect: jest.fn(),
    start: jest.fn(),
    stop: jest.fn(),
    disconnect: jest.fn(),
    onEnded: null as (() => void) | null,
  };
}

function makeGain() {
  return {
    gain: {
      setValueAtTime: jest.fn(),
      exponentialRampToValueAtTime: jest.fn(),
    },
    connect: jest.fn(),
    disconnect: jest.fn(),
  };
}

function makeContext() {
  const osc = makeOscillator();
  const gain = makeGain();
  return {
    state: 'suspended',
    currentTime: 10,
    destination: {},
    resume: jest.fn().mockResolvedValue(undefined),
    close: jest.fn().mockResolvedValue(undefined),
    createOscillator: jest.fn(makeOscillator).mockReturnValueOnce(osc),
    createGain: jest.fn(makeGain).mockReturnValueOnce(gain),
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

it('schedules distinct sequential voices and a simultaneous level-normalized chord', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const frequencies = [440, 220, 330, 550];
  const duration = await playTuningReference(frequencies);
  expect(duration).toBeCloseTo(6.3);
  expect(mockContext.createOscillator).toHaveBeenCalledTimes(8);
  const oscillators = mockContext.createOscillator.mock.results.map((result) => result.value);
  const gains = mockContext.createGain.mock.results.map((result) => result.value);
  for (let index = 0; index < 4; index += 1) {
    expect(oscillators[index].frequency.setValueAtTime).toHaveBeenCalledWith(frequencies[index], 10 + index);
    expect(oscillators[index].start).toHaveBeenCalledWith(10 + index);
    expect(oscillators[index + 4].frequency.setValueAtTime).toHaveBeenCalledWith(frequencies[index], 14.25);
    expect(oscillators[index + 4].start).toHaveBeenCalledWith(14.25);
    expect(gains[index + 4].gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(0.15, 14.27);
  }
  stopReferenceTone();
  for (const osc of oscillators) {
    expect(osc.stop).toHaveBeenLastCalledWith();
    expect(osc.disconnect).toHaveBeenCalledTimes(1);
  }
  for (const gain of gains) expect(gain.disconnect).toHaveBeenCalledTimes(1);
});

it('cancels pending playback before native resume completes', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  let finishResume = () => {};
  mockContext.resume.mockImplementationOnce(() => new Promise<void>((resolve) => { finishResume = resolve; }));
  const pending = playTuningReference([110, 220, 330, 440]);
  stopReferenceTone();
  finishResume();
  await pending;
  expect(mockContext.createOscillator).not.toHaveBeenCalled();
});

it('rejects tuning playback safely on iOS simulators', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  jest.replaceProperty(Device, 'isDevice', false);
  await expect(playTuningReference([110, 220, 330, 440])).rejects.toThrow('iOS simulator');
  expect(AudioContext).not.toHaveBeenCalled();
});

it('disconnects completed voices and cancels the old sequence when a single note starts', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await playTuningReference([110, 220, 330, 440]);
  const first = mockContext.osc;
  first.onEnded?.();
  expect(first.disconnect).toHaveBeenCalledTimes(1);
  await playReferenceTone(82.41);
  expect(first.disconnect).toHaveBeenCalledTimes(1);
  expect(mockContext.createOscillator).toHaveBeenCalledTimes(9);
});
