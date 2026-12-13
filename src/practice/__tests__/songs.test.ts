import songData from '../../../assets/practice/songs.json';
import { bundledSongs, loadSongs, suggestSongs, validateSong, type Song } from '../songs';

const BUNDLED_TITLES = [
  'Ode to Joy',
  'Joy to the World',
  'Greensleeves',
  'Scarborough Fair',
  'Amazing Grace',
  'Spanish Romance',
  'Wildwood Flower',
  '12-Bar Blues in A',
  '12-Bar Blues in E',
];

describe('bundled songs', () => {
  it('loads songs.json with every bundled melody and no user songs', () => {
    expect(loadSongs(songData)).toHaveLength(bundledSongs.length);
    const bundled = bundledSongs.filter((song) => song.kind === 'bundled');
    expect(bundled.map((song) => song.title).sort()).toEqual([...BUNDLED_TITLES].sort());
    expect(bundled.every((song) => song.reviewed === false)).toBe(true);
    expect(bundledSongs.some((song) => (song.kind as string) === 'user')).toBe(false);
  });

  it('keeps references free of notes, tabs, chords and lyrics', () => {
    const references = bundledSongs.filter((song) => song.kind === 'reference');
    expect(references.map((song) => song.title)).toEqual(expect.arrayContaining([
      'Dust in the Wind', 'Landslide', 'The Boxer', 'Sunshine of Your Love', 'Black Magic Woman',
    ]));
    for (const reference of references) {
      for (const field of ['sequence', 'notes', 'tab', 'chords', 'lyrics']) {
        expect(reference).not.toHaveProperty(field);
      }
    }
  });

  it('suggests songs by technique, bundled before user before reference', () => {
    const user: Song = { kind: 'user', id: 'mine', title: 'My tune', durationSeconds: 120, techniques: ['travis-picking'] };
    const travis = suggestSongs('travis-picking', [...bundledSongs, user]);
    expect(travis.map((song) => song.kind)).toEqual(['user', 'reference', 'reference', 'reference']);
    expect(travis.every((song) => song.techniques.includes('travis-picking'))).toBe(true);
    expect(suggestSongs('blues', bundledSongs).map((song) => song.id).sort())
      .toEqual(['twelve-bar-blues-a', 'twelve-bar-blues-e']);
  });

  it('rejects a reference song that stores chords', () => {
    expect(validateSong({
      kind: 'reference',
      id: 'chords',
      title: 'Chords',
      artist: 'Someone',
      techniques: ['strumming'],
      chords: ['G', 'C'],
    })).toContain('Song "chords" is a reference and must not store chords.');
  });
});
