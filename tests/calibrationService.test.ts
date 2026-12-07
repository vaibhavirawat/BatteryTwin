// Unit tests for adaptive calibration and history helpers.
import { describe, expect, it } from '@jest/globals';
import { CALIBRATION_RULES } from '../src/constants/energyProfiles';
import { buildDemoObservations, calibrate, DEFAULT_CALIBRATION, runCalibrationDemo } from '../src/services/calibrationService';
import { mostFrequentActivities } from '../src/services/historyService';
import type { BatteryObservation, SimulationRecord } from '../src/types';

const MINUTE = 60 * 1000;
const reading = (minute: number, batteryPercent: number, isCharging = false): BatteryObservation => ({
  timestamp: minute * MINUTE,
  batteryPercent,
  isCharging,
});

describe('calibrate', () => {
  it('does nothing with too few readings', () => {
    const outcome = calibrate(DEFAULT_CALIBRATION, [reading(0, 80), reading(10, 79)], 10 * MINUTE);
    expect(outcome.updated).toBe(false);
    expect(outcome.state).toEqual(DEFAULT_CALIBRATION);
  });

  it('ignores charging readings', () => {
    const charging = [reading(0, 50, true), reading(20, 60, true), reading(40, 70, true)];
    expect(calibrate(DEFAULT_CALIBRATION, charging, 40 * MINUTE).updated).toBe(false);
  });

  it('moves the factor up in a small, bounded step when the phone drains faster than assumed', () => {
    // 80 -> 70 over 30 min = 20 %/h, i.e. 2x the 10 %/h reference.
    const outcome = calibrate(DEFAULT_CALIBRATION, [reading(0, 80), reading(15, 75), reading(30, 70)], 30 * MINUTE);
    expect(outcome.updated).toBe(true);
    // 1 + 0.2 × (2 − 1) = 1.2, but one step is capped at +0.1 -> 1.1
    expect(outcome.state.factor).toBeCloseTo(1 + CALIBRATION_RULES.maxStepPerUpdate, 6);
    expect(outcome.state.sessions).toBe(1);
  });

  it('never reuses the same readings twice', () => {
    const readings = [reading(0, 80), reading(15, 75), reading(30, 70)];
    const first = calibrate(DEFAULT_CALIBRATION, readings, 30 * MINUTE);
    const second = calibrate(first.state, readings, 30 * MINUTE);
    expect(second.updated).toBe(false);
    expect(second.state.factor).toBe(first.state.factor);
  });

  it('stays within the overall bounds', () => {
    let state = DEFAULT_CALIBRATION;
    for (let session = 0; session < 20; session++) {
      const start = session * 100;
      const outcome = calibrate(state, [reading(start, 90), reading(start + 15, 80), reading(start + 30, 70)], (start + 30) * MINUTE);
      state = outcome.state;
    }
    expect(state.factor).toBeLessThanOrEqual(CALIBRATION_RULES.maxFactor);
  });
});

describe('calibration demo dataset', () => {
  it('has three sessions separated by charging and calibrates step by step', () => {
    expect(buildDemoObservations().filter((obs) => obs.isCharging)).toHaveLength(3);
    const steps = runCalibrationDemo();
    expect(steps).toHaveLength(3);
    expect(steps.every((step) => step.updated)).toBe(true);
    expect(steps[2].state.factor).toBeGreaterThan(1);
    expect(steps[2].state.factor).toBeLessThan(1.2);
  });
});

describe('mostFrequentActivities', () => {
  it('counts only live plans', () => {
    const base = { savedAt: 0, startBatteryPercent: 50, totalMinutes: 60, baselineFinalPercent: 20, optimizedFinalPercent: 25, baselineFeasible: true, optimizedFeasible: true, savingsPercent: 0, recommendationCount: 0 };
    const history: SimulationRecord[] = [
      { ...base, id: 'a', mode: 'live', activityIds: ['navigation', 'music'] },
      { ...base, id: 'b', mode: 'live', activityIds: ['navigation'] },
      { ...base, id: 'c', mode: 'demo', activityIds: ['camera', 'camera', 'camera'] },
    ];
    expect(mostFrequentActivities(history)).toEqual([
      { activityId: 'navigation', count: 2 },
      { activityId: 'music', count: 1 },
    ]);
  });
});