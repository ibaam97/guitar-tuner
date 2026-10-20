import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { A4_DEFAULT, A4_MAX, A4_MIN } from '../music/notes';
import { colors, radius, spacing, TOUCH } from '../theme';

interface ChromaticProps {
  value: boolean;
  onChange: (v: boolean) => void;
}

export function ChromaticToggle({ value, onChange }: ChromaticProps) {
  return (
    <View style={styles.group}>
      <Text style={styles.label}>Chromatic</Text>
      <Switch
        testID="chromatic-toggle"
        accessibilityLabel="Chromatic mode"
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.accent, false: colors.surfaceRaised }}
        thumbColor="#fff"
        ios_backgroundColor={colors.surfaceRaised}
      />
    </View>
  );
}

interface A4Props {
  value: number;
  onChange: (v: number) => void;
}

export function A4Control({ value, onChange }: A4Props) {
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

const styles = StyleSheet.create({
  group: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { color: colors.text, fontSize: 15, fontWeight: '600' },
  a4: { color: colors.text, fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'], minWidth: 88, textAlign: 'center' },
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
