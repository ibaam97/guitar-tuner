import { isDevice } from 'expo-device';
import { Platform } from 'react-native';
import { AudioContext, type GainNode, type OscillatorNode } from 'react-native-audio-api';

import { configureAudioSession } from './session';

let context: AudioContext | null = null;
let active: { osc: OscillatorNode; gain: GainNode } | null = null;

export const REFERENCE_TONE_SECONDS = 2;

/**
 * Plays a short plucked-style reference tone. Resolves once playback is scheduled;
 * callers should mute pitch detection for `durationSec` to avoid detecting it.
 */
export async function playReferenceTone(
  frequency: number,
  durationSec: number = REFERENCE_TONE_SECONDS,
): Promise<void> {
  // A simulator audio-service RPC timeout aborts the process inside resume();
  // it cannot be recovered by catching the promise rejection.
  if (Platform.OS === 'ios' && !isDevice) {
    throw new Error('Reference tones are unavailable in the iOS simulator. Use a physical device.');
  }

  configureAudioSession();
  if (!context || context.state === 'closed') context = new AudioContext();
  if (context.state === 'suspended') await context.resume();
  stopReferenceTone();

  const t = context.currentTime;
  const osc = context.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(frequency, t);

  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.6, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + durationSec);

  osc.connect(gain);
  gain.connect(context.destination);
  osc.start(t);
  osc.stop(t + durationSec + 0.05);
  active = { osc, gain };
}

export function stopReferenceTone(): void {
  if (!active) return;
  try {
    active.osc.stop();
  } catch {
    // Already stopped.
  }
  active.gain.disconnect();
  active = null;
}

export async function disposeReferenceTone(): Promise<void> {
  stopReferenceTone();
  if (context && context.state !== 'closed') await context.close();
  context = null;
}
