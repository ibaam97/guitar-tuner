import { memo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CLARITY_MAX, CLARITY_MIN, CLARITY_STEP, MIC_SENSITIVITY, MIC_SENSITIVITY_LEVELS } from '../dsp/detectionSettings';
import { useThemedStyles } from '../hooks/useTheme';
import { useSettings } from '../state/settingsStore';
import { spacing, type Theme, TOUCH } from '../theme';
import { StepButton } from './Controls';

export const DetectionOptions = memo(function DetectionOptions() {
  const { styles } = useThemedStyles(createStyles);
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const { micSensitivity, clarityThreshold, setMicSensitivity, setClarityThreshold, resetDetectionSettings } = useSettings();
  const clarityPercent = Math.round(clarityThreshold * 100);

  return (
    <>
      <Pressable
        testID="detection-options"
        accessibilityRole="button"
        accessibilityLabel={`Detection options. ${MIC_SENSITIVITY[micSensitivity].label} mic / ${clarityPercent}% clarity`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.openButton, pressed && styles.pressed]}
      >
        <Text style={styles.buttonText}>Detection options</Text>
        <Text style={styles.summary}>{MIC_SENSITIVITY[micSensitivity].label} mic / {clarityPercent}% clarity</Text>
      </Pressable>
      <Modal transparent visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={[styles.overlay, { paddingTop: insets.top + spacing.lg }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Close detection options"
          />
          <View style={styles.sheet} accessibilityViewIsModal>
            <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}>
              <Text style={styles.title} accessibilityRole="header">Detection options</Text>
              <Text style={styles.description}>Changes apply immediately and are saved on this device.</Text>

              <Text style={styles.label}>Mic sensitivity</Text>
              <View style={styles.levels}>
                {MIC_SENSITIVITY_LEVELS.map((level) => (
                  <Pressable
                    key={level}
                    testID={`sensitivity-${level}`}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: micSensitivity === level }}
                    onPress={() => setMicSensitivity(level)}
                    style={({ pressed }) => [
                      styles.level,
                      micSensitivity === level && styles.selected,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.buttonText}>{MIC_SENSITIVITY[level].label}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.description}>
                High detects softer plucks and longer sustains. Low rejects more background sound.
                This changes the detection threshold, not the microphone&apos;s hardware gain.
              </Text>

              <Text style={styles.label}>Minimum pitch clarity</Text>
              <View style={styles.clarityRow}>
                <StepButton
                  testID="clarity-decrement"
                  label="-"
                  accessibilityLabel="Lower minimum pitch clarity"
                  disabled={clarityThreshold <= CLARITY_MIN}
                  onPress={() => setClarityThreshold(clarityThreshold - CLARITY_STEP)}
                />
                <Text testID="clarity-value" style={styles.clarityValue}>{clarityPercent}%</Text>
                <StepButton
                  testID="clarity-increment"
                  label="+"
                  accessibilityLabel="Raise minimum pitch clarity"
                  disabled={clarityThreshold >= CLARITY_MAX}
                  onPress={() => setClarityThreshold(clarityThreshold + CLARITY_STEP)}
                />
              </View>
              <Text style={styles.description}>
                80-99%, default 90%. Lower values accept less clear pitches but can cause incorrect notes
                or octave jumps. Higher values are stricter and may miss quiet or noisy strings.
              </Text>

              <Pressable
                testID="detection-reset"
                accessibilityRole="button"
                onPress={resetDetectionSettings}
                style={({ pressed }) => [styles.action, pressed && styles.pressed]}
              >
                <Text style={styles.buttonText}>Reset detection defaults</Text>
              </Pressable>
              <Pressable
                testID="detection-done"
                accessibilityRole="button"
                onPress={() => setOpen(false)}
                style={({ pressed }) => [styles.action, styles.selected, pressed && styles.pressed]}
              >
                <Text style={styles.buttonText}>Done</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
});

const createStyles = ({ colors, radius }: Theme) => StyleSheet.create({
  openButton: {
    flex: 1,
    minWidth: 140,
    minHeight: TOUCH + 20,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    gap: spacing.xs,
  },
  summary: { color: colors.textDim, fontSize: 13 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000099' },
  sheet: { maxHeight: '100%', backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  content: { padding: spacing.xl, gap: spacing.md },
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  label: { color: colors.text, fontSize: 17, fontWeight: '600', marginTop: spacing.sm },
  description: { color: colors.textDim, fontSize: 14, lineHeight: 21 },
  levels: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  level: { flex: 1, minWidth: 70, minHeight: TOUCH, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center', padding: spacing.sm },
  selected: { backgroundColor: colors.selection, borderColor: colors.accent },
  clarityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xl },
  clarityValue: { color: colors.text, fontSize: 26, fontWeight: '600', fontVariant: ['tabular-nums'], minWidth: 80, textAlign: 'center' },
  action: { minHeight: TOUCH, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceRaised, padding: spacing.md, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: colors.text, fontSize: 15, fontWeight: '600' },
  pressed: { opacity: 0.6 },
});
