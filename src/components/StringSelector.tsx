import { Feather } from '@react-native-vector-icons/feather';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { GuitarString } from '../music/tunings';
import { useThemedStyles } from '../hooks/useTheme';
import { spacing, type Theme, TOUCH } from '../theme';

interface Props {
  strings: readonly GuitarString[];
  activeIndex: number | null;
  inTune: boolean;
  lockedIndex: number | null;
  onToggleLock: (index: number) => void;
  onPlayTone: (s: GuitarString) => void;
  unit?: 'String' | 'Course';
  playbackControl?: ReactNode;
}

export function StringSelector({ strings, activeIndex, inTune, lockedIndex, onToggleLock, onPlayTone, unit = 'String', playbackControl }: Props) {
  const { colors, styles } = useThemedStyles(createStyles);
  const { width, fontScale } = useWindowDimensions();
  const targetWidth = Math.max(TOUCH, 38 * fontScale);
  const availableWidth = width - spacing.xl * 2;
  const columns = strings.length > 6 ? 4 : availableWidth >= strings.length * targetWidth + (strings.length - 1) * spacing.xs
    ? strings.length : Math.ceil(strings.length / 2);
  const locked = lockedIndex !== null ? strings[lockedIndex] : undefined;
  return (
    <View style={styles.container}>
      <View style={styles.heading}>
        <View style={styles.headingText}>
          <Text style={styles.title}>{unit === 'Course' ? 'Your courses' : 'Your strings'}</Text>
          <Text testID="lock-status" style={styles.hint}>
            {locked
              ? `Locked to ${unit.toLowerCase()} ${locked.stringNumber} (${locked.name}) · tap to unlock`
              : 'Tap to lock · hold to hear'}
          </Text>
        </View>
        {playbackControl}
      </View>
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
                { width: `${100 / columns - 1}%` },
                highlight && { borderWidth: 1, borderColor: highlight, backgroundColor: colors.selection },
                isLocked && styles.locked,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.name, highlight && { color: highlight }]}>{s.name}</Text>
              <View style={styles.numberSlot}>
                {isLocked ? (
                  <Feather
                    testID={`string-lock-${s.index}`}
                    name="lock"
                    size={14}
                    color={colors.accent}
                    accessible={false}
                    importantForAccessibility="no"
                  />
                ) : (
                  <Text style={styles.number}>{s.stringNumber}</Text>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const createStyles = ({ colors, radius, style }: Theme) => StyleSheet.create({
  container: { gap: spacing.sm },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  headingText: { flex: 1, minWidth: 120, gap: spacing.xs },
  title: { color: colors.text, fontSize: 12, fontWeight: '500' },
  hint: { color: colors.textDim, fontSize: 11, lineHeight: 17 },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm },
  string: {
    minHeight: TOUCH + 12,
    borderRadius: radius.md,
    borderWidth: style === 'paper' ? 0 : 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  locked: { borderStyle: 'dashed', borderColor: colors.accent },
  pressed: { opacity: 0.7 },
  name: { color: colors.text, fontSize: 21, fontWeight: '600' },
  numberSlot: { minHeight: 16, alignItems: 'center', justifyContent: 'center' },
  number: { color: colors.textDim, fontSize: 12 },
});
