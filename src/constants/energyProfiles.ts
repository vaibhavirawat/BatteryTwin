// Central model assumptions for BatteryTwin.
// Every number here is an ESTIMATE (a documented assumption), not a measurement.
// Phase 3 expands this file with per-activity energy profiles.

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