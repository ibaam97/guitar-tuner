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

  it('pauses the pre-block countdown', () => {
    let state = transitionSession(initialSessionState, { type: 'start', countdownMs: 3000 });
    state = transitionSession(state, { type: 'pause' });
    state = transitionSession(state, { type: 'tick', elapsedMs: 5000, block: blocks[0] });
    expect(state).toMatchObject({ phase: 'countdown', remainingMs: 3000, paused: true });
    state = transitionSession(state, { type: 'resume' });
    expect(transitionSession(state, { type: 'tick', elapsedMs: 3000, block: blocks[0] }).phase).toBe('active');
  });

  it('repeats chord-change sets with rests before advancing', () => {
    const chordBlock: SessionBlock = {
      id: 'changes',
      drill: {
        type: 'chordChanges',
        label: 'E to A',
        chords: ['E', 'A'],
        durationSeconds: 1,
        sets: 2,
        restSeconds: 0.5,
      },
    };
    const blocks: SessionBlock[] = [
      chordBlock,
      { id: 'next', drill: { type: 'timer', label: 'Song', durationSeconds: 2 } },
    ];
    let state = transitionSession(initialSessionState, { type: 'start', countdownMs: 0 });
    state = transitionSession(state, { type: 'tick', elapsedMs: 0, block: chordBlock });
    state = transitionSession(state, { type: 'tick', elapsedMs: 1000, block: chordBlock });
    expect(state).toMatchObject({ phase: 'rest', setIndex: 1, remainingMs: 500 });
    state = transitionSession(state, { type: 'tick', elapsedMs: 500, block: chordBlock });
    expect(state).toMatchObject({ phase: 'active', blockIndex: 0, setIndex: 1, remainingMs: 1000 });
    state = transitionSession(state, { type: 'tick', elapsedMs: 1000, block: chordBlock });
    state = transitionSession(state, { type: 'advance', blocks });
    expect(state).toMatchObject({ phase: 'active', blockIndex: 1, setIndex: 0, remainingMs: 2000 });
  });
});
