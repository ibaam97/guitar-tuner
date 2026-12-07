import { createTempoLadderState, holdTempo, recordTempoRun } from '../tempoLadder';
import type { TempoLadderDrill } from '../types';

const drill: TempoLadderDrill = {
  type: 'tempoLadder',
  label: 'Scale',
  exercise: {
    type: 'noteSequence',
    label: 'Scale',
    notes: [{ note: 'A', octave: 2, string: 6, fret: 5 }],
    loop: true,
    direction: 'up',
    subdivision: 'eighth',
  },
  startBpm: 76,
  targetBpm: 100,
  step: 4,
  fineStep: 2,
  cleanRunsToAdvance: 2,
};

it('advances after clean runs and switches to fine steps above 80% of target', () => {
  let state = createTempoLadderState(drill);
  state = recordTempoRun(state, drill, true);
  expect(state.bpm).toBe(76);
  state = recordTempoRun(state, drill, true);
  expect(state.bpm).toBe(80);
  state = recordTempoRun(state, drill, true);
  state = recordTempoRun(state, drill, true);
  expect(state.bpm).toBe(84);
});

it('resets clean runs on a miss, caps at target, and can hold tempo', () => {
  let state = createTempoLadderState(drill);
  state = recordTempoRun(state, drill, true);
  state = recordTempoRun(state, drill, false);
  expect(state.consecutiveCleanRuns).toBe(0);
  state = holdTempo({ ...state, consecutiveCleanRuns: 1 });
  expect(state.consecutiveCleanRuns).toBe(0);
  state = recordTempoRun({ ...state, bpm: 100 }, drill, true);
  expect(state.targetReached).toBe(true);
  expect(state.highestCleanBpm).toBe(100);
});
