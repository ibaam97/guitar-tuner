import { parseNote } from '../../music/notes';
import { drillKey } from '../drillKeys';
import { practicePaths } from '../paths';
import { getPracticePreset, practicePresets } from '../presets';
import { bundledSongs } from '../songs';
import type { DrillSpec, FretboardPosition } from '../types';

const OPEN_STRINGS: Record<number, string> = { 6: 'E2', 5: 'A2', 4: 'D3', 3: 'G3', 2: 'B3', 1: 'E4' };

function positionsIn(drill: DrillSpec): FretboardPosition[] {
  switch (drill.type) {
    case 'noteSequence':
      return [...drill.notes, ...(drill.overlay?.notes ?? [])];
    case 'tempoLadder':
      return positionsIn(drill.exercise);
    default:
      return [];
  }
}

const presetPositions = practicePresets.flatMap((preset) => preset.blocks.flatMap((block) => (
  positionsIn(block.drill).map((position) => ({ owner: `${preset.id}/${block.id}`, position }))
)));
const songPositions = bundledSongs.flatMap((song) => (
  song.kind === 'bundled'
    ? song.sequence.notes.map((position) => ({ owner: `song/${song.id}`, position }))
    : []
));

describe('content fretboard positions', () => {
  it('has positions to check', () => {
    expect(presetPositions.length).toBeGreaterThan(100);
    expect(songPositions.length).toBeGreaterThan(100);
  });

  it.each([...presetPositions, ...songPositions])('$owner $position.note$position.octave matches standard tuning', ({ position }) => {
    const open = OPEN_STRINGS[position.string];
    expect(open).toBeDefined();
    expect(parseNote(`${position.note}${position.octave}`)).toBe(parseNote(open) + position.fret);
  });
});

describe('path gates', () => {
  it.each(practicePaths)('$id gates use drill keys from its sessions', (path) => {
    const keys = new Set(path.weeks.flatMap((week) => week.days.flatMap((day) => (
      getPracticePreset(day.sessionId)?.blocks.map((block) => drillKey(block.drill)) ?? []
    ))));
    for (const week of path.weeks) {
      if (!week.gate) continue;
      expect(keys).toContain(week.gate.key);
      expect(week.gate.key.startsWith(`${week.gate.type}:`)).toBe(true);
    }
  });
});
