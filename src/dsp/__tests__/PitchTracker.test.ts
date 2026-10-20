import { HOP_SIZE } from '../../audio/AudioSource';
import { centsBetween } from '../../music/notes';
import { MIC_SENSITIVITY, type MicSensitivity } from '../detectionSettings';
import { DEFAULT_PITCH_OPTIONS, WINDOW_SIZE } from '../pitch';
import { PITCH_HOLD_MS, PitchTracker } from '../PitchTracker';
import { rms } from '../rms';
import { generateNoise, generateSignal } from '../signals';

function makeStream(sampleRate: number, sensitivity: MicSensitivity = 'normal', clarityThreshold = 0.9) {
  const tracker = new PitchTracker();
  tracker.configure({ rmsThreshold: MIC_SENSITIVITY[sensitivity].rmsThreshold, clarityThreshold });
  const hopMs = (HOP_SIZE / sampleRate) * 1000;
  let now = 0;
  let phase = 0;
  return {
    tracker,
    hopMs,
    get now() { return now; },
    feed(frequency: number, amplitude = 0.1, noise = 0) {
      const samples = frequency > 0
        ? generateSignal('guitar', { frequency, amplitude, sampleRate, length: HOP_SIZE, phase })
        : new Float32Array(HOP_SIZE);
      phase = (phase + (frequency * HOP_SIZE) / sampleRate) % 1;
      if (noise > 0) {
        const background = generateNoise(HOP_SIZE, noise, Math.round(now) + 1);
        for (let i = 0; i < samples.length; i++) samples[i] += background[i];
      }
      now += hopMs;
      return { frequency: tracker.push(samples, sampleRate, now), rms: rms(samples) };
    },
  };
}

