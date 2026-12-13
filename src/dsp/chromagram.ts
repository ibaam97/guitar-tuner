import { midiToFrequency } from '../music/notes';
import { rms } from './rms';

export const CHORD_WINDOW_SIZE = 8192;
const MIN_MIDI = 28;
const MAX_MIDI = 88;

export interface ChordMatch {
  clean: boolean;
  confidenceLow: boolean;
  similarity: number;
  missingPitchClasses: number[];
  chroma: number[];
}

export interface ChordMatchOptions {
  minimumSimilarity: number;
  minimumPitchRatio: number;
  minimumRms: number;
}

export const DEFAULT_CHORD_MATCH_OPTIONS: ChordMatchOptions = {
  minimumSimilarity: 0.62,
  minimumPitchRatio: 0.12,
  minimumRms: 0.003,
};

function isPowerOfTwo(value: number): boolean {
  return value > 0 && (value & (value - 1)) === 0;
}

function fft(real: Float64Array, imaginary: Float64Array): void {
  const size = real.length;
  for (let i = 1, j = 0; i < size; i += 1) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imaginary[i], imaginary[j]] = [imaginary[j], imaginary[i]];
    }
  }

  for (let length = 2; length <= size; length <<= 1) {
    const angle = (-2 * Math.PI) / length;
    const stepReal = Math.cos(angle);
    const stepImaginary = Math.sin(angle);
    for (let start = 0; start < size; start += length) {
      let twiddleReal = 1;
      let twiddleImaginary = 0;
      const half = length >> 1;
      for (let offset = 0; offset < half; offset += 1) {
        const even = start + offset;
        const odd = even + half;
        const oddReal = real[odd] * twiddleReal - imaginary[odd] * twiddleImaginary;
        const oddImaginary = real[odd] * twiddleImaginary + imaginary[odd] * twiddleReal;
        real[odd] = real[even] - oddReal;
        imaginary[odd] = imaginary[even] - oddImaginary;
        real[even] += oddReal;
        imaginary[even] += oddImaginary;
        const nextTwiddleReal = twiddleReal * stepReal - twiddleImaginary * stepImaginary;
        twiddleImaginary = twiddleReal * stepImaginary + twiddleImaginary * stepReal;
        twiddleReal = nextTwiddleReal;
      }
    }
  }
}

/** Hann-windowed FFT chroma with lower partials suppressing their higher harmonics. */
export function computeChromagram(samples: Float32Array, sampleRate: number): number[] {
  if (samples.length !== CHORD_WINDOW_SIZE || !isPowerOfTwo(samples.length)) {
    throw new Error(`Chord analysis requires exactly ${CHORD_WINDOW_SIZE} samples.`);
  }
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new Error('Chord analysis requires a positive finite sample rate.');
  }

  const real = new Float64Array(CHORD_WINDOW_SIZE);
  const imaginary = new Float64Array(CHORD_WINDOW_SIZE);
  for (let i = 0; i < samples.length; i += 1) {
    const hann = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (samples.length - 1));
    real[i] = samples[i] * hann;
  }
  fft(real, imaginary);

  const magnitudes = new Float64Array(CHORD_WINDOW_SIZE / 2);
  for (let bin = 1; bin < magnitudes.length; bin += 1) {
    magnitudes[bin] = Math.hypot(real[bin], imaginary[bin]);
  }

  const chroma = new Array<number>(12).fill(0);
  for (let bin = 1; bin < magnitudes.length; bin += 1) {
    const frequency = (bin * sampleRate) / CHORD_WINDOW_SIZE;
    if (frequency < 45 || frequency > 1500) continue;

    let harmonicEnergy = 0;
    for (let harmonic = 2; harmonic <= 5; harmonic += 1) {
      const lowerBin = Math.round(bin / harmonic);
      if (lowerBin > 0) harmonicEnergy = Math.max(harmonicEnergy, magnitudes[lowerBin] / harmonic);
    }
    const magnitude = Math.max(0, magnitudes[bin] - harmonicEnergy);
    if (magnitude === 0) continue;

    const midi = Math.round(69 + 12 * Math.log2(frequency / 440));
    if (midi < MIN_MIDI || midi > MAX_MIDI) continue;
    chroma[midi % 12] += magnitude;
  }
  return chroma;
}

export function matchChord(
  samples: Float32Array,
  sampleRate: number,
  expectedMidiNotes: readonly number[],
  options: ChordMatchOptions = DEFAULT_CHORD_MATCH_OPTIONS,
): ChordMatch {
  if (expectedMidiNotes.length === 0 || expectedMidiNotes.some((note) => !Number.isInteger(note))) {
    throw new Error('Chord matching requires one or more integer MIDI notes.');
  }
  const chroma = computeChromagram(samples, sampleRate);
  const expectedPitchClasses = [...new Set(expectedMidiNotes.map((note) => ((note % 12) + 12) % 12))];
  const total = chroma.reduce((sum, value) => sum + value, 0);
  const maximum = Math.max(...chroma);
  const confidenceLow = rms(samples) < options.minimumRms || maximum === 0;
  const missingPitchClasses = expectedPitchClasses.filter(
    (pitchClass) => chroma[pitchClass] < maximum * options.minimumPitchRatio,
  );
  const similarity = total === 0
    ? 0
    : expectedPitchClasses.reduce((sum, pitchClass) => sum + chroma[pitchClass], 0) / total;
  return {
    clean: !confidenceLow
      && missingPitchClasses.length === 0
      && similarity >= options.minimumSimilarity,
    confidenceLow,
    similarity,
    missingPitchClasses,
    chroma,
  };
}

export function chordPitchClasses(notes: readonly number[]): number[] {
  return [...new Set(notes.map((note) => ((note % 12) + 12) % 12))];
}

export function expectedChordFrequencies(notes: readonly number[], a4 = 440): number[] {
  return notes.map((note) => midiToFrequency(note, a4));
}
