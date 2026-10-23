import AsyncStorage from '@react-native-async-storage/async-storage';

import { useSettings } from '../settingsStore';
import { getStrings, getTuning, TUNINGS } from '../../music/tunings';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const STORAGE_KEY = 'guitar-tuner-settings';
const defaults = useSettings.getInitialState();

beforeEach(async () => {
  await useSettings.persist.rehydrate();
  await AsyncStorage.clear();
  useSettings.setState(defaults, true);
});

it('defaults to the existing Normal sensitivity and 90% clarity', () => {
  expect(useSettings.getState()).toMatchObject({ micSensitivity: 'normal', clarityThreshold: 0.9 });
});

it('persists both detection options and restores them on rehydration', async () => {
  useSettings.getState().setMicSensitivity('high');
  useSettings.getState().setClarityThreshold(0.85);
  const saved = await AsyncStorage.getItem(STORAGE_KEY);
  expect(saved).not.toBeNull();
  expect(JSON.parse(saved!).state).toMatchObject({ micSensitivity: 'high', clarityThreshold: 0.85 });

  useSettings.setState(defaults, true);
  await AsyncStorage.setItem(STORAGE_KEY, saved!);
  await useSettings.persist.rehydrate();
  expect(useSettings.getState()).toMatchObject({ micSensitivity: 'high', clarityThreshold: 0.85 });
});

it('loads older version-1 settings without losing tuning or changing detection defaults', async () => {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({
    version: 1,
    state: { a4: 442, tuningId: 'dropD', chromatic: true },
  }));
  await useSettings.persist.rehydrate();
  expect(useSettings.getState()).toMatchObject({
    a4: 442,
    tuningId: 'dropD',
    chromatic: true,
    micSensitivity: 'normal',
    clarityThreshold: 0.9,
  });
});

it('clamps and rounds clarity to whole percentages in the supported range', () => {
  const { setClarityThreshold } = useSettings.getState();
  setClarityThreshold(0.1);
  expect(useSettings.getState().clarityThreshold).toBe(0.8);
  setClarityThreshold(1);
  expect(useSettings.getState().clarityThreshold).toBe(0.99);
  setClarityThreshold(0.914);
  expect(useSettings.getState().clarityThreshold).toBe(0.91);
  setClarityThreshold(NaN);
  expect(useSettings.getState().clarityThreshold).toBe(0.9);
});

it.each([
  [{ micSensitivity: 'invalid', clarityThreshold: 'invalid' }, 'normal', 0.9],
  [{ micSensitivity: null, clarityThreshold: null }, 'normal', 0.9],
  [{ micSensitivity: 'low', clarityThreshold: -1 }, 'low', 0.8],
  [{ micSensitivity: 'high', clarityThreshold: 2 }, 'high', 0.99],
] as const)('validates stored detection settings %j', async (state, sensitivity, clarity) => {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, state }));
  await useSettings.persist.rehydrate();
  expect(useSettings.getState()).toMatchObject({ micSensitivity: sensitivity, clarityThreshold: clarity });
});

it('resets only detection settings and leaves the active tuning and lock alone', () => {
  const store = useSettings.getState();
  store.setA4(442);
  store.setTuning('dropD');
  store.toggleLock(0);
  store.setMicSensitivity('high');
  store.setClarityThreshold(0.8);
  store.resetDetectionSettings();
  expect(useSettings.getState()).toMatchObject({
    a4: 442, tuningId: 'dropD', lockedString: 0, micSensitivity: 'normal', clarityThreshold: 0.9,
  });
});

it('does not persist the session string lock when saving detection settings', async () => {
  useSettings.getState().toggleLock(0);
  useSettings.getState().setMicSensitivity('low');
  const saved = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY))!);
  expect(saved.state.micSensitivity).toBe('low');
  expect(saved.state).not.toHaveProperty('lockedString');
});

it('creates, edits, renames and duplicates custom tunings without changing read-only presets', () => {
  const store = useSettings.getState();
  const original = JSON.stringify(TUNINGS);
  store.setMicSensitivity('high');
  store.setClarityThreshold(0.85);
  store.setChromatic(true);
  const copy = store.duplicateTuning('bassFive');
  expect(copy.ok).toBe(true);
  if (!copy.ok) throw new Error(copy.error);
  expect(useSettings.getState()).toMatchObject({
    tuningId: copy.id, chromatic: false, micSensitivity: 'high', clarityThreshold: 0.85,
  });
  store.toggleLock(4);
  const bass = useSettings.getState().customTunings[0];
  expect(bass.name).toBe('Bass Standard (5) copy');
  expect(bass.notes).toHaveLength(5);
  const edited = store.saveCustomTuning({ ...bass, name: 'My five-string', notes: ['C1', 'E1', 'A1', 'D2', 'G2'] }, bass.id);
  expect(edited.ok).toBe(true);
  expect(useSettings.getState().lockedString).toBeNull();
  expect(useSettings.getState().customTunings).toHaveLength(1);
  const second = store.duplicateTuning(bass.id);
  expect(second.ok).toBe(true);
  expect(useSettings.getState().customTunings.map((t) => t.name)).toEqual(['My five-string', 'My five-string copy']);
  expect(JSON.stringify(TUNINGS)).toBe(original);
});

