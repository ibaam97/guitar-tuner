import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { isMicWindowMuted } from '../audio/micInputGate';
import { metronomePlayer } from '../audio/metronome';
import { sharedAudioSource } from '../audio/sharedAudioSource';
import { CHORD_WINDOW_SIZE, matchChord, type ChordMatch } from '../dsp/chromagram';
import { OnsetDetector } from '../dsp/onset';
import { MIC_SENSITIVITY } from '../dsp/detectionSettings';
import { PitchTracker } from '../dsp/PitchTracker';
import { RingBuffer } from '../dsp/RingBuffer';
import { chordRootPitchClass, intervalName } from '../music/intervals';
import { frequencyToNote, parseNote } from '../music/notes';
import { getTuning } from '../music/tunings';
import { useSettings } from '../state/settingsStore';
import { namedChordVoicing, pitchClassName, resolveNamedChord, resolveVoicing } from './chords';
import { expandSequence, isCleanSequenceRun, matchNoteHit, resolvePosition, sequenceCue } from './noteSequence';
import type { BlockResult } from './progress';
import { blockResult } from './results';
import type { NoteHit } from './noteSequence';
import {
  createTempoLadderState,
  holdTempo,
  recordTempoRun,
  type TempoLadderState,
} from './tempoLadder';
import {
  expectedStrumTimes,
  initialChordChangeState,
  recordChordChange,
  scoreStrumPattern,
  type ChordChangeState,
  type StrumPatternScore,
} from './strumPattern';
import { initialSessionState, transitionSession } from './sessionMachine';
import type {
  ChordChangesDrill,
  ChordCheckDrill,
  NoteSequenceDrill,
  PracticePreset,
  SessionBlock,
  SequencePlayback,
  StrumPatternDrill,
  TempoLadderDrill,
} from './types';

const KEEP_AWAKE_TAG = 'practice-session';

interface PendingNoteOnset {
  atMs: number;
  expectedAtMs: number;
  expectedIndex: number;
  previousMidi: number | null;
  candidateMidi: number | null;
  candidateFrames: number;
}

function getSequence(block: SessionBlock | undefined): NoteSequenceDrill | null {
  if (!block) return null;
  if (block.drill.type === 'noteSequence') return block.drill;
  if (block.drill.type === 'tempoLadder' && block.drill.exercise.type === 'noteSequence') {
    return block.drill.exercise;
  }
  return null;
}

function getTempoLadder(block: SessionBlock | undefined): TempoLadderDrill | null {
  return block?.drill.type === 'tempoLadder' ? block.drill : null;
}

function getStrumPattern(block: SessionBlock | undefined): StrumPatternDrill | null {
  if (!block) return null;
  if (block.drill.type === 'strumPattern') return block.drill;
  if (block.drill.type === 'tempoLadder' && block.drill.exercise.type === 'strumPattern') {
    return block.drill.exercise;
  }
  return null;
}

function getChordCheck(block: SessionBlock | undefined): ChordCheckDrill | null {
  return block?.drill.type === 'chordCheck' ? block.drill : null;
}

function getChordChanges(block: SessionBlock | undefined): ChordChangesDrill | null {
  return block?.drill.type === 'chordChanges' ? block.drill : null;
}

function subdivisionCount(sequence: NoteSequenceDrill | null): number {
  if (!sequence || sequence.subdivision === 'quarter') return 1;
  return sequence.subdivision === 'eighth' ? 2 : 3;
}

function patternSubdivisionCount(pattern: StrumPatternDrill | null): number {
  if (!pattern || pattern.pattern.length <= 4) return 1;
  return pattern.pattern.length === 12 ? 3 : 2;
}

function drillBpm(
  block: SessionBlock | undefined,
  tempoBpm: number | null,
): number {
  if (tempoBpm !== null) return tempoBpm;
  const pattern = getStrumPattern(block);
  return pattern?.bpm ?? getTempoLadder(block)?.startBpm ?? 72;
}

