import { centsBetween, midiToFrequency, midiToName, midiToOctave, parseNote } from '../music/notes';
import type { GuitarString, TuningPreset } from '../music/tunings';
import { getStrings } from '../music/tunings';
import type { FretboardPosition, NoteSequenceDrill, SequenceDirection } from './types';

export interface ResolvedPosition extends FretboardPosition {
  midi: number;
  displayNote: string;
  displayOctave: number;
  frequency: number;
}

export interface NoteHit {
  hit: boolean;
  centsOff: number;
  timingErrorMs: number;
}

export interface SequenceThresholds {
  cents: number;
  averageTimingMs: number;
}

export const DEFAULT_SEQUENCE_THRESHOLDS: SequenceThresholds = {
  cents: 50,
  averageTimingMs: 35,
};

export function resolvePosition(
  position: FretboardPosition,
  tuning: TuningPreset,
  a4: number,
): ResolvedPosition {
  const guitarStrings: GuitarString[] = getStrings(tuning, a4);
  const guitarString = guitarStrings.find((item) => item.stringNumber === position.string);
  if (!guitarString) throw new Error(`String ${position.string} is not present in the selected tuning.`);
  const midi = parseNote(tuning.notes[guitarString.index]) + position.fret;
  return {
    ...position,
    midi,
    displayNote: midiToName(midi, tuning.preferFlats),
    displayOctave: midiToOctave(midi),
    frequency: midiToFrequency(midi, a4),
  };
}

export function expandSequence(
  drill: NoteSequenceDrill,
  direction: SequenceDirection = drill.direction,
): FretboardPosition[] {
  if (direction === 'up') return [...drill.notes];
  if (direction === 'down') return [...drill.notes].reverse();
  return [...drill.notes, ...drill.notes.slice(0, -1).reverse()];
}

export function matchNoteHit(
  detectedHz: number,
  expectedHz: number,
  detectedAtMs: number,
  expectedAtMs: number,
  offsetMs = 0,
  thresholds: SequenceThresholds = DEFAULT_SEQUENCE_THRESHOLDS,
): NoteHit {
  if (
    !Number.isFinite(detectedHz) || detectedHz <= 0 ||
    !Number.isFinite(expectedHz) || expectedHz <= 0 ||
    !Number.isFinite(detectedAtMs) || !Number.isFinite(expectedAtMs) ||
    !Number.isFinite(offsetMs)
  ) {
    throw new Error('Note matching needs finite frequencies and timestamps.');
  }
  const centsOff = centsBetween(detectedHz, expectedHz);
  const timingErrorMs = detectedAtMs - expectedAtMs - offsetMs;
  return {
    hit: Math.abs(centsOff) <= thresholds.cents,
    centsOff,
    timingErrorMs,
  };
}

export function isCleanSequenceRun(
  hits: readonly NoteHit[],
  thresholds: SequenceThresholds = DEFAULT_SEQUENCE_THRESHOLDS,
): boolean {
  return hits.length > 0
    && hits.every((hit) => hit.hit)
    && hits.reduce((sum, hit) => sum + Math.abs(hit.timingErrorMs), 0) / hits.length
      < thresholds.averageTimingMs;
}
