import { midiToFrequency, midiToName, midiToOctave, parseNote } from './notes';

export const INSTRUMENTS = [
  { id: 'guitar', name: 'Guitar', standard: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  { id: 'bass', name: 'Bass', standard: ['E1', 'A1', 'D2', 'G2'] },
  { id: 'ukulele', name: 'Ukulele', standard: ['G4', 'C4', 'E4', 'A4'] },
  { id: 'violin', name: 'Violin', standard: ['G3', 'D4', 'A4', 'E5'] },
  { id: 'viola', name: 'Viola', standard: ['C3', 'G3', 'D4', 'A4'] },
  { id: 'cello', name: 'Cello', standard: ['C2', 'G2', 'D3', 'A3'] },
  { id: 'mandolin', name: 'Mandolin', standard: ['G3', 'D4', 'A4', 'E5'] },
  { id: 'banjo', name: 'Banjo', standard: ['G4', 'D3', 'G3', 'B3', 'D4'] },
] as const;
export type InstrumentId = typeof INSTRUMENTS[number]['id'];

export function isInstrumentId(value: unknown): value is InstrumentId {
  return INSTRUMENTS.some((instrument) => instrument.id === value);
}

export function instrumentName(id: InstrumentId): string {
  return INSTRUMENTS.find((instrument) => instrument.id === id)!.name;
}

export type BuiltInTuningId =
  | 'standard' | 'dropD' | 'dadgad' | 'openG' | 'openD' | 'halfStepDown'
  | 'dropC' | 'dropCSharp' | 'dropB' | 'dStandard' | 'cSharpStandard' | 'cStandard'
  | 'doubleDropD' | 'openC' | 'openE' | 'openA' | 'bassStandard' | 'bassFive'
  | 'sevenStandard' | 'eightStandard' | 'bassSix' | 'ukuleleHighG' | 'ukuleleLowG'
  | 'ukuleleBaritone' | 'violinStandard' | 'violaStandard' | 'celloStandard'
  | 'mandolinStandard' | 'banjoOpenG' | 'banjoDoubleC' | 'banjoSawmill';
export type CustomTuningId = `custom-${number}`;
export type TuningId = BuiltInTuningId | CustomTuningId;

export interface TuningPreset {
  id: TuningId;
  name: string;
  instrument: InstrumentId;
  /** Physical string order; re-entrant tunings retain their drone/high string position. */
  notes: readonly string[];
  preferFlats?: boolean;
}

export const TUNINGS: readonly TuningPreset[] = [
  { id: 'standard', name: 'Standard', instrument: 'guitar', notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  { id: 'dropD', name: 'Drop D', instrument: 'guitar', notes: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  { id: 'dadgad', name: 'DADGAD', instrument: 'guitar', notes: ['D2', 'A2', 'D3', 'G3', 'A3', 'D4'] },
  { id: 'openG', name: 'Open G', instrument: 'guitar', notes: ['D2', 'G2', 'D3', 'G3', 'B3', 'D4'] },
  { id: 'openD', name: 'Open D', instrument: 'guitar', notes: ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4'] },
  {
    id: 'halfStepDown',
    name: 'Half-step down',
    instrument: 'guitar',
    notes: ['Eb2', 'Ab2', 'Db3', 'Gb3', 'Bb3', 'Eb4'],
    preferFlats: true,
  },
  { id: 'dropC', name: 'Drop C', instrument: 'guitar', notes: ['C2', 'G2', 'C3', 'F3', 'A3', 'D4'] },
  { id: 'dropCSharp', name: 'Drop C#', instrument: 'guitar', notes: ['C#2', 'G#2', 'C#3', 'F#3', 'A#3', 'D#4'] },
  { id: 'dropB', name: 'Drop B', instrument: 'guitar', notes: ['B1', 'F#2', 'B2', 'E3', 'G#3', 'C#4'] },
  { id: 'dStandard', name: 'Full-step down (D Standard)', instrument: 'guitar', notes: ['D2', 'G2', 'C3', 'F3', 'A3', 'D4'] },
  { id: 'cSharpStandard', name: 'C# Standard', instrument: 'guitar', notes: ['C#2', 'F#2', 'B2', 'E3', 'G#3', 'C#4'] },
  { id: 'cStandard', name: 'C Standard', instrument: 'guitar', notes: ['C2', 'F2', 'Bb2', 'Eb3', 'G3', 'C4'], preferFlats: true },
  { id: 'doubleDropD', name: 'Double Drop D', instrument: 'guitar', notes: ['D2', 'A2', 'D3', 'G3', 'B3', 'D4'] },
  { id: 'openC', name: 'Open C', instrument: 'guitar', notes: ['C2', 'G2', 'C3', 'G3', 'C4', 'E4'] },
  { id: 'openE', name: 'Open E', instrument: 'guitar', notes: ['E2', 'B2', 'E3', 'G#3', 'B3', 'E4'] },
  { id: 'openA', name: 'Open A', instrument: 'guitar', notes: ['E2', 'A2', 'E3', 'A3', 'C#4', 'E4'] },
  { id: 'bassStandard', name: 'Bass Standard (4)', instrument: 'bass', notes: ['E1', 'A1', 'D2', 'G2'] },
  { id: 'bassFive', name: 'Bass Standard (5)', instrument: 'bass', notes: ['B0', 'E1', 'A1', 'D2', 'G2'] },
  { id: 'sevenStandard', name: '7-string Standard', instrument: 'guitar', notes: ['B1', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  { id: 'eightStandard', name: '8-string Standard', instrument: 'guitar', notes: ['F#1', 'B1', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  { id: 'bassSix', name: 'Bass Standard (6)', instrument: 'bass', notes: ['B0', 'E1', 'A1', 'D2', 'G2', 'C3'] },
  { id: 'ukuleleHighG', name: 'Ukulele High G', instrument: 'ukulele', notes: ['G4', 'C4', 'E4', 'A4'] },
  { id: 'ukuleleLowG', name: 'Ukulele Low G', instrument: 'ukulele', notes: ['G3', 'C4', 'E4', 'A4'] },
  { id: 'ukuleleBaritone', name: 'Baritone Ukulele', instrument: 'ukulele', notes: ['D3', 'G3', 'B3', 'E4'] },
  { id: 'violinStandard', name: 'Violin Standard', instrument: 'violin', notes: ['G3', 'D4', 'A4', 'E5'] },
  { id: 'violaStandard', name: 'Viola Standard', instrument: 'viola', notes: ['C3', 'G3', 'D4', 'A4'] },
  { id: 'celloStandard', name: 'Cello Standard', instrument: 'cello', notes: ['C2', 'G2', 'D3', 'A3'] },
  { id: 'mandolinStandard', name: 'Mandolin Standard', instrument: 'mandolin', notes: ['G3', 'D4', 'A4', 'E5'] },
  { id: 'banjoOpenG', name: 'Banjo Open G', instrument: 'banjo', notes: ['G4', 'D3', 'G3', 'B3', 'D4'] },
  { id: 'banjoDoubleC', name: 'Banjo Double C', instrument: 'banjo', notes: ['G4', 'C3', 'G3', 'C4', 'D4'] },
  { id: 'banjoSawmill', name: 'Banjo Sawmill', instrument: 'banjo', notes: ['G4', 'D3', 'G3', 'C4', 'D4'] },
];

export const DEFAULT_TUNING_ID: TuningId = 'standard';

export interface GuitarString {
  /** Zero-based index, ordered lowest to highest. */
  index: number;
  /** Conventional string number: string count (low) ... 1 (high). */
  stringNumber: number;
  midi: number;
  name: string;
  octave: number;
  frequency: number;
}

export function findTuning(id: string, customTunings: readonly TuningPreset[] = []): TuningPreset | undefined {
  return TUNINGS.find((t) => t.id === id) ?? customTunings.find((t) => t.id === id);
}

export function getTuning(id: string, customTunings: readonly TuningPreset[] = []): TuningPreset {
  return findTuning(id, customTunings) ?? TUNINGS[0];
}

export function getStrings(tuning: TuningPreset, a4: number): GuitarString[] {
  return tuning.notes.map((note, index) => {
    const midi = parseNote(note);
    return {
      index,
      stringNumber: tuning.notes.length - index,
      midi,
      name: midiToName(midi, tuning.preferFlats),
      octave: midiToOctave(midi),
      frequency: midiToFrequency(midi, a4),
    };
  });
}
