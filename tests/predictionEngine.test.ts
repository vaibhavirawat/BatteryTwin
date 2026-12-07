// Unit tests for the Battery Digital Twin engine.
// Run with:  npm test
import { describe, expect, it } from '@jest/globals';
import { buildDemoPlan } from '../src/constants/demoScenario';
import { estimateDrainPerMinute, simulateWorkload } from '../src/services/predictionEngine';
import type { PlannedTask, WorkloadPlan } from '../src/types';

// Helper: a plan with sensible defaults that each test can override.
function makePlan(overrides: Partial<WorkloadPlan> = {}): WorkloadPlan {
  return {
    startBatteryPercent: 50,
    reservePercent: 10,
    tasks: [],
    chargingWindow: null,
    lowPowerMode: false,
    limitBackgroundSync: false,
    calibrationFactor: 1,
    ...overrides,
  };
}

function makeTask(overrides: Partial<PlannedTask> = {}): PlannedTask {
  return {
    id: 'task-1',
    activityId: 'navigation',
    durationMinutes: 60,
    priority: 'high',
    brightness: 'medium',
    network: 'cellular_good',
    ...overrides,
  };
}

describe('estimateDrainPerMinute', () => {
  it('matches the hand-calculated navigation example', () => {
    // screen 0.12×1.0 + compute 0.06 + radio 0.06×1.0 + sensors 0.08 + background 0.02 = 0.34 %/min
    const drain = estimateDrainPerMinute(makeTask(), makePlan());
    expect(drain.total).toBeCloseTo(0.34, 5);
  });

  it('high brightness costs more than low brightness', () => {
    const plan = makePlan();
    const high = estimateDrainPerMinute(makeTask({ brightness: 'high' }), plan).total;
    const low = estimateDrainPerMinute(makeTask({ brightness: 'low' }), plan).total;
    expect(high).toBeGreaterThan(low);
  });

  it('weak signal costs more than Wi-Fi', () => {
    const plan = makePlan();
    const weak = estimateDrainPerMinute(makeTask({ network: 'cellular_weak' }), plan).total;
    const wifi = estimateDrainPerMinute(makeTask({ network: 'wifi' }), plan).total;
    expect(weak).toBeGreaterThan(wifi);
  });

  it('low power mode reduces drain', () => {
    const normal = estimateDrainPerMinute(makeTask(), makePlan()).total;
    const saver = estimateDrainPerMinute(makeTask(), makePlan({ lowPowerMode: true })).total;
    expect(saver).toBeLessThan(normal);
  });
});

