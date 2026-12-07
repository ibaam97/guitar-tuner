import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { isMicWindowMuted } from '../audio/micInputGate';
import { metronomePlayer } from '../audio/metronome';
import { sharedAudioSource } from '../audio/sharedAudioSource';
import { PitchTracker } from '../dsp/PitchTracker';
import { MIC_SENSITIVITY } from '../dsp/detectionSettings';
import { frequencyToNote } from '../music/notes';
import { getTuning } from '../music/tunings';
import { useSettings } from '../state/settingsStore';
import { expandSequence, matchNoteHit, resolvePosition } from './noteSequence';
import { initialSessionState, transitionSession } from './sessionMachine';
import type { NoteHit } from './noteSequence';
import type { NoteSequenceDrill, PracticePreset, SessionBlock } from './types';

const KEEP_AWAKE_TAG = 'practice-session';

function getSequence(block: SessionBlock | undefined): NoteSequenceDrill | null {
  if (!block) return null;
  if (block.drill.type === 'noteSequence') return block.drill;
  if (block.drill.type === 'tempoLadder' && block.drill.exercise.type === 'noteSequence') {
    return block.drill.exercise;
  }
  return null;
}

function getTempo(block: SessionBlock | undefined): number {
  if (block?.drill.type === 'tempoLadder') return block.drill.startBpm;
  return 72;
}

