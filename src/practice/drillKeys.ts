import type { DrillSpec } from './types';

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[♯#]/g, 'sharp')
    .replace(/[♭]/g, 'flat')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Stable key used for personal bests, gates and trend charts, e.g. "chordChanges:G-C" or
 * "tempoLadder:g-major-2oct". Timers and song slots have no measurable result.
 */
export function drillKey(drill: DrillSpec): string | null {
  switch (drill.type) {
    case 'chordChanges':
      return `chordChanges:${drill.chords.join('-')}`;
    case 'chordCheck':
      return `chordCheck:${drill.chord}`;
    case 'tempoLadder': {
      const playback = drill.exercise.type === 'noteSequence' ? drill.exercise.playback : undefined;
      return playback === 'notes' ? null
        : `tempoLadder:${drill.key ?? slugify(drill.label)}${playback === 'echo' ? ':echo' : ''}`;
    }
    case 'noteSequence':
      return drill.playback === 'notes' ? null
        : `noteSequence:${slugify(drill.label)}${drill.playback === 'echo' ? ':echo' : ''}`;
    case 'strumPattern':
      return `strumPattern:${slugify(drill.label)}`;
    case 'timer':
    case 'song':
      return null;
  }
}