describe('simulateWorkload', () => {
  it('hand-calculated example: 60 min navigation from 50%', () => {
    // 0.34 %/min × 60 min = 20.4%  ->  50 − 20.4 = 29.6%
    const forecast = simulateWorkload(makePlan({ tasks: [makeTask()] }));
    expect(forecast.totalMinutes).toBe(60);
    expect(forecast.totalDrainPercent).toBeCloseTo(20.4, 5);
    expect(forecast.finalBatteryPercent).toBeCloseTo(29.6, 5);
    expect(forecast.meetsReserve).toBe(true);
    expect(forecast.completesAllTasks).toBe(true);
    expect(forecast.points).toHaveLength(61); // minute 0 … minute 60
  });

  it('simulates tasks one after another', () => {
    const forecast = simulateWorkload(
      makePlan({
        tasks: [makeTask({ id: 'a', durationMinutes: 30 }), makeTask({ id: 'b', activityId: 'music', durationMinutes: 30 })],
      }),
    );
    expect(forecast.taskResults[0].startMinute).toBe(0);
    expect(forecast.taskResults[0].endMinute).toBe(30);
    expect(forecast.taskResults[1].startMinute).toBe(30);
    expect(forecast.taskResults[1].endMinute).toBe(60);
    expect(forecast.taskResults[1].startPercent).toBeCloseTo(forecast.taskResults[0].endPercent, 5);
  });

  it('never goes below 0% and reports when the battery dies', () => {
    const forecast = simulateWorkload(
      makePlan({ startBatteryPercent: 10, tasks: [makeTask({ activityId: 'gaming', durationMinutes: 120 })] }),
    );
    expect(forecast.finalBatteryPercent).toBe(0);
    expect(Math.min(...forecast.points.map((p) => p.batteryPercent))).toBeGreaterThanOrEqual(0);
    expect(forecast.depletedAtMinute).not.toBeNull();
    expect(forecast.completesAllTasks).toBe(false);
    expect(forecast.taskResults[0].completed).toBe(false);
  });

  it('finds the exact minute the reserve is crossed', () => {
    // 0.34 %/min from 20% with a 10% reserve -> crosses after 10 / 0.34 ≈ 29.41 min
    const forecast = simulateWorkload(makePlan({ startBatteryPercent: 20, tasks: [makeTask()] }));
    expect(forecast.reserveCrossedAtMinute).toBeCloseTo(10 / 0.34, 5);
    expect(forecast.meetsReserve).toBe(false);
  });

  it('handles an empty plan', () => {
    const forecast = simulateWorkload(makePlan());
    expect(forecast.totalMinutes).toBe(0);
    expect(forecast.finalBatteryPercent).toBe(50);
    expect(forecast.completesAllTasks).toBe(true);
  });

  it('handles zero and negative durations safely', () => {
    const forecast = simulateWorkload(
      makePlan({ tasks: [makeTask({ durationMinutes: 0 }), makeTask({ id: 'neg', durationMinutes: -15 })] }),
    );
    expect(forecast.totalMinutes).toBe(0);
    expect(forecast.finalBatteryPercent).toBe(50);
  });

  it('handles starting at 0% battery', () => {
    const forecast = simulateWorkload(makePlan({ startBatteryPercent: 0, tasks: [makeTask()] }));
    expect(forecast.depletedAtMinute).toBe(0);
    expect(forecast.completesAllTasks).toBe(false);
    expect(forecast.finalBatteryPercent).toBe(0);
  });

  it('clamps invalid starting battery values', () => {
    expect(simulateWorkload(makePlan({ startBatteryPercent: 140 })).startBatteryPercent).toBe(100);
    expect(simulateWorkload(makePlan({ startBatteryPercent: Number.NaN })).startBatteryPercent).toBe(0);
  });

  it('a charging window adds energy and never exceeds 100%', () => {
    const withoutCharging = simulateWorkload(makePlan({ tasks: [makeTask()] }));
    const withCharging = simulateWorkload(
      makePlan({
        startBatteryPercent: 95,
        tasks: [makeTask()],
        chargingWindow: { startMinute: 0, durationMinutes: 30, ratePercentPerMinute: 1 },
      }),
    );
    expect(Math.max(...withCharging.points.map((p) => p.batteryPercent))).toBeLessThanOrEqual(100);
    expect(withCharging.totalChargePercent).toBeGreaterThan(0);
    expect(withCharging.finalBatteryPercent).toBeGreaterThan(withoutCharging.finalBatteryPercent);
  });

  it('energy is conserved: start − drain + charge = final', () => {
    const forecast = simulateWorkload(
      makePlan({
        tasks: [makeTask(), makeTask({ id: 'b', activityId: 'video_streaming', durationMinutes: 45 })],
        chargingWindow: { startMinute: 20, durationMinutes: 15, ratePercentPerMinute: 1 },
      }),
    );
    expect(forecast.startBatteryPercent - forecast.totalDrainPercent + forecast.totalChargePercent).toBeCloseTo(
      forecast.finalBatteryPercent,
      5,
    );
  });
});

describe('demo scenario', () => {
  it('baseline demo (35%, 90 min, no charging) runs out of battery', () => {
    const forecast = simulateWorkload(buildDemoPlan());
    expect(forecast.totalMinutes).toBe(90);
    expect(forecast.completesAllTasks).toBe(false);
    expect(forecast.meetsReserve).toBe(false);
  });
});