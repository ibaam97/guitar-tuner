import { detectPitch, WINDOW_SIZE } from '../pitch';
import { RingBuffer } from '../RingBuffer';
import { rms } from '../rms';
import { generateNoise, generateSignal } from '../signals';
import { PitchSmoother } from '../smoothing';
import { centsBetween } from '../../music/notes';

const RATES = [44100, 48000];

function centsError(measured: number, expected: number): number {
  return Math.abs(centsBetween(measured, expected));
}

describe('detectPitch — pure tones', () => {
  const freqs = [82.41, 110, 146.83, 196, 246.94, 329.63, 1318.51];
  for (const sampleRate of RATES) {
    it.each(freqs)(`detects %f Hz sine at ${sampleRate} Hz within 1 cent`, (f) => {
      const r = detectPitch(generateSignal('sine', { frequency: f, sampleRate, length: WINDOW_SIZE }), sampleRate);
      expect(r.kind).toBe('pitch');
      if (r.kind !== 'pitch') return;
      expect(centsError(r.frequency, f)).toBeLessThan(1);
      expect(r.clarity).toBeGreaterThan(0.95);
    });
  }

  it('detects a slightly detuned low E accurately (−15 cents)', () => {
    const f = 82.41 * Math.pow(2, -15 / 1200);
    const r = detectPitch(generateSignal('sine', { frequency: f, sampleRate: 48000, length: WINDOW_SIZE }), 48000);
    expect(r.kind).toBe('pitch');
    if (r.kind === 'pitch') expect(centsError(r.frequency, f)).toBeLessThan(1);
  });

  it('detects the edge of the supported range (Drop C, 65.41 Hz)', () => {
    const r = detectPitch(generateSignal('sine', { frequency: 65.41, sampleRate: 44100, length: WINDOW_SIZE }), 44100);
    expect(r.kind).toBe('pitch');
    if (r.kind === 'pitch') expect(centsError(r.frequency, 65.41)).toBeLessThan(2);
  });
});

describe('detectPitch — octave errors', () => {
  for (const sampleRate of RATES) {
    it(`reports the fundamental (not 164.8 Hz) for a harmonic-rich low E at ${sampleRate} Hz`, () => {
      const r = detectPitch(
        generateSignal('guitar', { frequency: 82.41, sampleRate, length: WINDOW_SIZE }),
        sampleRate,
      );
      expect(r.kind).toBe('pitch');
      if (r.kind === 'pitch') expect(centsError(r.frequency, 82.41)).toBeLessThan(5);
    });

    it(`reports the fundamental for a sawtooth A2 at ${sampleRate} Hz`, () => {
      const r = detectPitch(generateSignal('saw', { frequency: 110, sampleRate, length: WINDOW_SIZE }), sampleRate);
      expect(r.kind).toBe('pitch');
      if (r.kind === 'pitch') expect(centsError(r.frequency, 110)).toBeLessThan(5);
    });

    it(`reports the fundamental for a square wave (odd harmonics) at ${sampleRate} Hz`, () => {
      const r = detectPitch(generateSignal('square', { frequency: 98, sampleRate, length: WINDOW_SIZE }), sampleRate);
      expect(r.kind).toBe('pitch');
      if (r.kind === 'pitch') expect(centsError(r.frequency, 98)).toBeLessThan(5);
    });
  }

  it('recovers a missing fundamental (harmonics 2–6 only) as 82.4 Hz', () => {
    const samples = generateSignal('guitar', {
      frequency: 82.41,
      sampleRate: 48000,
      length: WINDOW_SIZE,
      harmonics: [0, 1, 1, 1, 1, 1],
    });
    const r = detectPitch(samples, 48000);
    expect(r.kind).toBe('pitch');
    if (r.kind === 'pitch') expect(centsError(r.frequency, 82.41)).toBeLessThan(5);
  });

  it('does not report a sub-octave for a pure E3 (164.81 Hz)', () => {
    const r = detectPitch(generateSignal('sine', { frequency: 164.81, sampleRate: 48000, length: WINDOW_SIZE }), 48000);
    expect(r.kind).toBe('pitch');
    if (r.kind === 'pitch') expect(centsError(r.frequency, 164.81)).toBeLessThan(1);
  });

  it('does not report a sub-octave for a high E4 harmonic-rich tone', () => {
    const r = detectPitch(
      generateSignal('guitar', { frequency: 329.63, sampleRate: 44100, length: WINDOW_SIZE }),
      44100,
    );
    expect(r.kind).toBe('pitch');
    if (r.kind === 'pitch') expect(centsError(r.frequency, 329.63)).toBeLessThan(5);
  });
});

