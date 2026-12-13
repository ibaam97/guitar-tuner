import type { SessionBlock } from './types';

export type SessionPhase = 'idle' | 'countdown' | 'active' | 'rest' | 'next-block' | 'summary';

export interface SessionMachineState {
  phase: SessionPhase;
  blockIndex: number;
  setIndex: number;
  remainingMs: number;
  elapsedMs: number;
  paused: boolean;
}

export type SessionEvent =
  | { type: 'start'; countdownMs?: number }
  | { type: 'tick'; elapsedMs: number; block: SessionBlock }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'skip'; blocks: readonly SessionBlock[] }
  | { type: 'advance'; blocks: readonly SessionBlock[] }
  | { type: 'end' };

export const initialSessionState: SessionMachineState = {
  phase: 'idle',
  blockIndex: 0,
  setIndex: 0,
  remainingMs: 0,
  elapsedMs: 0,
  paused: false,
};

function blockDurationMs(block: SessionBlock): number {
  const seconds = block.durationSeconds
    ?? (block.drill.type === 'timer' || block.drill.type === 'song'
      ? block.drill.durationSeconds
      : block.drill.type === 'chordCheck' || block.drill.type === 'chordChanges'
        ? block.drill.durationSeconds ?? 0
        : block.drill.type === 'strumPattern'
          ? block.drill.bars * 4 * 60 / block.drill.bpm
          : 0);
  return seconds * 1000;
}

function transitionFromRest(
  state: SessionMachineState,
  event: Extract<SessionEvent, { type: 'tick' }>,
): SessionMachineState {
  const { block } = event;
  if (
    block.drill.type === 'chordChanges'
    && state.setIndex > 0
    && state.setIndex < block.drill.sets
  ) {
    return {
      ...state,
      phase: 'active',
      remainingMs: blockDurationMs(block),
      elapsedMs: 0,
    };
  }
  return { ...state, phase: 'next-block', blockIndex: state.blockIndex + 1, remainingMs: 0 };
}

export function transitionSession(
  state: SessionMachineState,
  event: SessionEvent,
): SessionMachineState {
  if (event.type === 'end') return { ...state, phase: 'summary', paused: false };
  if (event.type === 'start' && state.phase === 'idle') {
    return {
      ...state,
      phase: 'countdown',
      remainingMs: event.countdownMs ?? 3000,
      elapsedMs: 0,
    };
  }
  if (
    event.type === 'pause' &&
    (state.phase === 'countdown' || state.phase === 'active' || state.phase === 'rest') &&
    !state.paused
  ) {
    return { ...state, paused: true };
  }
  if (event.type === 'resume' && state.paused) return { ...state, paused: false };
  if (event.type === 'skip' && state.phase !== 'idle' && state.phase !== 'summary') {
    const nextBlockIndex = state.blockIndex + 1;
    return {
      ...state,
      phase: nextBlockIndex >= event.blocks.length ? 'summary' : 'next-block',
      blockIndex: nextBlockIndex,
      setIndex: 0,
      remainingMs: 0,
      paused: false,
    };
  }
  if (event.type === 'advance' && state.phase === 'next-block') {
    return state.blockIndex >= event.blocks.length
      ? { ...state, phase: 'summary', remainingMs: 0 }
      : {
          ...state,
          phase: 'active',
          setIndex: 0,
          remainingMs: blockDurationMs(event.blocks[state.blockIndex]),
          elapsedMs: 0,
        };
  }
  if (event.type === 'tick' && !state.paused && state.phase !== 'idle' && state.phase !== 'summary') {
    const elapsedMs = Math.max(0, event.elapsedMs);
    const remainingMs = Math.max(0, state.remainingMs - elapsedMs);
    if (state.phase === 'countdown') {
      return remainingMs === 0
        ? { ...state, phase: 'active', setIndex: 0, remainingMs: blockDurationMs(event.block), elapsedMs: 0 }
        : { ...state, remainingMs };
    }
    if (remainingMs > 0) {
      return {
        ...state,
        remainingMs,
        elapsedMs: state.phase === 'active' ? state.elapsedMs + elapsedMs : state.elapsedMs,
      };
    }
    if (state.phase === 'rest') return transitionFromRest(state, event);
    if (state.phase === 'active' && event.block.drill.type === 'chordChanges') {
      if (state.setIndex + 1 < event.block.drill.sets) {
        const restSeconds = event.block.restSeconds ?? event.block.drill.restSeconds ?? 0;
        if (restSeconds > 0) {
          return {
            ...state,
            phase: 'rest',
            setIndex: state.setIndex + 1,
            remainingMs: restSeconds * 1000,
          };
        }
        return {
          ...state,
          phase: 'active',
          setIndex: state.setIndex + 1,
          remainingMs: blockDurationMs(event.block),
          elapsedMs: 0,
        };
      }
    }
    if (
      state.phase === 'active'
      && event.block.restSeconds
      && event.block.drill.type !== 'chordChanges'
    ) {
      return { ...state, phase: 'rest', remainingMs: event.block.restSeconds * 1000 };
    }
    if (state.phase === 'active') {
      return { ...state, phase: 'next-block', blockIndex: state.blockIndex + 1, remainingMs: 0 };
    }
  }
  return state;
}
