import { memo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useThemedStyles } from '../hooks/useTheme';
import { useSettings } from '../state/settingsStore';
import { APPEARANCE_STYLES, COLOR_MODES, resolveTheme, spacing, STYLE_NAMES, type Theme, TOUCH } from '../theme';

const descriptions = {
  studio: 'Calm teal, rounded controls and a clean digital display.',
  stage: 'High contrast, squared controls and a bold monospaced note.',
  paper: 'Warm neutrals and a softer, serif note display.',
};

export const AppearanceOptions = memo(function AppearanceOptions() {
  const [open, setOpen] = useState(false);
  const { styles, mode } = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const appearanceStyle = useSettings((state) => state.appearanceStyle);
  const colorMode = useSettings((state) => state.colorMode);
  const setAppearanceStyle = useSettings((state) => state.setAppearanceStyle);
  const setColorMode = useSettings((state) => state.setColorMode);
  const modeLabel = colorMode === 'system' ? 'Follow system' : colorMode === 'light' ? 'Light' : 'Dark';

  return (
    <>
      <Pressable
        testID="appearance-options"
        accessibilityRole="button"
        accessibilityLabel={`Appearance. ${STYLE_NAMES[appearanceStyle]} / ${modeLabel}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.openButton, pressed && styles.pressed]}
      >
        <Text style={styles.buttonText}>Appearance</Text>
        <Text style={styles.summary}>{STYLE_NAMES[appearanceStyle]} / {modeLabel}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={[styles.overlay, { paddingTop: insets.top + spacing.lg }]}>
          <View style={styles.sheet} accessibilityViewIsModal>
            <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}>
              <View style={styles.header}>
                <Text style={styles.title} accessibilityRole="header">Make it yours</Text>
                <Pressable testID="appearance-done" accessibilityRole="button" onPress={() => setOpen(false)} style={styles.done}>
                  <Text style={styles.buttonText}>Done</Text>
                </Pressable>
              </View>
              <Text style={styles.summary}>Choose a style and a color mode. Changes apply immediately and are saved on this device.</Text>
              <Text style={styles.label}>Color mode</Text>
              <View style={styles.modes}>
                {COLOR_MODES.map((value) => (
                  <Pressable
                    key={value}
                    testID={`appearance-mode-${value}`}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: colorMode === value }}
                    onPress={() => setColorMode(value)}
                    style={[styles.mode, colorMode === value && styles.selected]}
                  >
                    <Text style={styles.buttonText}>{value === 'system' ? 'System' : value === 'light' ? 'Light' : 'Dark'}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.label}>Visual style</Text>
              {APPEARANCE_STYLES.map((value) => {
                const preview = resolveTheme(value, mode, null).colors;
                return (
                  <Pressable
                    key={value}
                    testID={`appearance-style-${value}`}
                    accessibilityRole="radio"
                    accessibilityLabel={`${STYLE_NAMES[value]}. ${descriptions[value]}`}
                    accessibilityState={{ checked: appearanceStyle === value }}
                    onPress={() => setAppearanceStyle(value)}
                    style={[styles.styleCard, appearanceStyle === value && styles.selected]}
                  >
                    <View style={styles.header}>
                      <Text style={styles.styleName}>{STYLE_NAMES[value]}{appearanceStyle === value ? ' / Selected' : ''}</Text>
                      <View style={styles.swatches} accessible={false}>
                        {[preview.background, preview.accent, preview.text].map((color, index) => (
                          <View key={index} style={[styles.swatch, { backgroundColor: color, borderColor: preview.border }]} />
                        ))}
                      </View>
                    </View>
                    <Text style={styles.summary}>{descriptions[value]}</Text>
                  </Pressable>
                );
              })}
              <Text style={styles.summary}>Every style supports light and dark. Appearance never changes pitch detection, your tuning or microphone settings.</Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
});

const createStyles = ({ colors, radius }: Theme) => ({
  openButton: { flex: 1, minWidth: 140, minHeight: TOUCH + 20, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' as const, gap: spacing.xs },
  buttonText: { color: colors.text, fontSize: 14, fontWeight: '600' as const },
  summary: { color: colors.textDim, fontSize: 13, lineHeight: 20 },
  overlay: { flex: 1, justifyContent: 'flex-end' as const, backgroundColor: '#00000088' },
  sheet: { maxHeight: '100%' as const, backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  content: { padding: spacing.xl, gap: spacing.md },
  header: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: spacing.sm },
  title: { color: colors.text, fontSize: 24, fontWeight: '700' as const, flexShrink: 1 },
  label: { color: colors.text, fontSize: 16, fontWeight: '600' as const, marginTop: spacing.sm },
  done: { minHeight: TOUCH, minWidth: TOUCH, alignItems: 'center' as const, justifyContent: 'center' as const },
  modes: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: spacing.sm },
  mode: { flex: 1, minWidth: 70, minHeight: TOUCH, alignItems: 'center' as const, justifyContent: 'center' as const, borderRadius: radius.md, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border, padding: spacing.sm },
  selected: { backgroundColor: colors.selection, borderColor: colors.accent },
  styleCard: { minHeight: TOUCH, padding: spacing.lg, gap: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceRaised },
  styleName: { color: colors.text, fontSize: 16, fontWeight: '600' as const },
  swatches: { flexDirection: 'row' as const, gap: spacing.xs },
  swatch: { width: 20, height: 20, borderRadius: 10, borderWidth: 1 },
  pressed: { opacity: 0.7 },
});
