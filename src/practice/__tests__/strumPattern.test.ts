import { recordChordChange, scoreStrumPattern, expectedStrumTimes } from '../strumPattern';
import type { StrumPatternDrill } from '../types';

const drill: StrumPatternDrill = {
  type: 'strumPattern',
  label: 'Steady eighths',
  pattern: ['down', 'up', 'down', 'up', 'down', 'up', 'down', 'up'],
  bpm: 60,
  bars: 2,
};

it('schedules subdivisions over each bar and excludes rests', () => {
  const schedule = expectedStrumTimes({ ...drill, pattern: ['down', 'rest', 'up', 'rest'] }, 1000);
  expect(schedule).toEqual([1000, 3000, 5000, 7000]);
});

it('scores matched, missed and extra strums after applying calibration offset', () => {
  const score = scoreStrumPattern([1000, 1500, 2000], [1080, 1600, 2440], 80, 120);
  expect(score).toMatchObject({ matched: 2, missed: 1, extra: 1 });
  expect(score.timingErrorsMs).toEqual([0, 20]);
  expect(score.averageErrorMs).toBe(10);
});

it('counts only clean chord transitions that alternate between the two chords', () => {
  let state = recordChordChange({ lastChordIndex: null, cleanChanges: 0 }, 0);
  state = recordChordChange(state, 0);
  state = recordChordChange(state, 1);
  state = recordChordChange(state, null);
  state = recordChordChange(state, 1);
  state = recordChordChange(state, 0);
  expect(state).toEqual({ lastChordIndex: 0, cleanChanges: 2 });
});
