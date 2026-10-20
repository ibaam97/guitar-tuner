import { findClosestString, matchString } from '../stringMatch';
import { getStrings, getTuning, INSTRUMENTS, TUNINGS } from '../tunings';
import { A4_MAX, A4_MIN, parseNote } from '../notes';

const standard = getStrings(getTuning('standard'), 440);

describe('tunings', () => {
  it('retains the original preset IDs and defines 4-8 targets for every instrument', () => {
    expect(TUNINGS.slice(0, 6).map((t) => t.id)).toEqual([
      'standard',
      'dropD',
      'dadgad',
      'openG',
      'openD',
      'halfStepDown',
    ]);
    expect(new Set(TUNINGS.map((t) => t.id)).size).toBe(TUNINGS.length);
    expect(new Set(TUNINGS.map((t) => t.name.toLowerCase())).size).toBe(TUNINGS.length);
    for (const t of TUNINGS) {
      expect(t.notes.length).toBeGreaterThanOrEqual(4);
      expect(t.notes.length).toBeLessThanOrEqual(8);
      for (const note of t.notes) {
        expect(parseNote(note)).toBeGreaterThanOrEqual(23);
        expect(parseNote(note)).toBeLessThanOrEqual(76);
      }
    }
    for (const instrument of INSTRUMENTS) expect(TUNINGS.some((t) => t.instrument === instrument.id)).toBe(true);
  });

  it('computes standard tuning frequencies', () => {
    const hz = standard.map((s) => s.frequency);
    [82.41, 110.0, 146.83, 196.0, 246.94, 329.63].forEach((f, i) => expect(hz[i]).toBeCloseTo(f, 1));
    expect(standard.map((s) => s.stringNumber)).toEqual([6, 5, 4, 3, 2, 1]);
  });

  it.each([
    ['dropD', 'D A D G B E'],
    ['dadgad', 'D A D G A D'],
    ['openG', 'D G D G B D'],
    ['openD', 'D A D F♯ A D'],
    ['halfStepDown', 'E♭ A♭ D♭ G♭ B♭ E♭'],
    ['dropC', 'C G C F A D'],
    ['dropCSharp', 'C♯ G♯ C♯ F♯ A♯ D♯'],
    ['dropB', 'B F♯ B E G♯ C♯'],
    ['dStandard', 'D G C F A D'],
    ['cSharpStandard', 'C♯ F♯ B E G♯ C♯'],
    ['cStandard', 'C F B♭ E♭ G C'],
    ['doubleDropD', 'D A D G B D'],
    ['openC', 'C G C G C E'],
    ['openE', 'E B E G♯ B E'],
    ['openA', 'E A E A C♯ E'],
  ])('labels %s as %s', (id, labels) => {
    expect(
      getStrings(getTuning(id), 440)
        .map((s) => s.name)
        .join(' '),
    ).toBe(labels);
  });

  it('drops the low string to D2 (73.42 Hz) in Drop D', () => {
    expect(getStrings(getTuning('dropD'), 440)[0].frequency).toBeCloseTo(73.42, 2);
  });

  it('scales with A4', () => {
    expect(getStrings(getTuning('standard'), 442)[1].frequency).toBeCloseTo(110.5, 6);
  });

  it('falls back to standard for unknown ids', () => {
    expect(getTuning('nope').id).toBe('standard');
  });
});

describe('findClosestString', () => {
  it.each(['bassStandard', 'bassFive', 'bassSix', 'sevenStandard', 'eightStandard',
    'ukuleleHighG', 'ukuleleLowG', 'ukuleleBaritone', 'violinStandard', 'violaStandard',
    'celloStandard', 'mandolinStandard', 'banjoOpenG'])('matches all physical target positions in %s at the A4 limits', (id) => {
    for (const a4 of [A4_MIN, A4_MAX]) {
      const strings = getStrings(getTuning(id), a4);
      expect(strings.map((s) => s.stringNumber)).toEqual(strings.map((_, i) => strings.length - i));
      for (const string of strings) {
        const match = findClosestString(string.frequency * 1.001, strings)!;
        expect(match.string.index).toBe(string.index);
        expect(match.cents).toBeCloseTo(1.73, 1);
      }
      const locked = matchString(strings[0].frequency, strings, strings.length - 1)!;
      expect(locked.string.index).toBe(strings.length - 1);
    }
  });

  it.each([
    [82.0, 0],
    [112, 1],
    [150, 2],
    [190, 3],
    [250, 4],
    [335, 5],
  ])('%f Hz → string index %i', (f, idx) => {
    expect(findClosestString(f, standard)!.string.index).toBe(idx);
  });

  it('uses log distance at the boundary between adjacent strings', () => {
    // Geometric midpoint between E2 and A2 — just above goes to A, just below to E.
    const mid = Math.sqrt(standard[0].frequency * standard[1].frequency);
    expect(findClosestString(mid * 1.001, standard)!.string.index).toBe(1);
    expect(findClosestString(mid * 0.999, standard)!.string.index).toBe(0);
  });

  it('reports large cents values when far from any string', () => {
    const m = findClosestString(65, standard)!;
    expect(m.string.index).toBe(0);
    expect(m.cents).toBeLessThan(-400);
  });

  it('targets low D in Drop D', () => {
    const dropD = getStrings(getTuning('dropD'), 440);
    const m = findClosestString(73.0, dropD)!;
    expect(m.string.name).toBe('D');
    expect(m.cents).toBeCloseTo(-9.9, 0);
  });

  it('returns null for invalid input', () => {
    expect(findClosestString(0, standard)).toBeNull();
    expect(findClosestString(NaN, standard)).toBeNull();
    expect(findClosestString(100, [])).toBeNull();
  });
});

describe('matchString', () => {
  it('auto-selects when unlocked', () => {
    expect(matchString(110, standard, null)!.string.index).toBe(1);
  });

  it('honours the locked string even when another is closer', () => {
    const m = matchString(110, standard, 0)!;
    expect(m.string.index).toBe(0);
    expect(m.cents).toBeCloseTo(500, 0);
  });

  it('falls back to auto when the lock index is invalid', () => {
    expect(matchString(110, standard, 9)!.string.index).toBe(1);
  });
});