export function usePracticeSession(preset: PracticePreset, offsetMs: number) {
  const [state, setState] = useState(initialSessionState);
  const [beat, setBeat] = useState<number | null>(null);
  const [noteIndex, setNoteIndex] = useState(0);
  const [lastHit, setLastHit] = useState<NoteHit | null>(null);
  const [lastHitIndex, setLastHitIndex] = useState<number | null>(null);
  const [hitCount, setHitCount] = useState(0);
  const [missCount, setMissCount] = useState(0);
  const [sessionElapsedMs, setSessionElapsedMs] = useState(0);
  const tuningId = useSettings((settings) => settings.tuningId);
  const a4 = useSettings((settings) => settings.a4);
  const customTunings = useSettings((settings) => settings.customTunings);
  const micSensitivity = useSettings((settings) => settings.micSensitivity);
  const clarityThreshold = useSettings((settings) => settings.clarityThreshold);
  const tuning = useMemo(() => getTuning(tuningId, customTunings), [tuningId, customTunings]);
  const block = preset.blocks[state.blockIndex];
  const sequence = getSequence(block);
  const positions = useMemo(
    () => sequence ? expandSequence(sequence) : [],
    [sequence],
  );
  const expectedIndexRef = useRef(0);
  const expectedAtMsRef = useRef(0);
  const lastDetectedMidiRef = useRef<number | null>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const dispatch = useCallback((event: Parameters<typeof transitionSession>[1]) => {
    setState((current) => transitionSession(current, event));
  }, []);

  const start = useCallback(() => {
    expectedIndexRef.current = 0;
    expectedAtMsRef.current = 0;
    lastDetectedMidiRef.current = null;
    setBeat(null);
    setNoteIndex(0);
    setLastHit(null);
    setLastHitIndex(null);
    setHitCount(0);
    setMissCount(0);
    setSessionElapsedMs(0);
    dispatch({ type: 'start' });
  }, [dispatch]);

  const pause = useCallback(() => dispatch({ type: 'pause' }), [dispatch]);
  const resume = useCallback(() => dispatch({ type: 'resume' }), [dispatch]);
  const skip = useCallback(() => dispatch({ type: 'skip', blocks: preset.blocks }), [dispatch, preset.blocks]);
  const end = useCallback(() => dispatch({ type: 'end' }), [dispatch]);

  useEffect(() => {
    if (state.phase === 'idle' || state.phase === 'summary' || state.paused || !block) return;
    let lastAt = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const elapsedMs = now - lastAt;
      lastAt = now;
      if (stateRef.current.phase === 'active') {
        setSessionElapsedMs((previous) => previous + elapsedMs);
      }
      setState((current) => transitionSession(current, { type: 'tick', elapsedMs, block }));
    }, 200);
    return () => clearInterval(timer);
  }, [state.phase, state.paused, state.blockIndex, block]);

  useEffect(() => {
    if (state.phase !== 'next-block') return;
    Haptics.selectionAsync().catch(() => undefined);
    const timer = setTimeout(() => {
      dispatch({ type: 'advance', blocks: preset.blocks });
    }, 350);
    return () => clearTimeout(timer);
  }, [dispatch, preset.blocks, state.phase]);

  useEffect(() => {
    if (state.phase !== 'active') return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
    };
  }, [state.phase]);

  useEffect(() => {
    if (state.phase !== 'active' && state.phase !== 'rest') return;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active' && stateRef.current.phase !== 'countdown') pause();
    });
    return () => subscription.remove();
  }, [pause, state.phase]);

  useEffect(() => {
    if (state.phase !== 'active' || !sequence || positions.length === 0) {
      return;
    }
    let cancelled = false;
    expectedIndexRef.current = 0;
    const subdivisionCount = sequence.subdivision === 'eighth' ? 2 : sequence.subdivision === 'triplet' ? 3 : 1;
    metronomePlayer.start(getTempo(block), (nextBeat) => {
      if (cancelled) return;
      const index = (nextBeat.count * subdivisionCount) % positions.length;
      expectedIndexRef.current = index;
      expectedAtMsRef.current = nextBeat.atMs;
      lastDetectedMidiRef.current = null;
      setLastHit(null);
      setLastHitIndex(null);
      setBeat(nextBeat.index);
      setNoteIndex(index);
    }).catch((error: unknown) => {
      console.error('The practice metronome could not start.', error);
    });
    return () => {
      cancelled = true;
      metronomePlayer.stop();
    };
  }, [block, positions, sequence, state.phase]);

  useEffect(() => {
    if (state.phase !== 'active' || !sequence || positions.length === 0) return;
    const tracker = new PitchTracker();
    tracker.configure({
      clarityThreshold,
      rmsThreshold: MIC_SENSITIVITY[micSensitivity].rmsThreshold,
    });
    const unsubscribe = sharedAudioSource.subscribe((frame) => {
      const frameTimeMs = frame.timeMs ?? performance.now();
      if (isMicWindowMuted(frameTimeMs)) return;
      const frequency = tracker.push(frame.samples, frame.sampleRate, Date.now());
      if (frequency === null) {
        lastDetectedMidiRef.current = null;
        return;
      }
      const pitch = frequencyToNote(frequency, a4, tuning.preferFlats);
      if (!pitch || pitch.midi === lastDetectedMidiRef.current) return;
      lastDetectedMidiRef.current = pitch.midi;
      const expected = resolvePosition(
        positions[expectedIndexRef.current % positions.length],
        tuning,
        a4,
      );
      const result = matchNoteHit(
        frequency,
        expected.frequency,
        frameTimeMs,
        expectedAtMsRef.current,
        offsetMs,
      );
      setLastHit(result);
      setLastHitIndex(expectedIndexRef.current);
      if (result.hit) setHitCount((previous) => previous + 1);
      else setMissCount((previous) => previous + 1);
    });
    return unsubscribe;
  }, [
    a4,
    clarityThreshold,
    micSensitivity,
    offsetMs,
    positions,
    sequence,
    state.phase,
    tuning,
  ]);

  useEffect(() => () => metronomePlayer.stop(), []);

  return {
    state,
    block,
    sequence,
    positions,
    beat,
    noteIndex,
    lastHit,
    lastHitIndex,
    hitCount,
    missCount,
    sessionElapsedMs,
    tuning,
    a4,
    start,
    pause,
    resume,
    skip,
    end,
  };
}
