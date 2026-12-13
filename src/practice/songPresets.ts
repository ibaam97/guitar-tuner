import type { BundledSong, UserSong } from './songs';
import type { PracticePreset } from './types';

/** A one-block session that plays a bundled public-domain melody. */
export function bundledSongPreset(song: BundledSong): PracticePreset {
  return {
    id: `song-${song.id}`,
    name: song.title,
    description: `Melody from ${song.source}`,
    category: 'general',
    reviewed: false,
    assumesStandardTuning: true,
    blocks: [{ id: 'melody', durationSeconds: 300, drill: song.sequence }],
  };
}

/** A one-block timed song slot for a song the user learns elsewhere. */
export function userSongPreset(song: UserSong): PracticePreset {
  return {
    id: `song-${song.id}`,
    name: song.title,
    description: 'Practice your own song',
    category: 'general',
    reviewed: false,
    blocks: [{
      id: 'song',
      drill: { type: 'song', label: song.title, technique: song.techniques[0] ?? 'strumming', durationSeconds: song.durationSeconds },
    }],
  };
}
