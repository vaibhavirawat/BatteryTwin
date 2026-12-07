// storageService: the ONLY file that reads/writes on-device storage (AsyncStorage).
// AsyncStorage stores text, so we save objects as JSON strings.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { BatteryObservation } from '../types';

const STORAGE_KEYS = {
  observations: 'batterytwin:observations',
} as const;

const MAX_OBSERVATIONS = 500; // keeps storage small
const MIN_SAVE_INTERVAL_MS = 5 * 60 * 1000; // save at least every 5 min even if unchanged

export async function loadObservations(): Promise<BatteryObservation[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.observations);
    return raw ? (JSON.parse(raw) as BatteryObservation[]) : [];
  } catch {
    return []; // corrupted or unavailable storage should never crash the app
  }
}

// Save a reading only if something changed (or 5 minutes passed), to avoid flooding storage.
export async function appendObservation(observation: BatteryObservation): Promise<BatteryObservation[]> {
  const existing = await loadObservations();
  const previous = existing[existing.length - 1];

  const isWorthSaving =
    !previous ||
    previous.batteryPercent !== observation.batteryPercent ||
    previous.isCharging !== observation.isCharging ||
    observation.timestamp - previous.timestamp >= MIN_SAVE_INTERVAL_MS;

  if (!isWorthSaving) return existing;

  const updated = [...existing, observation].slice(-MAX_OBSERVATIONS);
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.observations, JSON.stringify(updated));
  } catch {
    // If saving fails we still return the in-memory list so the UI keeps working.
  }
  return updated;
}

export async function clearObservations(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEYS.observations);
}