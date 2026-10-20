import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { IN_TUNE_CENTS } from '../music/reading';
import { colors, radius, spacing } from '../theme';

interface Props {
  centsSV: SharedValue<number>;
  activeSV: SharedValue<number>;
}

const RANGE = 50;
const TICKS = [-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50];
const NEEDLE_WIDTH = 6;
const NEEDLE_TIMING = { duration: 60, easing: Easing.linear };

/** Horizontal needle meter from −50 to +50 cents, animated entirely on the UI thread. */
export function CentsMeter({ centsSV, activeSV }: Props) {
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
    opacity: withTiming(activeSV.value && Math.abs(centsSV.value) <= IN_TUNE_CENTS ? 0.45 : 0.15, {
      duration: 150,
    }),
  }));

  return (
    <View style={styles.container} accessibilityRole="adjustable" accessibilityLabel="Tuning meter">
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

const styles = StyleSheet.create({
  container: { width: '100%', paddingHorizontal: spacing.xl },
  track: {
    height: 64,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  zone: { position: 'absolute', top: 0, bottom: 0, backgroundColor: colors.inTune },
  tick: {
    position: 'absolute',
    width: 2,
    height: 14,
    marginLeft: -1,
    backgroundColor: colors.border,
    top: 25,
  },
  tickMajor: { height: 24, top: 20 },
  tickCenter: { height: 64, top: 0, backgroundColor: colors.textDim },
  needle: { position: 'absolute', width: NEEDLE_WIDTH, height: 52, borderRadius: NEEDLE_WIDTH / 2 },
  labels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs },
  label: { color: colors.textDim, fontSize: 13 },
});
