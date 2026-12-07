import type { AudioSource, ErrorListener, FrameListener } from './AudioSource';

export class SharedAudioSource implements AudioSource {
  readonly kind: AudioSource['kind'];
  private readonly subscribers = new Set<FrameListener>();
  private primaryListener: FrameListener | null = null;
  private running = false;
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly source: AudioSource) {
    this.kind = source.kind;
  }

  subscribe(listener: FrameListener): () => void {
    this.subscribers.add(listener);
    return () => this.subscribers.delete(listener);
  }

  start(onFrame: FrameListener, onError?: ErrorListener): Promise<void> {
    return this.enqueue(async () => {
      this.primaryListener = onFrame;
      if (this.running) return;
      await this.source.start(
        (frame) => {
          const timedFrame = frame.timeMs === undefined
            ? { ...frame, timeMs: performance.now() }
            : frame;
          this.primaryListener?.(timedFrame);
          for (const listener of this.subscribers) {
            try {
              listener(timedFrame);
            } catch (error) {
              console.error('A shared audio listener failed to process a frame.', error);
            }
          }
        },
        onError,
      );
      this.running = true;
    });
  }

  stop(): Promise<void> {
    return this.enqueue(async () => {
      this.primaryListener = null;
      if (!this.running) return;
      await this.source.stop();
      this.running = false;
    });
  }

  private enqueue(operation: () => Promise<void>): Promise<void> {
    const next = this.queue.then(operation, operation);
    this.queue = next.catch(() => undefined);
    return next;
  }
}
