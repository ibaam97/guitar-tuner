import songData from '../../assets/practice/songs.json';
import type { NoteSequenceDrill } from './types';
import { isDrillSpec } from './validation';

export const SONG_TECHNIQUES = [
  'open-chords',
  'strumming',
  'melody',
  'travis-picking',
  'fingerstyle',
  'arpeggios',
  'pentatonic',
  'major-scale',
  'blues',
  'caged',
] as const;
export type SongTechnique = typeof SONG_TECHNIQUES[number];

export interface BundledSong {
  kind: 'bundled';
  id: string;
  title: string;
  /** Composer or "Traditional"; only public-domain melodies are bundled. */
  source: string;
  techniques: SongTechnique[];
  reviewed: false;
  bpm: number;
  sequence: NoteSequenceDrill;
}

/** A pointer to a song the user learns elsewhere. No tabs, notation, chords or lyrics are stored. */
export interface ReferenceSong {
  kind: 'reference';
  id: string;
  title: string;
  artist: string;
  techniques: SongTechnique[];
  url?: string;
}

export interface UserSong {
  kind: 'user';
  id: string;
  title: string;
  url?: string;
  durationSeconds: number;
  techniques: SongTechnique[];
}

export type Song = BundledSong | ReferenceSong | UserSong;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

export function isSongTechnique(value: unknown): value is SongTechnique {
  return SONG_TECHNIQUES.includes(value as SongTechnique);
}

function hasTechniques(value: Record<string, unknown>): boolean {
  return Array.isArray(value.techniques) && value.techniques.length > 0 && value.techniques.every(isSongTechnique);
}

export function isHttpUrl(value: unknown): value is string {
  return typeof value === 'string' && /^https:\/\/[^\s]+$/.test(value);
}

export function validateSong(value: unknown): string[] {
  if (!isRecord(value)) return ['Song must be an object.'];
  const label = isText(value.id) ? `Song "${value.id}"` : 'Song';
  const errors: string[] = [];
  if (!isText(value.id) || !/^[a-z0-9-]+$/.test(value.id)) errors.push(`${label} needs a lowercase id.`);
  if (!isText(value.title)) errors.push(`${label} needs a title.`);
  if (!hasTechniques(value)) errors.push(`${label} needs known technique tags.`);
  if (value.url !== undefined && !isHttpUrl(value.url)) errors.push(`${label} url must be https.`);
  if (value.kind === 'bundled') {
    if (!isText(value.source)) errors.push(`${label} needs a public-domain source.`);
    if (value.reviewed !== false) errors.push(`${label} must be marked reviewed: false.`);
    if (typeof value.bpm !== 'number' || value.bpm <= 0 || value.bpm > 300) errors.push(`${label} bpm is invalid.`);
    if (!isRecord(value.sequence) || value.sequence.type !== 'noteSequence' || !isDrillSpec(value.sequence)) {
      errors.push(`${label} sequence must be a valid noteSequence drill.`);
    }
  } else if (value.kind === 'reference') {
    if (!isText(value.artist)) errors.push(`${label} needs an artist.`);
    for (const field of ['sequence', 'notes', 'tab', 'chords', 'lyrics']) {
      if (field in value) errors.push(`${label} is a reference and must not store ${field}.`);
    }
  } else if (value.kind === 'user') {
    if (typeof value.durationSeconds !== 'number' || value.durationSeconds <= 0) {
      errors.push(`${label} needs a positive duration.`);
    }
  } else {
    errors.push(`${label} kind must be bundled, reference or user.`);
  }
  return errors;
}

export function loadSongs(source: unknown): (BundledSong | ReferenceSong)[] {
  if (!isRecord(source) || source.version !== 1 || !Array.isArray(source.songs)) {
    throw new Error('songs.json must have version 1 and a songs array.');
  }
  const ids = new Set<string>();
  return source.songs.map((song) => {
    const errors = validateSong(song);
    if (isRecord(song) && song.kind === 'user') errors.push('songs.json cannot contain user songs.');
    if (isRecord(song) && typeof song.id === 'string') {
      if (ids.has(song.id)) errors.push(`Duplicate song id "${song.id}".`);
      ids.add(song.id);
    }
    if (errors.length > 0) throw new Error(`Invalid song: ${errors.join(' ')}`);
    return song as BundledSong | ReferenceSong;
  });
}

export const bundledSongs = loadSongs(songData);

/** Songs tagged with a technique, bundled melodies first, then the user's own, then references. */
export function suggestSongs(technique: string, songs: readonly Song[]): Song[] {
  const order: Record<Song['kind'], number> = { bundled: 0, user: 1, reference: 2 };
  return songs
    .filter((song) => song.techniques.some((tag) => tag === technique))
    .sort((left, right) => order[left.kind] - order[right.kind] || left.title.localeCompare(right.title));
}
