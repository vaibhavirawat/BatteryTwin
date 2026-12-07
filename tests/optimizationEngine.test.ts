// Unit tests for the optimization engine and the baseline-vs-optimized comparison.
import { describe, expect, it } from '@jest/globals';
import { buildDemoPlan } from '../src/constants/demoScenario';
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
    expect(result.baselineEnergyNeedPercent - result.totalSavingsPercent).toBeCloseTo(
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
    expect(result.totalSavingsPercent).toBe(0);
  });
});