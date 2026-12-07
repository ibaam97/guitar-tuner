import type {
  ChordChangesDrill,
  ChordCheckDrill,
  DrillSpec,
  FretboardPosition,
  NoteSequenceDrill,
  PracticePreset,
  SessionBlock,
  StrumPatternDrill,
  TempoLadderDrill,
  TimerDrill,
} from './types';

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: string[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

const isPositiveNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

function isPosition(value: unknown): value is FretboardPosition {
  return isRecord(value)
    && isText(value.note)
    && /^[A-Ga-g][#b♯♭]?$/.test(value.note)
    && typeof value.octave === 'number'
    && Number.isInteger(value.octave)
    && value.octave >= -1
    && value.octave <= 8
    && typeof value.string === 'number'
    && Number.isInteger(value.string)
    && value.string >= 1
    && value.string <= 8
    && typeof value.fret === 'number'
    && Number.isInteger(value.fret)
    && value.fret >= 0
    && value.fret <= 24;
}

function isNoteSequence(value: unknown): value is NoteSequenceDrill {
  return isRecord(value)
    && value.type === 'noteSequence'
    && isText(value.label)
    && Array.isArray(value.notes)
    && value.notes.length > 0
    && value.notes.every(isPosition)
    && typeof value.loop === 'boolean'
    && ['up', 'down', 'up-and-down'].includes(String(value.direction))
    && ['quarter', 'eighth', 'triplet'].includes(String(value.subdivision));
}

function isStrumPattern(value: unknown): value is StrumPatternDrill {
  return isRecord(value)
    && value.type === 'strumPattern'
    && isText(value.label)
    && Array.isArray(value.pattern)
    && value.pattern.length > 0
    && value.pattern.every((beat) => ['down', 'up', 'rest'].includes(String(beat)))
    && isPositiveNumber(value.bpm)
    && value.bpm <= 300
    && typeof value.bars === 'number'
    && Number.isInteger(value.bars)
    && value.bars > 0;
}

function isTimer(value: unknown): value is TimerDrill {
  return isRecord(value)
    && value.type === 'timer'
    && isText(value.label)
    && isPositiveNumber(value.durationSeconds);
}

function isTempoLadder(value: unknown): value is TempoLadderDrill {
  return isRecord(value)
    && value.type === 'tempoLadder'
    && isText(value.label)
    && (isNoteSequence(value.exercise) || isStrumPattern(value.exercise))
    && isPositiveNumber(value.startBpm)
    && isPositiveNumber(value.targetBpm)
    && value.startBpm <= value.targetBpm
    && value.targetBpm <= 300
    && (value.step === undefined || isPositiveNumber(value.step))
    && (value.fineStep === undefined || isPositiveNumber(value.fineStep))
    && (value.cleanRunsToAdvance === undefined
      || (Number.isInteger(value.cleanRunsToAdvance) && Number(value.cleanRunsToAdvance) > 0));
}

function isChordCheck(value: unknown): value is ChordCheckDrill {
  return isRecord(value)
    && value.type === 'chordCheck'
    && isText(value.label)
    && isText(value.chord)
    && Array.isArray(value.voicing)
    && value.voicing.length >= 4
    && value.voicing.length <= 8
    && value.voicing.every((fret) => fret === null
      || (typeof fret === 'number' && Number.isInteger(fret) && fret >= 0 && fret <= 24))
    && (value.durationSeconds === undefined || isPositiveNumber(value.durationSeconds));
}

function isChordChanges(value: unknown): value is ChordChangesDrill {
  return isRecord(value)
    && value.type === 'chordChanges'
    && isText(value.label)
    && Array.isArray(value.chords)
    && value.chords.length === 2
    && value.chords.every(isText)
    && isPositiveNumber(value.durationSeconds)
    && typeof value.sets === 'number'
    && Number.isInteger(value.sets)
    && value.sets > 0
    && (value.restSeconds === undefined || isPositiveNumber(value.restSeconds));
}

export function isDrillSpec(value: unknown): value is DrillSpec {
  return isTimer(value)
    || isNoteSequence(value)
    || isTempoLadder(value)
    || isChordCheck(value)
    || isChordChanges(value)
    || isStrumPattern(value);
}

function isSessionBlock(value: unknown): value is SessionBlock {
  return isRecord(value)
    && isText(value.id)
    && isDrillSpec(value.drill)
    && (value.durationSeconds === undefined || isPositiveNumber(value.durationSeconds))
    && (value.setCount === undefined
      || (Number.isInteger(value.setCount) && Number(value.setCount) > 0))
    && (value.restSeconds === undefined || isPositiveNumber(value.restSeconds))
    && (value.teachingNote === undefined || typeof value.teachingNote === 'string');
}

export function validatePracticePreset(value: unknown): ValidationResult<PracticePreset> {
  if (!isRecord(value)) return { ok: false, errors: ['Preset must be an object.'] };

  const errors: string[] = [];
  if (!isText(value.id)) errors.push('Preset id must be a non-empty string.');
  if (!isText(value.name)) errors.push('Preset name must be a non-empty string.');
  if (!isText(value.description)) errors.push('Preset description must be a non-empty string.');
  if (!['general', 'scales', 'caged', 'fingerstyle', 'lead'].includes(String(value.category))) {
    errors.push('Preset category is invalid.');
  }
  if (value.reviewed !== false) errors.push('Preset reviewed must be false until teacher review.');
  if (value.assumesStandardTuning !== undefined && typeof value.assumesStandardTuning !== 'boolean') {
    errors.push('Preset assumesStandardTuning must be a boolean when provided.');
  }
  if (!Array.isArray(value.blocks) || value.blocks.length === 0 || !value.blocks.every(isSessionBlock)) {
    errors.push('Preset blocks must contain valid session blocks.');
  }
  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, value: value as unknown as PracticePreset };
}
