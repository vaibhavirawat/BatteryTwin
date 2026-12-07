// Shared TypeScript types for BatteryTwin.
// Keeping them in one file makes it easy to see the "shape" of all app data.

// ---------- Live device telemetry (Phase 2) ----------

export type ChargingStatus = 'charging' | 'full' | 'discharging' | 'not_charging' | 'unknown';

export type NetworkKind = 'wifi' | 'cellular' | 'none' | 'other' | 'unknown';

export type DeviceTelemetry = {
  batteryAvailable: boolean; // false on the iOS Simulator or unsupported devices
  batteryPercent: number | null; // 0–100, or null when the OS does not report it
  chargingStatus: ChargingStatus;
  lowPowerMode: boolean | null; // null when battery data is unavailable
  network: {
    kind: NetworkKind;
    isConnected: boolean | null;
  };
  device: {
    modelName: string;
    osName: string;
    osVersion: string;
    isPhysicalDevice: boolean;
  };
  readAt: number; // Unix time in milliseconds
};

// One real battery reading, saved so we can measure the drain trend over time.
export type BatteryObservation = {
  timestamp: number; // Unix time in milliseconds
  batteryPercent: number; // 0–100 as reported by the OS
  isCharging: boolean;
};

// Result of analysing recent observations.
export type DischargeTrend =
  | { status: 'insufficient'; reason: string; sampleCount: number }
  | {
      status: 'ready';
      percentPerHour: number; // positive number = battery % lost per hour
      sampleCount: number;
      windowMinutes: number;
    };

export type RiskLevel = 'charging' | 'healthy' | 'watch' | 'critical' | 'unknown';

// ---------- Workload planning & prediction (Phase 3) ----------

export type ActivityId =
  | 'navigation'
  | 'camera'
  | 'video_recording'
  | 'gaming'
  | 'video_streaming'
  | 'social_media'
  | 'voice_call'
  | 'music'
  | 'web_browsing'
  | 'standby';

export type TaskPriority = 'high' | 'medium' | 'low';
export type BrightnessLevel = 'low' | 'medium' | 'high';
export type NetworkCondition = 'wifi' | 'cellular_good' | 'cellular_weak' | 'offline';

// Optional per-task multipliers. Default 1 = no change.
// The optimization engine (Phase 5) sets these, e.g. offline maps -> radioFactor 0.1.
export type ComponentFactors = {
  screen?: number;
  compute?: number;
  radio?: number;
  sensors?: number;
};

// One activity in the user's upcoming workload. Tasks run one after another, in array order.
export type PlannedTask = {
  id: string;
  activityId: ActivityId;
  durationMinutes: number;
  priority: TaskPriority;
  brightness: BrightnessLevel;
  network: NetworkCondition;
  factors?: ComponentFactors;
};

// A period during the plan when the phone is plugged in (e.g. car charger).
export type ChargingWindow = {
  startMinute: number; // minutes after the plan starts
  durationMinutes: number;
  ratePercentPerMinute: number;
};

// Everything the digital twin needs to run a forecast.
// The plan is assumed to last until the user's next charging opportunity.
export type WorkloadPlan = {
  startBatteryPercent: number;
  reservePercent: number; // the user's desired minimum battery
  tasks: PlannedTask[];
  chargingWindow: ChargingWindow | null;
  lowPowerMode: boolean;
  limitBackgroundSync: boolean;
  calibrationFactor: number; // 1 = default model; Phase 6 adjusts it from real data
};

// Battery level at one moment of the simulation.
export type ForecastPoint = {
  minute: number;
  batteryPercent: number;
};

export type TaskResult = {
  taskId: string;
  activityId: ActivityId;
  startMinute: number;
  endMinute: number;
  startPercent: number;
  endPercent: number;
  energyUsedPercent: number; // drain only (charging not subtracted)
  completed: boolean; // false if the battery hit 0% during or before this task
};

export type Forecast = {
  points: ForecastPoint[]; // one point per simulated minute, starting at minute 0
  taskResults: TaskResult[];
  totalMinutes: number;
  startBatteryPercent: number;
  finalBatteryPercent: number;
  minimumBatteryPercent: number;
  totalDrainPercent: number;
  totalChargePercent: number;
  reserveCrossedAtMinute: number | null; // first time battery goes below the reserve
  depletedAtMinute: number | null; // first time battery reaches 0%
  completesAllTasks: boolean; // battery never hits 0% before the plan ends
  meetsReserve: boolean; // battery never drops below the reserve
};

// ---------- History & calibration (Phase 6) ----------

// One saved run of the Forecast screen.
export type SimulationRecord = {
    id: string;
    savedAt: number; // Unix time in milliseconds
    mode: 'live' | 'demo';
    startBatteryPercent: number;
    activityIds: ActivityId[];
    totalMinutes: number;
    baselineFinalPercent: number;
    optimizedFinalPercent: number;
    baselineFeasible: boolean;
    optimizedFeasible: boolean;
    savingsPercent: number; // estimated energy-need reduction (charging excluded since the final audit)
    chargeAddedPercent?: number; // estimated battery added by a suggested charging break
    postponedCount?: number; // low-priority tasks removed from the revised plan
    recommendationCount: number;
  };
  
  // Learned scaling of the energy model (1 = default assumptions).
  export type CalibrationState = {
    factor: number;
    sessions: number; // how many valid discharge windows have been used
    lastObservationUsed: number | null; // timestamp of the newest reading already used
  };