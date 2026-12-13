import { Feather } from '@react-native-vector-icons/feather';
import { useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useThemedStyles } from '../hooks/useTheme';
import { bundledSongPreset, userSongPreset } from '../practice/songPresets';
import {
  type BundledSong,
  bundledSongs,
  isHttpUrl,
  type ReferenceSong,
  SONG_TECHNIQUES,
  type SongTechnique,
  type UserSong,
} from '../practice/songs';
import type { PracticePreset } from '../practice/types';
import { useProgress } from '../state/progressStore';
import { spacing, type Theme, TOUCH } from '../theme';
import { StepButton } from './Controls';

type Group = 'bundled' | 'reference' | 'user';

const MELODIES = bundledSongs.filter((song): song is BundledSong => song.kind === 'bundled');
const REFERENCES = bundledSongs.filter((song): song is ReferenceSong => song.kind === 'reference');
const techniqueName = (technique: string) => technique.replace(/-/g, ' ');

function openLink(url: string) {
  Linking.openURL(url).catch(() => Alert.alert('Cannot open link', url));
}

export function SongLibrary({ onPlay }: { onPlay: (preset: PracticePreset) => void }) {
  const { colors, styles } = useThemedStyles(createStyles);
  const userSongs = useProgress((state) => state.userSongs);
  const saveUserSong = useProgress((state) => state.saveUserSong);
  const deleteUserSong = useProgress((state) => state.deleteUserSong);
  const [open, setOpen] = useState<Record<Group, boolean>>({ bundled: true, reference: false, user: false });
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [minutes, setMinutes] = useState(10);
  const [technique, setTechnique] = useState<SongTechnique>('strumming');
  const [error, setError] = useState<string | null>(null);

  const toggle = (group: Group) => setOpen((current) => ({ ...current, [group]: !current[group] }));

  const save = () => {
    const link = url.trim();
    if (link && !isHttpUrl(link)) {
      setError('Use a link that starts with https://');
      return;
    }
    const result = saveUserSong({
      title,
      durationSeconds: minutes * 60,
      techniques: [technique],
      ...(link ? { url: link } : {}),
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setTitle('');
    setUrl('');
    setError(null);
  };

  const remove = (song: UserSong) => Alert.alert(
    'Delete song?', `Delete "${song.title}"? This cannot be undone.`,
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteUserSong(song.id) },
    ],
  );

  const groupHeader = (group: Group, label: string, count: number) => (
    <Pressable
      testID={`song-group-${group}`}
      accessibilityRole="button"
      accessibilityState={{ expanded: open[group] }}
      accessibilityLabel={`${label}, ${count}`}
      onPress={() => toggle(group)}
      style={styles.groupHeader}
    >
      <Text style={styles.groupTitle}>{label}</Text>
      <Text style={styles.count}>{count}</Text>
      <Feather name={open[group] ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textDim} />
    </Pressable>
  );

  const tags = (techniques: readonly string[]) => (
    <Text style={styles.tags}>{techniques.map(techniqueName).join(' · ')}</Text>
  );

  return (
    <View testID="song-library" style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">Songs</Text>

      {groupHeader('bundled', 'Melodies to play along', MELODIES.length)}
      {open.bundled ? MELODIES.map((song) => (
        <View key={song.id} style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.songTitle}>{song.title}</Text>
            <Text style={styles.meta}>{song.source}</Text>
            {tags(song.techniques)}
          </View>
          <Pressable
            testID={`song-play-${song.id}`}
            accessibilityRole="button"
            accessibilityLabel={`Play melody, ${song.title}`}
            onPress={() => onPlay(bundledSongPreset(song))}
            style={[styles.action, styles.primary]}
          >
            <Feather name="play" size={16} color={colors.onAccent} />
            <Text style={styles.primaryText}>Play melody</Text>
          </Pressable>
        </View>
      )) : null}

      {groupHeader('reference', 'Songs to learn elsewhere', REFERENCES.length)}
      {open.reference ? REFERENCES.map((song) => (
        <View key={song.id} style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.songTitle}>{song.title}</Text>
            <Text style={styles.meta}>{song.artist}</Text>
            {tags(song.techniques)}
            {song.url ? null : <Text style={styles.meta}>Learn this one from a lesson of your choice.</Text>}
          </View>
          {song.url ? (
            <Pressable
              testID={`song-open-${song.id}`}
              accessibilityRole="link"
              accessibilityLabel={`Open lesson, ${song.title}`}
              onPress={() => openLink(song.url as string)}
              style={styles.action}
            >
              <Feather name="external-link" size={16} color={colors.text} />
              <Text style={styles.actionText}>Open lesson</Text>
            </Pressable>
          ) : null}
        </View>
      )) : null}

      {groupHeader('user', 'My songs', userSongs.length)}
      {open.user ? (
        <>
          {userSongs.length === 0 ? <Text style={styles.meta}>No songs yet. Add one you are learning below.</Text> : null}
          {userSongs.map((song) => (
            <View key={song.id} testID={`user-song-${song.id}`} style={styles.row}>
              <View style={styles.rowText}>
                <Text style={styles.songTitle}>{song.title}</Text>
                <Text style={styles.meta}>{Math.round(song.durationSeconds / 60)} min</Text>
                {tags(song.techniques)}
              </View>
              <View style={styles.rowActions}>
                <Pressable
                  testID={`user-song-practice-${song.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Practice ${song.title}`}
                  onPress={() => onPlay(userSongPreset(song))}
                  style={[styles.iconButton, styles.primary]}
                >
                  <Feather name="play" size={18} color={colors.onAccent} />
                </Pressable>
                {song.url ? (
                  <Pressable
                    testID={`user-song-open-${song.id}`}
                    accessibilityRole="link"
                    accessibilityLabel={`Open link for ${song.title}`}
                    onPress={() => openLink(song.url as string)}
                    style={styles.iconButton}
                  >
                    <Feather name="external-link" size={18} color={colors.text} />
                  </Pressable>
                ) : null}
                <Pressable
                  testID={`user-song-delete-${song.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${song.title}`}
                  onPress={() => remove(song)}
                  style={styles.iconButton}
                >
                  <Feather name="trash-2" size={18} color={colors.far} />
                </Pressable>
              </View>
            </View>
          ))}

          <View style={styles.form}>
            <Text style={styles.formTitle}>Add your own song</Text>
            <TextInput
              testID="user-song-title"
              accessibilityLabel="Song title"
              value={title}
              onChangeText={(text) => { setTitle(text); setError(null); }}
              placeholder="Song title"
              placeholderTextColor={colors.textDim}
              style={styles.input}
              maxLength={80}
            />
            <TextInput
              testID="user-song-url"
              accessibilityLabel="Lesson link, optional"
              value={url}
              onChangeText={(text) => { setUrl(text); setError(null); }}
              placeholder="https:// lesson link (optional)"
              placeholderTextColor={colors.textDim}
              style={styles.input}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
            <View style={styles.stepper}>
              <Text style={styles.meta}>Practice time</Text>
              <View style={styles.stepperControls}>
                <StepButton
                  testID="user-song-minutes-dec"
                  label="−"
                  disabled={minutes <= 1}
                  onPress={() => setMinutes((value) => Math.max(1, value - 1))}
                  accessibilityLabel={`Decrease practice time, currently ${minutes} minutes`}
                />
                <Text testID="user-song-minutes" style={styles.stepperValue}>{minutes} min</Text>
                <StepButton
                  testID="user-song-minutes-inc"
                  label="+"
                  disabled={minutes >= 60}
                  onPress={() => setMinutes((value) => Math.min(60, value + 1))}
                  accessibilityLabel={`Increase practice time, currently ${minutes} minutes`}
                />
              </View>
            </View>
            <View style={styles.chips}>
              {SONG_TECHNIQUES.map((item) => (
                <Pressable
                  key={item}
                  testID={`user-song-technique-${item}`}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: technique === item }}
                  onPress={() => setTechnique(item)}
                  style={[styles.chip, technique === item && styles.selected]}
                >
                  <Text style={styles.chipText}>{techniqueName(item)}</Text>
                </Pressable>
              ))}
            </View>
            {error ? <Text testID="user-song-error" accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <Pressable testID="user-song-save" accessibilityRole="button" onPress={save} style={[styles.action, styles.primary]}>
              <Feather name="plus" size={16} color={colors.onAccent} />
              <Text style={styles.primaryText}>Add song</Text>
            </Pressable>
          </View>
        </>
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
  title: { color: colors.text, fontSize: 21, fontWeight: '700' },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: TOUCH,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  groupTitle: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '700' },
  count: { color: colors.textDim, fontSize: 13, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  rowText: { flex: 1, gap: 2 },
  rowActions: { flexDirection: 'row', gap: spacing.xs },
  songTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  meta: { color: colors.textDim, fontSize: 13, lineHeight: 18 },
  tags: { color: colors.textDim, fontSize: 12, textTransform: 'capitalize' },
  action: {
    flexDirection: 'row',
    gap: spacing.xs,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  primary: { backgroundColor: colors.accent, borderColor: colors.accent },
  primaryText: { color: colors.onAccent, fontSize: 14, fontWeight: '700' },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  form: { gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  formTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  input: {
    minHeight: TOUCH,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    color: colors.text,
    paddingHorizontal: spacing.md,
    fontSize: 16,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepperValue: { minWidth: 64, textAlign: 'center', color: colors.text, fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { color: colors.text, fontSize: 14, fontWeight: '600', textTransform: 'capitalize' },
  selected: { backgroundColor: colors.selection, borderColor: colors.accent },
  error: { color: colors.far, fontSize: 14 },
});
