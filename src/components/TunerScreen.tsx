import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { AudioSource } from '../audio/AudioSource';
import { MicAudioSource } from '../audio/MicAudioSource';
import { SyntheticAudioSource } from '../audio/SyntheticAudioSource';
import { E2EPanel, IS_E2E } from '../e2e/E2EPanel';
import { useTuner } from '../hooks/useTuner';
import { getStrings, getTuning, instrumentName, TUNINGS } from '../music/tunings';
import { useSettings } from '../state/settingsStore';
import { colors, spacing } from '../theme';
import { CentsMeter } from './CentsMeter';
import { A4Control, ChromaticToggle } from './Controls';
import { DetectionOptions } from './DetectionOptions';
import { NoteDisplay } from './NoteDisplay';
import { PresetPicker } from './PresetPicker';
import { StringSelector } from './StringSelector';
import { TuningLibrary } from './TuningLibrary';

// One source for the app's lifetime; the hook starts/stops it.
const audioSource: AudioSource = IS_E2E ? new SyntheticAudioSource() : new MicAudioSource();

export function TunerScreen() {
  const insets = useSafeAreaInsets();
  const { a4, tuningId, customTunings, chromatic, lockedString, micSensitivity, clarityThreshold, setA4, setTuning, setChromatic, toggleLock } = useSettings();
  const tuning = getTuning(tuningId, customTunings);
  const strings = useMemo(() => getStrings(tuning, a4), [tuning, a4]);

  const { status, error, reading, centsSV, activeSV, playTone } = useTuner({
    enabled: true,
    source: audioSource,
    a4,
    chromatic,
    strings,
    lockedString,
    micSensitivity,
    clarityThreshold,
    preferFlats: !chromatic && tuning.preferFlats,
  });

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.md }]}>
      <View style={styles.header}>
        <Text style={styles.title} testID="mode-label">
          {chromatic ? 'Chromatic' : tuning.name}
        </Text>
        <Text testID="listen-status" style={[styles.badge, status === 'error' && { color: colors.far }]}>
          {status === 'listening' ? '● Listening' : status === 'error' ? 'Mic error' : '○ Paused'}
        </Text>
      </View>
      {!chromatic && tuning.instrument !== 'guitar' ? <Text style={styles.instrument}>{instrumentName(tuning.instrument)}{tuning.instrument === 'mandolin' ? ' / paired courses' : ''}</Text> : null}
      {IS_E2E && audioSource instanceof SyntheticAudioSource ? <E2EPanel source={audioSource} /> : null}
      {error ? (
        <Text testID="audio-error" style={styles.error} numberOfLines={2}>
          {error}
        </Text>
      ) : null}

      <View style={styles.display}>
        <NoteDisplay reading={reading} chromatic={chromatic} />
        <CentsMeter centsSV={centsSV} activeSV={activeSV} />
      </View>

      {/* Controls live in the bottom half for one-handed use. */}
      <View style={styles.controls}>
        {!chromatic ? (
          <>
            <View style={styles.padded}>
              <StringSelector
                strings={strings}
                activeIndex={reading?.stringIndex ?? lockedString}
                inTune={!!reading?.inTune}
                lockedIndex={lockedString}
                onToggleLock={toggleLock}
                onPlayTone={(s) => playTone(s.frequency)}
                unit={tuning.instrument === 'mandolin' ? 'Course' : 'String'}
              />
            </View>
          </>
        ) : null}
        <View style={styles.tuningRow}>
          <TuningLibrary />
          {!chromatic ? <PresetPicker selected={tuning.id} onSelect={setTuning} tunings={TUNINGS.filter((t) => t.instrument === tuning.instrument)} /> : null}
        </View>
        <View style={[styles.padded, styles.bottomRow]}>
          <ChromaticToggle value={chromatic} onChange={setChromatic} />
          <A4Control value={a4} onChange={setA4} />
        </View>
        <View style={styles.padded}>
          <DetectionOptions />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  title: { color: colors.text, fontSize: 18, fontWeight: '700', flex: 1 },
  badge: { color: colors.textDim, fontSize: 13, marginLeft: spacing.sm },
  instrument: { color: colors.textDim, fontSize: 13, paddingHorizontal: spacing.lg },
  error: { color: colors.far, fontSize: 13, paddingHorizontal: spacing.lg },
  display: { flex: 1, justifyContent: 'center', gap: spacing.xl },
  controls: { gap: spacing.lg },
  padded: { paddingHorizontal: spacing.lg },
  tuningRow: { flexDirection: 'row', alignItems: 'center' },
  bottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
