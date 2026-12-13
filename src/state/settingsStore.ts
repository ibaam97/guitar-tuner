import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { clampClarity, DEFAULT_MIC_SENSITIVITY, isMicSensitivity, type MicSensitivity } from '../dsp/detectionSettings';
import { DEFAULT_PITCH_OPTIONS } from '../dsp/pitch';
import { type CustomTuning, duplicateName, nextCustomId, restoreCustomTunings, type TuningDraft, validateCustomTuning } from '../music/customTunings';
import { type FretboardLabelMode, isFretboardLabelMode } from '../music/intervals';
import { A4_DEFAULT, clampA4 } from '../music/notes';
import { type CustomTuningId, DEFAULT_TUNING_ID, findTuning, TUNINGS, type TuningId } from '../music/tunings';
import { type AppearanceStyle, type ColorMode, isAppearanceStyle, isColorMode } from '../theme';

type SaveTuningResult = { ok: true; id: CustomTuningId } | { ok: false; error: string };

export interface SettingsState {
  a4: number;
  tuningId: TuningId;
  customTunings: readonly CustomTuning[];
  chromatic: boolean;
  micSensitivity: MicSensitivity;
  clarityThreshold: number;
  appearanceStyle: AppearanceStyle;
  colorMode: ColorMode;
  fretboardLabels: FretboardLabelMode;
  /** Locked physical string index or null for auto-select. Not persisted. */
  lockedString: number | null;
  setA4: (a4: number) => void;
  setTuning: (id: TuningId) => void;
  setChromatic: (chromatic: boolean) => void;
  setMicSensitivity: (sensitivity: MicSensitivity) => void;
  setClarityThreshold: (clarity: number) => void;
  setAppearanceStyle: (style: AppearanceStyle) => void;
  setColorMode: (mode: ColorMode) => void;
  setFretboardLabels: (mode: FretboardLabelMode) => void;
  resetDetectionSettings: () => void;
  toggleLock: (index: number) => void;
  clearLock: () => void;
  saveCustomTuning: (draft: TuningDraft, id?: CustomTuningId) => SaveTuningResult;
  duplicateTuning: (id: TuningId) => SaveTuningResult;
  deleteCustomTuning: (id: CustomTuningId) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      a4: A4_DEFAULT,
      tuningId: DEFAULT_TUNING_ID,
      customTunings: [],
      chromatic: false,
      micSensitivity: DEFAULT_MIC_SENSITIVITY,
      clarityThreshold: DEFAULT_PITCH_OPTIONS.clarityThreshold,
      appearanceStyle: 'studio',
      colorMode: 'system',
      fretboardLabels: 'notes',
      lockedString: null,
      setA4: (a4) => set({ a4: clampA4(Math.round(a4)) }),
      setTuning: (id) => {
        const tuning = findTuning(id, get().customTunings);
        if (!tuning) throw new Error('The selected tuning no longer exists.');
        set({ tuningId: tuning.id, lockedString: null, chromatic: false });
      },
      setChromatic: (chromatic) => set({ chromatic, lockedString: null }),
      setMicSensitivity: (micSensitivity) => set({ micSensitivity }),
      setClarityThreshold: (clarityThreshold) => set({ clarityThreshold: clampClarity(clarityThreshold) }),
      setAppearanceStyle: (appearanceStyle) => set({ appearanceStyle }),
      setColorMode: (colorMode) => set({ colorMode }),
      setFretboardLabels: (fretboardLabels) => set({ fretboardLabels }),
      resetDetectionSettings: () => set({
        micSensitivity: DEFAULT_MIC_SENSITIVITY,
        clarityThreshold: DEFAULT_PITCH_OPTIONS.clarityThreshold,
      }),
      toggleLock: (index) => set((s) => ({ lockedString: s.lockedString === index ? null : index })),
      clearLock: () => set({ lockedString: null }),
      saveCustomTuning: (draft, id) => {
        const { customTunings } = get();
        if (id && !customTunings.some((t) => t.id === id)) {
          return { ok: false, error: 'This custom tuning no longer exists.' };
        }
        const result = validateCustomTuning(draft, [...TUNINGS, ...customTunings.filter((t) => t.id !== id)]);
        if (!result.ok) return result;
        const tuning: CustomTuning = { ...result.value, id: id ?? nextCustomId(customTunings) };
        set({
          customTunings: id ? customTunings.map((t) => t.id === id ? tuning : t) : [...customTunings, tuning],
          tuningId: tuning.id, lockedString: null, chromatic: false,
        });
        return { ok: true, id: tuning.id };
      },
      duplicateTuning: (id) => {
        const state = get();
        const tuning = findTuning(id, state.customTunings);
        if (!tuning) return { ok: false, error: 'The tuning to duplicate no longer exists.' };
        return state.saveCustomTuning({
          name: duplicateName(tuning.name, [...TUNINGS, ...state.customTunings]),
          instrument: tuning.instrument, notes: [...tuning.notes], preferFlats: tuning.preferFlats,
        });
      },
      deleteCustomTuning: (id) => set((s) => ({
        customTunings: s.customTunings.filter((t) => t.id !== id),
        ...(s.tuningId === id ? { tuningId: DEFAULT_TUNING_ID, lockedString: null } : {}),
      })),
    }),
    {
      name: 'guitar-tuner-settings',
      version: 2,
      migrate: (persisted, version) => {
        if (version !== 1) throw new Error(`Unsupported tuner settings version: ${version}`);
        return persisted;
      },
      storage: createJSONStorage(() => AsyncStorage),
      onRehydrateStorage: () => (_state, error) => {
        if (error) console.error('Tuner settings could not be restored.', error);
      },
      partialize: (s) => ({
        a4: s.a4,
        tuningId: s.tuningId,
        customTunings: s.customTunings,
        chromatic: s.chromatic,
        micSensitivity: s.micSensitivity,
        clarityThreshold: s.clarityThreshold,
        appearanceStyle: s.appearanceStyle,
        colorMode: s.colorMode,
        fretboardLabels: s.fretboardLabels,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<SettingsState>;
        if (p.appearanceStyle !== undefined && !isAppearanceStyle(p.appearanceStyle)) {
          console.warn('The saved appearance style was invalid. The default style has been restored.');
        }
        if (p.colorMode !== undefined && !isColorMode(p.colorMode)) {
          console.warn('The saved color mode was invalid. The default color mode has been restored.');
        }
        const customTunings = restoreCustomTunings(p.customTunings, TUNINGS);
        const tuning = typeof p.tuningId === 'string' ? findTuning(p.tuningId, customTunings) : undefined;
        if (p.tuningId && !tuning) console.warn('The saved tuning was unavailable. Standard tuning has been selected.');
        return {
          ...current,
          a4: clampA4(p.a4 ?? current.a4),
          tuningId: tuning?.id ?? DEFAULT_TUNING_ID,
          customTunings,
          appearanceStyle: isAppearanceStyle(p.appearanceStyle) ? p.appearanceStyle : current.appearanceStyle,
          colorMode: isColorMode(p.colorMode) ? p.colorMode : current.colorMode,
          fretboardLabels: isFretboardLabelMode(p.fretboardLabels) ? p.fretboardLabels : current.fretboardLabels,
          chromatic: typeof p.chromatic === 'boolean' ? p.chromatic : current.chromatic,
          micSensitivity: isMicSensitivity(p.micSensitivity) ? p.micSensitivity : DEFAULT_MIC_SENSITIVITY,
          clarityThreshold: clampClarity(
            typeof p.clarityThreshold === 'number' ? p.clarityThreshold : DEFAULT_PITCH_OPTIONS.clarityThreshold,
          ),
        };
      },
    },
  ),
);