describe.each([44100, 48000])('PitchTracker streaming at %i Hz', (sampleRate) => {
  it.each([
    ['low', 0.006, false],
    ['normal', 0.006, false],
    ['high', 0.006, true],
    ['low', 0.012, false],
    ['normal', 0.012, true],
    ['high', 0.012, true],
  ] as const)('applies %s sensitivity to a pluck with amplitude %f', (sensitivity, amplitude, accepted) => {
    const stream = makeStream(sampleRate, sensitivity);
    for (let i = 0; i < 10; i++) stream.feed(82.41, amplitude);
    expect(stream.tracker.frequency !== null).toBe(accepted);
    if (accepted) expect(Math.abs(centsBetween(stream.tracker.frequency!, 82.41))).toBeLessThan(5);
  });

  it.each(['low', 'normal', 'high'] as const)('rejects silence and white noise with %s sensitivity at 80% clarity', (sensitivity) => {
    const stream = makeStream(sampleRate, sensitivity, 0.8);
    for (let i = 0; i < 20; i++) expect(stream.feed(0).frequency).toBeNull();
    for (let i = 0; i < 20; i++) expect(stream.feed(0, 0, 0.02).frequency).toBeNull();
  });

  it('applies a changed sensitivity live, clearing the old reading only when the gate actually changes', () => {
    const stream = makeStream(sampleRate, 'high');
    const config = { rmsThreshold: MIC_SENSITIVITY.high.rmsThreshold, clarityThreshold: 0.9 };
    for (let i = 0; i < 10; i++) stream.feed(82.41, 0.01);
    expect(stream.tracker.frequency).not.toBeNull();
    stream.tracker.configure(config);
    expect(stream.tracker.frequency).not.toBeNull();
    stream.tracker.configure({ ...config, rmsThreshold: MIC_SENSITIVITY.low.rmsThreshold });
    expect(stream.tracker.frequency).toBeNull();
    for (let i = 0; i < 10; i++) expect(stream.feed(82.41, 0.01).frequency).toBeNull();
    stream.tracker.configure(config);
    for (let i = 0; i < 10; i++) stream.feed(82.41, 0.01);
    expect(stream.tracker.frequency).not.toBeNull();
    stream.tracker.reset();
    for (let i = 0; i < 10; i++) stream.feed(82.41, 0.01);
    expect(stream.tracker.frequency).not.toBeNull();
  });

  it('acquires a quiet low E within 100 ms with 4096 actual samples', () => {
    const stream = makeStream(sampleRate);
    expect(stream.hopMs).toBeLessThan(25);
    const frames = Math.ceil(WINDOW_SIZE / HOP_SIZE);
    for (let i = 0; i < frames - 1; i++) expect(stream.feed(82.41, 0.02).frequency).toBeNull();
    const result = stream.feed(82.41, 0.02);
    expect(result.frequency).not.toBeNull();
    expect(Math.abs(centsBetween(result.frequency!, 82.41))).toBeLessThan(5);
    expect(stream.now).toBeLessThanOrEqual(100);
  });

  it('tracks a decaying low E continuously below the old gate and below the acquisition gate', () => {
    const stream = makeStream(sampleRate);
    let trackedBelowAcquisitionGate = false;
    while (stream.now < 3500) {
      const result = stream.feed(82.41, 0.08 * Math.exp(-stream.now / 1500), 0.0002);
      if (stream.now < 100) continue;
      expect(result.frequency).not.toBeNull();
      expect(Math.abs(centsBetween(result.frequency!, 82.41))).toBeLessThan(5);
      if (result.rms < DEFAULT_PITCH_OPTIONS.rmsThreshold) trackedBelowAcquisitionGate = true;
    }
    expect(trackedBelowAcquisitionGate).toBe(true);
  });

  it('requires the acquisition gate again after the held pitch expires', () => {
    const stream = makeStream(sampleRate);
    for (let i = 0; i < 20; i++) expect(stream.feed(82.41, 0.008).frequency).toBeNull();
    for (let i = 0; i < 20; i++) stream.feed(82.41);
    const quietAt = stream.now;
    while (stream.now - quietAt < PITCH_HOLD_MS + 300) {
      expect(stream.feed(82.41, 0.008).frequency).not.toBeNull();
    }
    const silentAt = stream.now;
    while (stream.now - silentAt < PITCH_HOLD_MS + 150) stream.feed(0);
    expect(stream.tracker.frequency).toBeNull();
    for (let i = 0; i < 20; i++) expect(stream.feed(82.41, 0.008).frequency).toBeNull();
  });

  it.each([-20, 20])('follows a %i-cent tuning change within 150 ms', (cents) => {
    const stream = makeStream(sampleRate);
    for (let i = 0; i < 20; i++) stream.feed(110);
    const target = 110 * 2 ** (cents / 1200);
    const startedAt = stream.now;
    let settled = false;
    while (stream.now - startedAt <= 150) {
      const result = stream.feed(target);
      if (result.frequency !== null && Math.abs(centsBetween(result.frequency, target)) < 1) {
        settled = true;
        break;
      }
    }
    expect(settled).toBe(true);
    expect(stream.now - startedAt).toBeLessThanOrEqual(150);
  });

  it('holds through a brief gap, clears after real silence and reacquires a different string', () => {
    const stream = makeStream(sampleRate);
    for (let i = 0; i < 20; i++) stream.feed(82.41);
    const gapAt = stream.now;
    while (stream.now - gapAt < 500) expect(stream.feed(0).frequency).not.toBeNull();
    while (stream.now - gapAt < PITCH_HOLD_MS + 150) stream.feed(0);
    expect(stream.tracker.frequency).toBeNull();
    const restartedAt = stream.now;
    let result: number | null = null;
    while (stream.now - restartedAt < 150) result = stream.feed(196, 0.02).frequency;
    expect(result).not.toBeNull();
    expect(Math.abs(centsBetween(result!, 196))).toBeLessThan(5);
  });

  it('does not acquire sub-gate tones, noise, or keep a stale pitch alive with noise', () => {
    const stream = makeStream(sampleRate);
    for (let i = 0; i < 15; i++) expect(stream.feed(82.41, 0.003).frequency).toBeNull();
    for (let i = 0; i < 15; i++) expect(stream.feed(0, 0, 0.02).frequency).toBeNull();
    for (let i = 0; i < 20; i++) stream.feed(110);
    expect(stream.tracker.frequency).not.toBeNull();
    const stoppedAt = stream.now;
    while (stream.now - stoppedAt < PITCH_HOLD_MS + 150) stream.feed(0, 0, 0.02);
    expect(stream.tracker.frequency).toBeNull();
  });

  it('drops stale audio and smoothing history when reset for backgrounding or a reference tone', () => {
    const stream = makeStream(sampleRate);
    for (let i = 0; i < 20; i++) stream.feed(82.41);
    stream.tracker.reset();
    expect(stream.tracker.frequency).toBeNull();
    for (let i = 0; i < Math.ceil(WINDOW_SIZE / HOP_SIZE) - 1; i++) {
      expect(stream.feed(196).frequency).toBeNull();
    }
    expect(Math.abs(centsBetween(stream.feed(196).frequency!, 196))).toBeLessThan(5);
  });
});

it('discards mixed-rate samples after an input route change', () => {
  const tracker = new PitchTracker();
  tracker.push(generateSignal('sine', { frequency: 110, sampleRate: 48000, length: WINDOW_SIZE }), 48000, 100);
  expect(tracker.frequency).not.toBeNull();
  expect(tracker.push(new Float32Array(HOP_SIZE), 44100, 125)).toBeNull();
  const next = tracker.push(
    generateSignal('guitar', { frequency: 196, sampleRate: 44100, length: WINDOW_SIZE }),
    44100,
    225,
  );
  expect(Math.abs(centsBetween(next!, 196))).toBeLessThan(5);
});
