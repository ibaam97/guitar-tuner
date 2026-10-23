import { isDevice } from 'expo-device';
import { Platform } from 'react-native';
import { AudioContext, type GainNode, type OscillatorNode } from 'react-native-audio-api';

import { configureAudioSession } from './session';
import { type ReferenceNote, tuningPlayback } from './tuningPlayback';

let context: AudioContext | null = null;
const active = new Set<{ osc: OscillatorNode; gain: GainNode }>();
let generation = 0;

export const REFERENCE_TONE_SECONDS = 2;

/**
 * Plays a short plucked-style reference tone. Resolves once playback is scheduled;
 * callers should mute pitch detection for `durationSec` to avoid detecting it.
 */
export async function playReferenceTone(
  frequency: number,
  durationSec: number = REFERENCE_TONE_SECONDS,
): Promise<void> {
  if (!Number.isFinite(frequency) || frequency <= 0 || !Number.isFinite(durationSec) || durationSec < 0.05) {
    throw new Error('A reference tone needs a positive frequency and at least 0.05 seconds of playback.');
  }
  await playNotes([{ frequency, startSeconds: 0, durationSeconds: durationSec, gain: 0.6 }]);
}

/** Schedules every target in physical order, then a level-normalized chord. */
export async function playTuningReference(frequencies: readonly number[]): Promise<number> {
  const plan = tuningPlayback(frequencies);
  await playNotes(plan.notes);
  return plan.durationSeconds;
}

async function playNotes(notes: readonly ReferenceNote[]): Promise<void> {
  // A simulator audio-service RPC timeout aborts the process inside resume();
  // it cannot be recovered by catching the promise rejection.
  if (Platform.OS === 'ios' && !isDevice) {
    throw new Error('Reference tones are unavailable in the iOS simulator. Use a physical device.');
  }

  stopReferenceTone();
  const request = generation;
  configureAudioSession();
  if (!context || context.state === 'closed') context = new AudioContext();
  const current = context;
  if (current.state === 'suspended') await current.resume();
  // Stop/background or a newer playback request can arrive while resume is pending.
  if (request !== generation) return;
  const start = current.currentTime;
  try {
    for (const note of notes) {
      const t = start + note.startSeconds;
      const osc = current.createOscillator();
      const gain = current.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.frequency, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(note.gain, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + note.durationSeconds);
      osc.connect(gain);
      gain.connect(current.destination);
      const voice = { osc, gain };
      osc.onEnded = () => {
        active.delete(voice);
        osc.disconnect();
        gain.disconnect();
        osc.onEnded = null;
      };
      osc.start(t);
      active.add(voice);
      osc.stop(t + note.durationSeconds + 0.05);
    }
  } catch (error) {
    stopReferenceTone();
    throw error;
  }
}

export function stopReferenceTone(): void {
  generation += 1;
  for (const { osc, gain } of active) {
    osc.onEnded = null;
    osc.stop();
    osc.disconnect();
    gain.disconnect();
  }
  active.clear();
}

export async function disposeReferenceTone(): Promise<void> {
  stopReferenceTone();
  if (context && context.state !== 'closed') await context.close();
  context = null;
}
