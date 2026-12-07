import AsyncStorage from '@react-native-async-storage/async-storage';

import { DEFAULT_CALIBRATION, parseCalibration, type AudioCalibration } from './calibration';

export const CALIBRATION_STORAGE_KEY = 'guitar-practice-audio-calibration';

export async function loadCalibration(): Promise<AudioCalibration> {
  const raw = await AsyncStorage.getItem(CALIBRATION_STORAGE_KEY);
  if (raw === null) return DEFAULT_CALIBRATION;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error('Saved practice calibration is not valid JSON.', { cause: error });
  }
  return parseCalibration(parsed);
}

export async function saveCalibration(value: AudioCalibration): Promise<void> {
  const checked = parseCalibration(value);
  await AsyncStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(checked));
}
