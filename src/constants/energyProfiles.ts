// Central model assumptions for BatteryTwin.
// Every number here is an ILLUSTRATIVE ESTIMATE (a documented assumption), not a measurement.
// Energy units: "% of battery per minute" for a typical modern smartphone at MEDIUM brightness
// on a GOOD cellular connection. Change numbers here and the whole app follows.
import type { ActivityId, BrightnessLevel, NetworkCondition } from '../types';

// ---------- Phase 2: dashboard ----------

// Used for the dashboard's endurance estimate when we do not yet have enough
// real observations. Represents "active mixed use" (screen on, apps in use).
export const DEFAULT_ACTIVE_USE_PERCENT_PER_HOUR = 10;

// Rules for trusting an observed drain trend (battery % is reported in coarse steps).
export const TREND_RULES = {
  minSamples: 3, // need at least 3 readings
  minWindowMinutes: 15, // spread over at least 15 minutes
  minPercentDrop: 2, // and at least a 2% drop, so a single 1% step can't fool us
  lookbackHours: 6, // ignore readings older than this
} as const;

// Battery risk thresholds used by the dashboard (rule-based, not a probability).
export const RISK_THRESHOLDS = {
  criticalBelowPercent: 20,
  watchBelowPercent: 50,
} as const;

// ---------- Phase 3: digital twin energy model ----------

// Each activity's drain is split into hardware COMPONENTS.
// This keeps the model explainable and lets optimizations target one component
// (e.g. offline maps only reduces "radio" during navigation).
export type EnergyComponents = {
  screen: number; // display at medium brightness
  compute: number; // CPU + GPU work
  radio: number; // cellular / Wi-Fi data on a good connection
  sensors: number; // GPS, camera sensor, etc.
};

export type ActivityProfile = {
  id: ActivityId;
  label: string;
  components: EnergyComponents; // % per minute
};

export const ACTIVITY_PROFILES: Record<ActivityId, ActivityProfile> = {
  navigation: {
    id: 'navigation',
    label: 'GPS navigation',
    components: { screen: 0.12, compute: 0.06, radio: 0.06, sensors: 0.08 },
  },
  camera: {
    id: 'camera',
    label: 'Camera',
    components: { screen: 0.12, compute: 0.14, radio: 0, sensors: 0.14 },
  },
  video_recording: {
    id: 'video_recording',
    label: 'Video recording (4K)',
    components: { screen: 0.12, compute: 0.24, radio: 0, sensors: 0.18 },
  },
  gaming: {
    id: 'gaming',
    label: 'Gaming',
    components: { screen: 0.12, compute: 0.3, radio: 0.04, sensors: 0 },
  },
  video_streaming: {
    id: 'video_streaming',
    label: 'Video streaming',
    components: { screen: 0.12, compute: 0.06, radio: 0.06, sensors: 0 },
  },
  social_media: {
    id: 'social_media',
    label: 'Social media',
    components: { screen: 0.12, compute: 0.04, radio: 0.04, sensors: 0 },
  },
  voice_call: {
    id: 'voice_call',
    label: 'Voice call',
    components: { screen: 0, compute: 0.02, radio: 0.06, sensors: 0 },
  },
  music: {
    id: 'music',
    label: 'Music playback',
    components: { screen: 0, compute: 0.02, radio: 0.02, sensors: 0 },
  },
  web_browsing: {
    id: 'web_browsing',
    label: 'Web browsing',
    components: { screen: 0.12, compute: 0.04, radio: 0.03, sensors: 0 },
  },
  standby: {
    id: 'standby',
    label: 'Standby',
    components: { screen: 0, compute: 0, radio: 0, sensors: 0 },
  },
};

// Background system drain, counted ONCE per minute for the whole device
// (not per activity), so shared consumption is never double-counted.
export const BACKGROUND_PERCENT_PER_MINUTE = 0.02;

// Multiplies the "screen" component.
export const BRIGHTNESS_MULTIPLIER: Record<BrightnessLevel, number> = {
  low: 0.6,
  medium: 1.0,
  high: 1.6,
};

// Multiplies the "radio" component. A weak signal makes the radio work much harder.
export const NETWORK_MULTIPLIER: Record<NetworkCondition, number> = {
  wifi: 0.7,
  cellular_good: 1.0,
  cellular_weak: 1.8,
  offline: 0,
};

// Effect of the phone's Low Power Mode / Power Saver when it is on.
export const LOW_POWER_MODE_EFFECT = {
  screenMultiplier: 0.9, // e.g. capped refresh rate, slightly dimmer display
  computeMultiplier: 0.8,
  backgroundMultiplier: 0.7,
} as const;

// Effect of limiting background sync when enabled.
export const LIMITED_SYNC_BACKGROUND_MULTIPLIER = 0.75;

// Charging during a plan (e.g. a car charger). Net change per minute = charge rate - drain.
export const DEFAULT_CHARGE_RATE_PERCENT_PER_MINUTE = 1.0;

// ---------- Phase 6: adaptive calibration ----------

// The drain rate (%/h) the default model assumes for typical active use.
// Observed drain is compared with this to nudge the calibration factor.
export const CALIBRATION_RULES = {
    referencePercentPerHour: DEFAULT_ACTIVE_USE_PERCENT_PER_HOUR,
    learningRate: 0.2, // move only 20% of the way toward each new observation
    maxStepPerUpdate: 0.1, // never change the factor by more than 0.1 at once
    minFactor: 0.7, // overall bounds: the model can be at most 30% lower ...
    maxFactor: 1.4, // ... or 40% higher than the defaults
  } as const;