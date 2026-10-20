/** Fixed-size rolling window of the most recent audio samples. */
export class RingBuffer {
  private readonly data: Float32Array;
  private writeIndex = 0;
  private filled = 0;

  constructor(readonly capacity: number) {
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new Error(`RingBuffer capacity must be a positive integer, got ${capacity}`);
    }
    this.data = new Float32Array(capacity);
  }

  get size(): number {
    return this.filled;
  }

  get isFull(): boolean {
    return this.filled === this.capacity;
  }

  push(samples: ArrayLike<number>): void {
    const n = samples.length;
    // Only the last `capacity` samples can survive.
    const start = n > this.capacity ? n - this.capacity : 0;
    for (let i = start; i < n; i++) {
      this.data[this.writeIndex] = samples[i];
      this.writeIndex = (this.writeIndex + 1) % this.capacity;
    }
    this.filled = Math.min(this.capacity, this.filled + (n - start));
  }

  /** Copies the first `size` samples of the window into `out`, oldest→newest, and returns `out`. */
  read(out: Float32Array = new Float32Array(this.capacity)): Float32Array {
    const count = this.filled;
    const startIndex = (this.writeIndex - count + this.capacity) % this.capacity;
    const firstChunk = Math.min(count, this.capacity - startIndex);
    out.set(this.data.subarray(startIndex, startIndex + firstChunk), 0);
    if (firstChunk < count) {
      out.set(this.data.subarray(0, count - firstChunk), firstChunk);
    }
    return out;
  }

  reset(): void {
    this.writeIndex = 0;
    this.filled = 0;
    this.data.fill(0);
  }
}