it('rejects duplicate or invalid names without changing the selected tuning or custom list', () => {
  const store = useSettings.getState();
  const initial = useSettings.getState();
  expect(store.saveCustomTuning({ ...getTuning('standard'), name: ' standard ' })).toMatchObject({ ok: false });
  expect(store.saveCustomTuning({ ...getTuning('standard'), name: ' ' })).toMatchObject({ ok: false });
  expect(store.saveCustomTuning({ ...getTuning('standard'), name: 'No such tuning' }, 'custom-99')).toMatchObject({ ok: false });
  expect(useSettings.getState()).toBe(initial);
});

it('deletes an inactive tuning without changing the lock, but falls back safely when deleting the selected tuning', () => {
  const store = useSettings.getState();
  const first = store.duplicateTuning('standard');
  const second = store.duplicateTuning('violinStandard');
  if (!first.ok || !second.ok) throw new Error('Copies should be valid');
  store.toggleLock(3);
  store.deleteCustomTuning(first.id);
  expect(useSettings.getState()).toMatchObject({ tuningId: second.id, lockedString: 3 });
  store.deleteCustomTuning(second.id);
  expect(useSettings.getState()).toMatchObject({ tuningId: 'standard', lockedString: null, customTunings: [] });
});

it('remembers custom notes, instrument and selection using a versioned schema, with A4 recalculation', async () => {
  const store = useSettings.getState();
  const copy = store.duplicateTuning('ukuleleHighG');
  if (!copy.ok) throw new Error(copy.error);
  store.setA4(442);
  store.setMicSensitivity('high');
  const saved = await AsyncStorage.getItem(STORAGE_KEY);
  expect(JSON.parse(saved!).version).toBe(2);
  expect(JSON.parse(saved!).state.customTunings[0]).not.toHaveProperty('frequency');
  useSettings.setState(defaults, true);
  await AsyncStorage.setItem(STORAGE_KEY, saved!);
  await useSettings.persist.rehydrate();
  const restored = useSettings.getState();
  expect(restored).toMatchObject({ tuningId: copy.id, a4: 442, micSensitivity: 'high' });
  const tuning = getTuning(restored.tuningId, restored.customTunings);
  expect(tuning.instrument).toBe('ukulele');
  expect(tuning.notes).toEqual(['G4', 'C4', 'E4', 'A4']);
  expect(getStrings(tuning, restored.a4)[3].frequency).toBeCloseTo(442, 5);
});

it('recovers from a missing saved custom selection and logs the fallback without discarding other settings', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({
    version: 2, state: { tuningId: 'custom-1', customTunings: [], a4: 441, micSensitivity: 'high', clarityThreshold: 0.88 },
  }));
  await useSettings.persist.rehydrate();
  expect(useSettings.getState()).toMatchObject({
    tuningId: 'standard', a4: 441, micSensitivity: 'high', clarityThreshold: 0.88,
  });
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('saved tuning was unavailable'));
  warn.mockRestore();
});

it('persists independent appearance choices without changing tuning, lock or detection', async () => {
  const store = useSettings.getState();
  const result = store.duplicateTuning('bassFive');
  if (!result.ok) throw new Error(result.error);
  store.toggleLock(2);
  store.setMicSensitivity('high');
  store.setA4(442);
  store.setAppearanceStyle('paper');
  store.setColorMode('dark');
  expect(useSettings.getState()).toMatchObject({
    appearanceStyle: 'paper', colorMode: 'dark', tuningId: result.id, lockedString: 2,
    a4: 442, micSensitivity: 'high', clarityThreshold: 0.9,
  });
  const saved = await AsyncStorage.getItem(STORAGE_KEY);
  useSettings.setState(defaults, true);
  await AsyncStorage.setItem(STORAGE_KEY, saved!);
  await useSettings.persist.rehydrate();
  expect(useSettings.getState()).toMatchObject({
    appearanceStyle: 'paper', colorMode: 'dark', tuningId: result.id, a4: 442, micSensitivity: 'high',
  });
});

it('restores pre-appearance settings with defaults and handles invalid saved choices explicitly', async () => {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 2, state: { tuningId: 'dropD', a4: 441 } }));
  await useSettings.persist.rehydrate();
  expect(useSettings.getState()).toMatchObject({
    appearanceStyle: 'studio', colorMode: 'system', tuningId: 'dropD', a4: 441,
  });
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({
    version: 2, state: { appearanceStyle: 'invalid', colorMode: 'invalid', tuningId: 'dropD', a4: 441 },
  }));
  await useSettings.persist.rehydrate();
  expect(useSettings.getState()).toMatchObject({
    appearanceStyle: 'studio', colorMode: 'system', tuningId: 'dropD', a4: 441,
  });
  expect(warn).toHaveBeenCalledTimes(2);
  warn.mockRestore();
});
