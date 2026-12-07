// historyService: pure helpers for saved simulations and simple routine suggestions.
import type { ActivityId, SimulationRecord, WorkloadPlan } from '../types';
import type { OptimizationResult } from './optimizationEngine';

export function buildSimulationRecord(
  plan: WorkloadPlan,
  mode: 'live' | 'demo',
  result: OptimizationResult,
  now: number = Date.now(),
): SimulationRecord {
  return {
    id: `sim-${now}`,
    savedAt: now,
    mode,
    startBatteryPercent: plan.startBatteryPercent,
    activityIds: plan.tasks.map((task) => task.activityId),
    totalMinutes: result.baseline.totalMinutes,
    baselineFinalPercent: result.baseline.finalBatteryPercent,
    optimizedFinalPercent: result.optimized.finalBatteryPercent,
    baselineFeasible: result.baselineFeasible,
    optimizedFeasible: result.optimizedFeasible,
    savingsPercent: result.energySavedPercent,
    chargeAddedPercent: result.chargeAddedPercent,
    postponedCount: result.postponedTaskIds.length,
    recommendationCount: result.recommendations.length,
  };
}

// "Routine" suggestion: the activities the user plans most often (live plans only, not demo runs).
export function mostFrequentActivities(history: SimulationRecord[], limit = 3): { activityId: ActivityId; count: number }[] {
  const counts = new Map<ActivityId, number>();
  for (const record of history) {
    if (record.mode !== 'live') continue;
    for (const activityId of record.activityIds) counts.set(activityId, (counts.get(activityId) ?? 0) + 1);
  }
  return Array.from(counts, ([activityId, count]) => ({ activityId, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}