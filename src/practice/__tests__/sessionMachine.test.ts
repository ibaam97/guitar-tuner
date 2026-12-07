import { initialSessionState, transitionSession } from '../sessionMachine';
import type { SessionBlock } from '../types';

const blocks: SessionBlock[] = [
  { id: 'one', drill: { type: 'timer', label: 'Stretch', durationSeconds: 2 }, restSeconds: 1 },
  { id: 'two', drill: { type: 'timer', label: 'Song', durationSeconds: 3 } },
];

describe('practice session state machine', () => {
  it('runs countdown, a block, a rest, and advances to summary', () => {
    let state = transitionSession(initialSessionState, { type: 'start', countdownMs: 1000 });
    expect(state.phase).toBe('countdown');
    state = transitionSession(state, { type: 'tick', elapsedMs: 1000, block: blocks[0] });
    expect(state).toMatchObject({ phase: 'active', remainingMs: 2000 });
    state = transitionSession(state, { type: 'tick', elapsedMs: 2000, block: blocks[0] });
    expect(state).toMatchObject({ phase: 'rest', remainingMs: 1000 });
    state = transitionSession(state, { type: 'tick', elapsedMs: 1000, block: blocks[0] });
    state = transitionSession(state, { type: 'advance', blocks });
    expect(state).toMatchObject({ phase: 'active', blockIndex: 1, remainingMs: 3000 });
    state = transitionSession(state, { type: 'tick', elapsedMs: 3000, block: blocks[1] });
    state = transitionSession(state, { type: 'advance', blocks });
    expect(state.phase).toBe('summary');
  });

  it('pauses time and lets a user end early', () => {
    let state = transitionSession(initialSessionState, { type: 'start', countdownMs: 0 });
    state = transitionSession(state, { type: 'tick', elapsedMs: 0, block: blocks[0] });
    state = transitionSession(state, { type: 'pause' });
    expect(transitionSession(state, { type: 'tick', elapsedMs: 1000, block: blocks[0] }).remainingMs)
      .toBe(state.remainingMs);
    expect(transitionSession(state, { type: 'end' }).phase).toBe('summary');
  });
});
