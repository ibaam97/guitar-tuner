import { computeReading, InTuneTrigger, sameDisplay } from '../reading';
import { getStrings, getTuning } from '../tunings';

const standard = getStrings(getTuning('standard'), 440);
const base = { a4: 440, chromatic: false, strings: standard, lockedString: null };

describe('computeReading', () => {
  it('targets the closest string in preset mode', () => {
    const r = computeReading(111, base)!;
    expect(r).toMatchObject({ noteName: 'A', octave: 2, stringIndex: 1, inTune: false });
    expect(r.cents).toBeCloseTo(15.67, 1);
  });

  it('marks within ±5 cents as in tune', () => {
    expect(computeReading(110.3, base)!.inTune).toBe(true);
    expect(computeReading(110 * Math.pow(2, -5.5 / 1200), base)!.inTune).toBe(false);
  });

  it('measures against a locked string', () => {
    const r = computeReading(110, { ...base, lockedString: 0 })!;
    expect(r.stringIndex).toBe(0);
    expect(r.noteName).toBe('E');
    expect(r.cents).toBeCloseTo(500, 0);
  });

  it('uses the nearest chromatic note when chromatic mode is on', () => {
    const r = computeReading(123.47, { ...base, chromatic: true })!;
    expect(r).toMatchObject({ noteName: 'B', octave: 2, stringIndex: null });
    expect(Math.abs(r.cents)).toBeLessThan(1);
  });

  it('applies the A4 reference in chromatic mode', () => {
    const r = computeReading(110, { ...base, chromatic: true, a4: 442 })!;
    expect(r.noteName).toBe('A');
    expect(r.cents).toBeCloseTo(-7.85, 1);
  });

  it('returns null for invalid frequencies', () => {
    expect(computeReading(0, base)).toBeNull();
    expect(computeReading(NaN, { ...base, chromatic: true })).toBeNull();
  });
});

describe('sameDisplay', () => {
  it('updates the in-tune colour even when frequency and cents round to the same text', () => {
    const inside = computeReading(110 * Math.pow(2, 4.99 / 1200), base);
    const outside = computeReading(110 * Math.pow(2, 5.01 / 1200), base);
    expect(inside?.inTune).toBe(true);
    expect(outside?.inTune).toBe(false);
    expect(sameDisplay(inside, outside)).toBe(false);
  });

  it('ignores sub-cent / sub-0.1 Hz differences', () => {
    const a = computeReading(110.0, base);
    const b = computeReading(110.001, base);
    expect(sameDisplay(a, b)).toBe(true);
    expect(sameDisplay(a, computeReading(111, base))).toBe(false);
    expect(sameDisplay(a, null)).toBe(false);
    expect(sameDisplay(null, null)).toBe(true);
  });
});

describe('InTuneTrigger', () => {
  it('fires once on entering and re-arms after leaving the hysteresis band', () => {
    const t = new InTuneTrigger(5, 8);
    expect(t.update(20, 'A2')).toBe(false);
    expect(t.update(4, 'A2')).toBe(true);
    expect(t.update(-3, 'A2')).toBe(false);
    expect(t.update(7, 'A2')).toBe(false); // inside hysteresis, still "in"
    expect(t.update(4, 'A2')).toBe(false);
    expect(t.update(12, 'A2')).toBe(false);
    expect(t.update(2, 'A2')).toBe(true);
  });

  it('re-arms when the target changes', () => {
    const t = new InTuneTrigger();
    expect(t.update(1, 'A2')).toBe(true);
    expect(t.update(1, 'D3')).toBe(true);
  });
});
