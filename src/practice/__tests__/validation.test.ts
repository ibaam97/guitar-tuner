import warmUpPack from '../../../assets/practice/warm-up-pack.json';
import { practicePaths } from '../paths';
import { practicePresets } from '../presets';
import { isDrillSpec, validatePracticePathTemplate, validatePracticePreset } from '../validation';

describe('practice preset validation', () => {
  it.each(practicePresets)('accepts bundled preset $id', (preset) => {
    expect(validatePracticePreset(preset).ok).toBe(true);
    expect(preset.reviewed).toBe(false);
  });

  it.each(practicePaths)('accepts bundled path $id', (path) => {
    expect(validatePracticePathTemplate(path).ok).toBe(true);
  });

  it('keeps First Chords and Travis Picking as weekday course data', () => {
    expect(practicePaths.find((path) => path.id === 'first-chords')?.weeks)
      .toHaveLength(6);
    expect(practicePaths.find((path) => path.id === 'first-chords')?.weeks
      .every((week) => week.days.length === 5)).toBe(true);
    expect(practicePaths.find((path) => path.id === 'travis-picking')?.weeks)
      .toHaveLength(4);
  });

  it('ships the scales, CAGED, lead and fingerstyle paths', () => {
    const weeks = Object.fromEntries(practicePaths.map((path) => [path.id, path.weeks.length]));
    expect(weeks).toMatchObject({ scales: 4, caged: 5, 'lead-basics': 4, 'fingerstyle-basics': 4 });
  });

  it('accepts only note-name roots on note sequences', () => {
    const drill = {
      type: 'noteSequence',
      label: 'Root test',
      notes: [{ note: 'A', octave: 2, string: 6, fret: 5 }],
      loop: true,
      direction: 'up',
      subdivision: 'quarter',
    };
    expect(isDrillSpec({ ...drill, root: 'Bb' })).toBe(true);
    expect(isDrillSpec({ ...drill, root: 'A2' })).toBe(false);
    expect(isDrillSpec({ ...drill, playback: 'echo' })).toBe(true);
    expect(isDrillSpec({ ...drill, playback: 'notes' })).toBe(true);
    expect(isDrillSpec({ ...drill, playback: 'invalid' })).toBe(false);
  });

  it('includes a standalone ear workout and an echo block in every scale week', () => {
    const ear = practicePresets.find((preset) => preset.id === 'ear-training');
    expect(ear?.blocks.some((block) => block.drill.type === 'noteSequence' && block.drill.playback === 'echo')).toBe(true);
    const weeks = practicePresets.filter((preset) => /^scales-week-/.test(preset.id));
    expect(weeks).toHaveLength(4);
    for (const week of weeks) {
      expect(week.blocks.some((block) => block.drill.type === 'noteSequence' && block.drill.playback === 'echo')).toBe(true);
    }
  });

  it('reports an invalid drill and rejects presets not marked for review', () => {
    const result = validatePracticePreset({
      ...warmUpPack,
      reviewed: true,
      blocks: [{ id: 'broken', drill: { type: 'unknown' } }],
    });
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) {
      expect(result.errors).toContain('Preset reviewed must be false until teacher review.');
      expect(result.errors).toContain('Preset blocks must contain valid session blocks.');
    }
  });

  it('rejects invalid path gates and missing session days', () => {
    expect(validatePracticePathTemplate({
      id: 'broken',
      name: 'Broken',
      description: 'Invalid path',
      category: 'general',
      weeks: [{ week: 0, days: [], gate: { type: 'tempoLadder', key: '', minimum: 0 } }],
    }).ok).toBe(false);
  });
});
