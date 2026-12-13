import { useState } from 'react';
import { Modal, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useThemedStyles } from '../hooks/useTheme';
import { loadCalibration } from '../practice/calibrationStorage';
import { exportProgress } from '../practice/progressSchema';
import { progressSnapshot } from '../state/progressStore';
import { useSettings } from '../state/settingsStore';
import { spacing, type Theme, TOUCH } from '../theme';
import { AppearanceOptions } from './AppearanceOptions';
import { A4Control } from './Controls';
import { DetectionOptions } from './DetectionOptions';

export function TunerSettings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { styles } = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const a4 = useSettings((state) => state.a4);
  const setA4 = useSettings((state) => state.setA4);
  const [exportError, setExportError] = useState<string | null>(null);

  const exportPractice = async () => {
    setExportError(null);
    try {
      const calibration = await loadCalibration().catch(() => null);
      await Share.share({
        title: 'Guitar practice data',
        message: exportProgress(progressSnapshot(), { calibration }),
      });
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Practice data could not be exported.');
    }
  };
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.overlay, { paddingTop: insets.top + spacing.lg }]}>
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">Settings</Text>
            <Pressable testID="settings-done" accessibilityRole="button" onPress={onClose} style={styles.done}>
              <Text style={styles.doneText}>Done</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}>
            <Text style={styles.label}>Reference pitch</Text>
            <View style={styles.reference}><A4Control value={a4} onChange={setA4} /></View>
            <Text style={styles.description}>430-450 Hz. Long press the value to restore 440 Hz.</Text>
            <Text style={styles.label}>Your preferences</Text>
            <View style={styles.option}><DetectionOptions /></View>
            <View style={styles.option}><AppearanceOptions /></View>
            <Text style={styles.label}>Practice data</Text>
            <Pressable
              testID="export-practice"
              accessibilityRole="button"
              onPress={exportPractice}
              style={styles.exportButton}
            >
              <Text style={styles.doneText}>Export practice data (JSON)</Text>
            </Pressable>
            <Text style={styles.description}>
              Includes session logs, personal bests, path progress, your routines and songs, and latency calibration.
            </Text>
            {exportError ? <Text style={styles.error} accessibilityRole="alert">{exportError}</Text> : null}
            <Text style={styles.description}>Preferences are saved on this device. Your microphone audio stays on-device.</Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = ({ colors, radius }: Theme) => StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000088' },
  sheet: { maxHeight: '100%', borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.sm },
  title: { color: colors.text, fontSize: 24, fontWeight: '700', flexShrink: 1 },
  done: { minHeight: TOUCH, minWidth: TOUCH, justifyContent: 'center', alignItems: 'center' },
  doneText: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  content: { paddingHorizontal: spacing.xl, gap: spacing.md },
  label: { color: colors.text, fontSize: 16, fontWeight: '600', marginTop: spacing.lg },
  reference: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceRaised },
  description: { color: colors.textDim, fontSize: 13, lineHeight: 20 },
  option: { flexDirection: 'row' },
  exportButton: { minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceRaised },
  error: { color: colors.far, fontSize: 13 },
});
