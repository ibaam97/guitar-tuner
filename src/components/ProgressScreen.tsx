import { Feather } from '@react-native-vector-icons/feather';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useThemedStyles } from '../hooks/useTheme';
import { computeStreak, personalBestHistory, toDayKey, weeklyMinutes } from '../practice/progress';
import { formatResult } from '../practice/results';
import { useProgress } from '../state/progressStore';
import { spacing, type Theme, TOUCH } from '../theme';
import { MiniChart } from './MiniChart';

const shortDate = (time: number) => {
  const date = new Date(time);
  return `${date.getDate()}/${date.getMonth() + 1}`;
};

export function ProgressScreen() {
  const { colors, styles } = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const logs = useProgress((state) => state.logs);
  const bests = useProgress((state) => state.personalBests);
  const weeklyGoal = useProgress((state) => state.weeklyGoalMinutes);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const today = toDayKey(new Date());
  const streak = computeStreak(logs, today);
  const weeks = weeklyMinutes(logs, today, 8);
  const totalMinutes = Math.round(logs.reduce((sum, log) => sum + log.durationMs, 0) / 60000);
  const bestList = Object.values(bests).sort((left, right) => right.achievedAt - left.achievedAt);
  const recent = [...logs].sort((left, right) => right.endedAt - left.endedAt).slice(0, 10);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.lg }]}
      testID="progress-screen"
    >
      <Text style={styles.title}>Progress</Text>
      <View style={styles.statsRow}>
        <View style={styles.stat} testID="progress-streak">
          <Text style={styles.statValue}>{streak}</Text>
          <Text style={styles.statLabel}>day streak</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{totalMinutes}</Text>
          <Text style={styles.statLabel}>total minutes</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue} testID="progress-session-count">{logs.length}</Text>
          <Text style={styles.statLabel}>sessions</Text>
        </View>
      </View>

      {logs.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>No practice yet</Text>
          <Text style={styles.body}>
            Finish a session on the Practice tab and your minutes, streak and personal bests appear here.
            A day counts towards your streak after 5 minutes of practice.
          </Text>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.eyebrow}>WEEKLY MINUTES · GOAL {weeklyGoal}</Text>
        <MiniChart
          kind="bar"
          target={weeklyGoal}
          points={weeks.map((week, index) => ({
            label: index === weeks.length - 1 ? 'Now' : week.weekStart.slice(5).replace('-', '/'),
            value: week.minutes,
            highlight: index === weeks.length - 1,
          }))}
          accessibilityLabel={`Weekly minutes for the last 8 weeks: ${weeks.map((week) => week.minutes).join(', ')}. Goal ${weeklyGoal}.`}
          testID="progress-weekly-chart"
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.eyebrow}>PERSONAL BESTS</Text>
        {bestList.length === 0 ? <Text style={styles.body}>Measured drills set personal bests.</Text> : null}
        {bestList.map((best) => {
          const open = openKey === best.drillKey;
          const history = open ? personalBestHistory(logs, best.drillKey) : [];
          return (
            <View key={best.drillKey}>
              <Pressable
                onPress={() => setOpenKey(open ? null : best.drillKey)}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                style={styles.bestRow}
                testID={`best-${best.drillKey}`}
              >
                <View style={styles.rowText}>
                  <Text style={styles.rowLabel}>{best.label}</Text>
                  <Text style={styles.caption}>{shortDate(best.achievedAt)}</Text>
                </View>
                <Text style={styles.bestValue}>{formatResult(best)}</Text>
                <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textDim} />
              </Pressable>
              {open ? (
                <MiniChart
                  points={history.map((point, index) => ({
                    label: shortDate(point.endedAt),
                    value: point.value,
                    highlight: index === history.length - 1,
                  }))}
                  accessibilityLabel={`Personal best history for ${best.label}: ${history.map((point) => point.value).join(', ')}`}
                />
              ) : null}
            </View>
          );
        })}
      </View>

      {recent.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.eyebrow}>RECENT SESSIONS</Text>
          {recent.map((log) => (
            <View key={log.id} style={styles.logRow}>
              <View style={styles.rowText}>
                <Text style={styles.rowLabel}>{log.templateName}</Text>
                <Text style={styles.caption}>{log.day} · {Math.round(log.durationMs / 60000)} min</Text>
              </View>
              <Text style={styles.caption}>
                {log.results.length} {log.results.length === 1 ? 'result' : 'results'}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const createStyles = ({ colors, radius, style }: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingHorizontal: spacing.xl, paddingBottom: spacing.xl, gap: spacing.lg },
  title: { color: colors.text, fontSize: 28, fontWeight: style === 'paper' ? '400' : '700' },
  eyebrow: { color: colors.textDim, fontSize: 10, fontWeight: '600', letterSpacing: 1 },
  statsRow: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: style === 'paper' ? 0 : 1, borderColor: colors.border, gap: 2 },
  statValue: { color: colors.text, fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  statLabel: { color: colors.textDim, fontSize: 11 },
  card: {
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: style === 'paper' ? 0 : 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '600' },
  body: { color: colors.textDim, fontSize: 14, lineHeight: 21 },
  caption: { color: colors.textDim, fontSize: 12 },
  bestRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: TOUCH },
  rowText: { flex: 1, gap: 2 },
  rowLabel: { color: colors.text, fontSize: 14, fontWeight: '600' },
  bestValue: { color: colors.inTune, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40 },
});