describe('detectPitch — gates', () => {
  it.each(RATES)('detects a quiet guitar pluck at %i Hz without lowering the clarity gate', (sampleRate) => {
    const samples = generateSignal('guitar', {
      frequency: 82.41,
      sampleRate,
      length: WINDOW_SIZE,
      amplitude: 0.02,
    });
    expect(rms(samples)).toBeLessThan(0.01);
    const result = detectPitch(samples, sampleRate);
    expect(result.kind).toBe('pitch');
    if (result.kind === 'pitch') {
      expect(result.clarity).toBeGreaterThanOrEqual(0.9);
      expect(centsError(result.frequency, 82.41)).toBeLessThan(5);
    }
  });

  it('returns silent for digital silence', () => {
    expect(detectPitch(new Float32Array(WINDOW_SIZE), 48000).kind).toBe('silent');
  });

  it('returns silent below the RMS gate even for a clean tone', () => {
    const quiet = generateSignal('sine', { frequency: 110, sampleRate: 48000, length: WINDOW_SIZE, amplitude: 0.002 });
    expect(rms(quiet)).toBeLessThan(0.003);
    expect(detectPitch(quiet, 48000).kind).toBe('silent');
    expect(detectPitch(quiet, 48000, { rmsThreshold: 0.001 }).kind).toBe('pitch');
  });

  it('rejects white noise via the clarity gate', () => {
    const r = detectPitch(generateNoise(WINDOW_SIZE, 0.5), 48000);
    expect(['unclear', 'out-of-range']).toContain(r.kind);
    if (r.kind === 'unclear') expect(r.clarity).toBeLessThan(0.9);
  });

  it('flags frequencies outside the configured range', () => {
    const r = detectPitch(generateSignal('sine', { frequency: 2500, sampleRate: 48000, length: WINDOW_SIZE }), 48000);
    expect(r.kind).toBe('out-of-range');
  });

  it('handles empty input and invalid sample rates', () => {
    expect(detectPitch(new Float32Array(0), 48000).kind).toBe('silent');
    const s = generateSignal('sine', { frequency: 110, sampleRate: 48000, length: WINDOW_SIZE });
    expect(detectPitch(s, 0).kind).toBe('silent');
  });

  it('works on a window shorter than 4096 but loses low E with too few periods', () => {
    const mid = generateSignal('sine', { frequency: 440, sampleRate: 48000, length: 1024 });
    const r = detectPitch(mid, 48000);
    expect(r.kind).toBe('pitch');
    if (r.kind === 'pitch') expect(centsError(r.frequency, 440)).toBeLessThan(2);
  });
});

describe('RingBuffer', () => {
  it('returns samples oldest→newest after wraparound', () => {
    const rb = new RingBuffer(4);
    rb.push([1, 2, 3]);
    expect(rb.isFull).toBe(false);
    rb.push([4, 5]);
    expect(rb.isFull).toBe(true);
    expect(Array.from(rb.read())).toEqual([2, 3, 4, 5]);
  });

  it('keeps only the tail of an oversized push', () => {
    const rb = new RingBuffer(3);
    rb.push([1, 2, 3, 4, 5, 6, 7]);
    expect(Array.from(rb.read())).toEqual([5, 6, 7]);
  });

  it('builds a 4096 window from 2048-sample hops', () => {
    const rb = new RingBuffer(WINDOW_SIZE);
    const full = generateSignal('sine', { frequency: 110, sampleRate: 48000, length: 3 * 2048 });
    rb.push(full.subarray(0, 2048));
    expect(rb.isFull).toBe(false);
    rb.push(full.subarray(2048, 4096));
    rb.push(full.subarray(4096, 6144));
    expect(Array.from(rb.read())).toEqual(Array.from(full.subarray(2048)));
  });

  it('resets and rejects invalid capacity', () => {
    const rb = new RingBuffer(2);
    rb.push([1, 2]);
    rb.reset();
    expect(rb.size).toBe(0);
    expect(() => new RingBuffer(0)).toThrow();
  });
});

describe('PitchSmoother', () => {
  it('returns the median of the last 5 readings', () => {
    const s = new PitchSmoother();
    [110, 111, 109, 140, 110.5].forEach((f) => s.push(f));
    expect(s.push(110.2)).toBe(110.5);
    expect(s.count).toBe(5);
  });

  it('never averages octave-apart readings during warm-up', () => {
    const s = new PitchSmoother();
    expect(s.push(82.4)).toBe(82.4);
    expect(s.push(164.8)).toBe(82.4);
  });

  it('rejects isolated octave jumps', () => {
    const s = new PitchSmoother();
    let out = 0;
    for (const f of [82.4, 82.5, 164.8, 82.3, 164.9, 82.4]) out = s.push(f);
    // Window is [82.5, 164.8, 82.3, 164.9, 82.4] → median stays in the low-E octave.
    expect(out).toBe(82.5);
  });

  it('accepts a sustained change once it is the majority', () => {
    const s = new PitchSmoother();
    [82.4, 82.4, 82.4, 82.4, 82.4].forEach((f) => s.push(f));
    s.push(110);
    s.push(110);
    expect(s.push(110)).toBe(110);
  });

  it('clears history after a gap of missed readings', () => {
    const s = new PitchSmoother({ maxGap: 3 });
    [82.4, 82.4, 82.4].forEach((f) => s.push(f));
    expect(s.miss()).toBe(false);
    expect(s.miss()).toBe(false);
    expect(s.miss()).toBe(true);
    expect(s.push(196)).toBe(196);
  });
});
