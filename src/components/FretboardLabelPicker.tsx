import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useThemedStyles } from '../hooks/useTheme';
import { FRETBOARD_LABEL_MODES, type FretboardLabelMode } from '../music/intervals';
import { useSettings } from '../state/settingsStore';
import { spacing, type Theme, TOUCH } from '../theme';

const MODE_NAMES: Record<FretboardLabelMode, string> = {
  notes: 'Notes',
  intervals: 'Intervals',
  both: 'Both',
};

// Slimmer than a full touch target; hitSlop restores the 44pt tap area.
const SEGMENT_HEIGHT = 30;
const SEGMENT_SLOP = { top: (TOUCH - SEGMENT_HEIGHT) / 2, bottom: (TOUCH - SEGMENT_HEIGHT) / 2 };

export function FretboardLabelPicker() {
  const { styles } = useThemedStyles(createStyles);
  const mode = useSettings((settings) => settings.fretboardLabels);
  const setMode = useSettings((settings) => settings.setFretboardLabels);

  return (
    <View style={styles.segmented} accessibilityRole="radiogroup" accessibilityLabel="Fretboard labels">
      {FRETBOARD_LABEL_MODES.map((option) => (
        <Pressable
          key={option}
          testID={`fretboard-labels-${option}`}
          accessibilityRole="radio"
          accessibilityState={{ checked: mode === option }}
          onPress={() => setMode(option)}
          hitSlop={SEGMENT_SLOP}
          style={[styles.segment, mode === option && styles.segmentSelected]}
        >
          <Text style={[styles.segmentText, mode === option && styles.segmentTextSelected]}>
            {MODE_NAMES[option]}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const createStyles = ({ colors, radius, style }: Theme) => StyleSheet.create({
  segmented: { alignSelf: 'stretch', flexDirection: 'row', padding: 2, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  segment: { flex: 1, minHeight: SEGMENT_HEIGHT, paddingHorizontal: spacing.sm, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  segmentSelected: { backgroundColor: style === 'paper' ? colors.background : colors.surfaceRaised },
  segmentText: { color: colors.textDim, fontSize: 13 },
  segmentTextSelected: { color: colors.text, fontWeight: '600' },
});
