import speedBuilder from '../../../assets/practice/speed-builder.json';
import warmUpPack from '../../../assets/practice/warm-up-pack.json';
import { validatePracticePreset } from '../validation';

describe('practice preset validation', () => {
  it.each([warmUpPack, speedBuilder])('accepts a valid bundled preset', (preset) => {
    expect(validatePracticePreset(preset).ok).toBe(true);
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
});
