import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { GuitarString } from '../music/tunings';
import { colors, radius, spacing, TOUCH } from '../theme';

interface Props {
  strings: readonly GuitarString[];
  activeIndex: number | null;
  inTune: boolean;
  lockedIndex: number | null;
  onToggleLock: (index: number) => void;
  onPlayTone: (s: GuitarString) => void;
  unit?: 'String' | 'Course';
}

export function StringSelector({ strings, activeIndex, inTune, lockedIndex, onToggleLock, onPlayTone, unit = 'String' }: Props) {
  const locked = lockedIndex !== null ? strings[lockedIndex] : undefined;
  return (
    <View style={styles.container}>
      <Text testID="lock-status" style={styles.hint}>
        {locked
          ? `Locked to ${unit.toLowerCase()} ${locked.stringNumber} (${locked.name}) · tap to unlock`
          : `Auto · tap a ${unit.toLowerCase()} to lock · hold to hear it`}
      </Text>
      <View style={styles.row}>
        {strings.map((s) => {
          const isActive = activeIndex === s.index;
          const isLocked = lockedIndex === s.index;
          const highlight = isActive ? (inTune ? colors.inTune : colors.accent) : undefined;
          return (
            <Pressable
              key={s.index}
              testID={`string-${s.index}`}
              accessibilityRole="button"
              accessibilityLabel={`${unit} ${s.stringNumber}, ${s.name}${s.octave}${isLocked ? ', locked' : ''}`}
              accessibilityHint="Tap to lock or unlock. Long press to play the reference tone."
              accessibilityState={{ selected: isActive }}
              onPress={() => onToggleLock(s.index)}
              onLongPress={() => onPlayTone(s)}
              delayLongPress={350}
              style={({ pressed }) => [
                styles.string,
                { width: `${strings.length > 6 ? 24 : (100 / strings.length) - 1.5}%` },
                highlight && { borderColor: highlight, backgroundColor: `${highlight}22` },
                isLocked && styles.locked,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.name, highlight && { color: highlight }]}>{s.name}</Text>
              <Text style={styles.number}>
                {isLocked ? '🔒' : s.stringNumber}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  hint: { color: colors.textDim, fontSize: 13, textAlign: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm },
  string: {
    minHeight: TOUCH + 16,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  locked: { borderStyle: 'dashed', borderColor: colors.accent },
  pressed: { opacity: 0.7 },
  name: { color: colors.text, fontSize: 20, fontWeight: '700' },
  number: { color: colors.textDim, fontSize: 12 },
});
