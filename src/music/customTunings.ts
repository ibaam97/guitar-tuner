import { midiToName, midiToOctave, parseNote } from './notes';
import { type CustomTuningId, getTuning, INSTRUMENTS, type InstrumentId, isInstrumentId, type TuningPreset } from './tunings';

export const CUSTOM_NOTE_MIN = 23; // B0
export const CUSTOM_NOTE_MAX = 76; // E5
export const TUNING_NAME_MAX_LENGTH = 40;
export const STRING_COUNTS = [4, 5, 6, 7, 8] as const;

export interface CustomTuning extends TuningPreset {
  id: CustomTuningId;
}

export interface TuningDraft {
  name: string;
  instrument: InstrumentId;
  notes: readonly string[];
  preferFlats?: boolean;
}

export type TuningValidation =
  | { ok: true; value: TuningDraft }
  | { ok: false; error: string };

export function formatNote(midi: number, preferFlats = false): string {
  return `${midiToName(midi, preferFlats)}${midiToOctave(midi)}`;
}

export function standardForCount(count: number, instrument: InstrumentId = 'guitar'): readonly string[] {
  if (instrument === 'guitar' && count === 7) return getTuning('sevenStandard').notes;
  if (instrument === 'guitar' && count === 8) return getTuning('eightStandard').notes;
  if (instrument === 'bass' && count === 5) return getTuning('bassFive').notes;
  if (instrument === 'bass' && count === 6) return getTuning('bassSix').notes;
  const notes = INSTRUMENTS.find((item) => item.id === instrument)!.standard;
  return Array.from({ length: count }, (_, index) => notes[Math.min(index, notes.length - 1)]);
}

export function validateCustomTuning(draft: TuningDraft, existing: readonly TuningPreset[]): TuningValidation {
  const name = draft.name.trim();
  if (!name) return { ok: false, error: 'Enter a tuning name.' };
  if (name.length > TUNING_NAME_MAX_LENGTH) {
    return { ok: false, error: `Use at most ${TUNING_NAME_MAX_LENGTH} characters for the name.` };
  }
  if (existing.some((t) => t.name.trim().toLowerCase() === name.toLowerCase())) {
    return { ok: false, error: 'That tuning name is already in use. Choose a unique name.' };
  }
  if (!STRING_COUNTS.some((count) => count === draft.notes.length)) {
    return { ok: false, error: 'Choose between 4 and 8 strings.' };
  }
  if (!isInstrumentId(draft.instrument)) return { ok: false, error: 'Choose an instrument.' };
  const notes: string[] = [];
  for (const [index, note] of draft.notes.entries()) {
    const stringNumber = draft.notes.length - index;
    if (!/^[A-Ga-g][#♯b♭]?[0-5]$/.test(note)) {
      return { ok: false, error: `Set a note and octave for string ${stringNumber} (for example C#2).` };
    }
    const midi = parseNote(note);
    if (midi < CUSTOM_NOTE_MIN || midi > CUSTOM_NOTE_MAX) {
      return { ok: false, error: `String ${stringNumber} must be between B0 and E5.` };
    }
    notes.push(formatNote(midi, draft.preferFlats));
  }
  return { ok: true, value: { name, instrument: draft.instrument, notes, preferFlats: draft.preferFlats ?? false } };
}

export function tensionWarnings(notes: readonly string[], instrument: InstrumentId = 'guitar'): string[] {
  const standard = standardForCount(notes.length, instrument);
  return notes.flatMap((note, index) => {
    const distance = parseNote(note) - parseNote(standard[index]);
    return Math.abs(distance) > 3
      ? [`${instrument === 'mandolin' ? 'Course' : 'String'} ${notes.length - index} is ${Math.abs(distance)} semitones ${distance > 0 ? 'above' : 'below'} standard (${standard[index]}).`]
      : [];
  });
}

export function nextCustomId(tunings: readonly CustomTuning[]): CustomTuningId {
  let suffix = 1;
  while (tunings.some((t) => t.id === `custom-${suffix}`)) suffix++;
  return `custom-${suffix}`;
}

export function duplicateName(name: string, tunings: readonly TuningPreset[]): string {
  let suffix = 1;
  let candidate: string;
  do {
    const ending = suffix === 1 ? ' copy' : ` copy ${suffix}`;
    candidate = `${name.slice(0, TUNING_NAME_MAX_LENGTH - ending.length)}${ending}`;
    suffix++;
  } while (tunings.some((t) => t.name.toLowerCase() === candidate.toLowerCase()));
  return candidate;
}

export function restoreCustomTunings(stored: unknown, builtIns: readonly TuningPreset[]): CustomTuning[] {
  if (stored === undefined) return [];
  if (!Array.isArray(stored)) {
    console.warn('Custom tunings could not be restored: expected a list.');
    return [];
  }
  const restored: CustomTuning[] = [];
  for (const item of stored) {
    if (
      typeof item !== 'object' || item === null ||
      !('id' in item) || typeof item.id !== 'string' || !/^custom-[1-9]\d*$/.test(item.id) ||
      !('name' in item) || typeof item.name !== 'string' ||
      !('instrument' in item) || !isInstrumentId(item.instrument) ||
      !('notes' in item) || !Array.isArray(item.notes) || !item.notes.every((note: unknown) => typeof note === 'string') ||
      ('preferFlats' in item && typeof item.preferFlats !== 'boolean') ||
      restored.some((t) => t.id === item.id)
    ) {
      console.warn('A saved custom tuning was skipped because its format or identifier is invalid.');
      continue;
    }
    const result = validateCustomTuning({
      name: item.name, instrument: item.instrument, notes: item.notes, preferFlats: 'preferFlats' in item ? item.preferFlats : false,
    }, [...builtIns, ...restored]);
    if (!result.ok) {
      console.warn(`A saved custom tuning was skipped: ${result.error}`);
      continue;
    }
    restored.push({ id: item.id as CustomTuningId, ...result.value });
  }
  return restored;
}
