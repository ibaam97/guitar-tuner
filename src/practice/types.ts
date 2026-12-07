export type Subdivision = 'quarter' | 'eighth' | 'triplet';
export type SequenceDirection = 'up' | 'down' | 'up-and-down';
export type PathCategory = 'general' | 'scales' | 'caged' | 'fingerstyle' | 'lead';

export interface FretboardPosition {
  note: string;
  octave: number;
  /** Conventional guitar string number: 1 is the highest string. */
  string: number;
  fret: number;
}

export interface TimerDrill {
  type: 'timer';
  label: string;
  durationSeconds: number;
}

export interface NoteSequenceDrill {
  type: 'noteSequence';
  label: string;
  notes: FretboardPosition[];
  loop: boolean;
  direction: SequenceDirection;
  subdivision: Subdivision;
}

export interface StrumPatternDrill {
  type: 'strumPattern';
  label: string;
  pattern: ('down' | 'up' | 'rest')[];
  bpm: number;
  bars: number;
}

export interface TempoLadderDrill {
  type: 'tempoLadder';
  label: string;
  exercise: NoteSequenceDrill | StrumPatternDrill;
  startBpm: number;
  targetBpm: number;
  step?: number;
  fineStep?: number;
  cleanRunsToAdvance?: number;
}

export interface ChordCheckDrill {
  type: 'chordCheck';
  label: string;
  chord: string;
  voicing: (number | null)[];
  durationSeconds?: number;
}

export interface ChordChangesDrill {
  type: 'chordChanges';
  label: string;
  chords: [string, string];
  durationSeconds: number;
  sets: number;
  restSeconds?: number;
}

export type DrillSpec =
  | TimerDrill
  | NoteSequenceDrill
  | TempoLadderDrill
  | ChordCheckDrill
  | ChordChangesDrill
  | StrumPatternDrill;

export interface SessionBlock {
  id: string;
  drill: DrillSpec;
  durationSeconds?: number;
  setCount?: number;
  restSeconds?: number;
  teachingNote?: string;
}

export interface PracticeSessionTemplate {
  id: string;
  name: string;
  description: string;
  blocks: SessionBlock[];
}

export interface PracticePreset extends PracticeSessionTemplate {
  reviewed: false;
  category: PathCategory;
  assumesStandardTuning?: boolean;
}

export interface PracticeGate {
  type: 'chordChanges' | 'tempoLadder';
  key: string;
  minimum: number;
}

export interface PathDay {
  day: number;
  sessionId: string;
}

export interface PathWeek {
  week: number;
  days: PathDay[];
  gate?: PracticeGate;
}

export interface PracticePathTemplate {
  id: string;
  name: string;
  category: PathCategory;
  description: string;
  weeks: PathWeek[];
}
