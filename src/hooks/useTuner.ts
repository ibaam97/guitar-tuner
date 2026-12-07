import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { type SharedValue, useSharedValue } from 'react-native-reanimated';

import type { AudioFrame, AudioSource } from '../audio/AudioSource';
import { isMicWindowMuted } from '../audio/micInputGate';
import { playReferenceTone, playTuningReference, REFERENCE_TONE_SECONDS, stopReferenceTone } from '../audio/referenceTone';
import { MIC_SENSITIVITY, type MicSensitivity } from '../dsp/detectionSettings';
import { PitchTracker } from '../dsp/PitchTracker';
import { computeReading, InTuneTrigger, type ReadingConfig, sameDisplay, type TunerReading } from '../music/reading';

const KEEP_AWAKE_TAG = 'tuner';
/** Extra mute after the reference tone to let room echo decay. */
const TONE_TAIL_MS = 250;

export type TunerStatus = 'idle' | 'starting' | 'listening' | 'error';

export interface UseTunerOptions extends ReadingConfig {
  /** Start listening (e.g. once mic permission is granted). */
  enabled: boolean;
  source: AudioSource;
  micSensitivity: MicSensitivity;
  clarityThreshold: number;
}

export interface UseTunerResult {
  status: TunerStatus;
  error: string | null;
  reading: TunerReading | null;
  /** Cents offset for the needle; written per frame, consumed on the UI thread. */
  centsSV: SharedValue<number>;
  /** 1 while a pitch is being tracked, 0 otherwise. */
  activeSV: SharedValue<number>;
  playTone: (frequency: number) => void;
  playTuning: () => void;
  stopPlayback: () => void;
  playback: 'note' | 'tuning' | null;
}

