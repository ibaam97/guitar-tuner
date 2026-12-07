import Slider from '@react-native-community/slider';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { metronomePlayer } from '../audio/metronome';
import { median } from '../practice/calibration';
import { spacing, type Theme, TOUCH } from '../theme';
import { useThemedStyles } from '../hooks/useTheme';

interface LatencyCalibrationProps {
  offsetMs: number;
  savedOffsetMs: number;
  error: string | null;
  onOffsetChange: (offsetMs: number) => void;
  onSave: (offsetMs: number, measured: boolean) => void;
}

export function LatencyCalibration({
  offsetMs,
  savedOffsetMs,
  error,
  onOffsetChange,
  onSave,
}: LatencyCalibrationProps) {
  const { colors, styles } = useThemedStyles(createStyles);
  const [calibrating, setCalibrating] = useState(false);
  const [tapCount, setTapCount] = useState(0);
  const [localError, setLocalError] = useState<string | null>(null);
  const beatTimes = useRef<number[]>([]);
  const tapErrors = useRef<number[]>([]);

  useEffect(() => () => metronomePlayer.stop(), []);

  const beginCalibration = async () => {
    setLocalError(null);
    beatTimes.current = [];
    tapErrors.current = [];
    setTapCount(0);
    try {
      await metronomePlayer.start(60, (beat) => {
        beatTimes.current.push(beat.atMs);
        if (beatTimes.current.length > 12) beatTimes.current.shift();
      });
      setCalibrating(true);
    } catch (reason) {
      setLocalError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const tapWithClick = () => {
    const now = performance.now();
    const nearestBeat = beatTimes.current.reduce<number | null>((nearest, atMs) => {
      if (atMs > now + 250) return nearest;
      return nearest === null || Math.abs(now - atMs) < Math.abs(now - nearest) ? atMs : nearest;
    }, null);
    if (nearestBeat === null) return;
    tapErrors.current.push(now - nearestBeat);
    setTapCount(tapErrors.current.length);
    if (tapErrors.current.length < 8) return;
    const measuredOffset = Math.max(-250, Math.min(250, median(tapErrors.current)));
    metronomePlayer.stop();
    setCalibrating(false);
    onOffsetChange(measuredOffset);
    onSave(measuredOffset, true);
  };

  const stopCalibration = () => {
    metronomePlayer.stop();
    setCalibrating(false);
  };

  return (
    <View style={styles.card} testID="latency-calibration">
      <Text style={styles.title}>Timing calibration</Text>
      <Text style={styles.body}>
        Tap with the click eight times to estimate your timing offset. You can fine-tune it below.
      </Text>
      {calibrating ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Tap with the metronome, ${tapCount} of 8 taps recorded`}
          onPress={tapWithClick}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
          testID="calibration-tap"
        >
          <Text style={styles.primaryLabel}>Tap with the click · {tapCount}/8</Text>
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={beginCalibration}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
          testID="calibration-start"
        >
          <Text style={styles.primaryLabel}>Start calibration</Text>
        </Pressable>
      )}
      {calibrating ? (
        <Pressable onPress={stopCalibration} accessibilityRole="button" style={styles.cancelButton}>
          <Text style={styles.secondaryLabel}>Stop</Text>
        </Pressable>
      ) : null}
      <View style={styles.offsetRow}>
        <Text style={styles.body}>Manual offset</Text>
        <Text testID="calibration-offset" style={styles.value}>{Math.round(offsetMs)} ms</Text>
      </View>
      <Slider
        accessibilityLabel="Manual timing offset"
        minimumValue={-250}
        maximumValue={250}
        step={5}
        value={savedOffsetMs}
        tapToSeek
        minimumTrackTintColor={colors.accent}
        maximumTrackTintColor={colors.border}
        thumbTintColor={colors.accent}
        onValueChange={onOffsetChange}
        onSlidingComplete={(value) => onSave(value, false)}
        testID="calibration-slider"
      />
      {error || localError ? (
        <Text style={styles.error} accessibilityRole="alert">{error ?? localError}</Text>
      ) : null}
    </View>
  );
}

const createStyles = ({ colors, radius, style }: Theme) => StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: style === 'paper' ? 0 : 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  body: { color: colors.textDim, fontSize: 13, lineHeight: 19, flexShrink: 1 },
  value: { color: colors.text, fontSize: 13, fontVariant: ['tabular-nums'], fontWeight: '700' },
  offsetRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  primaryButton: {
    minHeight: TOUCH,
    borderRadius: radius.sm,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  primaryLabel: { color: colors.onAccent, fontWeight: '700', fontSize: 14 },
  cancelButton: { minHeight: TOUCH, justifyContent: 'center', alignItems: 'center' },
  secondaryLabel: { color: colors.textDim, fontSize: 14, fontWeight: '600' },
  error: { color: colors.far, fontSize: 12, lineHeight: 17 },
  pressed: { opacity: 0.7 },
});
