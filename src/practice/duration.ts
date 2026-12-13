import type { PracticePreset, SessionBlock } from './types';

/** Planned length of a block in seconds, including chord-change sets and their rests. */
export function blockDurationSeconds(block: SessionBlock | undefined): number {
  if (!block) return 0;
  if (block.durationSeconds !== undefined) return block.durationSeconds;
  const { drill } = block;
  switch (drill.type) {
    case 'timer':
    case 'song':
      return drill.durationSeconds;
    case 'chordCheck':
      return drill.durationSeconds ?? 0;
    case 'chordChanges':
      return drill.durationSeconds * drill.sets + (drill.restSeconds ?? 0) * (drill.sets - 1);
    case 'strumPattern':
      return (drill.bars * 4 * 60) / drill.bpm;
    default:
      return 0;
  }
}

export function sessionDurationSeconds(preset: PracticePreset): number {
  return Math.round(preset.blocks.reduce((sum, block) => sum + blockDurationSeconds(block), 0));
}
