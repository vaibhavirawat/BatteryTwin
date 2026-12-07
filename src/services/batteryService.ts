// batteryService: the ONLY file that talks to the phone's battery, network and device APIs.
// Screens call these functions instead of using expo-battery / expo-network directly,
// so device-specific details and fallbacks live in one place.
import * as Battery from 'expo-battery';
import * as Device from 'expo-device';
import * as Network from 'expo-network';
import { RISK_THRESHOLDS, TREND_RULES } from '../constants/energyProfiles';
import type {
  BatteryObservation,
  ChargingStatus,
  DeviceTelemetry,
  DischargeTrend,
  NetworkKind,
  RiskLevel,
} from '../types';

// Convert Expo's numeric enum into our readable status.
function toChargingStatus(state: Battery.BatteryState): ChargingStatus {
  switch (state) {
    case Battery.BatteryState.CHARGING:
      return 'charging';
    case Battery.BatteryState.FULL:
      return 'full';
    case Battery.BatteryState.UNPLUGGED:
      return 'discharging';
    case Battery.BatteryState.NOT_CHARGING:
      return 'not_charging'; // Android only: plugged in but paused (e.g. 80% limit)
    default:
      return 'unknown';
  }
}

function toNetworkKind(type: Network.NetworkStateType | undefined): NetworkKind {
  switch (type) {
    case Network.NetworkStateType.WIFI:
      return 'wifi';
    case Network.NetworkStateType.CELLULAR:
      return 'cellular';
    case Network.NetworkStateType.NONE:
      return 'none';
    case Network.NetworkStateType.UNKNOWN:
    case undefined:
      return 'unknown';
    default:
      return 'other'; // ethernet, VPN, bluetooth...
  }
}

// "Plugged in" for our purposes: these readings must not count as discharge.
export function isPluggedIn(status: ChargingStatus): boolean {
  return status === 'charging' || status === 'full' || status === 'not_charging';
}

// Read a full snapshot. Never throws: unavailable values become null / 'unknown'.
export async function readTelemetry(): Promise<DeviceTelemetry> {
  const [batteryAvailable, networkState] = await Promise.all([
    Battery.isAvailableAsync().catch(() => false),
    Network.getNetworkStateAsync().catch(() => null),
  ]);

  let batteryPercent: number | null = null;
  let chargingStatus: ChargingStatus = 'unknown';
  let lowPowerMode: boolean | null = null;

  if (batteryAvailable) {
    try {
      // One call returns level, state and low-power mode together.
      const power = await Battery.getPowerStateAsync();
      // Expo returns 0–1, or -1 when unknown.
      batteryPercent = power.batteryLevel >= 0 ? Math.round(power.batteryLevel * 100) : null;
      chargingStatus = toChargingStatus(power.batteryState);
      lowPowerMode = power.lowPowerMode;
    } catch {
      // Keep the safe fallback values above.
    }
  }

  return {
    batteryAvailable,
    batteryPercent,
    chargingStatus,
    lowPowerMode,
    network: {
      kind: toNetworkKind(networkState?.type),
      isConnected: networkState?.isConnected ?? null,
    },
    device: {
      modelName: Device.modelName ?? 'Unknown device',
      osName: Device.osName ?? 'Unknown OS',
      osVersion: Device.osVersion ?? '',
      isPhysicalDevice: Device.isDevice,
    },
    readAt: Date.now(),
  };
}

// Call onChange whenever battery level, charging state, low-power mode or network changes.
// Returns a cleanup function that removes all listeners.
export function subscribeToDeviceChanges(onChange: () => void): () => void {
  const subscriptions = [
    Battery.addBatteryLevelListener(onChange),
    Battery.addBatteryStateListener(onChange),
    Battery.addLowPowerModeListener(onChange),
    Network.addNetworkStateListener(onChange),
  ];
  return () => subscriptions.forEach((subscription) => subscription.remove());
}

// Measure real drain from saved readings.
// Uses only the most recent continuous UNPLUGGED period, so charging never counts as discharge.
export function computeDischargeTrend(
  observations: BatteryObservation[],
  now: number = Date.now(),
): DischargeTrend {
  const cutoff = now - TREND_RULES.lookbackHours * 60 * 60 * 1000;
  const recent = observations.filter((obs) => obs.timestamp >= cutoff);

  // Walk backwards from the newest reading until we hit a charging reading.
  const dischargeSegment: BatteryObservation[] = [];
  for (let i = recent.length - 1; i >= 0; i--) {
    if (recent[i].isCharging) break;
    dischargeSegment.unshift(recent[i]);
  }

  const sampleCount = dischargeSegment.length;
  if (sampleCount < TREND_RULES.minSamples) {
    return {
      status: 'insufficient',
      reason: `Collecting readings (${sampleCount}/${TREND_RULES.minSamples} while unplugged)`,
      sampleCount,
    };
  }

  const first = dischargeSegment[0];
  const last = dischargeSegment[sampleCount - 1];
  const windowMinutes = (last.timestamp - first.timestamp) / 60000;
  const percentDrop = first.batteryPercent - last.batteryPercent;

  if (windowMinutes < TREND_RULES.minWindowMinutes) {
    return {
      status: 'insufficient',
      reason: `Need ${TREND_RULES.minWindowMinutes} min of unplugged readings (have ${Math.floor(windowMinutes)} min)`,
      sampleCount,
    };
  }
  if (percentDrop < TREND_RULES.minPercentDrop) {
    return {
      status: 'insufficient',
      reason: `Battery has dropped ${Math.max(percentDrop, 0)}% so far; need at least ${TREND_RULES.minPercentDrop}%`,
      sampleCount,
    };
  }

  return {
    status: 'ready',
    percentPerHour: percentDrop / (windowMinutes / 60),
    sampleCount,
    windowMinutes,
  };
}

// Simple, rule-based risk label for the dashboard (NOT a statistical probability).
export function assessRisk(batteryPercent: number | null, chargingStatus: ChargingStatus): RiskLevel {
  if (batteryPercent === null) return 'unknown';
  if (isPluggedIn(chargingStatus)) return 'charging';
  if (batteryPercent < RISK_THRESHOLDS.criticalBelowPercent) return 'critical';
  if (batteryPercent < RISK_THRESHOLDS.watchBelowPercent) return 'watch';
  return 'healthy';
}