// Unit tests for the optimization engine and the baseline-vs-optimized comparison.
import { describe, expect, it } from '@jest/globals';
import { buildDemoPlan } from '../src/constants/demoScenario';
import { buildSimulationRecord } from '../src/services/historyService';
import { estimateEnergyNeed, optimizePlan } from '../src/services/optimizationEngine';
import { addTask, createEmptyPlan } from '../src/services/planService';
import type { WorkloadPlan } from '../src/types';

describe('optimizePlan', () => {
  it('demo: baseline fails, optimized plan fits', () => {
    const result = optimizePlan(buildDemoPlan());
    expect(result.baselineFeasible).toBe(false);
    expect(result.optimizedFeasible).toBe(true);
    expect(result.optimized.finalBatteryPercent).toBeGreaterThanOrEqual(5);
    expect(result.recommendations.map((r) => r.id)).toEqual([
      'reduce_brightness',
      'limit_background_sync',
      'offline_maps',
      'low_power_mode',
      'lower_video_resolution',
    ]);
  });

  it('savings are mathematically consistent: baseline need − savings = optimized need', () => {
    const result = optimizePlan(buildDemoPlan());
    expect(result.baselineEnergyNeedPercent - result.energySavedPercent).toBeCloseTo(
      result.optimizedEnergyNeedPercent,
      6,
    );
    // Without charging, end battery = start − need (when the battery never hits 0%).
    expect(result.optimized.finalBatteryPercent).toBeCloseTo(35 - result.optimizedEnergyNeedPercent, 6);
  });

  it('baseline and optimized use the same tasks and durations unless a task is postponed', () => {
    const result = optimizePlan(buildDemoPlan());
    expect(result.optimizedPlan.tasks.map((t) => [t.activityId, t.durationMinutes])).toEqual(
      result.baselinePlan.tasks.map((t) => [t.activityId, t.durationMinutes]),
    );
  });

  it('a plan that already fits gets no recommendations', () => {
    const plan = addTask(createEmptyPlan(90, false), 'music');
    const result = optimizePlan(plan);
    expect(result.baselineFeasible).toBe(true);
    expect(result.recommendations).toHaveLength(0);
    expect(result.optimized.finalBatteryPercent).toBeCloseTo(result.baseline.finalBatteryPercent, 6);
  });

  it('postpones low-priority tasks before suggesting a charge', () => {
    const plan: WorkloadPlan = {
      ...createEmptyPlan(20, true),
      limitBackgroundSync: true,
      reservePercent: 5,
      tasks: [
        { id: 'call', activityId: 'voice_call', durationMinutes: 30, priority: 'high', brightness: 'medium', network: 'cellular_good' },
        { id: 'game', activityId: 'gaming', durationMinutes: 60, priority: 'low', brightness: 'medium', network: 'cellular_good' },
      ],
    };
    const result = optimizePlan(plan);
    expect(result.recommendations.map((r) => r.id)).toEqual(['postpone_low_priority']);
    expect(result.optimizedPlan.tasks.map((t) => t.id)).toEqual(['call']);
    expect(result.optimizedFeasible).toBe(true);
  });

  it('suggests a charging break when nothing else is enough', () => {
    let plan = createEmptyPlan(5, true);
    plan = { ...plan, limitBackgroundSync: true, reservePercent: 5 };
    plan = addTask(plan, 'voice_call'); // medium priority, nothing else to optimize
    const result = optimizePlan(plan);
    const charge = result.recommendations.find((r) => r.id === 'charging_break');
    expect(charge).toBeDefined();
    expect(result.optimizedFeasible).toBe(true);
  });

  it('energy need is never negative and handles an empty plan', () => {
    expect(estimateEnergyNeed(createEmptyPlan(50, false))).toBe(0);
    const result = optimizePlan(createEmptyPlan(50, false));
    expect(result.baselineFeasible).toBe(true);
    expect(result.energySavedPercent).toBe(0);
    expect(result.chargeAddedPercent).toBe(0);
  });

  // ---- Final audit regression tests ----

  it('demo values match the README (35% start)', () => {
    const result = optimizePlan(buildDemoPlan());
    expect(result.baselineEnergyNeedPercent).toBeCloseTo(44.88, 6);
    expect(result.optimizedEnergyNeedPercent).toBeCloseTo(27.135, 6);
    expect(result.energySavedPercent).toBeCloseTo(17.745, 6);
    expect(result.chargeAddedPercent).toBe(0);
    expect(result.baseline.depletedAtMinute).toBeCloseTo(75, 6);
    expect(Math.round(result.baseline.reserveCrossedAtMinute ?? -1)).toBe(66);
    expect(result.baseline.taskResults.filter((t) => t.completed)).toHaveLength(2);
    expect(result.optimized.finalBatteryPercent.toFixed(1)).toBe('7.9');
    expect(result.recommendations.map((r) => r.estimatedPercent.toFixed(2))).toEqual(['6.48', '0.45', '2.43', '3.89', '4.50']);
  });

  it('charging is reported separately from energy savings', () => {
    const result = optimizePlan({ ...buildDemoPlan(), startBatteryPercent: 30 });
    const charge = result.recommendations.find((r) => r.id === 'charging_break');
    expect(charge?.effect).toBe('adds_charge');
    expect(result.chargeAddedPercent).toBeCloseTo(5, 6);
    // Savings exclude the charge, so the energy identity still holds exactly.
    expect(result.energySavedPercent).toBeCloseTo(17.745, 6);
    expect(result.baselineEnergyNeedPercent - result.energySavedPercent).toBeCloseTo(result.optimizedEnergyNeedPercent, 6);
    const record = buildSimulationRecord(result.baselinePlan, 'demo', result, 0);
    expect(record.savingsPercent).toBeCloseTo(17.745, 6);
    expect(record.chargeAddedPercent).toBeCloseTo(5, 6);
  });

  it('charging wording matches the simulation: the window covers the first minutes of the plan', () => {
    const result = optimizePlan({ ...buildDemoPlan(), startBatteryPercent: 30 });
    const charge = result.recommendations.find((r) => r.id === 'charging_break');
    const window = result.optimizedPlan.chargingWindow;
    expect(window?.startMinute).toBe(0);
    expect(charge?.title).toBe(`Keep the phone charging for the first ${window?.durationMinutes} min`);
    expect(charge?.title).not.toMatch(/before you start/);
  });

  it('postponed tasks are reported and never counted as completed', () => {
    const plan: WorkloadPlan = {
      ...createEmptyPlan(20, true),
      limitBackgroundSync: true,
      reservePercent: 5,
      tasks: [
        { id: 'call', activityId: 'voice_call', durationMinutes: 30, priority: 'high', brightness: 'medium', network: 'cellular_good' },
        { id: 'game', activityId: 'gaming', durationMinutes: 60, priority: 'low', brightness: 'medium', network: 'cellular_good' },
      ],
    };
    const result = optimizePlan(plan);
    expect(result.postponedTaskIds).toEqual(['game']);
    expect(result.optimized.taskResults.map((t) => t.taskId)).toEqual(['call']);
    // Revised plan completes 1 of the 2 ORIGINAL tasks, not 1/1.
    const completedOfOriginal = result.optimized.taskResults.filter((t) => t.completed).length;
    expect(`${completedOfOriginal}/${result.baseline.taskResults.length}`).toBe('1/2');
    expect(buildSimulationRecord(plan, 'live', result, 0).postponedCount).toBe(1);
  });

  it('every recommendation that saves energy is an estimate with a positive effect', () => {
    const result = optimizePlan(buildDemoPlan());
    for (const rec of result.recommendations) {
      expect(rec.effect).toBe('reduces_energy');
      expect(rec.estimatedPercent).toBeGreaterThan(0);
    }
  });
});
