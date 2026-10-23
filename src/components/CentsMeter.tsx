import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { IN_TUNE_CENTS } from '../music/reading';
import { useTheme, useThemedStyles } from '../hooks/useTheme';
import { spacing, type Theme } from '../theme';

interface Props {
  centsSV: SharedValue<number>;
  activeSV: SharedValue<number>;
}

const RANGE = 50;
const TICKS = [-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50];
const NEEDLE_WIDTH = 3;
const NEEDLE_TIMING = { duration: 60, easing: Easing.linear };

export function CentsMeter({ centsSV, activeSV }: Props) {
  const { style } = useTheme();
  return style === 'stage'
    ? <AnalogCentsMeter centsSV={centsSV} activeSV={activeSV} />
    : <HorizontalCentsMeter centsSV={centsSV} activeSV={activeSV} />;
}

function HorizontalCentsMeter({ centsSV, activeSV }: Props) {
  const { colors, styles } = useThemedStyles(createStyles);
  const halfWidth = useSharedValue(0);

  const needleStyle = useAnimatedStyle(() => {
    const cents = centsSV.value;
    const clamped = Math.max(-RANGE, Math.min(RANGE, cents));
    const abs = Math.abs(cents);
    const color = abs <= IN_TUNE_CENTS ? colors.inTune : abs <= 20 ? colors.close : colors.far;
    return {
      transform: [{ translateX: withTiming((clamped / RANGE) * halfWidth.value, NEEDLE_TIMING) }],
      backgroundColor: activeSV.value ? withTiming(color, { duration: 120 }) : colors.textDim,
      opacity: withTiming(activeSV.value ? 1 : 0.35, { duration: 200 }),
    };
  });

  const zoneStyle = useAnimatedStyle(() => ({
    opacity: withTiming(activeSV.value && Math.abs(centsSV.value) <= IN_TUNE_CENTS ? 1 : 0.35, {
      duration: 150,
    }),
  }));

  return (
    <View style={styles.container} accessibilityRole="image" accessibilityLabel="Tuning meter, minus 50 to plus 50 cents">
      <View
        style={styles.track}
        onLayout={(e) => {
          halfWidth.set(e.nativeEvent.layout.width / 2);
        }}
      >
        <Animated.View
          style={[styles.zone, { width: `${(IN_TUNE_CENTS * 2 * 100) / (RANGE * 2)}%` }, zoneStyle]}
        />
        {TICKS.map((t) => (
          <View
            key={t}
            style={[
              styles.tick,
              { left: `${((t + RANGE) / (RANGE * 2)) * 100}%` },
              t === 0 ? styles.tickCenter : t % 50 === 0 ? styles.tickMajor : null,
            ]}
          />
        ))}
        <Animated.View testID="cents-needle" style={[styles.needle, needleStyle]} />
      </View>
      <View style={styles.labels}>
        <Text style={styles.label}>−50</Text>
        <Text style={styles.label}>♭</Text>
        <Text style={styles.label}>0</Text>
        <Text style={styles.label}>♯</Text>
        <Text style={styles.label}>+50</Text>
      </View>
    </View>
  );
}

function AnalogCentsMeter({ centsSV, activeSV }: Props) {
  const { colors, styles } = useThemedStyles(createStyles);
  const needleStyle = useAnimatedStyle(() => {
    const cents = centsSV.value;
    const clamped = Math.max(-RANGE, Math.min(RANGE, cents));
    return {
      transform: [{ rotate: withTiming(`${clamped * 1.3}deg`, NEEDLE_TIMING) }],
      backgroundColor: activeSV.value
        ? Math.abs(cents) <= IN_TUNE_CENTS ? colors.inTune : Math.abs(cents) <= 20 ? colors.close : colors.far
        : colors.textDim,
      opacity: withTiming(activeSV.value ? 1 : 0.35, { duration: 200 }),
    };
  });
  return (
    <View testID="analog-meter" style={styles.dialContainer} accessibilityRole="image" accessibilityLabel="Analog tuning meter, minus 50 to plus 50 cents">
      <View style={styles.dial}>
        <View style={styles.arc} />
        <View style={styles.arcTarget} />
        {TICKS.map((tick) => {
          const angle = tick * 1.3;
          const radians = angle * Math.PI / 180;
          return (
            <View key={tick} style={[styles.dialTick, {
              left: 119 + Math.sin(radians) * 116,
              top: 103 - Math.cos(radians) * 100,
              transform: [{ rotate: `${angle}deg` }],
            }]} />
          );
        })}
        <Animated.View testID="cents-needle" style={[styles.dialNeedle, needleStyle]} />
        <View style={styles.pivot} />
      </View>
      <View style={styles.labels}>
        <Text style={styles.label}>−50</Text>
        <Text style={styles.label}>0</Text>
        <Text style={styles.label}>+50</Text>
      </View>
    </View>
  );
}

const createStyles = ({ colors, radius }: Theme) => StyleSheet.create({
  container: { width: '100%' },
  track: {
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    overflow: 'hidden',
  },
  zone: { position: 'absolute', top: 0, bottom: 0, borderRadius: radius.sm, backgroundColor: colors.selection },
  tick: {
    position: 'absolute',
    width: 2,
    height: 20,
    marginLeft: -1,
    backgroundColor: colors.border,
    top: 14,
  },
  tickMajor: { height: 28, top: 10 },
  tickCenter: { height: 40, top: 4, backgroundColor: colors.textDim },
  needle: { position: 'absolute', width: NEEDLE_WIDTH, height: 44, borderRadius: NEEDLE_WIDTH / 2 },
  labels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs },
  label: { color: colors.textDim, fontSize: 11 },
  dialContainer: { width: 240, alignSelf: 'center' },
  dial: { height: 108, overflow: 'hidden' },
  arc: { position: 'absolute', width: 240, height: 200, borderRadius: 120, top: 4, borderWidth: 1, borderColor: colors.border },
  arcTarget: { position: 'absolute', top: 3, left: 108, width: 24, height: 3, borderRadius: 2, backgroundColor: colors.inTune },
  dialTick: { position: 'absolute', width: 1, height: 10, backgroundColor: colors.textDim },
  dialNeedle: { position: 'absolute', left: 119, top: 8, width: 3, height: 96, borderRadius: 2, transformOrigin: 'center bottom' },
  pivot: { position: 'absolute', left: 117, top: 101, width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
});