function asMissingStringLabels(
  pitchClasses: readonly number[],
  voicing: readonly (number | null)[] | null,
  tuningNotes: readonly string[],
  rootPitchClass: number | null = null,
): string[] {
  const noteLabel = (pitchClass: number) => rootPitchClass === null
    ? pitchClassName(pitchClass)
    : `${pitchClassName(pitchClass)} · ${intervalName(pitchClass, rootPitchClass)}`;
  if (!voicing) return pitchClasses.map(noteLabel);
  const labels = pitchClasses.flatMap((pitchClass) => {
    const index = voicing.findIndex((fret, stringIndex) => (
      fret !== null
      && (parseNote(tuningNotes[stringIndex]) + fret) % 12 === pitchClass
    ));
    if (index < 0) return [noteLabel(pitchClass)];
    const stringNumber = tuningNotes.length - index;
    return [`String ${stringNumber} (${noteLabel(pitchClass)})`];
  });
  return labels;
}

export function usePracticeSession(preset: PracticePreset, offsetMs: number) {
  const [state, setState] = useState(initialSessionState);
  const [beat, setBeat] = useState<number | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [playbackOverride, setPlaybackOverride] = useState<{ blockIndex: number; mode: SequencePlayback } | null>(null);
  const [noteIndex, setNoteIndex] = useState(0);
  const [lastHit, setLastHit] = useState<NoteHit | null>(null);
  const [lastHitIndex, setLastHitIndex] = useState<number | null>(null);
  const [hitCount, setHitCount] = useState(0);
  const [missCount, setMissCount] = useState(0);
  const [strumCount, setStrumCount] = useState(0);
  const [cleanChangeCount, setCleanChangeCount] = useState(0);
  const [chordMatch, setChordMatch] = useState<ChordMatch | null>(null);
  const [chordMatchName, setChordMatchName] = useState<string | null>(null);
  const [fallbackPending, setFallbackPending] = useState(false);
  const [manualChordConfirmed, setManualChordConfirmed] = useState(false);
  const [strumScore, setStrumScore] = useState<StrumPatternScore | null>(null);
  const [tempoLadderState, setTempoLadderState] = useState<TempoLadderState | null>(null);
  const [sessionElapsedMs, setSessionElapsedMs] = useState(0);
  const [results, setResults] = useState<BlockResult[]>([]);
  const [summaryReady, setSummaryReady] = useState(false);
  const [startedAtMs, setStartedAtMs] = useState<number | null>(null);
  const capturedBlocksRef = useRef(new Set<number>());
  const lastPlaybackRef = useRef<SequencePlayback>('click');
  const lastActiveBlockRef = useRef<number | null>(null);
  // Active time across all sets of the current block; the machine resets elapsedMs per set.
  const blockActiveMsRef = useRef(0);
  const tuningId = useSettings((settings) => settings.tuningId);
  const a4 = useSettings((settings) => settings.a4);
  const customTunings = useSettings((settings) => settings.customTunings);
  const micSensitivity = useSettings((settings) => settings.micSensitivity);
  const clarityThreshold = useSettings((settings) => settings.clarityThreshold);
  const fretboardLabels = useSettings((settings) => settings.fretboardLabels);
  const tuning = useMemo(() => getTuning(tuningId, customTunings), [tuningId, customTunings]);
  const block = preset.blocks[state.blockIndex];
  const sequence = getSequence(block);
  const playback = playbackOverride?.blockIndex === state.blockIndex
    ? playbackOverride.mode : sequence?.playback ?? 'click';
  const tempoDrill = getTempoLadder(block);
  const pattern = getStrumPattern(block);
  const chordCheck = getChordCheck(block);
  const chordChanges = getChordChanges(block);
  const expectedVoicing = useMemo(
    () => chordCheck
      ? chordCheck.voicing
      : chordChanges
        ? namedChordVoicing(chordChanges.chords[0], tuning)
        : null,
    [chordChanges, chordCheck, tuning],
  );
  const positions = useMemo(
    () => sequence ? expandSequence(sequence) : [],
    [sequence],
  );
  const expectedIndexRef = useRef(0);
  const expectedAtMsRef = useRef(0);
  const pendingNoteOnsetRef = useRef<PendingNoteOnset | null>(null);
  const lastObservedMidiRef = useRef<number | null>(null);
  const pendingChordAnalysisRef = useRef(false);
  const currentSlotHitRef = useRef<NoteHit | null>(null);
  const runHitsRef = useRef<NoteHit[]>([]);
  const sequenceStartedRef = useRef(false);
  const chordChangeStateRef = useRef<ChordChangeState>(initialChordChangeState);
  const patternStartAtMsRef = useRef<number | null>(null);
  const patternOnsetsRef = useRef<number[]>([]);
  const patternAllOnsetsRef = useRef<number[]>([]);
  const patternBarStartAtMsRef = useRef<number | null>(null);
  const patternBarsRecordedRef = useRef(0);
  const pendingChordIndexRef = useRef<0 | 1 | null>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const dispatch = useCallback((event: Parameters<typeof transitionSession>[1]) => {
    setState((current) => transitionSession(current, event));
  }, []);

  const resetDrillState = useCallback(() => {
    expectedIndexRef.current = 0;
    expectedAtMsRef.current = 0;
    pendingNoteOnsetRef.current = null;
    lastObservedMidiRef.current = null;
    pendingChordAnalysisRef.current = false;
    currentSlotHitRef.current = null;
    runHitsRef.current = [];
    sequenceStartedRef.current = false;
    chordChangeStateRef.current = initialChordChangeState;
    patternStartAtMsRef.current = null;
    patternOnsetsRef.current = [];
    patternAllOnsetsRef.current = [];
    patternBarStartAtMsRef.current = null;
    patternBarsRecordedRef.current = 0;
    pendingChordIndexRef.current = null;
    blockActiveMsRef.current = 0;
    setBeat(null);
    setAudioError(null);
    setListening(false);
    setNoteIndex(0);
    setLastHit(null);
    setLastHitIndex(null);
    setHitCount(0);
    setMissCount(0);
    setStrumCount(0);
    setCleanChangeCount(0);
    setChordMatch(null);
    setChordMatchName(null);
    setFallbackPending(false);
    setManualChordConfirmed(false);
    setStrumScore(null);
  }, []);

  const start = useCallback(() => {
    resetDrillState();
    setSessionElapsedMs(0);
    setResults([]);
    setSummaryReady(false);
    setStartedAtMs(Date.now());
    capturedBlocksRef.current = new Set();
    lastActiveBlockRef.current = null;
    setTempoLadderState(tempoDrill ? createTempoLadderState(tempoDrill) : null);
    dispatch({ type: 'start' });
  }, [dispatch, resetDrillState, tempoDrill]);

  const pause = useCallback(() => dispatch({ type: 'pause' }), [dispatch]);
  const resume = useCallback(() => {
    setAudioError(null);
    dispatch({ type: 'resume' });
  }, [dispatch]);
  const skip = useCallback(() => dispatch({ type: 'skip', blocks: preset.blocks }), [dispatch, preset.blocks]);
  const end = useCallback(() => dispatch({ type: 'end' }), [dispatch]);
  const setPlayback = useCallback((mode: SequencePlayback) => {
    if (mode === playback) return;
    setPlaybackOverride({ blockIndex: state.blockIndex, mode });
    setLastHit(null);
    setLastHitIndex(null);
    setHitCount(0);
    setMissCount(0);
    setAudioError(null);
    setListening(mode !== 'click');
    setTempoLadderState(tempoDrill ? createTempoLadderState(tempoDrill) : null);
  }, [playback, state.blockIndex, tempoDrill]);
  const holdCurrentTempo = useCallback(() => {
    setTempoLadderState((current) => current ? holdTempo(current) : current);
  }, []);
  const confirmChord = useCallback(() => {
    if (!fallbackPending) return;
    setFallbackPending(false);
    setManualChordConfirmed(true);
    if (chordChanges) {
      const chordIndex = pendingChordIndexRef.current
        ?? (chordChangeStateRef.current.lastChordIndex === 0 ? 1 : 0);
      chordChangeStateRef.current = recordChordChange(chordChangeStateRef.current, chordIndex);
      setCleanChangeCount(chordChangeStateRef.current.cleanChanges);
      setChordMatchName(chordChanges.chords[chordIndex]);
    } else {
      setHitCount((previous) => previous + 1);
    }
    pendingChordIndexRef.current = null;
  }, [chordChanges, fallbackPending]);

  useEffect(() => {
    if (state.phase === 'idle' || state.phase === 'summary' || state.paused || !block) return;
    let lastAt = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const elapsedMs = now - lastAt;
      lastAt = now;
      if (stateRef.current.phase === 'active') {
        blockActiveMsRef.current += elapsedMs;
        setSessionElapsedMs((previous) => previous + elapsedMs);
      }
      setState((current) => transitionSession(current, { type: 'tick', elapsedMs, block }));
    }, 200);
    return () => clearInterval(timer);
  }, [state.phase, state.paused, state.blockIndex, block]);

  // Capture a block's result as it ends, before the next block resets the drill counters.
  useEffect(() => {
    if (state.phase === 'active' || state.phase === 'rest') {
      lastActiveBlockRef.current = state.blockIndex;
      lastPlaybackRef.current = playback;
      return;
    }
    if (state.phase !== 'next-block' && state.phase !== 'summary') return;
    const index = lastActiveBlockRef.current;
    lastActiveBlockRef.current = null;
    const endedBlock = index === null ? undefined : preset.blocks[index];
    if (index !== null && endedBlock && !capturedBlocksRef.current.has(index)) {
      capturedBlocksRef.current.add(index);
      // Score every strum in the block; strumScore only holds the latest bar at this point.
      const endedPattern = getStrumPattern(endedBlock);
      const strumTimingErrorsMs = endedPattern && patternStartAtMsRef.current !== null
        ? scoreStrumPattern(
            expectedStrumTimes(
              { ...endedPattern, bpm: drillBpm(endedBlock, tempoLadderState?.bpm ?? null) },
              patternStartAtMsRef.current,
            ),
            patternAllOnsetsRef.current,
            offsetMs,
          ).timingErrorsMs
        : null;
      const resultBlock = endedBlock.drill.type === 'noteSequence'
        ? { ...endedBlock, drill: { ...endedBlock.drill, playback: lastPlaybackRef.current } }
        : endedBlock.drill.type === 'tempoLadder' && endedBlock.drill.exercise.type === 'noteSequence'
          ? {
              ...endedBlock,
              drill: {
                ...endedBlock.drill,
                exercise: { ...endedBlock.drill.exercise, playback: lastPlaybackRef.current },
              },
            }
          : endedBlock;
      const result = blockResult(resultBlock, {
        hitCount,
        missCount,
        cleanChangeCount,
        strumTimingErrorsMs,
        highestCleanBpm: tempoLadderState?.highestCleanBpm ?? null,
        activeMs: blockActiveMsRef.current,
      });
      if (result) setResults((previous) => [...previous, result]);
    }
    // Batched with the final result so the summary never saves a log missing its last block.
    if (state.phase === 'summary') setSummaryReady(true);
    // Only phase and block changes should trigger a capture; counters are read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.blockIndex]);

  useEffect(() => {
    if (state.phase !== 'next-block') return;
    Haptics.selectionAsync().catch(() => undefined);
    const timer = setTimeout(() => {
      if (state.blockIndex < preset.blocks.length) {
        resetDrillState();
        const nextTempoDrill = getTempoLadder(preset.blocks[state.blockIndex]);
        setTempoLadderState(nextTempoDrill ? createTempoLadderState(nextTempoDrill) : null);
      }
      dispatch({ type: 'advance', blocks: preset.blocks });
    }, 350);
    return () => clearTimeout(timer);
  }, [dispatch, preset.blocks, resetDrillState, state.blockIndex, state.phase]);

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
    if (state.phase !== 'active' || state.paused || (!sequence && !pattern)) return;
    let cancelled = false;
    lastPlaybackRef.current = playback;
    let previousSlotListening = true;
    expectedIndexRef.current = 0;
    expectedAtMsRef.current = 0;
    pendingNoteOnsetRef.current = null;
    lastObservedMidiRef.current = null;
    currentSlotHitRef.current = null;
    runHitsRef.current = [];
    sequenceStartedRef.current = false;
    patternStartAtMsRef.current = null;
    patternOnsetsRef.current = [];
    patternAllOnsetsRef.current = [];
    patternBarStartAtMsRef.current = null;
    patternBarsRecordedRef.current = 0;
    const subdivisions = sequence
      ? subdivisionCount(sequence)
      : patternSubdivisionCount(pattern);
    const tempoBpm = tempoLadderState?.bpm ?? null;
    const bpm = drillBpm(block, tempoBpm);
    const effectivePattern = pattern ? { ...pattern, bpm } : null;

    metronomePlayer.start(bpm, (nextBeat) => {
      if (cancelled) return;
      setBeat(nextBeat.index);
      if (sequence && positions.length > 0) {
        const cue = sequenceCue(nextBeat.count * subdivisions + nextBeat.subdivisionIndex, positions.length, playback);
        const index = cue.index;
        if (sequenceStartedRef.current && !previousSlotListening) {
          runHitsRef.current.push(currentSlotHitRef.current ?? {
            hit: false,
            centsOff: 0,
            timingErrorMs: 1000,
          });
          if (!currentSlotHitRef.current && playback === 'echo') setMissCount((previous) => previous + 1);
          if (runHitsRef.current.length === positions.length) {
            const clean = isCleanSequenceRun(runHitsRef.current);
            if (tempoDrill) {
              setTempoLadderState((current) => current
                ? recordTempoRun(current, tempoDrill, clean)
                : current);
            }
            runHitsRef.current = [];
          }
        }
        sequenceStartedRef.current = true;
        previousSlotListening = cue.listening;
        setListening(cue.listening);
        currentSlotHitRef.current = null;
        pendingNoteOnsetRef.current = null;
        expectedIndexRef.current = index;
        expectedAtMsRef.current = cue.listening ? 0 : nextBeat.atMs;
        setNoteIndex(index);
      }

      if (
        effectivePattern
        && nextBeat.index === 0
        && nextBeat.subdivisionIndex === 0
      ) {
        if (patternBarStartAtMsRef.current !== null) {
          const barPattern = { ...effectivePattern, bars: 1 };
          const expected = expectedStrumTimes(barPattern, patternBarStartAtMsRef.current);
          const actual = patternOnsetsRef.current.filter(
            (atMs) => atMs >= patternBarStartAtMsRef.current! && atMs < nextBeat.atMs,
          );
          const score = scoreStrumPattern(expected, actual, offsetMs);
          setStrumScore(score);
          patternBarsRecordedRef.current += 1;
          if (tempoDrill) {
            const clean = score.missed === 0
              && score.extra === 0
              && score.timingErrorsMs.length > 0
              && score.timingErrorsMs.every((error) => Math.abs(error) < 35);
            setTempoLadderState((current) => current
              ? recordTempoRun(current, tempoDrill, clean)
              : current);
          }
          patternOnsetsRef.current = patternOnsetsRef.current.filter((atMs) => atMs >= nextBeat.atMs);
        }
        patternBarStartAtMsRef.current = nextBeat.atMs;
        patternStartAtMsRef.current ??= nextBeat.atMs;
      }
    }, subdivisions, sequence && playback !== 'click' ? (slot) => {
      const cue = sequenceCue(slot, positions.length, playback);
      return cue.listening ? resolvePosition(positions[cue.index], tuning, a4).frequency : null;
    } : undefined).catch((reason: unknown) => {
      if (cancelled) return;
      metronomePlayer.stop();
      setAudioError(reason instanceof Error ? reason.message : String(reason));
      pause();
    });

    return () => {
      cancelled = true;
      metronomePlayer.stop();
      setBeat(null);
    };
  }, [
    block,
    offsetMs,
    pattern,
    playback,
    positions,
    sequence,
    state.paused,
    state.phase,
    tempoDrill,
    tempoLadderState?.bpm,
    a4,
    tuning,
    pause,
  ]);

  const previousPhaseRef = useRef(state.phase);
  useEffect(() => {
    const previousPhase = previousPhaseRef.current;
    if (previousPhase === 'active' && state.phase !== 'active' && pattern && patternStartAtMsRef.current !== null) {
      const bpm = drillBpm(block, tempoLadderState?.bpm ?? null);
      const effectivePattern = { ...pattern, bpm };
      const expected = expectedStrumTimes(effectivePattern, patternStartAtMsRef.current);
      const score = scoreStrumPattern(expected, patternAllOnsetsRef.current, offsetMs);
      setStrumScore(score);
      if (tempoDrill) return;
    }
    previousPhaseRef.current = state.phase;
  }, [block, offsetMs, pattern, state.phase, tempoDrill, tempoLadderState]);

  useEffect(() => {
    if (state.phase !== 'active' || state.paused || (!sequence && !chordCheck && !chordChanges && !pattern)) return;
    const tracker = sequence ? new PitchTracker() : null;
    tracker?.configure({
      clarityThreshold,
      rmsThreshold: MIC_SENSITIVITY[micSensitivity].rmsThreshold,
    });
    const onsetDetector = new OnsetDetector();
    const chordWindow = new RingBuffer(CHORD_WINDOW_SIZE);
    pendingChordAnalysisRef.current = false;
    const checkNotes = chordCheck ? resolveVoicing(chordCheck.voicing, tuning) : null;
    const changeNotes = chordChanges
      ? chordChanges.chords.map((name) => resolveNamedChord(name, tuning))
      : null;
    const unsubscribe = sharedAudioSource.subscribe((frame) => {
      const frameTimeMs = frame.timeMs ?? performance.now();
      if (sequence && expectedAtMsRef.current === 0) return;
      if (isMicWindowMuted(frameTimeMs)) return;
      if (chordCheck || chordChanges) chordWindow.push(frame.samples);
      const onset = onsetDetector.push(frame.samples, frameTimeMs);

      if (tracker) {
        const frequency = tracker.push(frame.samples, frame.sampleRate, Date.now());
        const pitch = frequency === null ? null : frequencyToNote(frequency, a4, tuning.preferFlats);
        const midi = pitch?.midi ?? null;
        if (onset && expectedAtMsRef.current > 0 && !currentSlotHitRef.current) {
          pendingNoteOnsetRef.current = {
            atMs: onset.atMs,
            expectedAtMs: expectedAtMsRef.current,
            expectedIndex: expectedIndexRef.current,
            previousMidi: lastObservedMidiRef.current,
            candidateMidi: null,
            candidateFrames: 0,
          };
        }
        const pending = pendingNoteOnsetRef.current;
        if (pending && midi !== null && frequency !== null) {
          const ageMs = frameTimeMs - pending.atMs;
          if (midi !== pending.previousMidi || ageMs >= 100) {
            if (midi === pending.candidateMidi) pending.candidateFrames += 1;
            else {
              pending.candidateMidi = midi;
              pending.candidateFrames = 1;
            }
            if (pending.candidateFrames >= 2 || ageMs >= 120) {
              const expected = resolvePosition(
                positions[pending.expectedIndex % positions.length],
                tuning,
                a4,
              );
              const result = matchNoteHit(
                frequency,
                expected.frequency,
                pending.atMs,
                pending.expectedAtMs,
                offsetMs,
              );
              if (expectedIndexRef.current === pending.expectedIndex) currentSlotHitRef.current = result;
              setLastHit(result);
              setLastHitIndex(pending.expectedIndex);
              if (result.hit) setHitCount((previous) => previous + 1);
              else setMissCount((previous) => previous + 1);
              pendingNoteOnsetRef.current = null;
            }
          }
        }
        lastObservedMidiRef.current = midi;
      }

      if (onset) {
        if (pattern || chordCheck || chordChanges) {
          setStrumCount((previous) => previous + 1);
        }
        if (pattern) {
          patternOnsetsRef.current.push(onset.atMs);
          patternAllOnsetsRef.current.push(onset.atMs);
        }
        if (chordCheck || chordChanges) {
          chordWindow.reset();
          chordWindow.push(frame.samples);
          pendingChordAnalysisRef.current = true;
        }
      }

      if (
        (!chordCheck && !chordChanges)
        || !pendingChordAnalysisRef.current
        || !chordWindow.isFull
      ) return;
      pendingChordAnalysisRef.current = false;
      const samples = chordWindow.read();
      if (chordCheck) {
        const result = checkNotes
          ? matchChord(samples, frame.sampleRate, checkNotes)
          : null;
        setChordMatch(result);
        setChordMatchName(chordCheck.chord);
        setManualChordConfirmed(false);
        if (!result || result.confidenceLow) {
          pendingChordIndexRef.current = null;
          setFallbackPending(true);
        } else {
          setFallbackPending(false);
          if (result.clean) setHitCount((previous) => previous + 1);
          else setMissCount((previous) => previous + 1);
        }
        return;
      }

      if (!chordChanges || !changeNotes) return;
      const results = changeNotes.map((notes) => notes
        ? matchChord(samples, frame.sampleRate, notes)
        : null);
      const confident = results.filter((result): result is ChordMatch => result !== null);
      const best = confident.sort((left, right) => right.similarity - left.similarity)[0] ?? null;
      setChordMatch(best);
      setManualChordConfirmed(false);
      if (!best || best.confidenceLow) {
        pendingChordIndexRef.current = chordChangeStateRef.current.lastChordIndex === null
          ? 0
          : chordChangeStateRef.current.lastChordIndex === 0 ? 1 : 0;
        setChordMatchName(chordChanges.chords[pendingChordIndexRef.current]);
        setFallbackPending(true);
        return;
      }
      const matchedIndex = results.findIndex((result) => result?.clean);
      if (matchedIndex >= 0) {
        const index = matchedIndex as 0 | 1;
        chordChangeStateRef.current = recordChordChange(chordChangeStateRef.current, index);
        setCleanChangeCount(chordChangeStateRef.current.cleanChanges);
        setChordMatchName(chordChanges.chords[index]);
        setFallbackPending(false);
      } else {
        chordChangeStateRef.current = recordChordChange(chordChangeStateRef.current, null);
        setChordMatchName(null);
        setFallbackPending(false);
      }
    });
    return unsubscribe;
  }, [
    a4,
    chordChanges,
    chordCheck,
    clarityThreshold,
    micSensitivity,
    offsetMs,
    pattern,
    positions,
    sequence,
    state.paused,
    state.phase,
    tuning,
  ]);

  useEffect(() => () => metronomePlayer.stop(), []);

  const missingStringLabels = useMemo(() => {
    if (!chordMatch || chordMatch.missingPitchClasses.length === 0) return [];
    const voicing = chordCheck
      ? chordCheck.voicing.length === tuning.notes.length ? chordCheck.voicing : null
      : chordChanges && chordMatchName
        ? namedChordVoicing(chordMatchName, tuning)
        : expectedVoicing;
    const chordName = chordCheck?.chord ?? chordMatchName;
    const rootPitchClass = fretboardLabels !== 'notes' && chordName ? chordRootPitchClass(chordName) : null;
    return asMissingStringLabels(chordMatch.missingPitchClasses, voicing, tuning.notes, rootPitchClass);
  }, [chordChanges, chordCheck, chordMatch, chordMatchName, expectedVoicing, fretboardLabels, tuning]);

  return {
    state,
    block,
    sequence,
    positions,
    beat,
    audioError,
    playback,
    setPlayback,
    listening,
    noteIndex,
    lastHit,
    lastHitIndex,
    hitCount,
    missCount,
    strumCount,
    strumScore,
    chordMatch,
    chordMatchName,
    fallbackPending,
    manualChordConfirmed,
    cleanChangeCount,
    missingStringLabels,
    tempoLadderState,
    sessionElapsedMs,
    results,
    summaryReady,
    startedAtMs,
    tuning,
    a4,
    start,
    pause,
    resume,
    skip,
    end,
    confirmChord,
    holdCurrentTempo,
  };
}
