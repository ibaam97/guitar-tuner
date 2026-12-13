import type {
  ChordChangesDrill,
  ChordCheckDrill,
  DrillSpec,
  FretboardPosition,
  NoteSequenceDrill,
  PracticeGate,
  PracticePathTemplate,
  PracticePreset,
  PathCategory,
  PathDay,
  PathWeek,
  SessionBlock,
  SongDrill,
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

function isOverlay(value: unknown): boolean {
  return isRecord(value)
    && ['caged', 'arpeggio', 'chord'].includes(String(value.kind))
    && isText(value.label)
    && Array.isArray(value.notes)
    && value.notes.length > 0
    && value.notes.every(isPosition);
}

function isSong(value: unknown): value is SongDrill {
  return isRecord(value)
    && value.type === 'song'
    && isText(value.label)
    && isText(value.technique)
    && isPositiveNumber(value.durationSeconds);
}

function isNoteSequence(value: unknown): value is NoteSequenceDrill {
  return isRecord(value)
    && value.type === 'noteSequence'
    && isText(value.label)
    && Array.isArray(value.notes)
    && value.notes.length > 0
    && value.notes.every(isPosition)
    && (value.root === undefined || (typeof value.root === 'string' && /^[A-G][#b♯♭]?$/.test(value.root)))
    && (value.overlay === undefined || isOverlay(value.overlay))
    && typeof value.loop === 'boolean'
    && (value.playback === undefined || ['click', 'notes', 'echo'].includes(String(value.playback)))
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
    && (value.key === undefined || (isText(value.key) && /^[a-z0-9-]+$/.test(value.key)))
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
    || isSong(value)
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
    && (value.teachingNote === undefined || typeof value.teachingNote === 'string')
    && (value.adaptive === undefined || typeof value.adaptive === 'boolean');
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

function isPracticeGate(value: unknown): value is PracticeGate {
  return isRecord(value)
    && (value.type === 'chordChanges' || value.type === 'tempoLadder')
    && isText(value.key)
    && isPositiveNumber(value.minimum);
}

function isPathDay(value: unknown): value is PathDay {
  return isRecord(value)
    && typeof value.day === 'number'
    && Number.isInteger(value.day)
    && value.day > 0
    && isText(value.sessionId);
}

function isPathWeek(value: unknown): value is PathWeek {
  return isRecord(value)
    && typeof value.week === 'number'
    && Number.isInteger(value.week)
    && value.week > 0
    && Array.isArray(value.days)
    && value.days.length > 0
    && value.days.every(isPathDay)
    && (value.gate === undefined || isPracticeGate(value.gate));
}

export function validatePracticePathTemplate(value: unknown): ValidationResult<PracticePathTemplate> {
  if (!isRecord(value)) return { ok: false, errors: ['Path must be an object.'] };

  const categories: PathCategory[] = ['general', 'scales', 'caged', 'fingerstyle', 'lead'];
  const errors: string[] = [];
  if (!isText(value.id)) errors.push('Path id must be a non-empty string.');
  if (!isText(value.name)) errors.push('Path name must be a non-empty string.');
  if (!isText(value.description)) errors.push('Path description must be a non-empty string.');
  if (!categories.some((category) => category === value.category)) errors.push('Path category is invalid.');
  if (!Array.isArray(value.weeks) || value.weeks.length === 0 || !value.weeks.every(isPathWeek)) {
    errors.push('Path weeks must contain valid weeks with at least one session day.');
  }
  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, value: value as unknown as PracticePathTemplate };
}
