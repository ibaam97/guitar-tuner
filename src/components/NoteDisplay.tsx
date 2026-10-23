import { Platform, StyleSheet, Text, View } from 'react-native';

import { useThemedStyles } from '../hooks/useTheme';
import type { TunerReading } from '../music/reading';
import { spacing, type Theme } from '../theme';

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
  const { colors, style, styles } = useThemedStyles(createStyles);
  const tint = !reading ? colors.textDim : colors.text;
  const status = statusText(reading, chromatic);

  return (
    <View style={styles.container}>
      <View style={styles.noteRow}>
        <Text testID="note-name" style={[styles.note, { color: tint }]} adjustsFontSizeToFit numberOfLines={1}>
          {reading ? reading.noteName : '–'}
        </Text>
        {reading ? (
          <Text testID="note-octave" style={styles.octave}>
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
      <View style={[styles.statusPill, reading?.inTune && style !== 'paper' && { backgroundColor: colors.selection }]}>
        <Text
          testID="tuning-status"
          style={[styles.status, { color: reading?.inTune ? colors.inTune : colors.textDim }]}
          accessibilityLiveRegion="polite"
        >
          {status}
        </Text>
      </View>
    </View>
  );
}

const noteFamily = (style: Theme['style']) => style === 'stage' ? Platform.OS === 'ios' ? 'Menlo' : 'monospace'
  : style === 'paper' ? Platform.OS === 'ios' ? 'Georgia' : 'serif' : undefined;

const createStyles = ({ colors, style }: Theme) => StyleSheet.create({
  container: { alignItems: 'center', gap: spacing.xs },
  noteRow: { flexDirection: 'row', alignItems: 'flex-end' },
  note: {
    fontSize: 116, fontWeight: style === 'paper' ? '400' : style === 'stage' ? '700' : '600',
    lineHeight: 126, fontVariant: ['tabular-nums'], fontFamily: noteFamily(style),
  },
  // Tucked against the note's lower-right like a subscript, sharing its baseline.
  octave: {
    fontSize: 26, fontWeight: '400', color: colors.textDim, fontFamily: noteFamily(style),
    marginBottom: 22, marginLeft: style === 'stage' ? 0 : -2,
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.md },
  meta: { color: colors.textDim, fontSize: 14, fontVariant: ['tabular-nums'], minWidth: 74, textAlign: 'center' },
  statusPill: { marginTop: spacing.sm, borderRadius: style === 'stage' ? 6 : 999, paddingVertical: 6, paddingHorizontal: spacing.md },
  status: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
});
