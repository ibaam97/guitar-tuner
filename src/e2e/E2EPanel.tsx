import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { metronomePlayer } from '../audio/metronome';
import type { SyntheticAudioSource } from '../audio/SyntheticAudioSource';
import { useThemedStyles } from '../hooks/useTheme';
import { spacing, type Theme } from '../theme';

interface PracticeSequenceControl {
  frequencies: readonly number[];
  bpm: number;
  subdivisionsPerBeat: number;
}

interface PracticePatternControl {
  pattern: readonly ('down' | 'up' | 'rest')[];
  bpm: number;
  bars: number;
  subdivisionsPerBeat: number;
}

/** Inlined by babel-preset-expo at build time; the panel is dead code in normal builds. */
export const IS_E2E = process.env.EXPO_PUBLIC_E2E === '1';

/** Test-only controls that feed a synthetic tone into the real detection pipeline. */
export function E2EPanel({
  source,
  practiceSequence,
  practicePattern,
  practiceControls = false,
}: {
  source: SyntheticAudioSource;
  practiceSequence?: PracticeSequenceControl;
  practicePattern?: PracticePatternControl;
  /** Sequence and chord rows; off on the tuner so its strings stay above the tab bar. */
  practiceControls?: boolean;
}) {
  const { styles } = useThemedStyles(createStyles);
  const [text, setText] = useState('110');
  const [sequenceText, setSequenceText] = useState('110,130.81,146.83,164.81');
  const [chordText, setChordText] = useState('82.41,123.47,164.81,207.65,246.94,329.63');
  const [bpmText, setBpmText] = useState('72');
  const [offsetText, setOffsetText] = useState('0');
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const apply = (hz: number) => {
    Keyboard.dismiss();
    setError(null);
    source.update({ frequency: Number.isFinite(hz) ? hz : 0 });
  };
  const readFrequencies = (value: string): number[] => {
    const frequencies = value.split(',').map((part) => Number(part.trim()));
    if (frequencies.length === 0 || frequencies.some((frequency) => (
      !Number.isFinite(frequency) || frequency <= 0 || frequency > 5000
    ))) {
      throw new Error('Enter comma-separated frequencies between 0 and 5000 Hz.');
    }
    return frequencies;
  };
  const playSequence = () => {
    Keyboard.dismiss();
    try {
      const bpm = Number(bpmText);
      const offsetMs = Number(offsetText);
      const startAtMs = metronomePlayer.getNextBeatAtMs() ?? performance.now() + 300;
      source.playNoteSequence(
        readFrequencies(sequenceText),
        bpm,
        offsetMs,
        startAtMs,
        metronomePlayer.subdivisionsPerBeat,
        true,
      );
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };
  const playChord = () => {
    Keyboard.dismiss();
    try {
      const startAtMs = metronomePlayer.getNextBeatAtMs() ?? performance.now() + 300;
      source.playChord(readFrequencies(chordText), startAtMs, 1500);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };
  const playCurrentSequence = () => {
    if (!practiceSequence) return;
    Keyboard.dismiss();
    try {
      const nextBeat = metronomePlayer.getNextScheduledBeat();
      const startAtMs = nextBeat?.atMs ?? performance.now() + 300;
      const startIndex = nextBeat
        ? nextBeat.scheduledSubdivisionIndex % practiceSequence.frequencies.length
        : 0;
      const frequencies = [
        ...practiceSequence.frequencies.slice(startIndex),
        ...practiceSequence.frequencies.slice(0, startIndex),
      ];
      source.playNoteSequence(
        frequencies,
        practiceSequence.bpm,
        Number(offsetText),
        startAtMs,
        practiceSequence.subdivisionsPerBeat,
        true,
      );
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };
  const playCurrentPattern = () => {
    if (!practicePattern) return;
    Keyboard.dismiss();
    try {
      const startAtMs = metronomePlayer.getNextBeatAtMs() ?? performance.now() + 300;
      source.playStrumPattern(
        practicePattern.pattern,
        practicePattern.bpm,
        Number(offsetText),
        startAtMs,
        practicePattern.subdivisionsPerBeat,
        practicePattern.bars,
      );
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };
  if (hidden) return null;
  return (
    <View style={styles.panel} testID="e2e-panel">
      <View style={styles.row}>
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
        <Pressable testID="e2e-silence" style={styles.btn} onPress={() => source.silence()}>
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
      {practiceControls ? (
        <>
          <View style={styles.row}>
            <TextInput
              testID="e2e-sequence"
              value={sequenceText}
              onChangeText={setSequenceText}
              style={styles.input}
              accessibilityLabel="Comma-separated note sequence frequencies"
            />
          </View>
          <View style={styles.row}>
            <TextInput
              testID="e2e-bpm"
              value={bpmText}
              onChangeText={setBpmText}
              keyboardType="decimal-pad"
              style={styles.smallInput}
              accessibilityLabel="Synthetic sequence tempo"
            />
            <TextInput
              testID="e2e-offset"
              value={offsetText}
              onChangeText={setOffsetText}
              style={styles.smallInput}
              accessibilityLabel="Synthetic timing offset"
            />
            <Pressable
              testID="e2e-play-sequence"
              accessibilityRole="button"
              style={styles.btn}
              onPress={playSequence}
            >
              <Text style={styles.btnText}>Play sequence</Text>
            </Pressable>
          </View>
          <View style={styles.row}>
            <TextInput
              testID="e2e-chord"
              value={chordText}
              onChangeText={setChordText}
              style={styles.input}
              accessibilityLabel="Comma-separated chord frequencies"
            />
            <Pressable
              testID="e2e-play-chord"
              accessibilityRole="button"
              style={styles.btn}
              onPress={playChord}
            >
              <Text style={styles.btnText}>Play chord</Text>
            </Pressable>
          </View>
        </>
      ) : null}
      {practiceSequence ? (
        <Pressable
          testID="e2e-play-drill-sequence"
          accessibilityRole="button"
          style={styles.btn}
          onPress={playCurrentSequence}
        >
          <Text style={styles.btnText}>Play current drill notes</Text>
        </Pressable>
      ) : null}
      {practicePattern ? (
        <Pressable
          testID="e2e-play-drill-pattern"
          accessibilityRole="button"
          style={styles.btn}
          onPress={playCurrentPattern}
        >
          <Text style={styles.btnText}>Play current strum pattern</Text>
        </Pressable>
      ) : null}
      {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
}

const createStyles = ({ colors, radius }: Theme) => StyleSheet.create({
  panel: { gap: spacing.xs, paddingHorizontal: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  input: {
    flex: 1,
    minWidth: 0,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
    color: colors.text,
    paddingHorizontal: spacing.sm,
  },
  smallInput: {
    width: 58,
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
  error: { color: colors.far, fontSize: 11 },
});
