// predictionEngine: the Battery Digital Twin.
// A transparent, rule-based energy model (NOT a trained ML model).
//
// Formula, for every simulated minute:
//   screen   = profile.screen  × brightnessMultiplier × lowPowerScreen × taskFactor
//   compute  = profile.compute × lowPowerCompute × taskFactor
//   radio    = profile.radio   × networkMultiplier × taskFactor
//   sensors  = profile.sensors × taskFactor
//   background = BACKGROUND × lowPowerBackground × limitedSyncMultiplier   (counted once per minute)
//   drain    = (screen + compute + radio + sensors + background) × calibrationFactor
//   battery(t+1) = clamp(battery(t) − drain + charge, 0, 100)
import {
    ACTIVITY_PROFILES,
    BACKGROUND_PERCENT_PER_MINUTE,
    BRIGHTNESS_MULTIPLIER,
    LIMITED_SYNC_BACKGROUND_MULTIPLIER,
    LOW_POWER_MODE_EFFECT,
    NETWORK_MULTIPLIER,
  } from '../constants/energyProfiles';
  import type { Forecast, ForecastPoint, PlannedTask, TaskResult, WorkloadPlan } from '../types';
  
  export type DrainBreakdown = {
    screen: number;
    compute: number;
    radio: number;
    sensors: number;
    background: number;
    total: number; // % per minute
  };
  
  const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
  
  // Turn any user input into safe numbers (no NaN, no negatives, battery within 0–100).
  export function sanitizePlan(plan: WorkloadPlan): WorkloadPlan {
    const safeNumber = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);
    return {
      ...plan,
      startBatteryPercent: clamp(safeNumber(plan.startBatteryPercent, 0), 0, 100),
      reservePercent: clamp(safeNumber(plan.reservePercent, 0), 0, 100),
      calibrationFactor: clamp(safeNumber(plan.calibrationFactor, 1), 0.5, 2),
      tasks: plan.tasks.map((task) => ({
        ...task,
        durationMinutes: Math.max(0, Math.round(safeNumber(task.durationMinutes, 0))),
      })),
      chargingWindow: plan.chargingWindow
        ? {
            startMinute: Math.max(0, Math.round(safeNumber(plan.chargingWindow.startMinute, 0))),
            durationMinutes: Math.max(0, Math.round(safeNumber(plan.chargingWindow.durationMinutes, 0))),
            ratePercentPerMinute: Math.max(0, safeNumber(plan.chargingWindow.ratePercentPerMinute, 0)),
          }
        : null,
    };
  }
  
  // How much battery one minute of this task costs, split by hardware component.
  export function estimateDrainPerMinute(
    task: PlannedTask,
    plan: Pick<WorkloadPlan, 'lowPowerMode' | 'limitBackgroundSync' | 'calibrationFactor'>,
  ): DrainBreakdown {
    const profile = ACTIVITY_PROFILES[task.activityId].components;
    const factors = task.factors ?? {};
    const lowPower = plan.lowPowerMode;
    const calibration = plan.calibrationFactor;
  
    const screen =
      profile.screen *
      BRIGHTNESS_MULTIPLIER[task.brightness] *
      (lowPower ? LOW_POWER_MODE_EFFECT.screenMultiplier : 1) *
      (factors.screen ?? 1) *
      calibration;
    const compute =
      profile.compute * (lowPower ? LOW_POWER_MODE_EFFECT.computeMultiplier : 1) * (factors.compute ?? 1) * calibration;
    const radio = profile.radio * NETWORK_MULTIPLIER[task.network] * (factors.radio ?? 1) * calibration;
    const sensors = profile.sensors * (factors.sensors ?? 1) * calibration;
    const background =
      BACKGROUND_PERCENT_PER_MINUTE *
      (lowPower ? LOW_POWER_MODE_EFFECT.backgroundMultiplier : 1) *
      (plan.limitBackgroundSync ? LIMITED_SYNC_BACKGROUND_MULTIPLIER : 1) *
      calibration;
  
    return { screen, compute, radio, sensors, background, total: screen + compute + radio + sensors + background };
  }
  
  // Run the digital twin minute by minute through the task sequence.
  export function simulateWorkload(inputPlan: WorkloadPlan): Forecast {
    const plan = sanitizePlan(inputPlan);
    const reserve = plan.reservePercent;
  
    // Lay the tasks out on a timeline: task i runs from startMinute to endMinute.
    let cursor = 0;
    const schedule = plan.tasks.map((task) => {
      const startMinute = cursor;
      cursor += task.durationMinutes;
      return { task, startMinute, endMinute: cursor, drain: estimateDrainPerMinute(task, plan).total };
    });
    const totalMinutes = cursor;
  
    let battery = plan.startBatteryPercent;
    let minimumBattery = battery;
    let totalDrain = 0;
    let totalCharge = 0;
    let reserveCrossedAtMinute: number | null = battery < reserve ? 0 : null;
    let depletedAtMinute: number | null = battery <= 0 && totalMinutes > 0 ? 0 : null;
    const points: ForecastPoint[] = [{ minute: 0, batteryPercent: battery }];
    const drainPerTask = new Map<string, number>();
  
    for (const slot of schedule) {
      for (let minute = slot.startMinute; minute < slot.endMinute; minute++) {
        const window = plan.chargingWindow;
        const isCharging =
          window !== null && minute >= window.startMinute && minute < window.startMinute + window.durationMinutes;
        const charge = isCharging && window ? window.ratePercentPerMinute : 0;
        const phoneIsOn = battery > 0 || charge > 0;
        const drain = phoneIsOn ? slot.drain : 0;
  
        const before = battery;
        const after = clamp(before + charge - drain, 0, 100);
        const drainApplied = Math.min(drain, before + charge); // can't drain below 0%
        const chargeApplied = after - (before - drainApplied); // can't charge above 100%
  
        // Record the exact (interpolated) moment thresholds are crossed.
        if (reserveCrossedAtMinute === null && before >= reserve && after < reserve) {
          reserveCrossedAtMinute = minute + (before - reserve) / (before - after);
        }
        if (depletedAtMinute === null && before > 0 && after <= 0) {
          depletedAtMinute = minute + before / (before - after);
        }
  
        battery = after;
        minimumBattery = Math.min(minimumBattery, battery);
        totalDrain += drainApplied;
        totalCharge += chargeApplied;
        drainPerTask.set(slot.task.id, (drainPerTask.get(slot.task.id) ?? 0) + drainApplied);
        points.push({ minute: minute + 1, batteryPercent: battery });
      }
    }
  
    const batteryAt = (minute: number) => points[minute]?.batteryPercent ?? battery;
    const taskResults: TaskResult[] = schedule.map(({ task, startMinute, endMinute }) => ({
      taskId: task.id,
      activityId: task.activityId,
      startMinute,
      endMinute,
      startPercent: batteryAt(startMinute),
      endPercent: batteryAt(endMinute),
      energyUsedPercent: drainPerTask.get(task.id) ?? 0,
      completed: depletedAtMinute === null || depletedAtMinute >= endMinute,
    }));
  
    return {
      points,
      taskResults,
      totalMinutes,
      startBatteryPercent: plan.startBatteryPercent,
      finalBatteryPercent: battery,
      minimumBatteryPercent: minimumBattery,
      totalDrainPercent: totalDrain,
      totalChargePercent: totalCharge,
      reserveCrossedAtMinute,
      depletedAtMinute,
      completesAllTasks: depletedAtMinute === null,
      meetsReserve: reserveCrossedAtMinute === null,
    };
  }