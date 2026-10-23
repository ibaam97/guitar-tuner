import { Pressable, StyleSheet, Text, View } from 'react-native';

import { A4_DEFAULT, A4_MAX, A4_MIN } from '../music/notes';
import { useThemedStyles } from '../hooks/useTheme';
import { spacing, type Theme, TOUCH } from '../theme';

interface ChromaticProps {
  value: boolean;
  onChange: (v: boolean) => void;
}

// Slimmer than a full touch target; hitSlop restores the 44pt tap area.
const SEGMENT_HEIGHT = 30;
const SEGMENT_SLOP = { top: (TOUCH - SEGMENT_HEIGHT) / 2, bottom: (TOUCH - SEGMENT_HEIGHT) / 2 };

export function ChromaticToggle({ value, onChange }: ChromaticProps) {
  const { styles } = useThemedStyles(createStyles);
  return (
    <View style={styles.segmented} accessibilityRole="radiogroup" accessibilityLabel="Tuning mode">
      <Pressable
        testID="instrument-mode"
        accessibilityRole="radio"
        accessibilityLabel="Instrument mode"
        accessibilityState={{ checked: !value }}
        onPress={() => onChange(false)}
        hitSlop={SEGMENT_SLOP}
        style={[styles.segment, !value && styles.segmentSelected]}
      >
        <Text style={[styles.segmentText, !value && styles.segmentTextSelected]}>Instrument</Text>
      </Pressable>
      <Pressable
        testID="chromatic-toggle"
        accessibilityRole="radio"
        accessibilityLabel="Chromatic mode"
        accessibilityState={{ checked: value }}
        onPress={() => onChange(true)}
        hitSlop={SEGMENT_SLOP}
        style={[styles.segment, value && styles.segmentSelected]}
      >
        <Text style={[styles.segmentText, value && styles.segmentTextSelected]}>Chromatic</Text>
      </Pressable>
    </View>
  );
}

interface A4Props {
  value: number;
  onChange: (v: number) => void;
}

export function A4Control({ value, onChange }: A4Props) {
  const { styles } = useThemedStyles(createStyles);
  return (
    <View style={styles.group}>
      <StepButton
        testID="a4-decrement"
        label="−"
        disabled={value <= A4_MIN}
        onPress={() => onChange(value - 1)}
        accessibilityLabel="Lower A4 reference"
      />
      <Pressable
        accessibilityRole="button"
        onLongPress={() => onChange(A4_DEFAULT)}
        accessibilityLabel={`A4 reference ${value} hertz. Long press to reset to ${A4_DEFAULT}.`}
      >
        <Text testID="a4-value" style={styles.a4}>
          A4 {value} Hz
        </Text>
      </Pressable>
      <StepButton
        testID="a4-increment"
        label="+"
        disabled={value >= A4_MAX}
        onPress={() => onChange(value + 1)}
        accessibilityLabel="Raise A4 reference"
      />
    </View>
  );
}

export function StepButton(props: {
  testID: string;
  label: string;
  disabled: boolean;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  const { styles } = useThemedStyles(createStyles);
  return (
    <Pressable
      testID={props.testID}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [styles.step, (pressed || props.disabled) && { opacity: 0.4 }]}
    >
      <Text style={styles.stepText}>{props.label}</Text>
    </Pressable>
  );
}

const createStyles = ({ colors, radius, style }: Theme) => StyleSheet.create({
  group: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  segmented: { flexDirection: 'row', padding: 2, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  segment: { flex: 1, minHeight: SEGMENT_HEIGHT, paddingHorizontal: spacing.sm, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  segmentSelected: { backgroundColor: style === 'paper' ? colors.background : colors.surfaceRaised },
  segmentText: { color: colors.textDim, fontSize: 13 },
  segmentTextSelected: { color: colors.text, fontWeight: '600' },
  a4: { color: colors.text, fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'], minWidth: 80, minHeight: TOUCH, textAlignVertical: 'center', textAlign: 'center', paddingVertical: spacing.md },
  step: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { color: colors.text, fontSize: 24, fontWeight: '600' },
});
