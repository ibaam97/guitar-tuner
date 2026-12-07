import { Feather } from '@react-native-vector-icons/feather';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useThemedStyles } from '../hooks/useTheme';
import { resolvePosition } from '../practice/noteSequence';
import type { PracticePreset } from '../practice/types';
import { usePracticeSession } from '../practice/usePracticeSession';
import { spacing, type Theme, TOUCH } from '../theme';
import { Fretboard, type FretboardMarker } from './Fretboard';

interface SessionRunnerProps {
  preset: PracticePreset;
  offsetMs: number;
  onDone: () => void;
}

function formatTime(milliseconds: number): string {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, '0')}`;
}

export function SessionRunner({ preset, offsetMs, onDone }: SessionRunnerProps) {
  const { colors, styles } = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const run = usePracticeSession(preset, offsetMs);
  const { state, block, sequence, positions } = run;
  const activePosition = sequence && positions.length > 0
    ? resolvePosition(positions[run.noteIndex % positions.length], run.tuning, run.a4)
    : null;
  const markers = useMemo<FretboardMarker[]>(() => positions.map((position, index) => {
    const resolved = resolvePosition(position, run.tuning, run.a4);
    return {
      ...position,
      label: `${resolved.displayNote}${resolved.displayOctave}`,
      degree: String(index + 1),
      root: index === 0,
      state: index === run.lastHitIndex
        ? run.lastHit?.hit ? 'played' : 'missed'
        : index === run.noteIndex ? 'next' : 'upcoming',
    };
  }), [positions, run.a4, run.lastHit, run.lastHitIndex, run.noteIndex, run.tuning]);

  if (state.phase === 'summary') {
    return (
      <View style={[styles.screen, styles.center, { paddingTop: insets.top + spacing.xl }]}>
        <View style={styles.summaryIcon}>
          <Feather name="check" size={28} color={colors.onAccent} />
        </View>
        <Text style={styles.title}>Session complete</Text>
        <Text style={styles.body}>You practiced for {formatTime(run.sessionElapsedMs)}.</Text>
        {sequence ? (
          <Text style={styles.body}>{run.hitCount} matched notes · {run.missCount} missed</Text>
        ) : null}
        <Pressable onPress={onDone} style={styles.primaryButton} accessibilityRole="button">
          <Text style={styles.primaryLabel}>Done</Text>
        </Pressable>
      </View>
    );
  }

  const progress = (state.blockIndex + (
    (block?.durationSeconds ?? (block?.drill.type === 'timer' ? block.drill.durationSeconds : 0))
      ? Math.max(
        0,
        Math.min(
          1,
          1 - state.remainingMs / (
            (block?.durationSeconds ?? (block?.drill.type === 'timer' ? block.drill.durationSeconds : 0)) * 1000
          ),
        ),
      )
      : 0
  )) / preset.blocks.length;
  const phaseLabel = state.phase === 'countdown'
    ? 'Get ready'
    : state.phase === 'rest'
      ? 'Rest'
      : state.paused
        ? 'Paused'
        : block?.drill.type === 'timer'
          ? 'Timer drill'
          : 'Play the highlighted note';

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
        <Text style={styles.elapsed}>{formatTime(run.sessionElapsedMs)}</Text>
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

        {state.phase === 'countdown' ? <Text style={styles.countdown}>{Math.ceil(state.remainingMs / 1000)}</Text> : null}
        {state.phase === 'rest' ? <Text style={styles.countdown}>{formatTime(state.remainingMs)}</Text> : null}
        {state.phase === 'active' ? (
          <View style={styles.timerCard}>
            <Text testID="practice-timer" style={styles.timer}>{formatTime(state.remainingMs)}</Text>
            {sequence ? (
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

        {activePosition && sequence ? (
          <View style={styles.noteCard}>
            <Text style={styles.eyebrow}>NEXT NOTE</Text>
            <Text style={styles.noteName}>{activePosition.displayNote}{activePosition.displayOctave}</Text>
            <Text style={styles.body}>String {activePosition.string} · fret {activePosition.fret}</Text>
            {run.lastHit ? (
              <Text style={[styles.feedback, run.lastHit.hit ? styles.hit : styles.miss]}>
                {run.lastHit.hit
                  ? `In range · ${Math.round(run.lastHit.timingErrorMs)} ms`
                  : `Try ${activePosition.displayNote}${activePosition.displayOctave} again`}
              </Text>
            ) : null}
            <Fretboard
              strings={run.tuning.notes.length}
              shapes={[{ label: 'Current drill', notes: markers }]}
              testID="practice-fretboard"
            />
          </View>
        ) : null}

        {block?.drill.type === 'timer' ? (
          <View style={styles.timerMessage}>
            <Feather name="clock" size={24} color={colors.accent} />
            <Text style={styles.body}>{block.drill.label} · no microphone needed</Text>
          </View>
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
  elapsed: { color: colors.textDim, fontSize: 13, fontVariant: ['tabular-nums'] },
  progressTrack: { height: 4, backgroundColor: colors.surfaceRaised, marginHorizontal: spacing.lg, marginTop: spacing.xs, borderRadius: radius.pill },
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
  noteName: { color: colors.accent, fontSize: 40, fontWeight: '700', fontVariant: ['tabular-nums'] },
  feedback: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  hit: { color: colors.inTune },
  miss: { color: colors.far },
  timerMessage: { flex: 1, minHeight: 160, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  controls: { flexDirection: 'row', paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.sm },
  secondaryButton: { flex: 1, minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
  secondaryLabel: { color: colors.text, fontSize: 13, fontWeight: '600' },
  primaryButton: { minHeight: TOUCH, minWidth: 100, paddingHorizontal: spacing.lg, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  primaryLabel: { color: colors.onAccent, fontSize: 14, fontWeight: '700' },
  idleStart: { marginHorizontal: spacing.lg, marginBottom: spacing.md },
  summaryIcon: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderRadius: radius.pill },
});
