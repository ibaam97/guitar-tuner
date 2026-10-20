export type Waveform = 'sine' | 'saw' | 'square' | 'guitar';

export interface SignalOptions {
  frequency: number;
  sampleRate: number;
  length: number;
  amplitude?: number;
  /** Starting phase in cycles (0–1); lets a streaming generator stay continuous. */
  phase?: number;
  /** Harmonic amplitudes for 'guitar' (index 0 = fundamental). */
  harmonics?: readonly number[];
}

// Rough plucked-string spectrum: strong 2nd/3rd harmonics, as a phone mic hears a low E.
const GUITAR_HARMONICS = [0.5, 1, 0.8, 0.5, 0.35, 0.2, 0.1];

/** Generates a test signal by additive synthesis (band-limited, no aliasing). */
export function generateSignal(waveform: Waveform, opts: SignalOptions): Float32Array {
  const { frequency, sampleRate, length, amplitude = 0.5, phase = 0 } = opts;
  const out = new Float32Array(length);
  const nyquist = sampleRate / 2;

  let partials: [number, number][];
  switch (waveform) {
    case 'sine':
      partials = [[1, 1]];
      break;
    case 'saw':
    case 'square': {
      partials = [];
      for (let k = 1; k * frequency < nyquist && k <= 40; k++) {
        if (waveform === 'square' && k % 2 === 0) continue;
        partials.push([k, 1 / k]);
      }
      break;
    }
    case 'guitar':
      partials = (opts.harmonics ?? GUITAR_HARMONICS).map((a, i) => [i + 1, a] as [number, number]);
      break;
  }

  const norm = partials.reduce((s, [, a]) => s + Math.abs(a), 0) || 1;
  const w = (2 * Math.PI * frequency) / sampleRate;
  const phase0 = 2 * Math.PI * phase;
  for (let i = 0; i < length; i++) {
    let v = 0;
    for (const [k, a] of partials) {
      if (a !== 0 && k * frequency < nyquist) v += a * Math.sin(k * (w * i + phase0));
    }
    out[i] = (amplitude * v) / norm;
  }
  return out;
}

/** Deterministic white noise in [-amplitude, amplitude] (LCG, seeded). */
export function generateNoise(length: number, amplitude = 0.5, seed = 12345): Float32Array {
  const out = new Float32Array(length);
  let state = seed >>> 0;
  for (let i = 0; i < length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    out[i] = ((state / 0xffffffff) * 2 - 1) * amplitude;
  }
  return out;
}
