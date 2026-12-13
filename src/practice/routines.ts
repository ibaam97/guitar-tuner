import type { PathCategory, PracticePreset, PracticeSessionTemplate, SessionBlock, DrillSpec } from './types';
import { isDrillSpec } from './validation';

export const ROUTINE_NAME_MAX_LENGTH = 40;
export const ROUTINE_MAX_BLOCKS = 20;

export type RoutineId = `routine-${number}`;

export interface CustomRoutine extends PracticeSessionTemplate {
  id: RoutineId;
  category: PathCategory;
  /** Preset this routine was duplicated from, if any. */
  basedOn?: string;
}

export interface RoutineDraft {
  name: string;
  description: string;
  blocks: SessionBlock[];
  category?: PathCategory;
  basedOn?: string;
}

export type RoutineValidation =
  | { ok: true; value: RoutineDraft }
  | { ok: false; error: string };

export function isRoutineId(value: unknown): value is RoutineId {
  return typeof value === 'string' && /^routine-\d+$/.test(value);
}

export function validateRoutine(draft: RoutineDraft, otherNames: readonly string[]): RoutineValidation {
  const name = draft.name.trim();
  if (!name) return { ok: false, error: 'Enter a routine name.' };
  if (name.length > ROUTINE_NAME_MAX_LENGTH) {
    return { ok: false, error: `Use at most ${ROUTINE_NAME_MAX_LENGTH} characters for the name.` };
  }
  if (otherNames.some((other) => other.trim().toLowerCase() === name.toLowerCase())) {
    return { ok: false, error: 'A routine with this name already exists.' };
  }
  if (draft.blocks.length === 0) return { ok: false, error: 'Add at least one block.' };
  if (draft.blocks.length > ROUTINE_MAX_BLOCKS) {
    return { ok: false, error: `Use at most ${ROUTINE_MAX_BLOCKS} blocks.` };
  }
  const ids = new Set<string>();
  for (const block of draft.blocks) {
    if (!block.id || ids.has(block.id)) return { ok: false, error: 'Each block needs a unique id.' };
    ids.add(block.id);
    if (!isDrillSpec(block.drill) || !block.drill.label.trim()) {
      return { ok: false, error: `Block "${block.drill.label || block.id}" is incomplete.` };
    }
  }
  return {
    ok: true,
    value: { ...draft, name, description: draft.description.trim() || 'My routine' },
  };
}

export function nextRoutineId(routines: readonly CustomRoutine[]): RoutineId {
  let suffix = 1;
  while (routines.some((routine) => routine.id === `routine-${suffix}`)) suffix++;
  return `routine-${suffix}`;
}

export function copyName(name: string, existing: readonly string[]): string {
  const taken = new Set(existing.map((item) => item.trim().toLowerCase()));
  for (let suffix = 1; ; suffix++) {
    const ending = suffix === 1 ? ' copy' : ` copy ${suffix}`;
    const candidate = `${name.slice(0, ROUTINE_NAME_MAX_LENGTH - ending.length)}${ending}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

export function draftFromTemplate(
  template: PracticeSessionTemplate & { category?: PathCategory },
  existingNames: readonly string[],
): RoutineDraft {
  return {
    name: copyName(template.name, existingNames),
    description: template.description,
    category: template.category ?? 'general',
    basedOn: template.id,
    blocks: template.blocks.map((block) => cloneBlock(block)),
  };
}

function cloneBlock(block: SessionBlock): SessionBlock {
  return JSON.parse(JSON.stringify(block)) as SessionBlock;
}

export function routineAsPreset(routine: CustomRoutine): PracticePreset {
  return { ...routine, reviewed: false };
}

export function nextBlockId(blocks: readonly SessionBlock[]): string {
  let suffix = blocks.length + 1;
  while (blocks.some((block) => block.id === `block-${suffix}`)) suffix++;
  return `block-${suffix}`;
}

export const ROUTINE_DRILL_TYPES: readonly DrillSpec['type'][] = [
  'timer',
  'noteSequence',
  'tempoLadder',
  'chordCheck',
  'chordChanges',
  'strumPattern',
  'song',
];

export const DRILL_TYPE_NAMES: Record<DrillSpec['type'], string> = {
  timer: 'Timer',
  noteSequence: 'Note sequence',
  tempoLadder: 'Tempo ladder',
  chordCheck: 'Chord check',
  chordChanges: 'Chord changes',
  strumPattern: 'Strum pattern',
  song: 'Song slot',
};

const PENTATONIC_FRAGMENT = [
  { note: 'A', octave: 2, string: 6, fret: 5 },
  { note: 'C', octave: 3, string: 6, fret: 8 },
  { note: 'D', octave: 3, string: 5, fret: 5 },
  { note: 'E', octave: 3, string: 5, fret: 7 },
  { note: 'G', octave: 3, string: 4, fret: 5 },
  { note: 'A', octave: 3, string: 4, fret: 7 },
];

/** A sensible starting block for each drill type; the user edits it in the routine builder. */
export function defaultBlock(type: DrillSpec['type'], id: string): SessionBlock {
  switch (type) {
    case 'timer':
      return { id, drill: { type, label: 'Free practice', durationSeconds: 120 } };
    case 'noteSequence':
      return {
        id,
        durationSeconds: 120,
        drill: {
          type,
          label: 'A minor pentatonic fragment',
          root: 'A',
          notes: PENTATONIC_FRAGMENT,
          loop: true,
          direction: 'up-and-down',
          subdivision: 'quarter',
        },
      };
    case 'tempoLadder':
      return {
        id,
        durationSeconds: 300,
        drill: {
          type,
          label: 'Pentatonic speed ladder',
          startBpm: 60,
          targetBpm: 100,
          step: 4,
          fineStep: 2,
          cleanRunsToAdvance: 3,
          exercise: {
            type: 'noteSequence',
            label: 'A minor pentatonic fragment',
            root: 'A',
            notes: PENTATONIC_FRAGMENT,
            loop: true,
            direction: 'up',
            subdivision: 'eighth',
          },
        },
      };
    case 'chordCheck':
      return { id, drill: { type, label: 'G chord check', chord: 'G', voicing: [3, 2, 0, 0, 0, 3], durationSeconds: 60 } };
    case 'chordChanges':
      return { id, drill: { type, label: 'G to C changes', chords: ['G', 'C'], durationSeconds: 60, sets: 2, restSeconds: 20 } };
    case 'strumPattern':
      return {
        id,
        drill: { type, label: 'Down down up up down up', pattern: ['down', 'rest', 'down', 'up', 'rest', 'up', 'down', 'up'], bpm: 80, bars: 8 },
      };
    case 'song':
      return { id, drill: { type, label: 'Song practice', technique: 'strumming', durationSeconds: 300 } };
  }
}
