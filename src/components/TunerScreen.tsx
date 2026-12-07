import { Feather } from '@react-native-vector-icons/feather';
import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { sharedAudioSource, syntheticAudioSource } from '../audio/sharedAudioSource';
import { MIC_SENSITIVITY } from '../dsp/detectionSettings';
import { E2EPanel, IS_E2E } from '../e2e/E2EPanel';
import { useThemedStyles } from '../hooks/useTheme';
import { useTuner } from '../hooks/useTuner';
import { getStrings, getTuning, instrumentName } from '../music/tunings';
import { useSettings } from '../state/settingsStore';
import { spacing, type Theme, TOUCH } from '../theme';
import { CentsMeter } from './CentsMeter';
import { ChromaticToggle } from './Controls';
import { NoteDisplay } from './NoteDisplay';
import { StringSelector } from './StringSelector';
import { TunerSettings } from './TunerSettings';
import { TuningLibrary } from './TuningLibrary';

export function TunerScreen() {
  const { colors, styles, style } = useThemedStyles(createStyles);
  const [sheet, setSheet] = useState<'library' | 'settings' | null>(null);
  const insets = useSafeAreaInsets();
  const { a4, tuningId, customTunings, chromatic, lockedString, micSensitivity, clarityThreshold, setChromatic, toggleLock } = useSettings();
  const tuning = getTuning(tuningId, customTunings);
  const strings = useMemo(() => getStrings(tuning, a4), [tuning, a4]);
  const { status, error, reading, centsSV, activeSV, playTone, playTuning, stopPlayback, playback } = useTuner({
    enabled: true, source: sharedAudioSource, a4, chromatic, strings, lockedString, micSensitivity, clarityThreshold,
    preferFlats: !chromatic && tuning.preferFlats,
  });
  const target = strings[lockedString ?? reading?.stringIndex ?? -1];
  const unit = tuning.instrument === 'mandolin' ? 'Course' : 'String';
  const modeLabel = playback ? 'REFERENCE / PITCH DETECTION PAUSED'
    : chromatic ? 'CHROMATIC / ALL NOTES'
      : `${target ? `${unit} ${target.stringNumber} / ` : ''}${lockedString !== null ? 'Locked target' : 'Auto detect'}`.toUpperCase();
  const playbackControl = (
    <Pressable
      testID="play-tuning"
      accessibilityRole="button"
      accessibilityLabel={playback ? 'Stop reference playback' : 'Play tuning: each target in order, then all targets as a chord'}
      onPress={playback ? stopPlayback : playTuning}
      style={({ pressed }) => [styles.playButton, pressed && styles.pressed]}
    >
      <Feather
        name={playback ? 'square' : 'play'}
        size={14}
        color={colors.accent}
        accessible={false}
        importantForAccessibility="no"
      />
      <Text style={styles.playLabel}>{playback ? 'Stop' : 'Play tuning'}</Text>
    </Pressable>
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.sm, paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Guitar Tuner</Text>
        <View style={styles.headerActions}>
          <Text testID="listen-status" style={[styles.badge, status === 'error' && styles.badgeError]}>
            {playback ? 'Reference playback' : status === 'listening' ? '● Listening' : status === 'error' ? 'Mic error' : '○ Paused'}
          </Text>
          <Pressable
            testID="settings-action"
            accessibilityRole="button"
            accessibilityLabel="Tuner settings"
            onPress={() => setSheet('settings')}
            style={({ pressed }) => [styles.settingsAction, pressed && styles.pressed]}
          >
            <Feather name="settings" size={20} color={colors.textDim} accessible={false} importantForAccessibility="no" />
          </Pressable>
        </View>
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        testID="tuner-screen"
      >
        <View style={styles.tuningCard}>
          <Text style={styles.eyebrow}>
            {chromatic ? 'ALL NOTES / NO TARGETS' : `${instrumentName(tuning.instrument).toUpperCase()} / ${strings.length} ${unit === 'Course' ? 'COURSES' : 'STRINGS'}`}
          </Text>
          <Text testID="mode-label" style={styles.tuningName}>{chromatic ? 'Chromatic' : tuning.name}</Text>
          <Pressable
            testID="tuning-library"
            accessibilityRole="button"
            accessibilityLabel={`Tunings and instruments. ${chromatic ? 'Chromatic' : tuning.name}`}
            onPress={() => setSheet('library')}
            style={({ pressed }) => [styles.cardAction, pressed && styles.pressed]}
          >
            <Feather name="chevron-down" size={22} color={colors.textDim} accessible={false} importantForAccessibility="no" />
          </Pressable>
        </View>
        {IS_E2E && syntheticAudioSource ? <E2EPanel source={syntheticAudioSource} /> : null}
        {error ? <Text testID="audio-error" accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <View style={styles.display}>
          {style === 'stage' ? <CentsMeter centsSV={centsSV} activeSV={activeSV} /> : null}
          {style !== 'stage' ? <Text style={styles.displayLabel}>{modeLabel}</Text> : null}
          <NoteDisplay reading={reading} chromatic={chromatic} />
          {style !== 'stage' ? <CentsMeter centsSV={centsSV} activeSV={activeSV} /> : null}
        </View>
        <View style={styles.controls}>
          {!chromatic ? (
            <StringSelector
              strings={strings}
              activeIndex={reading?.stringIndex ?? lockedString}
              inTune={!!reading?.inTune}
              lockedIndex={lockedString}
              onToggleLock={toggleLock}
              onPlayTone={(string) => playTone(string.frequency)}
              unit={unit}
              playbackControl={playbackControl}
            />
          ) : null}
          <ChromaticToggle value={chromatic} onChange={setChromatic} />
          <Pressable
            testID="quick-settings"
            accessibilityRole="button"
            accessibilityLabel={`Tuner settings. A4 ${a4} hertz. ${MIC_SENSITIVITY[micSensitivity].label} mic sensitivity. ${Math.round(clarityThreshold * 100)} percent clarity.`}
            onPress={() => setSheet('settings')}
            style={({ pressed }) => [styles.quick, pressed && styles.pressed]}
          >
            <Text style={styles.quickText}>A4 <Text style={styles.quickValue}>{a4} Hz</Text></Text>
            <Text style={styles.quickText}>Mic <Text style={styles.quickValue}>{MIC_SENSITIVITY[micSensitivity].label}</Text></Text>
            <Text style={styles.quickText}>Clarity <Text style={styles.quickValue}>{Math.round(clarityThreshold * 100)}%</Text></Text>
          </Pressable>
        </View>
      </ScrollView>
      <TuningLibrary open={sheet === 'library'} onClose={() => setSheet(null)} />
      <TunerSettings open={sheet === 'settings'} onClose={() => setSheet(null)} />
    </View>
  );
}

const createStyles = ({ colors, radius, style }: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.xl, gap: spacing.sm },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  settingsAction: { minWidth: TOUCH, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 21, fontWeight: style === 'paper' ? '400' : '700', flexShrink: 1, letterSpacing: -0.7, fontFamily: style === 'paper' ? Platform.OS === 'ios' ? 'Georgia' : 'serif' : undefined },
  badge: { color: colors.textDim, fontSize: 11, flexShrink: 1, textAlign: 'right' },
  badgeError: { color: colors.far },
  scroll: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: spacing.xl },
  tuningCard: { minHeight: 72, padding: spacing.lg, paddingRight: TOUCH + spacing.lg, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: style === 'paper' ? 0 : 1, borderColor: colors.border, gap: spacing.xs, justifyContent: 'center' },
  eyebrow: { color: colors.textDim, fontSize: 10, letterSpacing: 1.2 },
  tuningName: { color: colors.text, fontSize: 16, fontWeight: '600' },
  cardAction: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'flex-end', justifyContent: 'center', paddingRight: spacing.lg, borderRadius: radius.md },
  error: { color: colors.far, fontSize: 13, lineHeight: 19, paddingTop: spacing.sm },
  display: { flexGrow: 1, justifyContent: 'center', gap: style === 'stage' ? spacing.sm : spacing.md, paddingVertical: style === 'stage' ? spacing.sm : spacing.lg },
  displayLabel: { textAlign: 'center', color: colors.textDim, fontSize: 10, fontWeight: '500', letterSpacing: 1 },
  controls: { gap: spacing.lg },
  playButton: { minHeight: TOUCH, minWidth: TOUCH, paddingLeft: spacing.md, flexDirection: 'row', gap: spacing.xs, justifyContent: 'flex-end', alignItems: 'center' },
  playLabel: { color: colors.accent, fontSize: 12, fontWeight: '600' },
  quick: {
    minHeight: TOUCH + spacing.xs,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    alignContent: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: 0,
  },
  quickText: { color: colors.textDim, fontSize: 11 },
  quickValue: { color: colors.text, fontWeight: '500' },
  pressed: { opacity: 0.6 },
});
