// planService: small, pure helper functions for editing a workload plan.
// "Pure" = they never change the old plan; they return a new one. React needs this to re-render.
import type { ActivityId, PlannedTask, WorkloadPlan } from '../types';

export const DEFAULT_TASK_DURATION_MINUTES = 30;
export const DEFAULT_RESERVE_PERCENT = 10;

export function createTask(activityId: ActivityId): PlannedTask {
  return {
    id: `${activityId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    activityId,
    durationMinutes: DEFAULT_TASK_DURATION_MINUTES,
    priority: 'medium',
    brightness: 'medium',
    network: 'cellular_good',
  };
}

export function createEmptyPlan(startBatteryPercent: number, lowPowerMode: boolean): WorkloadPlan {
  return {
    startBatteryPercent,
    reservePercent: DEFAULT_RESERVE_PERCENT,
    tasks: [],
    chargingWindow: null,
    lowPowerMode,
    limitBackgroundSync: false,
    calibrationFactor: 1,
  };
}

export function addTask(plan: WorkloadPlan, activityId: ActivityId): WorkloadPlan {
  return { ...plan, tasks: [...plan.tasks, createTask(activityId)] };
}

export function updateTask(plan: WorkloadPlan, taskId: string, changes: Partial<PlannedTask>): WorkloadPlan {
  return {
    ...plan,
    tasks: plan.tasks.map((task) => (task.id === taskId ? { ...task, ...changes } : task)),
  };
}

export function removeTask(plan: WorkloadPlan, taskId: string): WorkloadPlan {
  return { ...plan, tasks: plan.tasks.filter((task) => task.id !== taskId) };
}

// direction -1 = move earlier in the sequence, +1 = move later.
export function moveTask(plan: WorkloadPlan, taskId: string, direction: -1 | 1): WorkloadPlan {
  const index = plan.tasks.findIndex((task) => task.id === taskId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= plan.tasks.length) return plan;
  const tasks = [...plan.tasks];
  [tasks[index], tasks[target]] = [tasks[target], tasks[index]];
  return { ...plan, tasks };
}

export function totalPlanMinutes(plan: WorkloadPlan): number {
  return plan.tasks.reduce((sum, task) => sum + Math.max(0, task.durationMinutes), 0);
}