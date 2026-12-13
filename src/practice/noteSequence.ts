import { centsBetween, midiToFrequency, midiToName, midiToOctave, parseNote } from '../music/notes';
import type { GuitarString, TuningPreset } from '../music/tunings';
import { getStrings } from '../music/tunings';
import type { FretboardPosition, NoteSequenceDrill, SequenceDirection, SequencePlayback } from './types';

export interface SequenceCue {
  index: number;
  listening: boolean;
}

/** Echo the same short phrase before moving on, including a shorter final phrase. */
export function sequenceCue(slot: number, noteCount: number, playback: SequencePlayback): SequenceCue {
  if (!Number.isInteger(slot) || slot < 0 || !Number.isInteger(noteCount) || noteCount < 1) {
    throw new Error('Sequence cues need a non-negative slot and at least one note.');
  }
  if (playback !== 'echo') return { index: slot % noteCount, listening: playback === 'notes' };
  const cycleSlot = slot % (2 * noteCount);
  const phraseStart = Math.floor(cycleSlot / 8) * 4;
  const phraseSize = Math.min(4, noteCount - phraseStart);
  const phraseSlot = cycleSlot - phraseStart * 2;
  return {
    index: phraseStart + phraseSlot % phraseSize,
    listening: phraseSlot < phraseSize,
  };
}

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
