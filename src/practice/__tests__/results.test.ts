import { resolveAdaptivePreset } from '../daily';
import { updatePersonalBests, type SessionLog } from '../progress';
import { blockResult, formatResult } from '../results';
import type { PracticePreset, SessionBlock } from '../types';
import { defaultBlock } from '../routines';

const metrics = { hitCount: 0, missCount: 0, cleanChangeCount: 0, strumTimingErrorsMs: null, highestCleanBpm: null, activeMs: 0 };
const changes = (chords: [string, string]): SessionBlock => ({
  id: `changes-${chords.join('')}`,
  drill: { type: 'chordChanges', label: `${chords[0]} to ${chords[1]}`, chords, durationSeconds: 60, sets: 1 },
});

describe('blockResult', () => {
  it('does not award demonstration results or mix echo bests with click practice', () => {
    const block = defaultBlock('noteSequence', 'sequence');
    if (block.drill.type !== 'noteSequence') throw new Error('Expected a note sequence');
    const measured = { ...metrics, hitCount: 3, missCount: 1 };
    const click = blockResult(block, measured);
    const echo = blockResult({ ...block, drill: { ...block.drill, playback: 'echo' } }, measured);
    expect(echo).toMatchObject({ value: 75, drillKey: `${click?.drillKey}:echo` });
    expect(blockResult({ ...block, drill: { ...block.drill, playback: 'notes' } }, measured)).toBeNull();
    const ladder = defaultBlock('tempoLadder', 'ladder');
    if (ladder.drill.type !== 'tempoLadder' || ladder.drill.exercise.type !== 'noteSequence') {
      throw new Error('Expected a note-sequence ladder');
    }
    const withNotes = { ...ladder, drill: {
      ...ladder.drill, exercise: { ...ladder.drill.exercise, playback: 'notes' as const },
    } };
    expect(blockResult(withNotes, { ...measured, highestCleanBpm: 80 })).toBeNull();
    const withEcho = { ...withNotes, drill: {
      ...withNotes.drill, exercise: { ...withNotes.drill.exercise, playback: 'echo' as const },
    } };
    expect(blockResult(withEcho, { ...measured, highestCleanBpm: 80 })?.drillKey).toMatch(/:echo$/);
  });
  it('scores each measurable drill type', () => {
    expect(blockResult(changes(['G', 'C']), { ...metrics, cleanChangeCount: 25, activeMs: 30000 }))
      .toMatchObject({ drillKey: 'chordChanges:G-C', value: 50, unit: 'perMinute' });
    expect(blockResult(changes(['G', 'C']), { ...metrics, cleanChangeCount: 5, activeMs: 5000 })).toBeNull();
    const check: SessionBlock = { id: 'c', drill: { type: 'chordCheck', label: 'E', chord: 'E', voicing: [0, 2, 2, 1, 0, 0] } };
    expect(blockResult(check, { ...metrics, hitCount: 3, missCount: 1 })?.value).toBe(75);
    const strum: SessionBlock = { id: 's', drill: { type: 'strumPattern', label: 'Basic', pattern: ['down'], bpm: 80, bars: 2 } };
    expect(blockResult(strum, { ...metrics, strumTimingErrorsMs: [10, -20, 30] }))
      .toMatchObject({ value: 20, unit: 'ms', higherIsBetter: false });
    const timer: SessionBlock = { id: 't', drill: { type: 'timer', label: 'Stretch', durationSeconds: 60 } };
    expect(blockResult(timer, { ...metrics, activeMs: 60000 })).toBeNull();
    expect(formatResult({ value: 92, unit: 'bpm' })).toBe('92 BPM');
  });
});

describe('resolveAdaptivePreset', () => {
  const daily: PracticePreset = {
    id: 'daily',
    name: 'Daily',
    description: 'd',
    category: 'general',
    reviewed: false,
    blocks: [{ id: 'warm', drill: { type: 'timer', label: 'Warm up', durationSeconds: 60 } }, { ...changes(['G', 'C']), id: 'focus', adaptive: true }],
  };
  const catalog: PracticePreset[] = [daily, { ...daily, id: 'course', blocks: [changes(['E', 'Em']), changes(['A', 'Am'])] }];
  const log = (values: Record<string, number>, endedAt: number): SessionLog => ({
    id: `l${endedAt}`,
    templateId: 'course',
    templateName: 'Course',
    endedAt,
    day: '2026-12-08',
    durationMs: 600000,
    results: Object.entries(values).map(([drillKey, value]) => ({
      blockId: drillKey, drillKey, drillType: 'chordChanges', label: drillKey, value, unit: 'perMinute', higherIsBetter: true,
    })),
  });

  it('keeps the default focus without history', () => {
    expect(resolveAdaptivePreset(daily, catalog, [], {})).toBe(daily);
  });

  it('swaps in the weakest recent drill', () => {
    const logs = [
      log({ 'chordChanges:G-C': 30, 'chordChanges:E-Em': 30 }, 1),
      log({ 'chordChanges:G-C': 29, 'chordChanges:E-Em': 12 }, 2),
    ];
    let bests = {};
    for (const item of logs) bests = updatePersonalBests(bests, item).bests;
    const resolved = resolveAdaptivePreset(daily, catalog, logs, bests);
    expect(resolved.blocks[1]).toMatchObject({ id: 'focus', adaptive: true, drill: { chords: ['E', 'Em'] } });
    expect(daily.blocks[1].drill).toMatchObject({ chords: ['G', 'C'] });
  });
});
