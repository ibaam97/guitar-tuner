import { isDevice } from 'expo-device';
import { Platform } from 'react-native';
import { AudioContext, type GainNode, type OscillatorNode } from 'react-native-audio-api';

import { clearMicWindows, muteMicWindow } from './micInputGate';
import { configureAudioSession } from './session';

export interface MetronomeBeat {
  index: number;
  count: number;
  subdivisionIndex: number;
  atMs: number;
}

const LOOKAHEAD_SECONDS = 0.12;
const SCHEDULER_INTERVAL_MS = 25;
const CLICK_DURATION_SECONDS = 0.025;
const MIC_MUTE_LEAD_MS = 15;
const MIC_MUTE_TAIL_MS = 45;

// A simulator audio-service RPC timeout aborts the process inside AudioContext.resume(), so the
// simulator keeps beat timing on the JS clock without audible clicks (as the reference tone does).
export const PRACTICE_AUDIO_SUPPORTED = !(Platform.OS === 'ios' && !isDevice);

export class MetronomePlayer {
  constructor(private readonly audible = PRACTICE_AUDIO_SUPPORTED) {}

  private context: AudioContext | null = null;
  private scheduler: ReturnType<typeof setInterval> | null = null;
  private beatTimers = new Set<ReturnType<typeof setTimeout>>();
  private activeNodes = new Set<{ oscillator: OscillatorNode; gain: GainNode }>();
  private nextBeatTime = 0;
  private beatIndex = 0;
  private subdivisionCount = 1;
  private bpm = 60;
  private performanceBaseMs = 0;
  private contextBaseSeconds = 0;
  private onBeat: ((beat: MetronomeBeat) => void) | null = null;
  private generation = 0;
  private toneAtSlot: ((slot: number) => number | null) | undefined;
  private readonly micWindowOwner = {};

  async start(
    bpm: number,
    onBeat: (beat: MetronomeBeat) => void,
    subdivisionsPerBeat = 1,
    /** A frequency plays a guide note; null keeps the usual click. */
    toneAtSlot?: (slot: number) => number | null,
  ): Promise<void> {
    if (!Number.isFinite(bpm) || bpm < 30 || bpm > 300) {
      throw new Error('Metronome tempo must be between 30 and 300 BPM.');
    }
    if (![1, 2, 3].includes(subdivisionsPerBeat)) {
      throw new Error('Metronome subdivision must be quarter, eighth or triplet.');
    }
    this.stop();
    const request = this.generation;
    if (this.audible) {
      configureAudioSession();
      this.context ??= new AudioContext();
      if (this.context.state === 'closed') this.context = new AudioContext();
      if (this.context.state === 'suspended') await this.context.resume();
      if (request !== this.generation) return;
    }
    this.bpm = bpm;
    this.subdivisionCount = subdivisionsPerBeat;
    this.onBeat = onBeat;
    this.toneAtSlot = toneAtSlot;
    this.beatIndex = 0;
    this.performanceBaseMs = performance.now();
    this.contextBaseSeconds = this.clockSeconds();
    this.nextBeatTime = this.contextBaseSeconds + 0.1;
    this.scheduler = setInterval(() => this.scheduleAhead(), SCHEDULER_INTERVAL_MS);
    this.scheduleAhead();
  }

  getNextScheduledBeat(): { atMs: number; scheduledSubdivisionIndex: number } | null {
    if (!this.scheduler) return null;
    return {
      atMs: this.performanceBaseMs + (this.nextBeatTime - this.contextBaseSeconds) * 1000,
      scheduledSubdivisionIndex: this.beatIndex,
    };
  }

  getNextBeatAtMs(): number | null {
    return this.getNextScheduledBeat()?.atMs ?? null;
  }

  get subdivisionsPerBeat(): number {
    return this.subdivisionCount;
  }

  stop(): void {
    this.generation += 1;
    if (this.scheduler !== null) clearInterval(this.scheduler);
    this.scheduler = null;
    for (const timer of this.beatTimers) clearTimeout(timer);
    this.beatTimers.clear();
    this.onBeat = null;
    this.toneAtSlot = undefined;
    clearMicWindows(this.micWindowOwner);
    if (this.activeNodes.size > 0) {
      const now = performance.now();
      muteMicWindow(now, now + MIC_MUTE_TAIL_MS);
    }
    for (const { oscillator, gain } of this.activeNodes) {
      oscillator.onEnded = null;
      oscillator.stop();
      oscillator.disconnect();
      gain.disconnect();
    }
    this.activeNodes.clear();
  }

  private scheduleAhead(): void {
    if (!this.scheduler) return;
    const horizon = this.clockSeconds() + LOOKAHEAD_SECONDS;
    const intervalSeconds = 60 / (this.bpm * this.subdivisionCount);
    while (this.nextBeatTime <= horizon) {
      const currentSubdivision = this.beatIndex++;
      const currentBeat = Math.floor(currentSubdivision / this.subdivisionCount);
      const subdivisionIndex = currentSubdivision % this.subdivisionCount;
      const scheduledTime = this.nextBeatTime;
      const tone = this.toneAtSlot?.(currentSubdivision) ?? null;
      const duration = tone === null ? CLICK_DURATION_SECONDS : Math.min(0.35, intervalSeconds * 0.7);
      this.scheduleSound(scheduledTime, currentBeat % 4 === 0 && subdivisionIndex === 0, tone, duration);
      const atMs = this.performanceBaseMs + (scheduledTime - this.contextBaseSeconds) * 1000;
      muteMicWindow(
        atMs - MIC_MUTE_LEAD_MS,
        atMs + (tone === null ? 0 : duration * 1000) + MIC_MUTE_TAIL_MS,
        this.micWindowOwner,
      );
      const timer = setTimeout(() => {
        this.beatTimers.delete(timer);
        this.onBeat?.({ index: currentBeat % 4, count: currentBeat, subdivisionIndex, atMs });
      }, Math.max(0, atMs - performance.now()));
      this.beatTimers.add(timer);
      this.nextBeatTime += intervalSeconds;
    }
  }

  private clockSeconds(): number {
    return this.audible && this.context ? this.context.currentTime : performance.now() / 1000;
  }

  private scheduleSound(atSeconds: number, accented: boolean, tone: number | null, duration: number): void {
    if (!this.audible || !this.context) return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(tone ?? (accented ? 1760 : 1320), atSeconds);
    gain.gain.setValueAtTime(0.0001, atSeconds);
    gain.gain.exponentialRampToValueAtTime(tone === null ? accented ? 0.34 : 0.22 : 0.45, atSeconds + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, atSeconds + duration);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    const node = { oscillator, gain };
    this.activeNodes.add(node);
    oscillator.onEnded = () => {
      this.activeNodes.delete(node);
      oscillator.disconnect();
      gain.disconnect();
      oscillator.onEnded = null;
    };
    oscillator.start(atSeconds);
    oscillator.stop(atSeconds + duration + 0.01);
  }
}

export const metronomePlayer = new MetronomePlayer();
