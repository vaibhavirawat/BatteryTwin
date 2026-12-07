// The reproducible hackathon demo scenario. It runs through the SAME engine as live mode;
// only the inputs are fixed. Starting battery is SIMULATED (35%), not read from the phone.
import type { PlannedTask, WorkloadPlan } from '../types';

export const DEMO_START_BATTERY_PERCENT = 35;
export const DEMO_RESERVE_PERCENT = 5;

const demoTasks: PlannedTask[] = [
  { id: 'demo-nav', activityId: 'navigation', durationMinutes: 45, priority: 'high', brightness: 'high', network: 'cellular_good' },
  { id: 'demo-camera', activityId: 'camera', durationMinutes: 15, priority: 'high', brightness: 'high', network: 'cellular_good' },
  { id: 'demo-video', activityId: 'video_recording', durationMinutes: 30, priority: 'high', brightness: 'high', network: 'cellular_good' },
];

// Returns a fresh copy each time so screens can edit it safely.
export function buildDemoPlan(): WorkloadPlan {
  return {
    startBatteryPercent: DEMO_START_BATTERY_PERCENT,
    reservePercent: DEMO_RESERVE_PERCENT,
    tasks: demoTasks.map((task) => ({ ...task })),
    chargingWindow: null, // demo rule: no charging during the workload
    lowPowerMode: false,
    limitBackgroundSync: false,
    calibrationFactor: 1,
  };
}