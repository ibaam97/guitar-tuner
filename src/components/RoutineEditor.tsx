import { Feather } from '@react-native-vector-icons/feather';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useThemedStyles } from '../hooks/useTheme';
import { getTuning } from '../music/tunings';
import { namedChordVoicing } from '../practice/chords';
import {
  defaultBlock,
  DRILL_TYPE_NAMES,
  nextBlockId,
  ROUTINE_DRILL_TYPES,
  ROUTINE_MAX_BLOCKS,
  ROUTINE_NAME_MAX_LENGTH,
  routineAsPreset,
  type RoutineDraft,
  type RoutineId,
} from '../practice/routines';
import { SONG_TECHNIQUES } from '../practice/songs';
import type { DrillSpec, PracticePreset, SessionBlock } from '../practice/types';
import { useProgress } from '../state/progressStore';
import { spacing, type Theme, TOUCH } from '../theme';
import { StepButton } from './Controls';
import { SequencePlaybackPicker } from './SequencePlaybackPicker';

const KNOWN_CHORDS = ['E', 'Em', 'A', 'Am', 'D', 'Dm', 'G', 'C', 'F'] as const;
const STANDARD = getTuning('standard');
const SET_SECONDS = [30, 60, 90] as const;
const MINUTE = 60;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const toMinutes = (seconds: number | undefined, fallback: number) => clamp(Math.round((seconds ?? fallback) / MINUTE), 1, 60);
const chordVoicing = (chord: string) => namedChordVoicing(chord, STANDARD) ?? [null, null, null, null, null, null];
const chordCheckLabel = (chord: string) => `${chord} chord check`;
const chordChangesLabel = (chords: readonly string[]) => `${chords[0]} to ${chords[1]} changes`;

function emptyDraft(): RoutineDraft {
  return { name: '', description: '', category: 'general', blocks: [defaultBlock('timer', nextBlockId([]))] };
}

function cloneDraft(draft: RoutineDraft): RoutineDraft {
  return JSON.parse(JSON.stringify(draft)) as RoutineDraft;
}

