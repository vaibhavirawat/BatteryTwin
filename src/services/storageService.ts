// storageService: the ONLY file that reads/writes on-device storage (AsyncStorage).
// AsyncStorage stores text, so we save objects as JSON strings.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { BatteryObservation, CalibrationState, SimulationRecord, WorkloadPlan } from '../types';

const STORAGE_KEYS = {
  observations: 'batterytwin:observations',
  planState: 'batterytwin:plan-state',
  history: 'batterytwin:history',
  calibration: 'batterytwin:calibration',
} as const;

const MAX_OBSERVATIONS = 500; // keeps storage small
const MAX_HISTORY = 50;
const MIN_SAVE_INTERVAL_MS = 5 * 60 * 1000; // save at least every 5 min even if unchanged

// Generic helpers: read/write any JSON value, never crash on bad data.
async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback; // corrupted or unavailable storage should never crash the app
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Saving is best-effort; the app keeps working from memory.
  }
}

// ---------- Battery observations (Phase 2) ----------

export async function loadObservations(): Promise<BatteryObservation[]> {
  return readJson<BatteryObservation[]>(STORAGE_KEYS.observations, []);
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
  await writeJson(STORAGE_KEYS.observations, updated);
  return updated;
}

export async function clearObservations(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEYS.observations);
}

// ---------- Plan & preferences (Phase 6) ----------

export type SavedPlanState = { plan: WorkloadPlan; mode: 'live' | 'demo' };

export async function loadPlanState(): Promise<SavedPlanState | null> {
  return readJson<SavedPlanState | null>(STORAGE_KEYS.planState, null);
}

export async function savePlanState(state: SavedPlanState): Promise<void> {
  await writeJson(STORAGE_KEYS.planState, state);
}

// ---------- Simulation history (Phase 6) ----------

export async function loadHistory(): Promise<SimulationRecord[]> {
  return readJson<SimulationRecord[]>(STORAGE_KEYS.history, []);
}

export async function addHistoryRecord(record: SimulationRecord): Promise<SimulationRecord[]> {
  const updated = [record, ...(await loadHistory())].slice(0, MAX_HISTORY); // newest first
  await writeJson(STORAGE_KEYS.history, updated);
  return updated;
}

export async function clearHistory(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEYS.history);
}

// ---------- Calibration (Phase 6) ----------

export async function loadCalibration(): Promise<CalibrationState | null> {
  return readJson<CalibrationState | null>(STORAGE_KEYS.calibration, null);
}

export async function saveCalibration(state: CalibrationState): Promise<void> {
  await writeJson(STORAGE_KEYS.calibration, state);
}