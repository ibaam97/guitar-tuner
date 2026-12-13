import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useThemedStyles } from '../hooks/useTheme';
import type { SequencePlayback } from '../practice/types';
import { spacing, type Theme, TOUCH } from '../theme';

const MODES: readonly { value: SequencePlayback; label: string }[] = [
  { value: 'click', label: 'Click' },
  { value: 'notes', label: 'Notes' },
  { value: 'echo', label: 'Echo' },
];

export function SequencePlaybackPicker({ value, onChange, testID = 'sequence-playback' }: {
  value: SequencePlayback;
  onChange: (value: SequencePlayback) => void;
  testID?: string;
}) {
  const { styles } = useThemedStyles(createStyles);
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Practice sound">
      {MODES.map((mode) => (
        <Pressable
          key={mode.value}
          testID={`${testID}-${mode.value}`}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === mode.value }}
          onPress={() => onChange(mode.value)}
          style={[styles.option, value === mode.value && styles.selected]}
        >
          <Text style={styles.text}>{mode.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const createStyles = ({ colors, radius }: Theme) => StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  option: { flex: 1, minHeight: TOUCH, justifyContent: 'center', alignItems: 'center', borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
  selected: { backgroundColor: colors.surfaceRaised, borderColor: colors.accent },
  text: { color: colors.text, fontSize: 13, fontWeight: '600' },
});
