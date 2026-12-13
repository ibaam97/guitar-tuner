import { Feather } from '@react-native-vector-icons/feather';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useThemedStyles } from '../hooks/useTheme';
import { practicePaths } from '../practice/paths';
import { getPracticePreset } from '../practice/presets';
import {
  computeStreak,
  drillTrend,
  isBetter,
  mainResult,
  pathState,
  previousResult,
  toDayKey,
  type PersonalBest,
  type SessionLog,
} from '../practice/progress';
import { formatResult } from '../practice/results';
import { useProgress } from '../state/progressStore';
import { spacing, type Theme, TOUCH } from '../theme';
import { MiniChart } from './MiniChart';

interface SessionSummaryProps {
  log: SessionLog | null;
  newBests: readonly PersonalBest[];
  onDone: () => void;
}

function formatMinutes(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, '0')}`;
}

export function SessionSummary({ log, newBests, onDone }: SessionSummaryProps) {
  const { colors, styles } = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const logs = useProgress((state) => state.logs);
  const bests = useProgress((state) => state.personalBests);
  const paths = useProgress((state) => state.paths);
  const bestKeys = new Set(newBests.map((best) => best.drillKey));
  const main = log ? mainResult(log.results) : null;
  const trend = main ? drillTrend(logs, main.drillKey, 7) : [];
  const streak = computeStreak(logs, toDayKey(new Date()));

  let nextUp = streak > 0
    ? `Come back tomorrow to keep your ${streak}-day streak going.`
    : 'Practise 5 minutes a day to start a streak.';
  const path = log?.pathId ? practicePaths.find((item) => item.id === log.pathId) : undefined;
  if (path) {
    const state = pathState(path, paths[path.id], bests);
    const session = getPracticePreset(state.today.sessionId);
    const gate = path.weeks.find((week) => week.week === state.currentWeek)?.gate;
    nextUp = `Next in ${path.name}: week ${state.today.week}, day ${state.today.day}${session ? ` · ${session.name}` : ''}.`;
    if (gate && !state.weeks.find((week) => week.week === state.currentWeek)?.gatePassed) {
      const best = bests[gate.key];
      nextUp += ` Unlock the next week at ${gate.minimum}${gate.type === 'tempoLadder' ? ' BPM' : ' changes/min'}`
        + `${best ? ` (best so far ${best.value})` : ''}.`;
    }
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}
      testID="session-summary"
    >
      <View style={styles.summaryIcon}>
        <Feather name="check" size={28} color={colors.onAccent} />
      </View>
      <Text style={styles.title}>Session complete</Text>
      <Text style={styles.body}>
        {log
          ? `You practised for ${formatMinutes(log.durationMs)}.`
          : 'This session was too short to save.'}
      </Text>
      {newBests.length > 0 ? (
        <View style={styles.bestBanner} testID="new-personal-best" accessibilityRole="alert">
          <Feather name="award" size={18} color={colors.onAccent} />
          <Text style={styles.bestBannerText}>
            {newBests.length === 1 ? 'New personal best!' : `${newBests.length} new personal bests!`}
          </Text>
        </View>
      ) : null}

      {log && log.results.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.eyebrow}>RESULTS</Text>
          {log.results.map((result) => {
            const previous = previousResult(logs, result.drillKey, log.id);
            const improved = previous ? isBetter(result.value, previous.value, result.higherIsBetter) : null;
            return (
              <View key={result.blockId} style={styles.resultRow} testID={`summary-result-${result.blockId}`}>
                <View style={styles.resultText}>
                  <Text style={styles.resultLabel}>{result.label}</Text>
                  <Text style={styles.caption}>
                    {previous ? `Last time ${formatResult(previous)}` : 'First result'}
                  </Text>
                </View>
                <View style={styles.resultValueWrap}>
                  <Text style={[styles.resultValue, bestKeys.has(result.drillKey) && styles.bestValue]}>
                    {formatResult(result)}
                  </Text>
                  {bestKeys.has(result.drillKey) ? (
                    <Text style={styles.bestTag}>PERSONAL BEST</Text>
                  ) : improved !== null ? (
                    <Feather
                      name={improved ? 'trending-up' : 'trending-down'}
                      size={14}
                      color={improved ? colors.inTune : colors.textDim}
                      accessibilityLabel={improved ? 'Better than last time' : 'Not better than last time'}
                    />
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {main && trend.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.eyebrow}>LAST {trend.length} SESSIONS · {main.label.toUpperCase()}</Text>
          <MiniChart
            points={trend.map((point, index) => ({
              label: String(index + 1),
              value: point.value,
              highlight: index === trend.length - 1,
            }))}
            accessibilityLabel={`Trend for ${main.label}: ${trend.map((point) => point.value).join(', ')}`}
            testID="summary-trend"
          />
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.eyebrow}>WHAT&apos;S NEXT</Text>
        <Text style={styles.body}>{nextUp}</Text>
      </View>

      <Pressable onPress={onDone} style={styles.primaryButton} accessibilityRole="button" testID="summary-done">
        <Text style={styles.primaryLabel}>Done</Text>
      </Pressable>
    </ScrollView>
  );
}

const createStyles = ({ colors, radius, style }: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.xl, gap: spacing.md, alignItems: 'stretch' },
  summaryIcon: { alignSelf: 'center', width: 56, height: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderRadius: radius.pill },
  title: { color: colors.text, fontSize: 25, fontWeight: style === 'paper' ? '400' : '700', textAlign: 'center' },
  body: { color: colors.textDim, fontSize: 14, lineHeight: 21 },
  eyebrow: { color: colors.textDim, fontSize: 10, fontWeight: '600', letterSpacing: 1 },
  caption: { color: colors.textDim, fontSize: 12 },
  card: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: style === 'paper' ? 0 : 1, borderColor: colors.border },
  bestBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.inTune },
  bestBannerText: { color: colors.onAccent, fontSize: 14, fontWeight: '700' },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: TOUCH },
  resultText: { flex: 1, gap: 2 },
  resultLabel: { color: colors.text, fontSize: 14, fontWeight: '600' },
  resultValueWrap: { alignItems: 'flex-end', gap: 2 },
  resultValue: { color: colors.text, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  bestValue: { color: colors.inTune },
  bestTag: { color: colors.inTune, fontSize: 9, fontWeight: '700', letterSpacing: 0.8 },
  primaryButton: { minHeight: TOUCH, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, marginTop: spacing.sm },
  primaryLabel: { color: colors.onAccent, fontSize: 14, fontWeight: '700' },
});
