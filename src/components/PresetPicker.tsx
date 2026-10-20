import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { type TuningId, type TuningPreset } from '../music/tunings';
import { colors, radius, spacing, TOUCH } from '../theme';

interface Props {
  selected: TuningId;
  onSelect: (id: TuningId) => void;
  tunings: readonly TuningPreset[];
}

export function PresetPicker({ selected, onSelect, tunings }: Props) {
  return (
    <ScrollView
      horizontal
      style={styles.scroll}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      testID="preset-picker"
    >
      {tunings.map((t) => {
        const isSelected = t.id === selected;
        return (
          <Pressable
            key={t.id}
            testID={`preset-${t.id}`}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelect(t.id)}
            style={[styles.chip, isSelected && styles.chipSelected]}
          >
            <Text style={[styles.text, isSelected && styles.textSelected]}>{t.name}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  row: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  chip: {
    minHeight: TOUCH - 8,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  chipSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  text: { color: colors.text, fontSize: 15, fontWeight: '600' },
  textSelected: { color: '#fff' },
});
