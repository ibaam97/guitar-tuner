import { Feather } from '@react-native-vector-icons/feather';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useThemedStyles } from '../hooks/useTheme';
import {
  DEFAULT_CALIBRATION,
  type AudioCalibration,
} from '../practice/calibration';
import { loadCalibration, saveCalibration } from '../practice/calibrationStorage';
import { practicePresets } from '../practice/presets';
import type { PracticePreset } from '../practice/types';
import { spacing, type Theme, TOUCH } from '../theme';
import { useSettings } from '../state/settingsStore';
import { LatencyCalibration } from './LatencyCalibration';
import { SessionRunner } from './SessionRunner';

const formatDuration = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return remaining === 0 ? `${minutes} min` : `${minutes}:${remaining.toString().padStart(2, '0')}`;
};

export function PracticeScreen() {
  const { colors, styles } = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const tuningId = useSettings((settings) => settings.tuningId);
  const [preset, setPreset] = useState<PracticePreset>(practicePresets[0]);
  const [runnerPreset, setRunnerPreset] = useState<PracticePreset | null>(null);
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

  if (runnerPreset) {
    return (
      <SessionRunner
        key={runnerPreset.id}
        preset={runnerPreset}
        offsetMs={calibration.offsetMs}
        onDone={() => setRunnerPreset(null)}
      />
    );
  }

  const sessionSeconds = preset.blocks.reduce((sum, block) => (
    sum + (block.durationSeconds ?? (block.drill.type === 'timer' ? block.drill.durationSeconds : 0))
  ), 0);

  return (
    <ScrollView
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
        <View style={styles.summaryCard}>
          <Text style={styles.summaryValue}>Ready</Text>
          <Text style={styles.summaryLabel}>first session</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryValue}>10 min</Text>
          <Text style={styles.summaryLabel}>suggested today</Text>
        </View>
      </View>
      <View style={styles.sessionCard}>
        <Text style={styles.eyebrow}>TODAY&apos;S SESSION</Text>
        <Text style={styles.sessionTitle}>{preset.name}</Text>
        <Text style={styles.body}>{preset.description}</Text>
        {preset.assumesStandardTuning && tuningId !== 'standard' ? (
          <Text style={styles.tuningWarning} accessibilityRole="alert">
            This workout is designed for Standard tuning. Notes will be derived from your selected tuning.
          </Text>
        ) : null}
        <View style={styles.blockList}>
          {preset.blocks.map((block, index) => {
            const duration = block.durationSeconds
              ?? (block.drill.type === 'timer' ? block.drill.durationSeconds : 0);
            return (
              <View key={block.id} style={styles.blockRow}>
                <View style={styles.blockNumber}><Text style={styles.blockNumberText}>{index + 1}</Text></View>
                <Text style={styles.blockName}>{block.drill.label}</Text>
                <Text style={styles.blockDuration}>{formatDuration(duration)}</Text>
              </View>
            );
          })}
        </View>
        <Pressable
          testID="start-practice"
          accessibilityRole="button"
          onPress={() => setRunnerPreset(preset)}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
        >
          <Feather name="play" size={16} color={colors.onAccent} accessible={false} importantForAccessibility="no" />
          <Text style={styles.primaryLabel}>Start · {formatDuration(sessionSeconds)}</Text>
        </Pressable>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Your practice paths</Text>
        <Text style={styles.caption}>Progress tracking arrives in a later phase</Text>
      </View>
      <View style={styles.pathCard}>
        <Text style={styles.pathTitle}>Warm-up Pack</Text>
        <Text style={styles.caption}>Available now · a short daily routine</Text>
        <View style={styles.progressTrack}><View style={styles.progressFill} /></View>
      </View>
      <View style={styles.pathCard}>
        <Text style={styles.pathTitle}>Speed Builder</Text>
        <Text style={styles.caption}>Available now · build tempo with clean repetitions</Text>
        <View style={styles.progressTrack}><View style={styles.progressFill} /></View>
      </View>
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
      {browseOpen ? practicePresets.map((item) => (
        <Pressable
          key={item.id}
          testID={`workout-${item.id}`}
          accessibilityRole="button"
          accessibilityState={{ selected: preset.id === item.id }}
          onPress={() => {
            setPreset(item);
            setBrowseOpen(false);
          }}
          style={[styles.presetRow, preset.id === item.id && styles.presetSelected]}
        >
          <View style={styles.presetText}>
            <Text style={styles.pathTitle}>{item.name}</Text>
            <Text style={styles.caption}>{item.blocks.length} blocks</Text>
          </View>
          <Feather name={preset.id === item.id ? 'check-circle' : 'chevron-right'} size={18} color={colors.accent} />
        </Pressable>
      )) : null}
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
  progressFill: { width: '0%', height: '100%', borderRadius: radius.pill, backgroundColor: colors.accent },
  browseButton: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.sm },
  browseLabel: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  presetRow: { minHeight: TOUCH + 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: radius.md, paddingHorizontal: spacing.md, backgroundColor: colors.surface },
  presetSelected: { borderWidth: 1, borderColor: colors.accent },
  presetText: { gap: spacing.xs },
  pressed: { opacity: 0.7 },
});
