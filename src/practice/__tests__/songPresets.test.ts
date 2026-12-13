import { bundledSongPreset, userSongPreset } from '../songPresets';
import { bundledSongs, type BundledSong } from '../songs';
import { validatePracticePreset } from '../validation';

describe('song presets', () => {
  it('builds a valid one-block melody preset for every bundled song', () => {
    const bundled = bundledSongs.filter((song): song is BundledSong => song.kind === 'bundled');
    expect(bundled.length).toBeGreaterThan(0);
    for (const song of bundled) {
      const preset = bundledSongPreset(song);
      expect(validatePracticePreset(preset).ok).toBe(true);
      expect(preset).toMatchObject({ id: `song-${song.id}`, name: song.title, description: `Melody from ${song.source}` });
      expect(preset.blocks).toEqual([{ id: 'melody', durationSeconds: 300, drill: song.sequence }]);
    }
  });

  it('builds a valid song-slot preset from a user song', () => {
    const preset = userSongPreset({
      kind: 'user', id: 'user-song-1', title: 'Wonderwall', durationSeconds: 600, techniques: ['strumming', 'open-chords'],
    });
    expect(validatePracticePreset(preset).ok).toBe(true);
    expect(preset.id).toBe('song-user-song-1');
    expect(preset.blocks[0].drill).toEqual({ type: 'song', label: 'Wonderwall', technique: 'strumming', durationSeconds: 600 });
  });
});
