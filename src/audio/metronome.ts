import { AudioContext, type GainNode, type OscillatorNode } from 'react-native-audio-api';

import { muteMicWindow } from './micInputGate';
import { configureAudioSession } from './session';

export interface MetronomeBeat {
  index: number;
  count: number;
  atMs: number;
}

const LOOKAHEAD_SECONDS = 0.12;
const SCHEDULER_INTERVAL_MS = 25;
const CLICK_DURATION_SECONDS = 0.025;
const MIC_MUTE_LEAD_MS = 25;
const MIC_MUTE_TAIL_MS = 75;

export class MetronomePlayer {
  private context: AudioContext | null = null;
  private scheduler: ReturnType<typeof setInterval> | null = null;
  private beatTimers = new Set<ReturnType<typeof setTimeout>>();
  private activeNodes = new Set<{ oscillator: OscillatorNode; gain: GainNode }>();
  private nextBeatTime = 0;
  private beatIndex = 0;
  private bpm = 60;
  private performanceBaseMs = 0;
  private contextBaseSeconds = 0;
  private onBeat: ((beat: MetronomeBeat) => void) | null = null;
  private generation = 0;

  async start(bpm: number, onBeat: (beat: MetronomeBeat) => void): Promise<void> {
    if (!Number.isFinite(bpm) || bpm < 30 || bpm > 300) {
      throw new Error('Metronome tempo must be between 30 and 300 BPM.');
    }
    this.stop();
    const request = this.generation;
    configureAudioSession();
    this.context ??= new AudioContext();
    if (this.context.state === 'closed') this.context = new AudioContext();
    if (this.context.state === 'suspended') await this.context.resume();
    if (request !== this.generation) return;
    this.bpm = bpm;
    this.onBeat = onBeat;
    this.beatIndex = 0;
    this.performanceBaseMs = performance.now();
    this.contextBaseSeconds = this.context.currentTime;
    this.nextBeatTime = this.contextBaseSeconds + 0.1;
    this.scheduler = setInterval(() => this.scheduleAhead(), SCHEDULER_INTERVAL_MS);
    this.scheduleAhead();
  }

  stop(): void {
    this.generation += 1;
    if (this.scheduler !== null) clearInterval(this.scheduler);
    this.scheduler = null;
    for (const timer of this.beatTimers) clearTimeout(timer);
    this.beatTimers.clear();
    this.onBeat = null;
    for (const { oscillator, gain } of this.activeNodes) {
      oscillator.onEnded = null;
      oscillator.stop();
      oscillator.disconnect();
      gain.disconnect();
    }
    this.activeNodes.clear();
  }

  private scheduleAhead(): void {
    if (!this.context || !this.scheduler) return;
    const horizon = this.context.currentTime + LOOKAHEAD_SECONDS;
    const intervalSeconds = 60 / this.bpm;
    while (this.nextBeatTime <= horizon) {
      const currentBeat = this.beatIndex++;
      const scheduledTime = this.nextBeatTime;
      this.scheduleClick(scheduledTime, currentBeat % 4 === 0);
      const atMs = this.performanceBaseMs + (scheduledTime - this.contextBaseSeconds) * 1000;
      muteMicWindow(atMs - MIC_MUTE_LEAD_MS, atMs + MIC_MUTE_TAIL_MS);
      const timer = setTimeout(() => {
        this.beatTimers.delete(timer);
        this.onBeat?.({ index: currentBeat % 4, count: currentBeat, atMs });
      }, Math.max(0, atMs - performance.now()));
      this.beatTimers.add(timer);
      this.nextBeatTime += intervalSeconds;
    }
  }

  private scheduleClick(atSeconds: number, accented: boolean): void {
    if (!this.context) return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(accented ? 1760 : 1320, atSeconds);
    gain.gain.setValueAtTime(0.0001, atSeconds);
    gain.gain.exponentialRampToValueAtTime(accented ? 0.34 : 0.22, atSeconds + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, atSeconds + CLICK_DURATION_SECONDS);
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
    oscillator.stop(atSeconds + CLICK_DURATION_SECONDS + 0.01);
  }
}

export const metronomePlayer = new MetronomePlayer();
