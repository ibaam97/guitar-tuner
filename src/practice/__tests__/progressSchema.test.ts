import { migrateProgress, PROGRESS_SCHEMA_VERSION, sanitizeProgress } from '../progressSchema';

const validLog = {
  id: 'log-1',
  templateId: 'daily',
  templateName: 'Daily',
  endedAt: 1000,
  day: '2026-12-08',
  durationMs: 600000,
  results: [{
    blockId: 'b1',
    drillKey: 'tempoLadder:scale',
    drillType: 'tempoLadder',
    label: 'Scale',
    value: 92,
    unit: 'bpm',
    higherIsBetter: true,
  }],
};

describe('progress schema', () => {
  it('keeps the current version unchanged and rejects unknown versions', () => {
    const data = { logs: [] };
    expect(migrateProgress(data, PROGRESS_SCHEMA_VERSION)).toBe(data);
    expect(() => migrateProgress(data, 99)).toThrow('Unsupported practice progress version: 99');
  });

  it('drops malformed records, rebuilds personal bests and clamps settings', () => {
    const { data, dropped } = sanitizeProgress({
      logs: [validLog, { ...validLog, id: 'bad', day: 'yesterday' }],
      paths: {
        scales: { pathId: 'scales', startedAt: 1, completedDays: ['1-1'], unlockedWeeks: [] },
        broken: { pathId: 'other', startedAt: 1, completedDays: [], unlockedWeeks: [] },
      },
      activePathIds: ['scales', 'broken'],
      weeklyGoalMinutes: -4,
      routines: [
        { id: 'routine-1', name: 'Mine', description: 'x', category: 'general', blocks: [{ id: 'a', drill: { type: 'timer', label: 'Stretch', durationSeconds: 60 } }] },
        { id: 'routine-2', name: 'Broken', description: 'x', category: 'general', blocks: [] },
      ],
      userSongs: [
        { kind: 'user', id: 'user-song-1', title: 'My tune', durationSeconds: 300, techniques: ['strumming'] },
        { kind: 'user', id: 'user-song-2', title: '', durationSeconds: 300, techniques: ['strumming'] },
      ],
    });
    expect(data.logs.map((log) => log.id)).toEqual(['log-1']);
    expect(data.personalBests['tempoLadder:scale'].value).toBe(92);
    expect(Object.keys(data.paths)).toEqual(['scales']);
    expect(data.activePathIds).toEqual(['scales']);
    expect(data.weeklyGoalMinutes).toBe(60);
    expect(data.routines.map((routine) => routine.id)).toEqual(['routine-1']);
    expect(data.userSongs.map((song) => song.id)).toEqual(['user-song-1']);
    expect(dropped).toBe(4);
  });

  it('keeps saved personal bests whose logs were trimmed', () => {
    const savedBest = {
      drillKey: 'chordChanges:G-C', label: 'G to C', value: 34, unit: 'perMinute', higherIsBetter: true, achievedAt: 1, logId: 'old',
    };
    const { data } = sanitizeProgress({
      logs: [validLog],
      personalBests: {
        'chordChanges:G-C': savedBest,
        'tempoLadder:scale': { ...savedBest, drillKey: 'tempoLadder:scale', value: 80, unit: 'bpm' },
        'broken': { value: 'x' },
      },
    });
    expect(data.personalBests['chordChanges:G-C'].value).toBe(34);
    expect(data.personalBests['tempoLadder:scale'].value).toBe(92);
    expect(data.personalBests.broken).toBeUndefined();
  });

  it('restores nothing from missing or non-object data', () => {
    expect(sanitizeProgress(undefined).data.logs).toEqual([]);
    expect(sanitizeProgress('corrupt').dropped).toBe(1);
  });
});
