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