import { fretFraction } from '../fretSpacing';

describe('fretFraction', () => {
  it('places frets with equal-temperament spacing across a 12-fret board', () => {
    expect(fretFraction(0, 12)).toBe(0);
    expect(fretFraction(12, 12)).toBeCloseTo(1);
    expect(fretFraction(5, 12)).toBeCloseTo(0.502, 2);
    expect(fretFraction(8, 12) - fretFraction(7, 12)).toBeGreaterThan(0.07);
  });
});
