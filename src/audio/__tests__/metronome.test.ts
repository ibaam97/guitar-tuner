import { AudioContext } from 'react-native-audio-api';

import { MetronomePlayer, type MetronomeBeat } from '../metronome';
import { configureAudioSession } from '../session';
import { isMicWindowMuted, muteMicWindow } from '../micInputGate';

jest.mock('expo-device', () => ({ __esModule: true, isDevice: false }));
jest.mock('react-native-audio-api', () => ({ AudioContext: jest.fn(() => mockContext) }));
jest.mock('../session', () => ({ configureAudioSession: jest.fn() }));

const mockContext = {
  state: 'running',
  get currentTime() { return performance.now() / 1000; },
  destination: {},
  createOscillator: jest.fn(() => ({
    type: 'sine',
    frequency: { setValueAtTime: jest.fn() },
    connect: jest.fn(),
    start: jest.fn(),
    stop: jest.fn(),
    disconnect: jest.fn(),
    onEnded: null as (() => void) | null,
  })),
  createGain: jest.fn(() => ({
    gain: { setValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn() },
    connect: jest.fn(),
    disconnect: jest.fn(),
  })),
};

describe('MetronomePlayer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  it('keeps beat timing on the JS clock without opening an audio context', async () => {
    const player = new MetronomePlayer(false);
    const beats: MetronomeBeat[] = [];
    await player.start(120, (beat) => beats.push(beat));
    jest.advanceTimersByTime(1700);
    player.stop();

    expect(AudioContext).not.toHaveBeenCalled();
    expect(configureAudioSession).not.toHaveBeenCalled();
    expect(beats.map((beat) => beat.index)).toEqual([0, 1, 2, 3]);
    expect(beats[1].atMs - beats[0].atMs).toBeCloseTo(500, 0);
    expect(player.getNextScheduledBeat()).toBeNull();
  });

  it('schedules guide pitches on the audio clock, clicks on replies, and cancels all voices on stop', async () => {
    const player = new MetronomePlayer(true);
    const onBeat = jest.fn();
    await player.start(120, onBeat, 1, (slot) => slot < 2 ? 110 : null);
    jest.advanceTimersByTime(1200);
    const voices = mockContext.createOscillator.mock.results.map((result) => result.value);
    expect(voices.map((voice) => voice.frequency.setValueAtTime.mock.calls[0])).toEqual([
      [110, 0.1], [110, 0.6], [1320, 1.1],
    ]);
    expect(voices[0].stop).toHaveBeenNthCalledWith(1, expect.closeTo(0.46));
    player.stop();
    const beatsBeforeStop = onBeat.mock.calls.length;
    jest.advanceTimersByTime(2000);
    expect(onBeat).toHaveBeenCalledTimes(beatsBeforeStop);
    for (const voice of voices) {
      expect(voice.stop).toHaveBeenLastCalledWith();
      expect(voice.disconnect).toHaveBeenCalledTimes(1);
    }
  });

  it('gates guide-note bleed but releases cancelled windows after the decay tail', async () => {
    const player = new MetronomePlayer(true);
    await player.start(120, jest.fn(), 1, () => 110);
    jest.advanceTimersByTime(150);
    expect(isMicWindowMuted(150)).toBe(true);
    muteMicWindow(400, 450);
    player.stop();
    expect(isMicWindowMuted(180)).toBe(true);
    expect(isMicWindowMuted(250)).toBe(false);
    expect(isMicWindowMuted(425)).toBe(true);
  });
});
