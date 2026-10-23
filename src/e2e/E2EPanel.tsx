import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { SyntheticAudioSource } from '../audio/SyntheticAudioSource';
import { useThemedStyles } from '../hooks/useTheme';
import { spacing, type Theme } from '../theme';

/** Inlined by babel-preset-expo at build time; the panel is dead code in normal builds. */
export const IS_E2E = process.env.EXPO_PUBLIC_E2E === '1';

/** Test-only controls that feed a synthetic tone into the real detection pipeline. */
export function E2EPanel({ source }: { source: SyntheticAudioSource }) {
  const { styles } = useThemedStyles(createStyles);
  const [text, setText] = useState('110');
  const [hidden, setHidden] = useState(false);
  const apply = (hz: number) => {
    Keyboard.dismiss();
    source.update({ frequency: Number.isFinite(hz) ? hz : 0 });
  };
  if (hidden) return null;
  return (
    <View style={styles.row} testID="e2e-panel">
      <TextInput
        testID="e2e-freq"
        value={text}
        onChangeText={setText}
        keyboardType="decimal-pad"
        style={styles.input}
        returnKeyType="done"
        onSubmitEditing={() => apply(parseFloat(text))}
      />
      <Pressable
        testID="e2e-apply"
        accessibilityRole="button"
        style={styles.btn}
        onPress={() => apply(parseFloat(text))}
      >
        <Text style={styles.btnText}>Feed Hz</Text>
      </Pressable>
      <Pressable testID="e2e-silence" style={styles.btn} onPress={() => apply(0)}>
        <Text style={styles.btnText}>Silence</Text>
      </Pressable>
      <Pressable
        testID="e2e-hide"
        accessibilityRole="button"
        accessibilityLabel="Hide test controls for production-layout screenshots"
        style={styles.btn}
        onPress={() => setHidden(true)}
      >
        <Text style={styles.btnText}>Hide</Text>
      </Pressable>
    </View>
  );
}

const createStyles = ({ colors, radius }: Theme) => StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, alignItems: 'center' },
  input: {
    flex: 1,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
    color: colors.text,
    paddingHorizontal: spacing.sm,
  },
  btn: {
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.border,
    justifyContent: 'center',
  },
  btnText: { color: colors.text, fontSize: 13, fontWeight: '600' },
});
