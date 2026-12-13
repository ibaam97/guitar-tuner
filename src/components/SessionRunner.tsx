import { Feather } from '@react-native-vector-icons/feather';
import * as Haptics from 'expo-haptics';
import { router, useNavigation } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { syntheticAudioSource } from '../audio/sharedAudioSource';
import { PRACTICE_AUDIO_SUPPORTED } from '../audio/metronome';
import { E2EPanel, IS_E2E } from '../e2e/E2EPanel';
import { useThemedStyles } from '../hooks/useTheme';
import { namedChordVoicing } from '../practice/chords';
import { chordShapeMarkers, sequenceRootPitchClass } from '../practice/fretboardLabels';
import { intervalName } from '../music/intervals';
import { blockDurationSeconds } from '../practice/duration';
import { resolvePosition, sequenceCue } from '../practice/noteSequence';
import { toDayKey, type SessionLog } from '../practice/progress';
import { bundledSongs, type Song, suggestSongs } from '../practice/songs';
import { useProgress } from '../state/progressStore';
import { useSettings } from '../state/settingsStore';
import type { PracticePreset } from '../practice/types';
import { usePracticeSession } from '../practice/usePracticeSession';
import { spacing, tabBarStyle, type Theme, TOUCH } from '../theme';
import { Fretboard, type FretboardMarker } from './Fretboard';
import { FretboardLabelPicker } from './FretboardLabelPicker';
import { SessionSummary } from './SessionSummary';
import { SequencePlaybackPicker } from './SequencePlaybackPicker';

export interface SessionContext {
  pathId: string;
  week: number;
  day: number;
}

interface SessionRunnerProps {
  preset: PracticePreset;
  offsetMs: number;
  context?: SessionContext;
  onDone: () => void;
}

/** Sessions shorter than this with no measured result are not saved. */
const MIN_SAVED_SESSION_MS = 30000;

