import speedBuilder from '../../assets/practice/speed-builder.json';
import warmUpPack from '../../assets/practice/warm-up-pack.json';
import type { PracticePreset } from './types';
import { validatePracticePreset } from './validation';

const sources: readonly unknown[] = [warmUpPack, speedBuilder];

export const practicePresets: readonly PracticePreset[] = sources.map((source) => {
  const result = validatePracticePreset(source);
  if (!result.ok) {
    throw new Error(`Invalid practice preset: ${result.errors.join(' ')}`);
  }
  return result.value;
});

export function getPracticePreset(id: string): PracticePreset | undefined {
  return practicePresets.find((preset) => preset.id === id);
}
