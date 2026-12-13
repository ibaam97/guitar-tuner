import speedBuilder from '../../assets/practice/speed-builder.json';
import warmUpPack from '../../assets/practice/warm-up-pack.json';
import daily from '../../assets/practice/10-minute-daily.json';
import earTraining from '../../assets/practice/ear-training.json';
import firstChordsWeek1 from '../../assets/practice/first-chords-week-1.json';
import firstChordsWeek2 from '../../assets/practice/first-chords-week-2.json';
import firstChordsWeek3 from '../../assets/practice/first-chords-week-3.json';
import firstChordsWeek4 from '../../assets/practice/first-chords-week-4.json';
import firstChordsWeek5 from '../../assets/practice/first-chords-week-5.json';
import firstChordsWeek6 from '../../assets/practice/first-chords-week-6.json';
import travisPickingWeek1 from '../../assets/practice/travis-picking-week-1.json';
import travisPickingWeek2 from '../../assets/practice/travis-picking-week-2.json';
import travisPickingWeek3 from '../../assets/practice/travis-picking-week-3.json';
import travisPickingWeek4 from '../../assets/practice/travis-picking-week-4.json';
import scalesWeek1 from '../../assets/practice/scales-week-1.json';
import scalesWeek2 from '../../assets/practice/scales-week-2.json';
import scalesWeek3 from '../../assets/practice/scales-week-3.json';
import scalesWeek4 from '../../assets/practice/scales-week-4.json';
import cagedWeek1 from '../../assets/practice/caged-week-1.json';
import cagedWeek2 from '../../assets/practice/caged-week-2.json';
import cagedWeek3 from '../../assets/practice/caged-week-3.json';
import cagedWeek4 from '../../assets/practice/caged-week-4.json';
import cagedWeek5 from '../../assets/practice/caged-week-5.json';
import leadBasicsWeek1 from '../../assets/practice/lead-basics-week-1.json';
import leadBasicsWeek2 from '../../assets/practice/lead-basics-week-2.json';
import leadBasicsWeek3 from '../../assets/practice/lead-basics-week-3.json';
import leadBasicsWeek4 from '../../assets/practice/lead-basics-week-4.json';
import fingerstyleBasicsWeek1 from '../../assets/practice/fingerstyle-basics-week-1.json';
import fingerstyleBasicsWeek2 from '../../assets/practice/fingerstyle-basics-week-2.json';
import fingerstyleBasicsWeek3 from '../../assets/practice/fingerstyle-basics-week-3.json';
import fingerstyleBasicsWeek4 from '../../assets/practice/fingerstyle-basics-week-4.json';
import type { PracticePreset } from './types';
import { validatePracticePreset } from './validation';

const sources: readonly unknown[] = [
  warmUpPack,
  speedBuilder,
  daily,
  earTraining,
  firstChordsWeek1,
  firstChordsWeek2,
  firstChordsWeek3,
  firstChordsWeek4,
  firstChordsWeek5,
  firstChordsWeek6,
  travisPickingWeek1,
  travisPickingWeek2,
  travisPickingWeek3,
  travisPickingWeek4,
  scalesWeek1,
  scalesWeek2,
  scalesWeek3,
  scalesWeek4,
  cagedWeek1,
  cagedWeek2,
  cagedWeek3,
  cagedWeek4,
  cagedWeek5,
  leadBasicsWeek1,
  leadBasicsWeek2,
  leadBasicsWeek3,
  leadBasicsWeek4,
  fingerstyleBasicsWeek1,
  fingerstyleBasicsWeek2,
  fingerstyleBasicsWeek3,
  fingerstyleBasicsWeek4,
];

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
