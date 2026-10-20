import { StyleSheet, Text, View } from 'react-native';

import type { TunerReading } from '../music/reading';
import { colors, spacing } from '../theme';

interface Props {
  reading: TunerReading | null;
  chromatic: boolean;
}

function formatCents(cents: number): string {
  const r = Math.round(cents);
  if (r === 0) return '0 ¢';
  return `${r > 0 ? '+' : '−'}${Math.abs(r)} ¢`;
}

function statusText(reading: TunerReading | null, chromatic: boolean): string {
  if (!reading) return chromatic ? 'Play a note' : 'Play a string';
  if (reading.inTune) return 'In tune';
  return reading.cents < 0 ? 'Tune up ↑' : 'Tune down ↓';
}

export function NoteDisplay({ reading, chromatic }: Props) {
  const tint = !reading ? colors.textDim : reading.inTune ? colors.inTune : colors.text;
  const status = statusText(reading, chromatic);

  return (
    <View style={styles.container}>
      <View style={styles.noteRow}>
        <Text testID="note-name" style={[styles.note, { color: tint }]} adjustsFontSizeToFit numberOfLines={1}>
          {reading ? reading.noteName : '–'}
        </Text>
        {reading ? (
          <Text testID="note-octave" style={[styles.octave, { color: tint }]}>
            {reading.octave}
          </Text>
        ) : null}
      </View>
      <View style={styles.metaRow}>
        <Text testID="note-frequency" style={styles.meta}>
          {reading ? `${reading.frequency.toFixed(1)} Hz` : '— Hz'}
        </Text>
        <Text testID="note-cents" style={[styles.meta, reading?.inTune && { color: colors.inTune }]}>
          {reading ? formatCents(reading.cents) : '— ¢'}
        </Text>
      </View>
      <Text
        testID="tuning-status"
        style={[styles.status, { color: reading?.inTune ? colors.inTune : colors.textDim }]}
        accessibilityLiveRegion="polite"
      >
        {status}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: spacing.xs },
  noteRow: { flexDirection: 'row', alignItems: 'flex-end' },
  note: { fontSize: 120, fontWeight: '700', lineHeight: 132, fontVariant: ['tabular-nums'] },
  octave: { fontSize: 32, fontWeight: '600', marginBottom: 22, marginLeft: 2 },
  metaRow: { flexDirection: 'row', gap: spacing.xl },
  meta: { color: colors.textDim, fontSize: 18, fontVariant: ['tabular-nums'], minWidth: 90, textAlign: 'center' },
  status: { fontSize: 20, fontWeight: '600', marginTop: spacing.sm },
});
