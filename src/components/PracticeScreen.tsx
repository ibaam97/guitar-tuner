import { Feather } from '@react-native-vector-icons/feather';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useThemedStyles } from '../hooks/useTheme';
import {
  DEFAULT_CALIBRATION,
  type AudioCalibration,
} from '../practice/calibration';
import { loadCalibration, saveCalibration } from '../practice/calibrationStorage';
import { resolveAdaptivePreset } from '../practice/daily';
import { blockDurationSeconds, sessionDurationSeconds } from '../practice/duration';
import { practicePaths } from '../practice/paths';
import { getPracticePreset, practicePresets } from '../practice/presets';
import { computeStreak, minutesThisWeek, pathState, toDayKey } from '../practice/progress';
import { routineAsPreset, type RoutineDraft, type RoutineId } from '../practice/routines';
import type { PracticePathTemplate, PracticePreset } from '../practice/types';
import { useProgress } from '../state/progressStore';
import { spacing, type Theme, TOUCH } from '../theme';
import { useSettings } from '../state/settingsStore';
import { LatencyCalibration } from './LatencyCalibration';
import { PathDetail } from './PathDetail';
import { RoutineEditor } from './RoutineEditor';
import { type SessionContext, SessionRunner } from './SessionRunner';
import { SongLibrary } from './SongLibrary';

const formatDuration = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return remaining === 0 ? `${minutes} min` : `${minutes}:${remaining.toString().padStart(2, '0')}`;
};

type PracticeView =
  | { kind: 'home' }
  | { kind: 'path'; pathId: string }
  | { kind: 'routine'; routineId?: RoutineId; draft?: RoutineDraft };

