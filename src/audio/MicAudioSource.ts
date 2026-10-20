import { AudioManager, AudioRecorder } from 'react-native-audio-api';

import {
  type AudioSource,
  type ErrorListener,
  type FrameListener,
  HOP_SIZE,
  PREFERRED_SAMPLE_RATE,
} from './AudioSource';
import { configureAudioSession } from './session';

/** Streams raw mono PCM from the microphone via react-native-audio-api's AudioRecorder. */
export class MicAudioSource implements AudioSource {
  readonly kind = 'mic' as const;
  private recorder: AudioRecorder | null = null;
  private running = false;
  // Serialises start/stop so rapid AppState flips can't interleave native calls.
  private queue: Promise<void> = Promise.resolve();

  start(onFrame: FrameListener, onError?: ErrorListener): Promise<void> {
    return this.enqueue(async () => {
      if (this.running) return;
      configureAudioSession();
      await AudioManager.setAudioSessionActivity(true);

      const recorder = (this.recorder ??= new AudioRecorder());
      const registered = recorder.onAudioReady(
        { sampleRate: PREFERRED_SAMPLE_RATE, bufferLength: HOP_SIZE, channelCount: 1 },
        ({ buffer }) => {
          onFrame({ samples: buffer.getChannelData(0), sampleRate: buffer.sampleRate });
        },
      );
      if (registered.status === 'error') throw new Error(registered.message);
      if (onError) recorder.onError((e) => onError(e.message));

      const result = await recorder.start();
      if (result.status === 'error') {
        recorder.clearOnAudioReady();
        recorder.clearOnError();
        throw new Error(result.message);
      }
      this.running = true;
    });
  }

  stop(): Promise<void> {
    return this.enqueue(async () => {
      const recorder = this.recorder;
      if (!recorder) return;
      recorder.clearOnAudioReady();
      recorder.clearOnError();
      if (recorder.isRecording()) await recorder.stop();
      this.running = false;
      try {
        await AudioManager.setAudioSessionActivity(false);
      } catch {
        // Deactivation can fail if another player still holds the session; harmless.
      }
    });
  }

  private enqueue(op: () => Promise<void>): Promise<void> {
    const next = this.queue.then(op, op);
    this.queue = next.catch(() => undefined);
    return next;
  }
}
