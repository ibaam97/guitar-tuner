import {
  addDays,
  computeStreak,
  drillTrend,
  evaluateGate,
  minutesThisWeek,
  pathState,
  personalBestHistory,
  previousResult,
  toDayKey,
  updatePersonalBests,
  weakestDrill,
  weekStart,
  weeklyMinutes,
  type BlockResult,
  type SessionLog,
} from '../progress';
import type { PracticePathTemplate } from '../types';

const MINUTE = 60000;
let nextId = 0;

function log(day: string, minutes: number, results: Partial<BlockResult>[] = [], extra: Partial<SessionLog> = {}): SessionLog {
  nextId += 1;
  return {
    id: `log-${nextId}`,
    templateId: 'daily',
    templateName: 'Daily',
    endedAt: Date.parse(`${day}T12:00:00Z`) + nextId,
    day,
    durationMs: minutes * MINUTE,
    results: results.map((result, index) => ({
      blockId: `b${index}`,
      drillKey: 'chordChanges:G-C',
      drillType: 'chordChanges',
      label: 'G to C',
      value: 20,
      unit: 'perMinute',
      higherIsBetter: true,
      ...result,
    })),
    ...extra,
  };
}

describe('calendar helpers', () => {
  it('steps whole calendar days across DST changes', () => {
    expect(addDays('2026-03-07', 1)).toBe('2026-03-08');
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
    expect(addDays('2026-11-01', 1)).toBe('2026-11-02');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('uses the local calendar day, not UTC', () => {
    expect(toDayKey(new Date(2026, 2, 8, 23, 30))).toBe('2026-03-08');
    expect(toDayKey(new Date(2026, 2, 8, 0, 15))).toBe('2026-03-08');
  });

  it('starts weeks on Monday', () => {
    expect(weekStart('2026-12-08')).toBe('2026-12-07');
    expect(weekStart('2026-12-07')).toBe('2026-12-07');
    expect(weekStart('2026-12-13')).toBe('2026-12-07');
  });
});

describe('computeStreak', () => {
  it('counts consecutive days with at least five minutes', () => {
    const logs = [log('2026-12-05', 6), log('2026-12-06', 3), log('2026-12-06', 3), log('2026-12-07', 10)];
    expect(computeStreak(logs, '2026-12-07')).toBe(3);
  });

  it('keeps the streak alive until the end of today', () => {
    expect(computeStreak([log('2026-12-06', 5), log('2026-12-07', 5)], '2026-12-08')).toBe(2);
    expect(computeStreak([log('2026-12-06', 5)], '2026-12-08')).toBe(0);
  });

  it('breaks on a short day', () => {
    expect(computeStreak([log('2026-12-05', 20), log('2026-12-06', 4), log('2026-12-07', 20)], '2026-12-07')).toBe(1);
  });

  it('spans DST transitions and sessions logged in different time zones', () => {
    // Each log keeps the local day it was recorded in, so travel or a 23-hour day cannot break it.
    const logs = [log('2026-03-07', 5), log('2026-03-08', 5), log('2026-03-09', 5)];
    expect(computeStreak(logs, '2026-03-09')).toBe(3);
    const lateInNewYork = log('2026-06-01', 5, [], { endedAt: Date.parse('2026-06-02T03:30:00Z') });
    const earlyInLondon = log('2026-06-02', 5, [], { endedAt: Date.parse('2026-06-02T07:00:00Z') });
    expect(computeStreak([lateInNewYork, earlyInLondon], '2026-06-02')).toBe(2);
  });
});

describe('weekly minutes', () => {
  it('totals the current Monday-start week', () => {
    const logs = [log('2026-12-06', 30), log('2026-12-07', 10), log('2026-12-08', 15)];
    expect(minutesThisWeek(logs, '2026-12-08')).toBe(25);
    expect(weeklyMinutes(logs, '2026-12-08', 2)).toEqual([
      { weekStart: '2026-11-30', minutes: 30 },
      { weekStart: '2026-12-07', minutes: 25 },
    ]);
  });
});

describe('personal bests', () => {
  it('tracks higher- and lower-is-better results', () => {
    const first = log('2026-12-01', 10, [
      { value: 20 },
      { drillKey: 'strumPattern:basic', drillType: 'strumPattern', value: 30, unit: 'ms', higherIsBetter: false },
    ]);
    const second = log('2026-12-02', 10, [
      { value: 18 },
      { drillKey: 'strumPattern:basic', drillType: 'strumPattern', value: 22, unit: 'ms', higherIsBetter: false },
    ]);
    const afterFirst = updatePersonalBests({}, first);
    expect(afterFirst.newBests).toHaveLength(2);
    const afterSecond = updatePersonalBests(afterFirst.bests, second);
    expect(afterSecond.newBests.map((best) => best.drillKey)).toEqual(['strumPattern:basic']);
    expect(afterSecond.bests['chordChanges:G-C'].value).toBe(20);
    expect(personalBestHistory([first, second], 'strumPattern:basic').map((point) => point.value)).toEqual([30, 22]);
  });

  it('finds trends and the previous result', () => {
    const logs = [10, 12, 9, 15].map((value, index) => log(`2026-12-0${index + 1}`, 10, [{ value }]));
    expect(drillTrend(logs, 'chordChanges:G-C', 3).map((point) => point.value)).toEqual([12, 9, 15]);
    expect(previousResult(logs, 'chordChanges:G-C', logs[3].id)?.value).toBe(9);
    expect(previousResult(logs, 'chordChanges:G-C', logs[0].id)).toBeNull();
  });
});

describe('gates and path progress', () => {
  const path: PracticePathTemplate = {
    id: 'test-path',
    name: 'Test',
    category: 'general',
    description: 'Test path',
    weeks: [
      { week: 1, days: [{ day: 1, sessionId: 'w1' }, { day: 2, sessionId: 'w1' }], gate: { type: 'chordChanges', key: 'chordChanges:G-C', minimum: 30 } },
      { week: 2, days: [{ day: 1, sessionId: 'w2' }] },
      { week: 3, days: [{ day: 1, sessionId: 'w3' }] },
    ],
  };

  it('evaluates gates against personal bests', () => {
    const { bests } = updatePersonalBests({}, log('2026-12-01', 5, [{ value: 30 }]));
    expect(evaluateGate({ type: 'chordChanges', key: 'chordChanges:G-C', minimum: 30 }, bests)).toBe(true);
    expect(evaluateGate({ type: 'chordChanges', key: 'chordChanges:G-C', minimum: 31 }, bests)).toBe(false);
    expect(evaluateGate({ type: 'tempoLadder', key: 'tempoLadder:x', minimum: 1 }, bests)).toBe(false);
  });

  it('keeps later weeks locked until the gate passes and repeats the last day meanwhile', () => {
    const progress = { pathId: path.id, startedAt: 0, completedDays: ['1-1', '1-2'], unlockedWeeks: [] };
    const state = pathState(path, progress, {});
    expect(state.weeks.map((week) => week.status)).toEqual(['current', 'locked', 'locked']);
    expect(state.today).toEqual({ week: 1, day: 2, sessionId: 'w1' });
    expect(state.fraction).toBeCloseTo(0.5);
  });

  it('unlocks the next week when the gate passes, and ungated weeks after their days are done', () => {
    const { bests } = updatePersonalBests({}, log('2026-12-01', 5, [{ value: 32 }]));
    const progress = { pathId: path.id, startedAt: 0, completedDays: ['1-1', '2-1'], unlockedWeeks: [] };
    const state = pathState(path, progress, bests);
    expect(state.weeks.map((week) => week.status)).toEqual(['unlocked', 'unlocked', 'current']);
    expect(state.today.sessionId).toBe('w3');
  });

  it('lets the user skip ahead manually', () => {
    const progress = { pathId: path.id, startedAt: 0, completedDays: [], unlockedWeeks: [3] };
    expect(pathState(path, progress, {}).currentWeek).toBe(3);
  });
});

describe('weakestDrill', () => {
  it('prefers untried drills, then the furthest below its personal best', () => {
    const logs = [
      log('2026-12-01', 10, [{ drillKey: 'chordChanges:G-C', value: 30 }, { drillKey: 'chordChanges:E-A', value: 30 }]),
      log('2026-12-02', 10, [{ drillKey: 'chordChanges:G-C', value: 15 }, { drillKey: 'chordChanges:E-A', value: 28 }]),
    ];
    let bests = {};
    for (const item of logs) bests = updatePersonalBests(bests, item).bests;
    expect(weakestDrill(logs, bests, ['chordChanges:E-A', 'chordChanges:G-C'])).toBe('chordChanges:G-C');
    expect(weakestDrill(logs, bests, ['chordChanges:E-A', 'chordChanges:D-A'])).toBe('chordChanges:D-A');
    expect(weakestDrill(logs, bests, [])).toBeNull();
  });
});
