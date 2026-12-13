import firstChords from '../../assets/practice/first-chords-path.json';
import travisPicking from '../../assets/practice/travis-picking-path.json';
import scales from '../../assets/practice/scales-path.json';
import caged from '../../assets/practice/caged-path.json';
import leadBasics from '../../assets/practice/lead-basics-path.json';
import fingerstyleBasics from '../../assets/practice/fingerstyle-basics-path.json';
import { practicePresets } from './presets';
import type { PracticePathTemplate } from './types';
import { validatePracticePathTemplate } from './validation';

const sources: readonly unknown[] = [
  firstChords,
  travisPicking,
  scales,
  caged,
  leadBasics,
  fingerstyleBasics,
];
const sessionIds = new Set(practicePresets.map((preset) => preset.id));

export const practicePaths: readonly PracticePathTemplate[] = sources.map((source) => {
  const result = validatePracticePathTemplate(source);
  if (!result.ok) {
    throw new Error(`Invalid practice path: ${result.errors.join(' ')}`);
  }
  for (const week of result.value.weeks) {
    for (const day of week.days) {
      if (!sessionIds.has(day.sessionId)) {
        throw new Error(`Practice path "${result.value.id}" references unknown session "${day.sessionId}".`);
      }
    }
  }
  return result.value;
});
