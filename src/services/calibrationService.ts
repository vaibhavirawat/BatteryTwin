// calibrationService: lightweight adaptive calibration (a bounded heuristic, NOT machine learning).
//
// Idea: if this phone really drains faster than the default model assumes, scale the model up a little;
// if slower, scale it down a little.
//   ratio      = observed drain (%/h, from real unplugged readings) ÷ reference drain (10 %/h)
//   target     = clamp(ratio, 0.5, 2)
//   proposed   = factor + learningRate × (target − factor)       (move only 20% of the way)
//   step       = clamp(proposed − factor, −0.1, +0.1)            (small, conservative steps)
//   new factor = clamp(factor + step, 0.7, 1.4)                  (hard overall bounds)
// Safety rules: charging readings are never used (computeDischargeTrend skips them), each reading is
// used only once, and nothing changes without ≥3 readings over ≥15 min with a ≥2% drop.
import { CALIBRATION_RULES } from '../constants/energyProfiles';
import type { BatteryObservation, CalibrationState } from '../types';
import { computeDischargeTrend } from './batteryService';

export const DEFAULT_CALIBRATION: CalibrationState = { factor: 1, sessions: 0, lastObservationUsed: null };

export type CalibrationOutcome = {
  state: CalibrationState;
  updated: boolean;
  message: string;
  observedPercentPerHour: number | null;
};

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function calibrate(
  current: CalibrationState,
  observations: BatteryObservation[],
  now: number = Date.now(),
): CalibrationOutcome {
  // Only readings that have not been used before.
  const fresh = observations.filter(
    (obs) => current.lastObservationUsed === null || obs.timestamp > current.lastObservationUsed,
  );
  const trend = computeDischargeTrend(fresh, now);

  if (trend.status !== 'ready') {
    return { state: current, updated: false, message: `Not enough new data: ${trend.reason}.`, observedPercentPerHour: null };
  }

  const rules = CALIBRATION_RULES;
  const target = clamp(trend.percentPerHour / rules.referencePercentPerHour, 0.5, 2);
  const proposed = current.factor + rules.learningRate * (target - current.factor);
  const step = clamp(proposed - current.factor, -rules.maxStepPerUpdate, rules.maxStepPerUpdate);
  const factor = clamp(current.factor + step, rules.minFactor, rules.maxFactor);

  return {
    state: {
      factor,
      sessions: current.sessions + 1,
      lastObservationUsed: fresh[fresh.length - 1].timestamp,
    },
    updated: true,
    message: `Observed ${trend.percentPerHour.toFixed(1)}%/h vs ${rules.referencePercentPerHour}%/h assumed. Factor ${current.factor.toFixed(2)} → ${factor.toFixed(2)}.`,
    observedPercentPerHour: trend.percentPerHour,
  };
}

// ---------- Clearly labelled DEMONSTRATION dataset ----------
// Synthetic readings (NOT from any real phone) used only to show how calibration behaves.
// Three unplugged sessions, each draining about 13–14%/h, separated by a charging reading.
export function buildDemoObservations(start: number = Date.UTC(2026, 11, 1, 9, 0)): BatteryObservation[] {
  const minute = 60 * 1000;
  const sessions = [
    { startPercent: 90, readings: [0, 10, 20, 30] }, // 90 → 83 over 30 min
    { startPercent: 80, readings: [0, 15, 30, 45] }, // 80 → 70 over 45 min
    { startPercent: 70, readings: [0, 20, 40, 60] }, // 70 → 57 over 60 min
  ];
  const drops = [
    [0, 2, 5, 7],
    [0, 3, 7, 10],
    [0, 4, 9, 13],
  ];

  const observations: BatteryObservation[] = [];
  let sessionStart = start;
  sessions.forEach((session, sessionIndex) => {
    session.readings.forEach((offset, readingIndex) => {
      observations.push({
        timestamp: sessionStart + offset * minute,
        batteryPercent: session.startPercent - drops[sessionIndex][readingIndex],
        isCharging: false,
      });
    });
    // A charging reading ends the session, so sessions are never merged.
    const end = sessionStart + session.readings[session.readings.length - 1] * minute;
    observations.push({ timestamp: end + 5 * minute, batteryPercent: 80, isCharging: true });
    sessionStart = end + 3 * 60 * minute;
  });
  return observations;
}

// Replays the demo dataset one session at a time, so the screen can show each calibration step.
export function runCalibrationDemo(): CalibrationOutcome[] {
  const all = buildDemoObservations();
  const outcomes: CalibrationOutcome[] = [];
  let state = DEFAULT_CALIBRATION;
  // Split at charging readings: each chunk = one unplugged session.
  let chunk: BatteryObservation[] = [];
  for (const obs of all) {
    if (obs.isCharging) {
      const outcome = calibrate(state, chunk, chunk[chunk.length - 1].timestamp);
      outcomes.push(outcome);
      state = outcome.state;
      chunk = [];
    } else {
      chunk.push(obs);
    }
  }
  return outcomes;
}