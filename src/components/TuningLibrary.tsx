import { memo, useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CUSTOM_NOTE_MAX, CUSTOM_NOTE_MIN, type CustomTuning, formatNote, standardForCount,
  STRING_COUNTS, tensionWarnings, type TuningDraft, TUNING_NAME_MAX_LENGTH,
} from '../music/customTunings';
import { midiToFrequency, parseNote, SHARP_NAMES } from '../music/notes';
import { type CustomTuningId, getTuning, INSTRUMENTS, type InstrumentId, instrumentName, TUNINGS, type TuningPreset } from '../music/tunings';
import { useSettings } from '../state/settingsStore';
import { colors, radius, spacing, TOUCH } from '../theme';
import { StepButton } from './Controls';

type EditorDraft = TuningDraft & { id?: CustomTuningId };

export const TuningLibrary = memo(function TuningLibrary() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<EditorDraft | null>(null);
  const [noteIndex, setNoteIndex] = useState<number | null>(null);
  const [filter, setFilter] = useState<InstrumentId>('guitar');
  const [error, setError] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const { tuningId, customTunings, a4, setTuning, saveCustomTuning, duplicateTuning, deleteCustomTuning } = useSettings();
  const current = getTuning(tuningId, customTunings);

  const edit = (tuning: CustomTuning) => {
    setDraft({ ...tuning, notes: [...tuning.notes] });
    setNoteIndex(null);
    setError(null);
  };

  const duplicate = (tuning: TuningPreset) => {
    const result = duplicateTuning(tuning.id);
    if (!result.ok) {
      setError(result.error);
      Alert.alert('Cannot duplicate tuning', result.error);
      return;
    }
    const saved = useSettings.getState().customTunings.find((t) => t.id === result.id);
    if (saved) edit(saved);
  };

  const remove = (tuning: CustomTuning) => Alert.alert(
    'Delete custom tuning?', `Delete "${tuning.name}"? This cannot be undone.`,
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => {
        deleteCustomTuning(tuning.id);
        setDraft(null);
        setError(null);
      } },
    ],
  );

  const customActions = (tuning: CustomTuning) => Alert.alert(tuning.name, 'Manage custom tuning', [
    { text: 'Edit / rename', onPress: () => edit(tuning) },
    { text: 'Delete', style: 'destructive', onPress: () => remove(tuning) },
    { text: 'Cancel', style: 'cancel' },
  ]);

  const close = () => {
    setOpen(false);
    setDraft(null);
    setNoteIndex(null);
    setError(null);
  };

  const save = () => {
    if (!draft) return;
    const result = saveCustomTuning(draft, draft.id);
    if (!result.ok) {
      setError(result.error);
      Alert.alert('Cannot save tuning', result.error);
      return;
    }
    close();
  };

  const changeNote = (index: number, midi: number) => {
    if (!draft) return;
    setDraft({
      ...draft,
      notes: draft.notes.map((note, i) => i === index ? formatNote(midi, draft.preferFlats) : note),
    });
    setError(null);
  };

  const tuningRow = (tuning: TuningPreset, custom?: CustomTuning) => (
    <View key={tuning.id} style={styles.tuningRow}>
      <Pressable
        testID={`library-${tuning.id}`}
        accessibilityRole="button"
        accessibilityState={{ selected: tuningId === tuning.id }}
        accessibilityHint={custom ? 'Long press to edit, rename or delete.' : 'Built-in preset. Read-only; use Copy to customise.'}
        onPress={() => { setTuning(tuning.id); close(); }}
        onLongPress={custom ? () => customActions(custom) : undefined}
        style={[styles.tuning, tuningId === tuning.id && styles.selected]}
      >
        <Text style={styles.buttonText}>{tuning.name}</Text>
        <Text style={styles.subtitle}>{instrumentName(tuning.instrument)} / {tuning.notes.join(' ')}</Text>
      </Pressable>
      <Pressable
        testID={`duplicate-${tuning.id}`}
        accessibilityRole="button"
        accessibilityLabel={`Duplicate ${tuning.name}`}
        onPress={() => duplicate(tuning)}
        style={styles.copy}
      >
        <Text style={styles.buttonText}>Copy</Text>
      </Pressable>
    </View>
  );

  const warnings = draft ? tensionWarnings(draft.notes, draft.instrument) : [];
  const selectedMidi = draft && noteIndex !== null ? parseNote(draft.notes[noteIndex]) : null;
  const octave = selectedMidi !== null ? Math.floor(selectedMidi / 12) - 1 : 0;

  return (
    <>
      <Pressable
        testID="tuning-library"
        accessibilityRole="button"
        accessibilityLabel="Tunings and instruments"
        onPress={() => { setFilter(current.instrument); setOpen(true); }}
        style={styles.launch}
      >
        <Text style={styles.buttonText}>Tunings</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.overlay, { paddingTop: insets.top + spacing.md }]}
        >
          <View style={styles.sheet} accessibilityViewIsModal>
            <View style={styles.header}>
              <Text style={styles.title} accessibilityRole="header">{draft ? 'Custom tuning' : 'Tunings & instruments'}</Text>
              <Pressable testID="tuning-close" accessibilityRole="button" onPress={close} style={styles.smallAction}>
                <Text style={styles.buttonText}>{draft ? 'Cancel' : 'Done'}</Text>
              </Pressable>
            </View>
            <ScrollView
              testID="tuning-library-scroll"
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
            >
              {error ? <Text testID="tuning-error" accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
              {draft ? (
                <>
                  <Text style={styles.label}>Name</Text>
                  <TextInput
                    testID="custom-name"
                    accessibilityLabel="Tuning name"
                    value={draft.name}
                    onChangeText={(name) => { setDraft({ ...draft, name }); setError(null); }}
                    maxLength={TUNING_NAME_MAX_LENGTH}
                    placeholder="My tuning"
                    placeholderTextColor={colors.textDim}
                    style={styles.input}
                    returnKeyType="done"
                  />
                  <Text style={styles.label}>Instrument</Text>
                  <View style={styles.chips}>
                    {INSTRUMENTS.map((instrument) => (
                      <Pressable
                        key={instrument.id}
                        testID={`editor-instrument-${instrument.id}`}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: draft.instrument === instrument.id }}
                        onPress={() => {
                          setDraft({ ...draft, instrument: instrument.id, notes: [...instrument.standard] });
                          setNoteIndex(null);
                          setError(null);
                        }}
                        style={[styles.chip, draft.instrument === instrument.id && styles.selected]}
                      >
                        <Text style={styles.buttonText}>{instrument.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={styles.label}>{draft.instrument === 'mandolin' ? 'Course count (paired strings)' : 'String count'}</Text>
                  <View style={styles.chips}>
                    {STRING_COUNTS.map((count) => (
                      <Pressable
                        key={count}
                        testID={`custom-count-${count}`}
                        accessibilityRole="radio"
                        accessibilityLabel={`${count} strings or courses`}
                        accessibilityState={{ checked: draft.notes.length === count }}
                        onPress={() => {
                          setDraft({ ...draft, notes: standardForCount(count, draft.instrument) });
                          setNoteIndex(null);
                          setError(null);
                        }}
                        style={[styles.chip, draft.notes.length === count && styles.selected]}
                      >
                        <Text style={styles.buttonText}>{count}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={styles.subtitle}>
                    Changing instrument or count loads standard targets. Set targets in physical order, numbered
                    from {draft.notes.length} to 1. Re-entrant ukulele/banjo targets need not rise in pitch.
                  </Text>
                  <View style={styles.switchRow}>
                    <Text style={styles.label}>Use flat names</Text>
                    <Switch
                      accessibilityLabel="Use flat note names"
                      value={draft.preferFlats ?? false}
                      onValueChange={(preferFlats) => setDraft({
                        ...draft, preferFlats, notes: draft.notes.map((note) => formatNote(parseNote(note), preferFlats)),
                      })}
                      trackColor={{ true: colors.accent, false: colors.surfaceRaised }}
                    />
                  </View>
                  {draft.notes.map((note, index) => (
                    <View key={index}>
                      <View style={styles.noteRow}>
                        <Text style={styles.buttonText}>{draft.instrument === 'mandolin' ? 'Course' : 'String'} {draft.notes.length - index}</Text>
                        <Pressable
                          testID={`custom-note-${index}`}
                          accessibilityRole="button"
                          accessibilityLabel={`Choose note for string ${draft.notes.length - index}, ${note}`}
                          onPress={() => setNoteIndex(noteIndex === index ? null : index)}
                          style={[styles.noteButton, noteIndex === index && styles.selected]}
                        >
                          <Text style={styles.noteText}>{note}</Text>
                        </Pressable>
                        <Text testID={`custom-frequency-${index}`} style={styles.frequency}>
                          {midiToFrequency(parseNote(note), a4).toFixed(2)} Hz
                        </Text>
                      </View>
                      {noteIndex === index && selectedMidi !== null ? (
                        <View style={styles.picker}>
                          <View style={styles.chips}>
                            {SHARP_NAMES.map((name, pitchClass) => {
                              const midi = (octave + 1) * 12 + pitchClass;
                              const disabled = midi < CUSTOM_NOTE_MIN || midi > CUSTOM_NOTE_MAX;
                              return (
                                <Pressable
                                  key={name}
                                  testID={`note-class-${pitchClass}`}
                                  accessibilityRole="radio"
                                  accessibilityLabel={`Note ${formatNote(midi, draft.preferFlats).replace(/\d$/, '')}`}
                                  accessibilityState={{ checked: selectedMidi % 12 === pitchClass, disabled }}
                                  disabled={disabled}
                                  onPress={() => changeNote(index, midi)}
                                  style={[styles.chip, selectedMidi % 12 === pitchClass && styles.selected, disabled && styles.disabled]}
                                >
                                  <Text style={styles.buttonText}>{formatNote(midi, draft.preferFlats).replace(/\d$/, '')}</Text>
                                </Pressable>
                              );
                            })}
                          </View>
                          <View style={styles.octaveRow}>
                            <StepButton testID="octave-down" label="-" disabled={selectedMidi - 12 < CUSTOM_NOTE_MIN}
                              accessibilityLabel="Lower octave" onPress={() => changeNote(index, selectedMidi - 12)} />
                            <Text testID="custom-octave" style={styles.buttonText}>Octave {octave}</Text>
                            <StepButton testID="octave-up" label="+" disabled={selectedMidi + 12 > CUSTOM_NOTE_MAX}
                              accessibilityLabel="Raise octave" onPress={() => changeNote(index, selectedMidi + 12)} />
                          </View>
                        </View>
                      ) : null}
                    </View>
                  ))}
                  <Text style={styles.subtitle}>Allowed range B0-E5. Frequencies use your current A4 reference: {a4} Hz. Range limits are not a guarantee of safe string tension.</Text>
                  {warnings.length > 0 ? (
                    <Text testID="tension-warning" style={styles.warning}>
                      Check string tension: {warnings.join(' ')} Use suitable strings and an appropriate instrument setup.
                      This warning does not prevent saving.
                    </Text>
                  ) : null}
                  <Pressable testID="custom-save" accessibilityRole="button" onPress={save} style={[styles.action, styles.selected]}>
                    <Text style={styles.buttonText}>Save and use tuning</Text>
                  </Pressable>
                  {draft.id ? (
                    <Pressable
                      testID="custom-delete"
                      accessibilityRole="button"
                      onPress={() => {
                        const tuning = customTunings.find((t) => t.id === draft.id);
                        if (tuning) remove(tuning);
                      }}
                      style={styles.action}
                    >
                      <Text style={styles.error}>Delete custom tuning</Text>
                    </Pressable>
                  ) : null}
                </>
              ) : (
                <>
                  <Pressable
                    testID="custom-create"
                    accessibilityRole="button"
                    onPress={() => {
                      setDraft({ name: '', instrument: current.instrument, notes: [...current.notes], preferFlats: current.preferFlats });
                      setNoteIndex(null);
                      setError(null);
                    }}
                    style={[styles.action, styles.selected]}
                  >
                    <Text style={styles.buttonText}>Create custom tuning</Text>
                  </Pressable>
                  <Text style={styles.label}>My tunings</Text>
                  <Text style={styles.subtitle}>Tap to use. Long press to edit, rename or delete. Copy creates an editable duplicate.</Text>
                  {customTunings.length === 0 ? <Text style={styles.subtitle}>No custom tunings yet.</Text> : null}
                  {customTunings.map((tuning) => tuningRow(tuning, tuning))}
                  <Text style={styles.label}>Built-in presets (read-only)</Text>
                  <Text style={styles.subtitle}>Use suitable strings and setup for alternate tunings. Do not force a string higher if it feels overtight.</Text>
                  <View style={styles.chips}>
                    {INSTRUMENTS.map((instrument) => (
                      <Pressable
                        key={instrument.id}
                        testID={`instrument-${instrument.id}`}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: filter === instrument.id }}
                        onPress={() => setFilter(instrument.id)}
                        style={[styles.chip, filter === instrument.id && styles.selected]}
                      >
                        <Text style={styles.buttonText}>{instrument.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                  {filter === 'mandolin' ? <Text style={styles.subtitle}>Four targets represent four paired courses (eight strings). Tune each string of a pair to its course target.</Text> : null}
                  {filter === 'banjo' || filter === 'ukulele' ? <Text style={styles.subtitle}>Targets follow physical string order, including the high drone/re-entrant string.</Text> : null}
                  {TUNINGS.filter((tuning) => tuning.instrument === filter).map((tuning) => tuningRow(tuning))}
                </>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
});

const styles = StyleSheet.create({
  launch: { minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: spacing.md, marginLeft: spacing.lg, borderRadius: radius.md, backgroundColor: colors.surfaceRaised },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000099' },
  sheet: { flex: 1, maxHeight: '96%', borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  title: { flex: 1, color: colors.text, fontSize: 21, fontWeight: '700' },
  content: { paddingHorizontal: spacing.lg, gap: spacing.md },
  label: { color: colors.text, fontSize: 17, fontWeight: '600', marginTop: spacing.sm },
  buttonText: { color: colors.text, fontSize: 15, fontWeight: '600' },
  subtitle: { color: colors.textDim, fontSize: 13, lineHeight: 19 },
  input: { minHeight: TOUCH, borderRadius: radius.md, backgroundColor: colors.surfaceRaised, color: colors.text, padding: spacing.md, fontSize: 17 },
  action: { minHeight: TOUCH, borderRadius: radius.md, backgroundColor: colors.surfaceRaised, padding: spacing.md, alignItems: 'center', justifyContent: 'center' },
  smallAction: { minHeight: TOUCH, paddingHorizontal: spacing.md, justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { minHeight: TOUCH, minWidth: TOUCH, paddingHorizontal: spacing.md, borderRadius: radius.sm, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: colors.accent },
  disabled: { opacity: 0.35 },
  tuningRow: { flexDirection: 'row', gap: spacing.sm },
  tuning: { flex: 1, minHeight: TOUCH, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceRaised, gap: spacing.xs },
  copy: { minWidth: TOUCH, paddingHorizontal: spacing.sm, justifyContent: 'center', alignItems: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  noteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  noteButton: { minWidth: 76, minHeight: TOUCH, padding: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  noteText: { color: colors.text, fontSize: 20, fontWeight: '600' },
  frequency: { color: colors.textDim, fontSize: 14, minWidth: 88, textAlign: 'right', fontVariant: ['tabular-nums'] },
  picker: { paddingVertical: spacing.md, gap: spacing.md },
  octaveRow: { flexDirection: 'row', gap: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  error: { color: colors.far, fontSize: 14 },
  warning: { color: colors.close, fontSize: 14, lineHeight: 21 },
});