export function PracticeScreen() {
  const { colors, styles } = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const tuningId = useSettings((settings) => settings.tuningId);
  const logs = useProgress((state) => state.logs);
  const bests = useProgress((state) => state.personalBests);
  const pathProgress = useProgress((state) => state.paths);
  const activePathIds = useProgress((state) => state.activePathIds);
  const routines = useProgress((state) => state.routines);
  const weeklyGoal = useProgress((state) => state.weeklyGoalMinutes);
  const setWeeklyGoal = useProgress((state) => state.setWeeklyGoal);
  const duplicateTemplate = useProgress((state) => state.duplicateTemplate);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<PracticeView>({ kind: 'home' });
  const [runner, setRunner] = useState<{ preset: PracticePreset; context?: SessionContext } | null>(null);
  const [browseOpen, setBrowseOpen] = useState(false);
  const [calibration, setCalibration] = useState<AudioCalibration>(DEFAULT_CALIBRATION);
  const [calibrationError, setCalibrationError] = useState<string | null>(null);
  const [offsetDraft, setOffsetDraft] = useState(DEFAULT_CALIBRATION.offsetMs);

  useEffect(() => {
    let active = true;
    loadCalibration().then(
      (saved) => {
        if (!active) return;
        setCalibration(saved);
        setOffsetDraft(saved.offsetMs);
      },
      (reason: unknown) => {
        if (active) {
          setCalibrationError(reason instanceof Error ? reason.message : String(reason));
        }
      },
    );
    return () => { active = false; };
  }, []);

  const commitCalibration = (offsetMs: number, measured: boolean) => {
    const next: AudioCalibration = {
      schemaVersion: 1,
      offsetMs: Math.max(-250, Math.min(250, Math.round(offsetMs / 5) * 5)),
      calibratedAtMs: measured ? Date.now() : calibration.calibratedAtMs,
    };
    setCalibration(next);
    setOffsetDraft(next.offsetMs);
    setCalibrationError(null);
    saveCalibration(next).catch((reason: unknown) => {
      setCalibrationError(reason instanceof Error ? reason.message : String(reason));
    });
  };

  const startSession = (preset: PracticePreset, context?: SessionContext) => {
    setRunner({ preset: resolveAdaptivePreset(preset, practicePresets, logs, bests), context });
  };

  const selectWorkout = (id: string) => {
    setSelectedId(id);
    setBrowseOpen(false);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  if (runner) {
    return (
      <SessionRunner
        key={`${runner.preset.id}-${runner.context?.week ?? 0}-${runner.context?.day ?? 0}`}
        preset={runner.preset}
        offsetMs={calibration.offsetMs}
        context={runner.context}
        onDone={() => setRunner(null)}
      />
    );
  }

  if (view.kind === 'routine') {
    return (
      <RoutineEditor
        routineId={view.routineId}
        initialDraft={view.draft}
        onClose={() => setView({ kind: 'home' })}
        onStart={(preset) => {
          setView({ kind: 'home' });
          startSession(preset);
        }}
      />
    );
  }

  const openPath = view.kind === 'path' ? practicePaths.find((path) => path.id === view.pathId) : undefined;
  if (openPath) {
    return (
      <PathDetail
        path={openPath}
        onBack={() => setView({ kind: 'home' })}
        onStart={(preset, context) => startSession(preset, context)}
      />
    );
  }

  const today = toDayKey(new Date());
  const streak = computeStreak(logs, today);
  const weekMinutes = minutesThisWeek(logs, today);
  const activePaths = activePathIds
    .map((id) => practicePaths.find((path) => path.id === id))
    .filter((path): path is PracticePathTemplate => path !== undefined);
  const catalog: PracticePreset[] = [...practicePresets, ...routines.map(routineAsPreset)];
  const selected = selectedId ? catalog.find((item) => item.id === selectedId) : undefined;
  const firstPath = activePaths[0];
  const firstPathState = firstPath ? pathState(firstPath, pathProgress[firstPath.id], bests) : null;
  const pathPreset = firstPathState ? getPracticePreset(firstPathState.today.sessionId) : undefined;
  const preset = selected ?? pathPreset ?? practicePresets[0];
  const context: SessionContext | undefined = !selected && firstPath && firstPathState && pathPreset
    ? { pathId: firstPath.id, week: firstPathState.today.week, day: firstPathState.today.day }
    : undefined;
  const otherPaths = practicePaths.filter((path) => !activePathIds.includes(path.id));

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.lg }]}
      showsVerticalScrollIndicator={false}
      testID="practice-screen"
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>MAKE A LITTLE PROGRESS EVERY DAY</Text>
          <Text style={styles.title}>Practice</Text>
        </View>
        <View style={styles.iconWrap}>
          <Feather name="activity" size={22} color={colors.accent} accessible={false} importantForAccessibility="no" />
        </View>
      </View>
      <View style={styles.summaryRow}>
        <View style={styles.summaryCard} testID="practice-streak">
          <Text style={styles.summaryValue}>{streak} {streak === 1 ? 'day' : 'days'}</Text>
          <Text style={styles.summaryLabel}>practice streak</Text>
        </View>
        <View style={styles.summaryCard} testID="practice-week-minutes">
          <Text style={styles.summaryValue}>{weekMinutes}/{weeklyGoal} min</Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.min(100, (weekMinutes / weeklyGoal) * 100)}%` }]} />
          </View>
          <View style={styles.goalRow}>
            <Text style={styles.summaryLabel}>this week</Text>
            <Pressable onPress={() => setWeeklyGoal(weeklyGoal - 15)} accessibilityRole="button" accessibilityLabel="Lower weekly goal" hitSlop={10} testID="weekly-goal-minus">
              <Feather name="minus" size={14} color={colors.textDim} />
            </Pressable>
            <Pressable onPress={() => setWeeklyGoal(weeklyGoal + 15)} accessibilityRole="button" accessibilityLabel="Raise weekly goal" hitSlop={10} testID="weekly-goal-plus">
              <Feather name="plus" size={14} color={colors.textDim} />
            </Pressable>
          </View>
        </View>
      </View>
      <View style={styles.sessionCard}>
        <Text style={styles.eyebrow}>TODAY&apos;S SESSION</Text>
        {context && firstPath ? (
          <Text style={styles.caption} testID="today-path-context">
            {firstPath.name} · week {context.week} · day {context.day}
          </Text>
        ) : null}
        <Text style={styles.sessionTitle}>{preset.name}</Text>
        <Text style={styles.body}>{preset.description}</Text>
        {preset.assumesStandardTuning && tuningId !== 'standard' ? (
          <Text style={styles.tuningWarning} accessibilityRole="alert">
            This workout is designed for Standard tuning. Notes will be derived from your selected tuning.
          </Text>
        ) : null}
        <View style={styles.blockList}>
          {preset.blocks.map((block, index) => (
            <View key={block.id} style={styles.blockRow}>
              <View style={styles.blockNumber}><Text style={styles.blockNumberText}>{index + 1}</Text></View>
              <Text style={styles.blockName}>{block.adaptive ? 'Your focus drill' : block.drill.label}</Text>
              <Text style={styles.blockDuration}>{formatDuration(Math.round(blockDurationSeconds(block)))}</Text>
            </View>
          ))}
        </View>
        <Pressable
          testID="start-practice"
          accessibilityRole="button"
          onPress={() => startSession(preset, context)}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
        >
          <Feather name="play" size={16} color={colors.onAccent} accessible={false} importantForAccessibility="no" />
          <Text style={styles.primaryLabel}>Start · {formatDuration(sessionDurationSeconds(preset))}</Text>
        </Pressable>
      </View>

      {activePaths.length > 0 ? (
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>My paths</Text>
        </View>
      ) : null}
      {activePaths.map((path) => {
        const state = pathState(path, pathProgress[path.id], bests);
        return (
          <Pressable
            key={path.id}
            testID={`path-${path.id}`}
            accessibilityRole="button"
            onPress={() => setView({ kind: 'path', pathId: path.id })}
            style={styles.pathCard}
          >
            <Text style={styles.pathTitle}>{path.name}</Text>
            <Text style={styles.caption}>Week {state.currentWeek} of {path.weeks.length} · {state.completedCount}/{state.totalDays} days</Text>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${Math.round(state.fraction * 100)}%` }]} />
            </View>
          </Pressable>
        );
      })}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{activePaths.length > 0 ? 'More courses' : 'Courses'}</Text>
      </View>
      {otherPaths.map((path) => (
        <Pressable
          key={path.id}
          testID={`path-${path.id}`}
          accessibilityRole="button"
          onPress={() => setView({ kind: 'path', pathId: path.id })}
          style={styles.pathCard}
        >
          <Text style={styles.pathTitle}>{path.name}</Text>
          <Text style={styles.caption}>{path.weeks.length} weeks · {path.description}</Text>
        </Pressable>
      ))}

      <Pressable
        testID="browse-workouts"
        accessibilityRole="button"
        accessibilityState={{ expanded: browseOpen }}
        onPress={() => setBrowseOpen((open) => !open)}
        style={styles.browseButton}
      >
        <Text style={styles.browseLabel}>{browseOpen ? 'Hide workouts' : 'Browse workouts'}</Text>
        <Feather name={browseOpen ? 'chevron-up' : 'chevron-right'} size={18} color={colors.accent} />
      </Pressable>
      {browseOpen ? (
        <>
          <Text style={styles.groupTitle}>Your routines</Text>
          {routines.map((routine) => (
            <View key={routine.id} style={[styles.presetRow, preset.id === routine.id && styles.presetSelected]}>
              <Pressable
                testID={`workout-${routine.id}`}
                accessibilityRole="button"
                accessibilityState={{ selected: preset.id === routine.id }}
                onPress={() => selectWorkout(routine.id)}
                style={styles.presetText}
              >
                <Text style={styles.pathTitle}>{routine.name}</Text>
                <Text style={styles.caption}>{routine.blocks.length} blocks · {formatDuration(sessionDurationSeconds(routineAsPreset(routine)))}</Text>
              </Pressable>
              <Pressable
                testID={`edit-routine-${routine.id}`}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${routine.name}`}
                onPress={() => setView({ kind: 'routine', routineId: routine.id })}
                style={styles.rowIcon}
              >
                <Feather name="edit-2" size={17} color={colors.accent} />
              </Pressable>
            </View>
          ))}
          <Pressable
            testID="new-routine"
            accessibilityRole="button"
            onPress={() => setView({ kind: 'routine' })}
            style={styles.newRoutine}
          >
            <Feather name="plus" size={16} color={colors.accent} />
            <Text style={styles.browseLabel}>New routine</Text>
          </Pressable>

          <Text style={styles.groupTitle}>Workouts</Text>
          {practicePresets.map((item) => (
            <View key={item.id} style={[styles.presetRow, preset.id === item.id && styles.presetSelected]}>
              <Pressable
                testID={`workout-${item.id}`}
                accessibilityRole="button"
                accessibilityState={{ selected: preset.id === item.id }}
                onPress={() => selectWorkout(item.id)}
                style={styles.presetText}
              >
                <Text style={styles.pathTitle}>{item.name}</Text>
                <Text style={styles.caption}>{item.blocks.length} blocks · {formatDuration(sessionDurationSeconds(item))}</Text>
              </Pressable>
              <Pressable
                testID={`duplicate-${item.id}`}
                accessibilityRole="button"
                accessibilityLabel={`Duplicate ${item.name} as a routine`}
                onPress={() => {
                  const result = duplicateTemplate(item);
                  if (result.ok) setView({ kind: 'routine', routineId: result.id });
                }}
                style={styles.rowIcon}
              >
                <Feather name="copy" size={17} color={colors.accent} />
              </Pressable>
            </View>
          ))}

          <Text style={styles.groupTitle}>Songs</Text>
          <SongLibrary onPlay={(song) => startSession(song)} />
        </>
      ) : null}
      <LatencyCalibration
        offsetMs={offsetDraft}
        savedOffsetMs={calibration.offsetMs}
        error={calibrationError}
        onOffsetChange={setOffsetDraft}
        onSave={commitCalibration}
      />
    </ScrollView>
  );
}

const createStyles = ({ colors, radius, style }: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingHorizontal: spacing.xl, paddingBottom: spacing.xl, gap: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  eyebrow: { color: colors.textDim, fontSize: 10, letterSpacing: 1.1, fontWeight: '600' },
  title: { color: colors.text, fontSize: 29, fontWeight: style === 'paper' ? '400' : '700', marginTop: spacing.xs },
  iconWrap: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.selection },
  summaryRow: { flexDirection: 'row', gap: spacing.sm },
  summaryCard: {
    flex: 1,
    minHeight: 68,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: style === 'paper' ? 0 : 1,
    borderColor: colors.border,
    justifyContent: 'center',
    gap: spacing.xs,
  },
  summaryValue: { color: colors.text, fontSize: 17, fontWeight: '700' },
  summaryLabel: { color: colors.textDim, fontSize: 11 },
  sessionCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: style === 'paper' ? 0 : 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sessionTitle: { color: colors.text, fontSize: 21, fontWeight: '700' },
  body: { color: colors.textDim, fontSize: 13, lineHeight: 20 },
  tuningWarning: { color: colors.close, fontSize: 12, lineHeight: 18 },
  blockList: { gap: spacing.xs },
  blockRow: { flexDirection: 'row', alignItems: 'center', minHeight: TOUCH, gap: spacing.sm },
  blockNumber: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.selection,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockNumberText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  blockName: { flex: 1, color: colors.text, fontSize: 13, fontWeight: '500' },
  blockDuration: { color: colors.textDim, fontSize: 12, fontVariant: ['tabular-nums'] },
  primaryButton: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.accent,
  },
  primaryLabel: { color: colors.onAccent, fontSize: 14, fontWeight: '700' },
  sectionHeader: { gap: spacing.xs, marginTop: spacing.xs },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  caption: { color: colors.textDim, fontSize: 12, lineHeight: 18 },
  pathCard: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: style === 'paper' ? 0 : 1,
    borderColor: colors.border,
    gap: spacing.xs,
  },
  pathTitle: { color: colors.text, fontSize: 14, fontWeight: '600' },
  progressTrack: { height: 5, borderRadius: radius.pill, backgroundColor: colors.surfaceRaised, marginTop: spacing.xs },
  progressFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.accent },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  groupTitle: { color: colors.textDim, fontSize: 11, fontWeight: '700', letterSpacing: 1, marginTop: spacing.sm },
  rowIcon: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  newRoutine: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm },
  browseButton: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.sm },
  browseLabel: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  presetRow: { minHeight: TOUCH + 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: radius.md, paddingHorizontal: spacing.md, backgroundColor: colors.surface },
  presetSelected: { borderWidth: 1, borderColor: colors.accent },
  presetText: { flex: 1, gap: spacing.xs, paddingVertical: spacing.sm },
  pressed: { opacity: 0.7 },
});
