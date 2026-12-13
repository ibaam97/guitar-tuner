import { Feather } from '@react-native-vector-icons/feather';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useThemedStyles } from '../hooks/useTheme';
import { drillKey } from '../practice/drillKeys';
import { sessionDurationSeconds } from '../practice/duration';
import { getPracticePreset } from '../practice/presets';
import { pathState } from '../practice/progress';
import { formatResult } from '../practice/results';
import type { PracticeGate, PracticePathTemplate, PracticePreset } from '../practice/types';
import { useProgress } from '../state/progressStore';
import { spacing, type Theme, TOUCH } from '../theme';
import type { SessionContext } from './SessionRunner';

interface PathDetailProps {
  path: PracticePathTemplate;
  onBack: () => void;
  onStart: (preset: PracticePreset, context: SessionContext) => void;
}

export function formatGate(gate: PracticeGate): string {
  const [, subject = gate.key] = gate.key.split(':');
  return gate.type === 'tempoLadder'
    ? `Reach ${gate.minimum} BPM clean (${subject.replace(/-/g, ' ')})`
    : `${gate.minimum} clean changes/min (${subject.replace('-', '–')})`;
}

export function PathDetail({ path, onBack, onStart }: PathDetailProps) {
  const { colors, styles } = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const progress = useProgress((state) => state.paths[path.id]);
  const bests = useProgress((state) => state.personalBests);
  const logs = useProgress((state) => state.logs);
  const isActive = useProgress((state) => state.activePathIds.includes(path.id));
  const startPath = useProgress((state) => state.startPath);
  const leavePath = useProgress((state) => state.leavePath);
  const unlockWeek = useProgress((state) => state.unlockWeek);
  const state = pathState(path, progress, bests);
  const sessionsDone = logs.filter((log) => log.pathId === path.id).length;
  const pathKeys = new Set(path.weeks.flatMap((week) => week.days.flatMap((day) => (
    getPracticePreset(day.sessionId)?.blocks.map((block) => drillKey(block.drill)) ?? []
  ))));
  const pathBests = Object.values(bests).filter((best) => pathKeys.has(best.drillKey));

  const confirmSkip = (week: number) => {
    Alert.alert(
      `Skip ahead to week ${week}?`,
      'You can come back to earlier weeks at any time.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Unlock', onPress: () => unlockWeek(path.id, week) },
      ],
    );
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md }]}
      testID={`path-detail-${path.id}`}
    >
      <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to practice" style={styles.backButton} testID="path-back">
        <Feather name="chevron-left" size={22} color={colors.text} />
        <Text style={styles.backLabel}>Practice</Text>
      </Pressable>
      <Text style={styles.eyebrow}>{path.category.toUpperCase()} · {path.weeks.length} WEEKS</Text>
      <Text style={styles.title}>{path.name}</Text>
      <Text style={styles.body}>{path.description}</Text>

      <View style={styles.statsRow}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{sessionsDone}</Text>
          <Text style={styles.statLabel}>sessions done</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{state.completedCount}/{state.totalDays}</Text>
          <Text style={styles.statLabel}>days complete</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{pathBests.length}</Text>
          <Text style={styles.statLabel}>personal bests</Text>
        </View>
      </View>
      {pathBests.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.eyebrow}>PERSONAL BESTS</Text>
          {pathBests.map((best) => (
            <View key={best.drillKey} style={styles.bestRow}>
              <Text style={styles.bestLabel}>{best.label}</Text>
              <Text style={styles.bestValue}>{formatResult(best)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Pressable
        onPress={() => (isActive ? leavePath(path.id) : startPath(path.id))}
        accessibilityRole="button"
        style={styles.secondaryButton}
        testID="path-toggle-active"
      >
        <Feather name={isActive ? 'minus-circle' : 'plus-circle'} size={16} color={colors.text} />
        <Text style={styles.secondaryLabel}>{isActive ? 'Remove from my paths' : 'Add to my paths'}</Text>
      </Pressable>

      {path.weeks.map((week, index) => {
        const weekState = state.weeks[index];
        const locked = weekState.status === 'locked';
        const current = weekState.status === 'current';
        return (
          <View
            key={week.week}
            style={[styles.weekCard, current && styles.weekCurrent, locked && styles.weekLocked]}
            testID={`path-week-${week.week}`}
            accessibilityState={{ disabled: locked }}
          >
            <View style={styles.weekHeader}>
              <Text style={styles.weekTitle}>Week {week.week}</Text>
              <Text style={styles.caption}>
                {locked ? 'Locked' : `${weekState.completedDays.length}/${week.days.length} days`}
              </Text>
              {locked ? <Feather name="lock" size={15} color={colors.textDim} accessibilityLabel="Locked" /> : null}
            </View>
            {week.gate ? (
              <Text style={[styles.caption, weekState.gatePassed && styles.gatePassed]}>
                {weekState.gatePassed ? '✓ ' : 'Goal: '}{formatGate(week.gate)}
                {!weekState.gatePassed && bests[week.gate.key] ? ` · best ${bests[week.gate.key].value}` : ''}
              </Text>
            ) : null}
            {current ? (() => {
              const preset = getPracticePreset(state.today.sessionId);
              if (!preset) return null;
              return (
                <View style={styles.today}>
                  <Text style={styles.eyebrow}>TODAY · DAY {state.today.day}</Text>
                  {preset.blocks.map((block) => (
                    <Text key={block.id} style={styles.blockLine}>• {block.drill.label}</Text>
                  ))}
                  <Pressable
                    onPress={() => onStart(preset, { pathId: path.id, week: state.today.week, day: state.today.day })}
                    accessibilityRole="button"
                    style={styles.primaryButton}
                    testID="path-start-today"
                  >
                    <Feather name="play" size={16} color={colors.onAccent} />
                    <Text style={styles.primaryLabel}>Start · {Math.round(sessionDurationSeconds(preset) / 60)} min</Text>
                  </Pressable>
                </View>
              );
            })() : null}
            {!locked ? (
              <View style={styles.dayRow}>
                {week.days.map((day) => {
                  const done = weekState.completedDays.includes(day.day);
                  const preset = getPracticePreset(day.sessionId);
                  return (
                    <Pressable
                      key={day.day}
                      onPress={() => preset && onStart(preset, { pathId: path.id, week: week.week, day: day.day })}
                      accessibilityRole="button"
                      accessibilityLabel={`Week ${week.week} day ${day.day}${done ? ', done' : ''}`}
                      style={[styles.dayChip, done && styles.dayDone]}
                      testID={`path-day-${week.week}-${day.day}`}
                    >
                      {done ? <Feather name="check" size={13} color={colors.onAccent} /> : null}
                      <Text style={[styles.dayLabel, done && styles.dayLabelDone]}>{day.day}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <Pressable onPress={() => confirmSkip(week.week)} accessibilityRole="button" style={styles.skipButton} testID={`path-skip-${week.week}`}>
                <Text style={styles.skipLabel}>Skip ahead</Text>
              </Pressable>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

const createStyles = ({ colors, radius, style }: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xl, gap: spacing.md },
  backButton: { flexDirection: 'row', alignItems: 'center', minHeight: TOUCH, alignSelf: 'flex-start', gap: spacing.xs },
  backLabel: { color: colors.text, fontSize: 14, fontWeight: '600' },
  eyebrow: { color: colors.textDim, fontSize: 10, fontWeight: '600', letterSpacing: 1 },
  title: { color: colors.text, fontSize: 27, fontWeight: style === 'paper' ? '400' : '700' },
  body: { color: colors.textDim, fontSize: 14, lineHeight: 21 },
  caption: { flexShrink: 1, color: colors.textDim, fontSize: 12, lineHeight: 18 },
  statsRow: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: style === 'paper' ? 0 : 1, borderColor: colors.border, gap: 2 },
  statValue: { color: colors.text, fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
  statLabel: { color: colors.textDim, fontSize: 11 },
  card: { gap: spacing.xs, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: style === 'paper' ? 0 : 1, borderColor: colors.border },
  bestRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm, minHeight: 28, alignItems: 'center' },
  bestLabel: { flex: 1, color: colors.text, fontSize: 13 },
  bestValue: { color: colors.inTune, fontSize: 13, fontWeight: '700' },
  secondaryButton: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
  secondaryLabel: { color: colors.text, fontSize: 13, fontWeight: '600' },
  weekCard: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: style === 'paper' ? 0 : 1, borderColor: colors.border },
  weekCurrent: { borderWidth: 2, borderColor: colors.accent },
  weekLocked: { opacity: 0.55 },
  weekHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  weekTitle: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '700' },
  gatePassed: { color: colors.inTune },
  today: { gap: spacing.xs, paddingVertical: spacing.xs },
  blockLine: { color: colors.text, fontSize: 13, lineHeight: 20 },
  primaryButton: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.accent, marginTop: spacing.xs },
  primaryLabel: { color: colors.onAccent, fontSize: 14, fontWeight: '700' },
  dayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  dayChip: { minWidth: TOUCH, minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  dayDone: { backgroundColor: colors.inTune, borderColor: colors.inTune },
  dayLabel: { color: colors.text, fontSize: 13, fontWeight: '600' },
  dayLabelDone: { color: colors.onAccent },
  skipButton: { minHeight: TOUCH, justifyContent: 'center', alignSelf: 'flex-start' },
  skipLabel: { color: colors.accent, fontSize: 13, fontWeight: '700' },
});