export function useTuner(options: UseTunerOptions): UseTunerResult {
  const { enabled, source, a4, chromatic, strings, lockedString, preferFlats, micSensitivity, clarityThreshold } = options;

  const [status, setStatus] = useState<TunerStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState<TunerReading | null>(null);
  const [playback, setPlayback] = useState<'note' | 'tuning' | null>(null);
  const playbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playbackRequest = useRef(0);
  const centsSV = useSharedValue(0);
  const activeSV = useSharedValue(0);

  const configRef = useRef<ReadingConfig>({ a4, chromatic, strings, lockedString, preferFlats });

  const [tracker] = useState(() => new PitchTracker());
  const trigger = useRef(new InTuneTrigger()).current;
  const muteUntil = useRef(0);
  const lastPublished = useRef({ cents: 0, active: 0, inTune: false });

  const publish = useCallback(
    (next: TunerReading | null) => {
      // Keep the last targets on JS; reading shared values here would synchronise with the UI thread.
      const cents = next ? next.cents : 0;
      const active = next ? 1 : 0;
      const inTune = next?.inTune ?? false;
      if (Math.abs(lastPublished.current.cents - cents) >= 0.1 || lastPublished.current.inTune !== inTune) {
        centsSV.set(cents);
        lastPublished.current.cents = cents;
        lastPublished.current.inTune = inTune;
      }
      if (lastPublished.current.active !== active) {
        activeSV.set(active);
        lastPublished.current.active = active;
      }
      setReading((prev) => (sameDisplay(prev, next) ? prev : next));
    },
    [centsSV, activeSV],
  );

  const clear = useCallback(() => {
    tracker.reset();
    trigger.reset();
    publish(null);
  }, [tracker, trigger, publish]);

  const stopPlayback = useCallback(() => {
    playbackRequest.current += 1;
    if (playbackTimer.current !== null) {
      clearTimeout(playbackTimer.current);
      playbackTimer.current = null;
    }
    stopReferenceTone();
    muteUntil.current = Date.now() + TONE_TAIL_MS;
    setPlayback(null);
    clear();
  }, [clear]);

  // Cancel the old schedule when its targets change or the tuner unmounts.
  useEffect(() => stopPlayback, [strings, a4, chromatic, stopPlayback]);

  const processFrame = useCallback(
    (frame: AudioFrame) => {
      const now = Date.now();
      if (now < muteUntil.current || (frame.timeMs !== undefined && isMicWindowMuted(frame.timeMs))) return;

      const hz = tracker.push(frame.samples, frame.sampleRate, now);
      if (hz === null) {
        trigger.reset();
        publish(null);
        return;
      }

      const next = computeReading(hz, configRef.current);
      if (!next) return;
      if (trigger.update(next.cents, `${next.noteName}${next.octave}`)) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
      }
      publish(next);
    },
    [tracker, trigger, publish],
  );

  const processFrameRef = useRef(processFrame);
  useLayoutEffect(() => {
    processFrameRef.current = processFrame;
  }, [processFrame]);

  // Apply settings on the next audio hop, including while displaying a held reading.
  useLayoutEffect(() => {
    configRef.current = { a4, chromatic, strings, lockedString, preferFlats };
  }, [a4, chromatic, strings, lockedString, preferFlats]);

  useLayoutEffect(() => {
    tracker.configure({ clarityThreshold, rmsThreshold: MIC_SENSITIVITY[micSensitivity].rmsThreshold });
  }, [tracker, clarityThreshold, micSensitivity]);

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;

    const start = async () => {
      setStatus('starting');
      setError(null);
      clear();
      try {
        await source.start(
          (f) => processFrameRef.current(f),
          (msg) => {
            setError(msg);
            setStatus('error');
          },
        );
        if (disposed) return;
        setStatus('listening');
        activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
      } catch (e) {
        if (disposed) return;
        setError(e instanceof Error ? e.message : String(e));
        setStatus('error');
      }
    };

    const stop = async () => {
      stopPlayback();
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
      try {
        await source.stop();
      } finally {
        clear();
        if (!disposed) setStatus('idle');
      }
    };

    const current = AppState.currentState;
    if (current !== 'background' && current !== 'inactive') start();
    // Stop on 'inactive' too (Control Center, incoming call) — not just 'background'.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') start();
      else stop();
    });

    return () => {
      disposed = true;
      sub.remove();
      stop();
    };
  }, [enabled, source, clear, stopPlayback]);

  const startPlayback = useCallback(
    (requestSound: { kind: 'note'; frequency: number } | { kind: 'tuning' }) => {
      stopPlayback();
      if (!enabled || AppState.currentState === 'background' || AppState.currentState === 'inactive') return;
      const request = playbackRequest.current;
      // Gate capture before resuming native audio so the first reference frame cannot leak through.
      muteUntil.current = Infinity;
      setPlayback(requestSound.kind);
      const sound = requestSound.kind === 'tuning'
        ? playTuningReference(strings.map((string) => string.frequency))
        : playReferenceTone(requestSound.frequency).then(() => REFERENCE_TONE_SECONDS + 0.05);
      sound.then(
        (duration) => {
          if (request !== playbackRequest.current) return;
          muteUntil.current = Date.now() + duration * 1000 + TONE_TAIL_MS;
          clear();
          setError(null);
          playbackTimer.current = setTimeout(() => {
            playbackTimer.current = null;
            stopReferenceTone();
            setPlayback(null);
          }, duration * 1000);
        },
        (e) => {
          if (request !== playbackRequest.current) return;
          muteUntil.current = Date.now();
          setPlayback(null);
          setError(e instanceof Error ? e.message : String(e));
        },
      );
    },
    [clear, enabled, stopPlayback, strings],
  );

  const playTone = useCallback((frequency: number) => startPlayback({ kind: 'note', frequency }), [startPlayback]);
  const playTuning = useCallback(() => startPlayback({ kind: 'tuning' }), [startPlayback]);

  return { status, error, reading, centsSV, activeSV, playTone, playTuning, stopPlayback, playback };
}
