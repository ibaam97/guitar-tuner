import type { TempoLadderDrill } from './types';

export interface TempoLadderState {
  bpm: number;
  consecutiveCleanRuns: number;
  highestCleanBpm: number;
  targetReached: boolean;
}

export function createTempoLadderState(drill: TempoLadderDrill): TempoLadderState {
  return {
    bpm: drill.startBpm,
    consecutiveCleanRuns: 0,
    highestCleanBpm: 0,
    targetReached: false,
  };
}

export function recordTempoRun(
  state: TempoLadderState,
  drill: TempoLadderDrill,
  clean: boolean,
): TempoLadderState {
  const requiredCleanRuns = drill.cleanRunsToAdvance ?? 3;
  const step = state.bpm > drill.targetBpm * 0.8
    ? drill.fineStep ?? 2
    : drill.step ?? 4;
  const consecutiveCleanRuns = clean ? state.consecutiveCleanRuns + 1 : 0;
  const advanced = consecutiveCleanRuns >= requiredCleanRuns;
  const bpm = advanced ? Math.min(drill.targetBpm, state.bpm + step) : state.bpm;
  const reachedTarget = clean && state.bpm >= drill.targetBpm;
  return {
    bpm,
    consecutiveCleanRuns: advanced ? 0 : consecutiveCleanRuns,
    highestCleanBpm: clean ? Math.max(state.highestCleanBpm, state.bpm) : state.highestCleanBpm,
    targetReached: state.targetReached || reachedTarget,
  };
}

export function holdTempo(state: TempoLadderState): TempoLadderState {
  return { ...state, consecutiveCleanRuns: 0 };
}
