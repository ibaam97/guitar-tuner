import { copyName, defaultBlock, draftFromTemplate, nextRoutineId, ROUTINE_DRILL_TYPES, validateRoutine } from '../routines';
import { isDrillSpec } from '../validation';

describe('routines', () => {
  it('provides a valid starting block for every drill type', () => {
    for (const type of ROUTINE_DRILL_TYPES) {
      expect(isDrillSpec(defaultBlock(type, 'b').drill)).toBe(true);
    }
  });

  it('validates names, block counts and duplicate names', () => {
    const blocks = [defaultBlock('timer', 'a')];
    expect(validateRoutine({ name: '  ', description: '', blocks }, [])).toEqual({ ok: false, error: 'Enter a routine name.' });
    expect(validateRoutine({ name: 'Morning', description: '', blocks: [] }, []).ok).toBe(false);
    expect(validateRoutine({ name: 'morning', description: '', blocks }, ['Morning']).ok).toBe(false);
    expect(validateRoutine({ name: 'Morning', description: '', blocks: [blocks[0], blocks[0]] }, []).ok).toBe(false);
    const result = validateRoutine({ name: ' Morning ', description: '', blocks }, []);
    expect(result.ok && result.value.name).toBe('Morning');
  });

  it('duplicates templates with a unique copy name and independent blocks', () => {
    const template = { id: 'warm-up-pack', name: 'Warm-up Pack', description: 'd', blocks: [defaultBlock('timer', 'a')] };
    const draft = draftFromTemplate(template, ['Warm-up Pack copy']);
    expect(draft.name).toBe('Warm-up Pack copy 2');
    expect(draft.basedOn).toBe('warm-up-pack');
    draft.blocks[0].drill.label = 'Changed';
    expect(template.blocks[0].drill.label).toBe('Free practice');
    expect(copyName('x'.repeat(50), []).length).toBeLessThanOrEqual(40);
    expect(nextRoutineId([{ id: 'routine-1', name: 'a', description: '', category: 'general', blocks: [] }])).toBe('routine-2');
  });
});