function formatTime(milliseconds: number): string {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, '0')}`;
}

function formatHighestClean(bpm: number): string {
  return bpm > 0 ? `${bpm} BPM` : 'none yet';
}


export function SessionRunner({ preset, offsetMs, context, onDone }: SessionRunnerProps) {
  const { colors, styles } = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const run = usePracticeSession(preset, offsetMs);
  const labelMode = useSettings((settings) => settings.fretboardLabels);

  useEffect(() => {
    navigation.setOptions({ tabBarStyle: { display: 'none' } });
    return () => navigation.setOptions({ tabBarStyle: tabBarStyle(colors) });
  }, [colors, navigation]);
  const { state, block, sequence, positions } = run;
  const recordSession = useProgress((progress) => progress.recordSession);
  const userSongs = useProgress((progress) => progress.userSongs);
  const tooShortToSave = run.sessionElapsedMs < MIN_SAVED_SESSION_MS && run.results.length === 0;
  const logId = run.startedAtMs === null ? null : `log-${run.startedAtMs}`;
  const savedLog = useProgress((progress) => logId ? progress.logs.find((item) => item.id === logId) ?? null : null);
  const personalBests = useProgress((progress) => progress.personalBests);
  const newBests = useMemo(
    () => savedLog ? Object.values(personalBests).filter((best) => best.logId === savedLog.id) : [],
    [personalBests, savedLog],
  );

  useEffect(() => {
    if (state.phase !== 'summary' || !run.summaryReady || !logId || savedLog || tooShortToSave) return;
    const now = new Date();
    const log: SessionLog = {
      id: logId,
      templateId: preset.id,
      templateName: preset.name,
      endedAt: now.getTime(),
      day: toDayKey(now),
      durationMs: Math.round(run.sessionElapsedMs),
      results: run.results,
      ...(context ? { pathId: context.pathId, week: context.week, dayOfWeek: context.day } : {}),
    };
    if (recordSession(log).length > 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    }
  }, [context, logId, preset.id, preset.name, recordSession, run.results, run.sessionElapsedMs, run.summaryReady, savedLog, state.phase, tooShortToSave]);
  const [songPick, setSongPick] = useState<{ blockIndex: number; song: Song } | null>(null);
  const pickedSong = songPick?.blockIndex === state.blockIndex ? songPick.song : null;
  const activeDrill = block?.drill.type === 'tempoLadder' ? block.drill.exercise : block?.drill;
  const activePosition = sequence && positions.length > 0
    ? resolvePosition(positions[run.noteIndex % positions.length], run.tuning, run.a4)
    : null;
  const sequenceRoot = useMemo(
    () => sequence ? sequenceRootPitchClass(sequence, run.tuning) : null,
    [run.tuning, sequence],
  );
  const markers = useMemo<FretboardMarker[]>(() => positions.map((position, index) => {
    const resolved = resolvePosition(position, run.tuning, run.a4);
    const interval = sequenceRoot === null ? undefined : intervalName(resolved.midi, sequenceRoot);
    return {
      ...position,
      label: `${resolved.displayNote}${resolved.displayOctave}`,
      interval,
      root: interval === undefined ? index === 0 : interval === 'R',
      state: index === run.lastHitIndex
        ? run.lastHit?.hit ? 'played' : 'missed'
        : index === run.noteIndex ? 'next' : 'upcoming',
    };
  }), [positions, run.a4, run.lastHit, run.lastHitIndex, run.noteIndex, run.tuning, sequenceRoot]);
  const overlayMarkers = useMemo<FretboardMarker[]>(() => (sequence?.overlay?.notes ?? []).map((position) => ({
    ...position,
    ring: true,
  })), [sequence]);
  const sequenceFrets = Math.max(12, ...positions.map((position) => position.fret + 1), ...overlayMarkers.map((marker) => marker.fret + 1));
  const songSuggestions = useMemo(
    () => activeDrill?.type === 'song' ? suggestSongs(activeDrill.technique, [...bundledSongs, ...userSongs]).slice(0, 6) : [],
    [activeDrill, userSongs],
  );
  const chordShapes = useMemo(() => {
    const chords = activeDrill?.type === 'chordCheck'
      ? [{ chord: activeDrill.chord, voicing: activeDrill.voicing }]
      : activeDrill?.type === 'chordChanges'
        ? activeDrill.chords.map((chord) => ({ chord, voicing: namedChordVoicing(chord, run.tuning) }))
        : [];
    return chords.flatMap(({ chord, voicing }) => {
      const notes = voicing ? chordShapeMarkers(voicing, chord, run.tuning) : [];
      return notes.length > 0 ? [{ label: chord, notes }] : [];
    });
  }, [activeDrill, run.tuning]);
  const chordFrets = Math.max(5, ...chordShapes.flatMap((shape) => shape.notes.map((note) => note.fret + 1)));
  const practiceSequence = useMemo(() => sequence
    ? {
        frequencies: Array.from({ length: positions.length * (run.playback === 'echo' ? 2 : 1) }, (_, slot) => (
          resolvePosition(positions[sequenceCue(slot, positions.length, run.playback).index], run.tuning, run.a4).frequency
        )),
        bpm: run.tempoLadderState?.bpm
          ?? (block?.drill.type === 'tempoLadder' ? block.drill.startBpm : 72),
        subdivisionsPerBeat: sequence.subdivision === 'quarter'
          ? 1
          : sequence.subdivision === 'eighth' ? 2 : 3,
      }
    : undefined, [block, positions, run.a4, run.playback, run.tempoLadderState?.bpm, run.tuning, sequence]);
  const practicePattern = activeDrill?.type === 'strumPattern'
    ? {
        pattern: activeDrill.pattern,
        bpm: run.tempoLadderState?.bpm ?? activeDrill.bpm,
        bars: activeDrill.bars,
        subdivisionsPerBeat: activeDrill.pattern.length === 12 ? 3 : activeDrill.pattern.length > 4 ? 2 : 1,
      }
    : undefined;

  if (state.phase === 'summary') {
    if (run.summaryReady && tooShortToSave) return <SessionSummary log={null} newBests={[]} onDone={onDone} />;
    if (!savedLog) return <View style={styles.screen} />;
    return <SessionSummary log={savedLog} newBests={newBests} onDone={onDone} />;
  }

  const blockDurationMs = blockDurationSeconds(block) * 1000;
  const blockElapsedMs = state.phase !== 'active' && state.phase !== 'rest'
    ? 0
    : block?.drill.type === 'chordChanges'
    ? state.setIndex * block.drill.durationSeconds * 1000
      + (state.phase === 'rest'
        ? Math.max(0, state.setIndex - 1) * (block.drill.restSeconds ?? 0) * 1000
          + Math.max(0, (block.drill.restSeconds ?? 0) * 1000 - state.remainingMs)
        : state.setIndex * (block.drill.restSeconds ?? 0) * 1000
          + Math.max(0, block.drill.durationSeconds * 1000 - state.remainingMs))
    : Math.max(0, blockDurationMs - state.remainingMs);
  const progress = (state.blockIndex + (
    blockDurationMs > 0 ? Math.min(1, blockElapsedMs / blockDurationMs) : 0
  )) / preset.blocks.length;
  const phaseLabel = state.paused
    ? 'Paused'
    : state.phase === 'countdown'
      ? 'Get ready'
      : state.phase === 'rest'
        ? 'Rest'
        : activeDrill?.type === 'timer'
          ? 'Timer drill'
          : activeDrill?.type === 'chordCheck'
            ? `Strum and hold ${activeDrill.chord}`
            : activeDrill?.type === 'chordChanges'
              ? `Change between ${activeDrill.chords[0]} and ${activeDrill.chords[1]}`
              : activeDrill?.type === 'strumPattern'
                ? 'Follow the click and strum the pattern'
                : sequence && run.playback !== 'click' && (run.listening || state.phase === 'idle')
                  ? run.playback === 'echo' ? 'Listen to the phrase' : 'Listen to the notes'
                  : run.playback === 'echo' ? 'Your turn: repeat the phrase' : 'Play the highlighted note';

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <View style={styles.topBar}>
        <Pressable
          onPress={run.end}
          accessibilityRole="button"
          accessibilityLabel="End practice session"
          style={styles.iconButton}
        >
          <Feather name="x" size={23} color={colors.textDim} />
        </Pressable>
        <View style={styles.topBarText}>
          <Text style={styles.eyebrow}>PRACTICE SESSION</Text>
          <Text numberOfLines={1} style={styles.sessionName}>{preset.name}</Text>
        </View>
        <View style={styles.elapsedBox}>
          <Text style={styles.elapsed}>{formatTime(run.sessionElapsedMs)}</Text>
          <Text style={styles.elapsedLabel}>elapsed</Text>
        </View>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${Math.min(100, progress * 100)}%` }]} />
      </View>
      <ScrollView contentContainerStyle={styles.runnerContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.eyebrow}>BLOCK {Math.min(state.blockIndex + 1, preset.blocks.length)} OF {preset.blocks.length}</Text>
        <Text style={styles.title}>{block?.drill.label ?? 'Practice'}</Text>
        <Text style={styles.body}>{phaseLabel}</Text>
        {preset.assumesStandardTuning && run.tuning.id !== 'standard' ? (
          <Text style={styles.tuningWarning} accessibilityRole="alert">
            This workout is designed for Standard tuning. The displayed note names follow your selected tuning.
          </Text>
        ) : null}
        {block?.teachingNote ? <Text style={styles.instruction}>{block.teachingNote}</Text> : null}
        {run.audioError ? <Text style={styles.tuningWarning} accessibilityRole="alert">{run.audioError}</Text> : null}

        {state.phase === 'countdown' ? <Text style={styles.countdown}>{Math.ceil(state.remainingMs / 1000)}</Text> : null}
        {state.phase === 'rest' ? <Text style={styles.countdown}>{formatTime(state.remainingMs)}</Text> : null}
        {state.phase === 'active' ? (
          <View style={styles.timerCard}>
            <Text testID="practice-timer" style={styles.timer}>{formatTime(state.remainingMs)}</Text>
            <Text style={styles.eyebrow}>LEFT IN BLOCK</Text>
            {sequence || activeDrill?.type === 'strumPattern' ? (
              <View style={styles.metronomeRow} accessibilityLabel={`Beat ${run.beat === null ? 1 : run.beat + 1} of 4`}>
                {[0, 1, 2, 3].map((index) => (
                  <View
                    key={index}
                    style={[styles.beatDot, run.beat === index && styles.beatActive]}
                  />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {block?.drill.type === 'tempoLadder' && run.tempoLadderState ? (
          <View style={styles.noteCard} testID="tempo-ladder-status">
            <Text style={styles.eyebrow}>TEMPO LADDER</Text>
            <Text style={styles.noteName}>{run.tempoLadderState.bpm} BPM</Text>
            <Text style={styles.body}>
              Target {block.drill.targetBpm} BPM · {run.tempoLadderState.consecutiveCleanRuns}/
              {block.drill.cleanRunsToAdvance ?? 3} clean runs
            </Text>
            <Text style={styles.caption}>
              Highest clean: {formatHighestClean(run.tempoLadderState.highestCleanBpm)}
              {run.tempoLadderState.targetReached ? ' · target reached' : ''}
            </Text>
            <Pressable
              onPress={run.holdCurrentTempo}
              accessibilityRole="button"
              testID="hold-tempo"
              style={styles.holdButton}
            >
              <Text style={styles.secondaryLabel}>Hold here</Text>
            </Pressable>
          </View>
        ) : null}

        {activePosition && sequence ? (
          <View style={styles.noteCard}>
            <Text style={styles.eyebrow}>{run.listening ? 'LISTEN' : 'NEXT NOTE'}</Text>
            <Text style={styles.noteName}>{activePosition.displayNote}{activePosition.displayOctave}</Text>
            <Text style={styles.body}>String {activePosition.string} · fret {activePosition.fret}</Text>
            {run.lastHit && !run.listening ? (
              <Text style={[styles.feedback, run.lastHit.hit ? styles.hit : styles.miss]}>
                {run.lastHit.hit
                  ? `In range · ${Math.round(run.lastHit.timingErrorMs)} ms`
                  : `Try ${activePosition.displayNote}${activePosition.displayOctave} again`}
              </Text>
            ) : null}
            <Fretboard
              strings={run.tuning.notes.length}
              frets={sequenceFrets}
              shapes={[{ label: 'Current drill', notes: [...overlayMarkers, ...markers] }]}
              overlay={sequence.overlay?.kind ?? 'scale'}
              labelMode={labelMode}
              testID="practice-fretboard"
            />
            {sequence.overlay ? (
              <Text style={styles.caption}>Rings show the {sequence.overlay.label}.</Text>
            ) : null}
            <FretboardLabelPicker />
            <SequencePlaybackPicker value={run.playback} onChange={run.setPlayback} />
            <Text style={styles.caption}>
              {run.playback === 'notes'
                ? 'Listen-only demonstration. The microphone is not scored.'
                : run.playback === 'echo'
                  ? 'Listen to up to four notes, then repeat them on the clicks. Only your turns are scored.'
                  : 'Play each highlighted note on the click.'}
            </Text>
            {!PRACTICE_AUDIO_SUPPORTED && run.playback !== 'click' ? (
              <Text style={styles.tuningWarning} accessibilityRole="alert">
                Note playback is silent in the iOS simulator. Use a physical device to hear cues.
              </Text>
            ) : null}
            {run.playback === 'echo' ? (
              <Text testID="echo-score" style={styles.body}>
                {run.hitCount} {run.hitCount === 1 ? 'hit' : 'hits'} · {run.missCount} {run.missCount === 1 ? 'miss' : 'misses'}
              </Text>
            ) : null}
          </View>
        ) : null}

        {activeDrill?.type === 'strumPattern' ? (
          <View style={styles.noteCard}>
            <Text style={styles.eyebrow}>
              STRUM PATTERN · {run.tempoLadderState?.bpm ?? activeDrill.bpm} BPM
            </Text>
            <Text style={styles.noteName}>{activeDrill.pattern.map((stroke) => (
              stroke === 'down' ? 'D' : stroke === 'up' ? 'U' : '–'
            )).join(' ')}</Text>
            <Text testID="practice-strum-count" style={styles.body}>{run.strumCount} strums detected</Text>
            {run.strumScore ? (
              <Text style={styles.feedback}>
                {run.strumScore.matched} on time · {run.strumScore.missed} missed · {run.strumScore.extra} extra
                {'\n'}Average {Math.round(run.strumScore.averageErrorMs)} ms · spread {Math.round(run.strumScore.timingSpreadMs)} ms
              </Text>
            ) : null}
          </View>
        ) : null}

        {activeDrill?.type === 'chordCheck' ? (
          <View style={styles.noteCard} testID="chord-check-drill">
            <Text style={styles.eyebrow}>CHORD CHECK</Text>
            <Text style={styles.noteName}>{activeDrill.chord}</Text>
            <Text style={styles.body}>Strum once, let it ring, then check the strings.</Text>
            {chordShapes.length > 0 ? (
              <>
                <Fretboard
                  key={chordShapes.map((shape) => shape.label).join('-')}
                  strings={run.tuning.notes.length}
                  frets={chordFrets}
                  shapes={chordShapes}
                  overlay="chord"
                  labelMode={labelMode}
                  testID="chord-fretboard"
                />
                <FretboardLabelPicker />
              </>
            ) : null}
            <Text style={styles.body}>{run.strumCount} strums · {run.hitCount} clean checks</Text>
            {run.chordMatch?.clean ? (
              <Text testID="chord-check-result" style={[styles.feedback, styles.hit]}>
                Clean chord · {Math.round(run.chordMatch.similarity * 100)}% match
              </Text>
            ) : run.chordMatch && !run.chordMatch.confidenceLow ? (
              <Text testID="chord-check-result" style={[styles.feedback, styles.miss]}>
                {run.missingStringLabels.length > 0
                  ? `Check ${run.missingStringLabels.join(', ')}`
                  : 'Try a cleaner strum and let the chord ring'}
              </Text>
            ) : null}
            {run.fallbackPending ? (
              <View style={styles.fallbackBox}>
                <Text style={styles.body}>The chord is too quiet or noisy to verify automatically.</Text>
                <Pressable
                  onPress={run.confirmChord}
                  accessibilityRole="button"
                  testID="confirm-chord"
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryLabel}>I played it cleanly</Text>
                </Pressable>
              </View>
            ) : null}
            {run.manualChordConfirmed ? (
              <Text style={[styles.feedback, styles.hit]}>Strum confirmed</Text>
            ) : null}
          </View>
        ) : null}

        {activeDrill?.type === 'chordChanges' ? (
          <View style={styles.noteCard} testID="chord-changes-drill">
            <Text style={styles.eyebrow}>CHORD CHANGES · SET {state.setIndex + 1} OF {activeDrill.sets}</Text>
            <Text style={styles.noteName}>{activeDrill.chords.join(' → ')}</Text>
            {chordShapes.length > 0 ? (
              <>
                <Fretboard
                  key={chordShapes.map((shape) => shape.label).join('-')}
                  strings={run.tuning.notes.length}
                  frets={chordFrets}
                  shapes={chordShapes}
                  overlay="chord"
                  labelMode={labelMode}
                  testID="chord-fretboard"
                />
                <FretboardLabelPicker />
              </>
            ) : null}
            <Text testID="chord-change-count" style={styles.body}>
              {run.cleanChangeCount} clean changes · {run.strumCount} strums
            </Text>
            {run.chordMatchName ? (
              <Text testID="chord-match-label" style={styles.feedback}>
                Heard {run.chordMatchName}
                {run.chordMatch?.clean ? ` · ${Math.round(run.chordMatch.similarity * 100)}% match` : ''}
              </Text>
            ) : null}
            {run.chordMatch && !run.chordMatch.clean && !run.chordMatch.confidenceLow
              && run.missingStringLabels.length > 0 ? (
                <Text style={[styles.feedback, styles.miss]}>
                  Check {run.missingStringLabels.join(', ')}
                </Text>
              ) : null}
            {run.fallbackPending ? (
              <View style={styles.fallbackBox}>
                <Text style={styles.body}>Strum detected. Tap to confirm {run.chordMatchName ?? 'the chord'}.</Text>
                <Pressable
                  onPress={run.confirmChord}
                  accessibilityRole="button"
                  testID="confirm-chord-change"
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryLabel}>Confirm strum</Text>
                </Pressable>
              </View>
            ) : null}
            {run.manualChordConfirmed ? (
              <Text style={[styles.feedback, styles.hit]}>Strum confirmed</Text>
            ) : null}
          </View>
        ) : null}

        {activeDrill?.type === 'song' ? (
          <View style={styles.noteCard} testID="song-drill">
            <Text style={styles.eyebrow}>SONG PRACTICE · {activeDrill.technique.replace(/-/g, ' ').toUpperCase()}</Text>
            <Text style={styles.body}>
              {pickedSong ? `Playing: ${pickedSong.title}` : 'Pick a song that uses this technique, or play your own.'}
            </Text>
            {songSuggestions.map((song) => (
              <Pressable
                key={song.id}
                accessibilityRole="button"
                accessibilityState={{ selected: pickedSong?.id === song.id }}
                testID={`song-suggestion-${song.id}`}
                onPress={() => {
                  setSongPick({ blockIndex: state.blockIndex, song });
                  if (song.kind !== 'bundled' && song.url) Linking.openURL(song.url).catch(() => undefined);
                }}
                style={[styles.songRow, pickedSong?.id === song.id && styles.songRowSelected]}
              >
                <View style={styles.songText}>
                  <Text style={styles.songTitle}>{song.title}</Text>
                  <Text style={styles.caption}>
                    {song.kind === 'bundled' ? `${song.source} · melody included` : song.kind === 'reference' ? `${song.artist} · learn elsewhere` : 'Your song'}
                  </Text>
                </View>
                {song.kind !== 'bundled' && song.url ? <Feather name="external-link" size={16} color={colors.accent} /> : null}
              </Pressable>
            ))}
            {pickedSong?.kind === 'bundled' ? (
              <Fretboard
                key={pickedSong.id}
                strings={run.tuning.notes.length}
                frets={Math.max(5, ...pickedSong.sequence.notes.map((note) => note.fret + 1))}
                shapes={[{
                  label: pickedSong.title,
                  notes: pickedSong.sequence.notes.map((note) => {
                    const resolved = resolvePosition(note, run.tuning, run.a4);
                    return { ...note, label: `${resolved.displayNote}${resolved.displayOctave}` };
                  }),
                }]}
                labelMode="notes"
                testID="song-fretboard"
              />
            ) : null}
          </View>
        ) : null}

        {activeDrill?.type === 'timer' ? (
          <View style={styles.timerMessage}>
            <Feather name="clock" size={24} color={colors.accent} />
            <Text style={styles.body}>{activeDrill.label} · no microphone needed</Text>
          </View>
        ) : null}
        {IS_E2E && syntheticAudioSource ? (
          <E2EPanel
            source={syntheticAudioSource}
            practiceControls
            practiceSequence={practiceSequence}
            practicePattern={practicePattern}
          />
        ) : null}
      </ScrollView>
      <View style={[styles.controls, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
        {state.phase !== 'idle' ? (
          <>
            <Pressable
              onPress={state.paused ? run.resume : run.pause}
              accessibilityRole="button"
              style={styles.secondaryButton}
            >
              <Feather name={state.paused ? 'play' : 'pause'} size={17} color={colors.text} />
              <Text style={styles.secondaryLabel}>{state.paused ? 'Resume' : 'Pause'}</Text>
            </Pressable>
            <Pressable onPress={run.skip} accessibilityRole="button" style={styles.secondaryButton}>
              <Feather name="skip-forward" size={17} color={colors.text} />
              <Text style={styles.secondaryLabel}>Skip</Text>
            </Pressable>
          </>
        ) : null}
        {state.phase === 'idle' ? (
          <Pressable
            onPress={() => router.navigate('/')}
            accessibilityRole="button"
            accessibilityHint="Opens the tuner. Come back to the Practice tab to start."
            style={[styles.secondaryButton, styles.idleStart]}
            testID="quick-tune-up"
          >
            <Feather name="music" size={17} color={colors.text} />
            <Text style={styles.secondaryLabel}>Tune up</Text>
          </Pressable>
        ) : null}
        {state.phase === 'idle' ? (
          <Pressable
            onPress={run.start}
            accessibilityRole="button"
            style={[styles.primaryButton, styles.idleStart]}
            testID="start-session"
          >
            <Text style={styles.primaryLabel}>Start session</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const createStyles = ({ colors, radius, style }: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl, gap: spacing.md },
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, gap: spacing.sm },
  topBarText: { flex: 1, gap: 2 },
  iconButton: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  sessionName: { color: colors.text, fontSize: 14, fontWeight: '600' },
  elapsedBox: { alignItems: 'flex-end' },
  elapsed: { color: colors.textDim, fontSize: 13, fontVariant: ['tabular-nums'] },
  elapsedLabel: { color: colors.textDim, fontSize: 10 },
  progressTrack: { height: 4, backgroundColor: colors.surfaceRaised, marginHorizontal: spacing.lg, marginTop: spacing.xs, marginBottom: spacing.sm, borderRadius: radius.pill },
  progressFill: { height: '100%', backgroundColor: colors.accent, borderRadius: radius.pill },
  runnerContent: { flexGrow: 1, padding: spacing.xl, gap: spacing.md },
  eyebrow: { color: colors.textDim, fontSize: 10, fontWeight: '600', letterSpacing: 1 },
  title: { color: colors.text, fontSize: 25, fontWeight: style === 'paper' ? '400' : '700' },
  body: { color: colors.textDim, fontSize: 14, lineHeight: 21 },
  tuningWarning: { color: colors.close, fontSize: 12, lineHeight: 18 },
  instruction: { color: colors.text, fontSize: 14, lineHeight: 20, backgroundColor: colors.surfaceRaised, padding: spacing.md, borderRadius: radius.sm },
  countdown: { color: colors.accent, fontSize: 52, fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'], padding: spacing.xl },
  timerCard: { alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.md, backgroundColor: colors.surface },
  timer: { color: colors.text, fontSize: 40, fontWeight: '700', fontVariant: ['tabular-nums'] },
  metronomeRow: { flexDirection: 'row', gap: spacing.md, minHeight: TOUCH, alignItems: 'center' },
  beatDot: { width: 12, height: 12, borderRadius: radius.pill, backgroundColor: colors.border },
  beatActive: { backgroundColor: colors.accent, transform: [{ scale: 1.35 }] },
  noteCard: { alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface },
  fallbackBox: { width: '100%', gap: spacing.sm, paddingTop: spacing.sm },
  noteName: { color: colors.accent, fontSize: 40, fontWeight: '700', fontVariant: ['tabular-nums'] },
  caption: { color: colors.textDim, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  feedback: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  hit: { color: colors.inTune },
  miss: { color: colors.far },
  timerMessage: { flex: 1, minHeight: 160, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  controls: { flexDirection: 'row', paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.sm },
  secondaryButton: { flex: 1, minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
  holdButton: { minHeight: TOUCH, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
  secondaryLabel: { color: colors.text, fontSize: 13, fontWeight: '600' },
  primaryButton: { minHeight: TOUCH, minWidth: 100, paddingHorizontal: spacing.lg, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  primaryLabel: { color: colors.onAccent, fontSize: 14, fontWeight: '700' },
  idleStart: { marginHorizontal: spacing.lg, marginBottom: spacing.md },
songRow: { width: '100%', minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
  songRowSelected: { borderColor: colors.accent, backgroundColor: colors.selection },
  songText: { flex: 1, gap: 2, paddingVertical: spacing.xs },
  songTitle: { color: colors.text, fontSize: 14, fontWeight: '600' },
    summaryIcon: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderRadius: radius.pill },
});