export function RoutineEditor({ routineId, initialDraft, onClose, onStart }: {
  routineId?: RoutineId;
  initialDraft?: RoutineDraft;
  onClose: () => void;
  onStart?: (preset: PracticePreset) => void;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const routine = useProgress((state) => routineId ? state.routines.find((item) => item.id === routineId) : undefined);
  const saveRoutine = useProgress((state) => state.saveRoutine);
  const duplicateTemplate = useProgress((state) => state.duplicateTemplate);
  const deleteRoutine = useProgress((state) => state.deleteRoutine);
  const [draft, setDraft] = useState<RoutineDraft>(() => {
    if (routine) {
      return cloneDraft({
        name: routine.name,
        description: routine.description,
        category: routine.category,
        blocks: routine.blocks,
        ...(routine.basedOn ? { basedOn: routine.basedOn } : {}),
      });
    }
    return initialDraft ? cloneDraft(initialDraft) : emptyDraft();
  });
  const [error, setError] = useState<string | null>(null);

  const update = (next: Partial<RoutineDraft>) => {
    setDraft((current) => ({ ...current, ...next }));
    setError(null);
  };
  const setBlocks = (change: (blocks: SessionBlock[]) => SessionBlock[]) => {
    setDraft((current) => ({ ...current, blocks: change(current.blocks) }));
    setError(null);
  };
  const updateBlock = (index: number, block: SessionBlock) =>
    setBlocks((blocks) => blocks.map((item, i) => i === index ? block : item));
  const moveBlock = (index: number, offset: -1 | 1) => setBlocks((blocks) => {
    const target = index + offset;
    if (target < 0 || target >= blocks.length) return blocks;
    const next = [...blocks];
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  });
  const removeBlock = (index: number) => setBlocks((blocks) => blocks.filter((_, i) => i !== index));
  const addBlock = (type: DrillSpec['type']) => setBlocks((blocks) => (
    blocks.length >= ROUTINE_MAX_BLOCKS ? blocks : [...blocks, defaultBlock(type, nextBlockId(blocks))]
  ));

  const save = () => {
    const result = saveRoutine(draft, routine?.id);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onClose();
  };

  const duplicate = () => {
    if (!routine) return;
    const result = duplicateTemplate(routine);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onClose();
  };

  const remove = () => {
    if (!routine) return;
    Alert.alert(
      'Delete routine?', `Delete "${routine.name}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => {
          deleteRoutine(routine.id);
          onClose();
        } },
      ],
    );
  };

  return (
    <ScrollView
      testID="routine-editor"
      style={styles.screen}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.xl }]}
    >
      <View style={styles.header}>
        <Pressable
          testID="routine-close"
          accessibilityRole="button"
          accessibilityLabel="Close routine editor"
          onPress={onClose}
          style={styles.iconButton}
        >
          <Feather name="chevron-left" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">{routine ? 'Edit routine' : 'New routine'}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Name</Text>
        <TextInput
          testID="routine-name"
          accessibilityLabel="Routine name"
          value={draft.name}
          onChangeText={(name) => update({ name })}
          maxLength={ROUTINE_NAME_MAX_LENGTH}
          placeholder="My routine"
          placeholderTextColor={colors.textDim}
          style={styles.input}
          returnKeyType="done"
        />
        <Text style={styles.label}>Description</Text>
        <TextInput
          testID="routine-description"
          accessibilityLabel="Routine description"
          value={draft.description}
          onChangeText={(description) => update({ description })}
          placeholder="What this routine is for"
          placeholderTextColor={colors.textDim}
          style={[styles.input, styles.multiline]}
          multiline
        />
      </View>

      <Text style={styles.section} accessibilityRole="header">Blocks</Text>
      {draft.blocks.length === 0 ? <Text style={styles.body}>Add at least one block below.</Text> : null}
      {draft.blocks.map((block, index) => (
        <BlockCard
          key={block.id}
          block={block}
          index={index}
          count={draft.blocks.length}
          onChange={(next) => updateBlock(index, next)}
          onMove={(offset) => moveBlock(index, offset)}
          onRemove={() => removeBlock(index)}
        />
      ))}

      <View style={styles.card}>
        <Text style={styles.label}>Add block</Text>
        {draft.blocks.length >= ROUTINE_MAX_BLOCKS
          ? <Text style={styles.body}>A routine can have at most {ROUTINE_MAX_BLOCKS} blocks.</Text>
          : null}
        <View style={styles.chips}>
          {ROUTINE_DRILL_TYPES.map((type) => (
            <Pressable
              key={type}
              testID={`routine-add-${type}`}
              accessibilityRole="button"
              accessibilityLabel={`Add ${DRILL_TYPE_NAMES[type]} block`}
              accessibilityState={{ disabled: draft.blocks.length >= ROUTINE_MAX_BLOCKS }}
              disabled={draft.blocks.length >= ROUTINE_MAX_BLOCKS}
              onPress={() => addBlock(type)}
              style={[styles.chip, draft.blocks.length >= ROUTINE_MAX_BLOCKS && styles.disabled]}
            >
              <Feather name="plus" size={16} color={colors.text} />
              <Text style={styles.chipText}>{DRILL_TYPE_NAMES[type]}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {error ? <Text testID="routine-error" accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

      <View style={styles.footerRow}>
        <Pressable testID="routine-cancel" accessibilityRole="button" onPress={onClose} style={[styles.action, styles.flex]}>
          <Text style={styles.actionText}>Cancel</Text>
        </Pressable>
        <Pressable testID="routine-save" accessibilityRole="button" onPress={save} style={[styles.action, styles.primary, styles.flex]}>
          <Text style={styles.primaryText}>Save</Text>
        </Pressable>
      </View>
      {routine ? (
        <>
          {onStart ? (
            <Pressable
              testID="routine-start"
              accessibilityRole="button"
              accessibilityHint="Starts the saved version of this routine"
              onPress={() => onStart(routineAsPreset(routine))}
              style={[styles.action, styles.selected]}
            >
              <Feather name="play" size={18} color={colors.text} />
              <Text style={styles.actionText}>Start saved routine</Text>
            </Pressable>
          ) : null}
          <View style={styles.footerRow}>
            <Pressable testID="routine-duplicate" accessibilityRole="button" onPress={duplicate} style={[styles.action, styles.flex]}>
              <Feather name="copy" size={18} color={colors.text} />
              <Text style={styles.actionText}>Duplicate</Text>
            </Pressable>
            <Pressable testID="routine-delete" accessibilityRole="button" onPress={remove} style={[styles.action, styles.flex]}>
              <Feather name="trash-2" size={18} color={colors.far} />
              <Text style={styles.dangerText}>Delete</Text>
            </Pressable>
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

function BlockCard({ block, index, count, onChange, onMove, onRemove }: {
  block: SessionBlock;
  index: number;
  count: number;
  onChange: (block: SessionBlock) => void;
  onMove: (offset: -1 | 1) => void;
  onRemove: () => void;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const { drill } = block;
  const position = index + 1;
  const setDrill = (next: DrillSpec) => onChange({ ...block, drill: next });

  return (
    <View testID={`routine-block-${index}`} style={styles.card}>
      <View style={styles.blockHeader}>
        <View style={styles.badge}><Text style={styles.badgeText}>{position}</Text></View>
        <Text style={styles.blockType}>{DRILL_TYPE_NAMES[drill.type]}</Text>
        <Pressable
          testID={`routine-block-up-${index}`}
          accessibilityRole="button"
          accessibilityLabel={`Move block ${position} up`}
          accessibilityState={{ disabled: index === 0 }}
          disabled={index === 0}
          onPress={() => onMove(-1)}
          style={[styles.iconButton, index === 0 && styles.disabled]}
        >
          <Feather name="arrow-up" size={20} color={colors.text} />
        </Pressable>
        <Pressable
          testID={`routine-block-down-${index}`}
          accessibilityRole="button"
          accessibilityLabel={`Move block ${position} down`}
          accessibilityState={{ disabled: index === count - 1 }}
          disabled={index === count - 1}
          onPress={() => onMove(1)}
          style={[styles.iconButton, index === count - 1 && styles.disabled]}
        >
          <Feather name="arrow-down" size={20} color={colors.text} />
        </Pressable>
        <Pressable
          testID={`routine-block-delete-${index}`}
          accessibilityRole="button"
          accessibilityLabel={`Delete block ${position}`}
          onPress={onRemove}
          style={styles.iconButton}
        >
          <Feather name="trash-2" size={20} color={colors.far} />
        </Pressable>
      </View>
      <TextInput
        testID={`routine-block-label-${index}`}
        accessibilityLabel={`Block ${position} label`}
        value={drill.label}
        onChangeText={(label) => setDrill({ ...drill, label })}
        placeholder="Block label"
        placeholderTextColor={colors.textDim}
        style={styles.input}
      />
      <DrillFields block={block} index={index} onChange={onChange} />
    </View>
  );
}

function DrillFields({ block, index, onChange }: {
  block: SessionBlock;
  index: number;
  onChange: (block: SessionBlock) => void;
}) {
  const { styles } = useThemedStyles(createStyles);
  const { drill } = block;
  const id = (field: string) => `routine-block-${field}-${index}`;

  switch (drill.type) {
    case 'timer':
    case 'song': {
      const minutes = toMinutes(drill.durationSeconds, 2);
      return (
        <>
          <Stepper
            testID={id('minutes')}
            label="Duration"
            value={`${minutes} min`}
            onDecrement={minutes > 1 ? () => onChange({ ...block, drill: { ...drill, durationSeconds: (minutes - 1) * MINUTE } }) : undefined}
            onIncrement={minutes < 60 ? () => onChange({ ...block, drill: { ...drill, durationSeconds: (minutes + 1) * MINUTE } }) : undefined}
          />
          {drill.type === 'song' ? (
            <>
              <Text style={styles.fieldLabel}>Technique</Text>
              <View style={styles.chips}>
                {SONG_TECHNIQUES.map((technique) => (
                  <Chip
                    key={technique}
                    testID={`${id('technique')}-${technique}`}
                    label={technique.replace(/-/g, ' ')}
                    selected={drill.technique === technique}
                    onPress={() => onChange({ ...block, drill: { ...drill, technique } })}
                  />
                ))}
              </View>
            </>
          ) : null}
        </>
      );
    }
    case 'noteSequence':
    case 'tempoLadder': {
      const minutes = toMinutes(block.durationSeconds, drill.type === 'tempoLadder' ? 300 : 120);
      const sequence = drill.type === 'noteSequence' ? drill
        : drill.exercise.type === 'noteSequence' ? drill.exercise : null;
      return (
        <>
          {sequence ? (
            <>
              <Text style={styles.fieldLabel}>Practice sound</Text>
              <SequencePlaybackPicker
                testID={id('playback')}
                value={sequence.playback ?? 'click'}
                onChange={(playback) => onChange({
                  ...block,
                  drill: drill.type === 'noteSequence' ? { ...drill, playback }
                    : { ...drill, exercise: { ...sequence, playback } },
                })}
              />
            </>
          ) : null}
          <Stepper
            testID={id('minutes')}
            label="Duration"
            value={`${minutes} min`}
            onDecrement={minutes > 1 ? () => onChange({ ...block, durationSeconds: (minutes - 1) * MINUTE }) : undefined}
            onIncrement={minutes < 60 ? () => onChange({ ...block, durationSeconds: (minutes + 1) * MINUTE }) : undefined}
          />
          {drill.type === 'tempoLadder' ? (
            <>
              <Stepper
                testID={id('start-bpm')}
                label="Start tempo"
                value={`${drill.startBpm} BPM`}
                onDecrement={drill.startBpm - 5 >= 30
                  ? () => onChange({ ...block, drill: { ...drill, startBpm: drill.startBpm - 5 } }) : undefined}
                onIncrement={drill.startBpm + 5 <= drill.targetBpm
                  ? () => onChange({ ...block, drill: { ...drill, startBpm: drill.startBpm + 5 } }) : undefined}
              />
              <Stepper
                testID={id('target-bpm')}
                label="Target tempo"
                value={`${drill.targetBpm} BPM`}
                onDecrement={drill.targetBpm - 5 >= Math.max(30, drill.startBpm)
                  ? () => onChange({ ...block, drill: { ...drill, targetBpm: drill.targetBpm - 5 } }) : undefined}
                onIncrement={drill.targetBpm + 5 <= 300
                  ? () => onChange({ ...block, drill: { ...drill, targetBpm: drill.targetBpm + 5 } }) : undefined}
              />
            </>
          ) : null}
        </>
      );
    }
    case 'chordCheck':
      return (
        <>
          <Text style={styles.fieldLabel}>Chord</Text>
          <View style={styles.chips}>
            {KNOWN_CHORDS.map((chord) => (
              <Chip
                key={chord}
                testID={`${id('chord')}-${chord}`}
                label={chord}
                selected={drill.chord === chord}
                onPress={() => onChange({
                  ...block,
                  drill: {
                    ...drill,
                    chord,
                    voicing: chordVoicing(chord),
                    label: !drill.label.trim() || drill.label === chordCheckLabel(drill.chord) ? chordCheckLabel(chord) : drill.label,
                  },
                })}
              />
            ))}
          </View>
        </>
      );
    case 'chordChanges': {
      const pick = (slot: 0 | 1, chord: string) => {
        const chords: [string, string] = slot === 0 ? [chord, drill.chords[1]] : [drill.chords[0], chord];
        const wasDefault = !drill.label.trim() || drill.label === chordChangesLabel(drill.chords);
        onChange({ ...block, drill: { ...drill, chords, label: wasDefault ? chordChangesLabel(chords) : drill.label } });
      };
      return (
        <>
          {([0, 1] as const).map((slot) => (
            <View key={slot} style={styles.field}>
              <Text style={styles.fieldLabel}>{slot === 0 ? 'First chord' : 'Second chord'}</Text>
              <View style={styles.chips}>
                {KNOWN_CHORDS.map((chord) => (
                  <Chip
                    key={chord}
                    testID={`${id(`chord-${slot + 1}`)}-${chord}`}
                    label={chord}
                    selected={drill.chords[slot] === chord}
                    disabled={drill.chords[slot === 0 ? 1 : 0] === chord}
                    onPress={() => pick(slot, chord)}
                  />
                ))}
              </View>
            </View>
          ))}
          <Text style={styles.fieldLabel}>Seconds per set</Text>
          <View style={styles.chips}>
            {SET_SECONDS.map((seconds) => (
              <Chip
                key={seconds}
                testID={`${id('set-seconds')}-${seconds}`}
                label={`${seconds}s`}
                selected={drill.durationSeconds === seconds}
                onPress={() => onChange({ ...block, drill: { ...drill, durationSeconds: seconds } })}
              />
            ))}
          </View>
          <Stepper
            testID={id('sets')}
            label="Sets"
            value={`${drill.sets}`}
            onDecrement={drill.sets > 1 ? () => onChange({ ...block, drill: { ...drill, sets: drill.sets - 1 } }) : undefined}
            onIncrement={drill.sets < 5 ? () => onChange({ ...block, drill: { ...drill, sets: drill.sets + 1 } }) : undefined}
          />
        </>
      );
    }
    case 'strumPattern':
      return (
        <>
          <Stepper
            testID={id('bpm')}
            label="Tempo"
            value={`${drill.bpm} BPM`}
            onDecrement={drill.bpm - 5 >= 40 ? () => onChange({ ...block, drill: { ...drill, bpm: drill.bpm - 5 } }) : undefined}
            onIncrement={drill.bpm + 5 <= 200 ? () => onChange({ ...block, drill: { ...drill, bpm: drill.bpm + 5 } }) : undefined}
          />
          <Stepper
            testID={id('bars')}
            label="Bars"
            value={`${drill.bars}`}
            onDecrement={drill.bars > 1 ? () => onChange({ ...block, drill: { ...drill, bars: drill.bars - 1 } }) : undefined}
            onIncrement={drill.bars < 32 ? () => onChange({ ...block, drill: { ...drill, bars: drill.bars + 1 } }) : undefined}
          />
        </>
      );
  }
}

function Stepper({ testID, label, value, onDecrement, onIncrement }: {
  testID: string;
  label: string;
  value: string;
  onDecrement?: () => void;
  onIncrement?: () => void;
}) {
  const { styles } = useThemedStyles(createStyles);
  return (
    <View style={styles.stepper}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.stepperControls}>
        <StepButton
          testID={`${testID}-dec`}
          label="−"
          disabled={!onDecrement}
          onPress={() => onDecrement?.()}
          accessibilityLabel={`Decrease ${label.toLowerCase()}, currently ${value}`}
        />
        <Text testID={`${testID}-value`} style={styles.stepperValue}>{value}</Text>
        <StepButton
          testID={`${testID}-inc`}
          label="+"
          disabled={!onIncrement}
          onPress={() => onIncrement?.()}
          accessibilityLabel={`Increase ${label.toLowerCase()}, currently ${value}`}
        />
      </View>
    </View>
  );
}

function Chip({ testID, label, selected, disabled = false, onPress }: {
  testID: string;
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { styles } = useThemedStyles(createStyles);
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, selected && styles.selected, disabled && styles.disabled]}
    >
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}

const createStyles = ({ colors, radius, style }: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.lg, gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1, color: colors.text, fontSize: 24, fontWeight: style === 'paper' ? '400' : '700' },
  section: { color: colors.text, fontSize: 17, fontWeight: '700', marginTop: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: style === 'paper' ? 0 : 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  label: { color: colors.text, fontSize: 15, fontWeight: '600' },
  fieldLabel: { color: colors.textDim, fontSize: 13, fontWeight: '600' },
  field: { gap: spacing.sm },
  body: { color: colors.textDim, fontSize: 13, lineHeight: 19 },
  input: {
    minHeight: TOUCH,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 16,
  },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  blockHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  badge: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.selection,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  blockType: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '700', marginLeft: spacing.xs },
  iconButton: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    gap: spacing.xs,
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  selected: { backgroundColor: colors.selection, borderColor: colors.accent },
  disabled: { opacity: 0.35 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepperValue: { minWidth: 72, textAlign: 'center', color: colors.text, fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  footerRow: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  action: {
    flexDirection: 'row',
    gap: spacing.sm,
    minHeight: TOUCH,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    padding: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { color: colors.text, fontSize: 15, fontWeight: '600' },
  primary: { backgroundColor: colors.accent, borderColor: colors.accent },
  primaryText: { color: colors.onAccent, fontSize: 15, fontWeight: '700' },
  dangerText: { color: colors.far, fontSize: 15, fontWeight: '600' },
  error: { color: colors.far, fontSize: 14, lineHeight: 20 },
});
