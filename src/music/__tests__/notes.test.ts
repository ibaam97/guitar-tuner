import {
  A4_DEFAULT,
  centsBetween,
  clampA4,
  frequencyToNote,
  midiToFrequency,
  parseNote,
  semitonesFromA4,
} from '../notes';

describe('semitonesFromA4', () => {
  it('is 12 * log2(f / A4)', () => {
    expect(semitonesFromA4(440)).toBe(0);
    expect(semitonesFromA4(880)).toBeCloseTo(12, 10);
    expect(semitonesFromA4(220)).toBeCloseTo(-12, 10);
    expect(semitonesFromA4(442, 442)).toBe(0);
  });
});

describe('frequencyToNote', () => {
  it('maps A4 = 440 Hz to A4 with 0 cents', () => {
    const n = frequencyToNote(440)!;
    expect(n).toMatchObject({ name: 'A', octave: 4, midi: 69 });
    expect(n.cents).toBe(0);
    expect(n.targetHz).toBe(440);
  });

  it.each([
    [82.41, 'E', 2, 40],
    [110.0, 'A', 2, 45],
    [146.83, 'D', 3, 50],
    [196.0, 'G', 3, 55],
    [246.94, 'B', 3, 59],
    [329.63, 'E', 4, 64],
    [261.63, 'C', 4, 60],
    [73.42, 'D', 2, 38],
    [77.78, 'D♯', 2, 39],
  ])('maps %f Hz to %s%i', (f, name, octave, midi) => {
    const n = frequencyToNote(f)!;
    expect(n).toMatchObject({ name, octave, midi });
    expect(Math.abs(n.cents)).toBeLessThan(1);
  });

  it('reports positive cents when sharp and negative when flat', () => {
    const sharp = frequencyToNote(440 * Math.pow(2, 10 / 1200))!;
    expect(sharp.name).toBe('A');
    expect(sharp.cents).toBeCloseTo(10, 6);

    const flat = frequencyToNote(82.41 * Math.pow(2, -23 / 1200))!;
    expect(flat.name).toBe('E');
    expect(flat.cents).toBeCloseTo(-22.96, 1);
  });

  it('rounds to the nearest note around the ±50 cent boundary', () => {
    const justUnder = frequencyToNote(440 * Math.pow(2, 49.9 / 1200))!;
    expect(justUnder.name).toBe('A');
    expect(justUnder.cents).toBeCloseTo(49.9, 6);

    const justOver = frequencyToNote(440 * Math.pow(2, 50.1 / 1200))!;
    expect(justOver.name).toBe('A♯');
    expect(justOver.cents).toBeCloseTo(-49.9, 6);

    const below = frequencyToNote(440 * Math.pow(2, -50.1 / 1200))!;
    expect(below.name).toBe('G♯');
    expect(below.cents).toBeCloseTo(49.9, 6);
  });

  it('keeps cents within [-50, 50] across a sweep', () => {
    for (let f = 40; f < 5000; f *= 1.0037) {
      const n = frequencyToNote(f)!;
      expect(n.cents).toBeGreaterThanOrEqual(-50 - 1e-9);
      expect(n.cents).toBeLessThanOrEqual(50 + 1e-9);
      expect(centsBetween(f, n.targetHz)).toBeCloseTo(n.cents, 6);
    }
  });

  it('respects a custom A4 reference', () => {
    const at432 = frequencyToNote(432, 432)!;
    expect(at432).toMatchObject({ name: 'A', octave: 4 });
    expect(at432.cents).toBe(0);

    // 440 Hz against A4 = 442 is ~7.85 cents flat.
    const vs442 = frequencyToNote(440, 442)!;
    expect(vs442.name).toBe('A');
    expect(vs442.cents).toBeCloseTo(-7.85, 1);

    const at430 = frequencyToNote(430, 430)!;
    const at450 = frequencyToNote(450, 450)!;
    expect(at430.cents).toBe(0);
    expect(at450.cents).toBe(0);
  });

  it('supports flat spelling', () => {
    expect(frequencyToNote(77.78, A4_DEFAULT, true)!.name).toBe('E♭');
  });

  it('handles very low and very high frequencies', () => {
    expect(frequencyToNote(27.5)).toMatchObject({ name: 'A', octave: 0 });
    expect(frequencyToNote(16.35)).toMatchObject({ name: 'C', octave: 0 });
    expect(frequencyToNote(4186.01)).toMatchObject({ name: 'C', octave: 8 });
    expect(frequencyToNote(8.18)).toMatchObject({ name: 'C', octave: -1, midi: 0 });
  });

  it.each([0, -1, -440, NaN, Infinity, -Infinity])('returns null for invalid frequency %p', (f) => {
    expect(frequencyToNote(f)).toBeNull();
  });

  it.each([429.9, 450.1, NaN, 0])('returns null for out-of-range A4 %p', (a4) => {
    expect(frequencyToNote(440, a4)).toBeNull();
  });

  it('distinguishes octaves (no octave confusion in the math)', () => {
    expect(frequencyToNote(82.41)!.octave).toBe(2);
    expect(frequencyToNote(164.81)!.octave).toBe(3);
    expect(frequencyToNote(41.2)!.octave).toBe(1);
    expect(frequencyToNote(164.81)!.name).toBe('E');
  });
});

describe('midiToFrequency / parseNote', () => {
  it('round-trips standard tuning', () => {
    expect(midiToFrequency(parseNote('E2'))).toBeCloseTo(82.407, 3);
    expect(midiToFrequency(parseNote('A2'))).toBeCloseTo(110, 6);
    expect(midiToFrequency(parseNote('E4'))).toBeCloseTo(329.628, 3);
  });

  it('parses accidentals', () => {
    expect(parseNote('F#3')).toBe(54);
    expect(parseNote('Gb3')).toBe(54);
    expect(parseNote('D♯2')).toBe(39);
    expect(parseNote('E♭2')).toBe(39);
  });

  it('rejects malformed notes', () => {
    expect(() => parseNote('H2')).toThrow();
    expect(() => parseNote('E')).toThrow();
  });
});

describe('clampA4', () => {
  it('clamps to 430–450 and defaults non-finite values', () => {
    expect(clampA4(420)).toBe(430);
    expect(clampA4(460)).toBe(450);
    expect(clampA4(441)).toBe(441);
    expect(clampA4(NaN)).toBe(440);
  });
});
