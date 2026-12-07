// optimizationEngine: turns a battery deficit into concrete, explainable recommendations.
//
// How it works (greedy, least trade-off first):
//   1. Simulate the BASELINE plan (exactly what the user entered).
//   2. Walk through candidate actions in order of how little they cost the user.
//      Apply each applicable action to a copy of the plan until the plan is feasible
//      (completes all tasks AND stays above the reserve).
//   3. Simulate the OPTIMIZED plan with the SAME engine and SAME assumptions.
// Savings are ESTIMATES, measured as the reduction in the plan's total energy need, so
//   baseline need − energySavedPercent = optimized need   (always consistent).
// Charging is NOT a saving: battery added by a charging break is reported separately (chargeAddedPercent).
import { ACTIVITY_PROFILES, DEFAULT_CHARGE_RATE_PERCENT_PER_MINUTE } from '../constants/energyProfiles';
import type { Forecast, PlannedTask, WorkloadPlan } from '../types';
import { estimateDrainPerMinute, sanitizePlan, simulateWorkload } from './predictionEngine';

// manual    = the user must change it (the app cannot change system settings on iOS)
// simulated = a change to the plan itself (e.g. postponing a task), shown as a "what if"
export type RecommendationKind = 'manual' | 'simulated';

// reduces_energy = the plan needs less battery; adds_charge = extra battery from a charger (not a saving)
export type RecommendationEffect = 'reduces_energy' | 'adds_charge';

export type Recommendation = {
  id: string;
  title: string;
  why: string;
  affects: string; // which tasks it changes
  tradeOff: string;
  kind: RecommendationKind;
  effect: RecommendationEffect;
  estimatedPercent: number; // model estimate: % of battery saved (reduces_energy) or added (adds_charge)
};

export type OptimizationResult = {
  baselinePlan: WorkloadPlan;
  optimizedPlan: WorkloadPlan;
  baseline: Forecast;
  optimized: Forecast;
  recommendations: Recommendation[];
  baselineFeasible: boolean;
  optimizedFeasible: boolean;
  baselineEnergyNeedPercent: number;
  optimizedEnergyNeedPercent: number;
  energySavedPercent: number; // estimated reduction in energy need (charging excluded)
  chargeAddedPercent: number; // estimated battery added by a suggested charging break (0 if none)
  postponedTaskIds: string[]; // tasks removed from the revised plan; they are NOT completed by it
};

// A plan is "feasible" when every task completes and the battery never dips below the reserve.
export function isFeasible(forecast: Forecast): boolean {
  return forecast.completesAllTasks && forecast.meetsReserve;
}

// Total energy the plan NEEDS (not clamped at 0%), so savings stay meaningful even if the phone would die.
export function estimateEnergyNeed(plan: WorkloadPlan): number {
  const safePlan = sanitizePlan(plan);
  return safePlan.tasks.reduce(
    (sum, task) => sum + estimateDrainPerMinute(task, safePlan).total * task.durationMinutes,
    0,
  );
}

const labelsOf = (tasks: PlannedTask[]) =>
  Array.from(new Set(tasks.map((task) => ACTIVITY_PROFILES[task.activityId].label))).join(', ');

// One candidate action: when it applies, and what it changes.
type Candidate = {
  id: string;
  kind: RecommendationKind;
  title: string;
  why: string;
  tradeOff: string;
  affectedTasks: (plan: WorkloadPlan) => PlannedTask[]; // empty list = not applicable
  apply: (plan: WorkloadPlan) => WorkloadPlan;
  planWide?: (plan: WorkloadPlan) => boolean; // for actions that change the whole plan, not tasks
};

const usesScreen = (task: PlannedTask) => ACTIVITY_PROFILES[task.activityId].components.screen > 0;
const usesRadio = (task: PlannedTask) => ACTIVITY_PROFILES[task.activityId].components.radio > 0;

// Ordered from the least to the most inconvenient for the user.
const CANDIDATES: Candidate[] = [
  {
    id: 'reduce_brightness',
    kind: 'manual',
    title: 'Lower screen brightness to medium',
    why: 'The display is the largest single drain; high brightness costs about 1.6× medium in this model.',
    tradeOff: 'Harder to read in direct sunlight.',
    affectedTasks: (plan) => plan.tasks.filter((task) => task.brightness === 'high' && usesScreen(task)),
    apply: (plan) => ({
      ...plan,
      tasks: plan.tasks.map((task) =>
        task.brightness === 'high' && usesScreen(task) ? { ...task, brightness: 'medium' } : task,
      ),
    }),
  },
  {
    id: 'limit_background_sync',
    kind: 'manual',
    title: 'Limit background sync',
    why: 'Background refresh keeps waking the radios and CPU even when you are not using those apps.',
    tradeOff: 'Emails and some notifications may arrive later.',
    affectedTasks: () => [],
    planWide: (plan) => !plan.limitBackgroundSync,
    apply: (plan) => ({ ...plan, limitBackgroundSync: true }),
  },
  {
    id: 'offline_maps',
    kind: 'manual',
    title: 'Download offline maps before navigating',
    why: 'GPS is still needed, but map data no longer streams over the network during the trip.',
    tradeOff: 'Needs a download in advance; live traffic updates are lost.',
    affectedTasks: (plan) =>
      plan.tasks.filter((task) => task.activityId === 'navigation' && task.network !== 'offline' && !task.factors?.radio),
    apply: (plan) => ({
      ...plan,
      tasks: plan.tasks.map((task) =>
        task.activityId === 'navigation' && task.network !== 'offline' && !task.factors?.radio
          ? { ...task, factors: { ...task.factors, radio: 0.1 } }
          : task,
      ),
    }),
  },
  {
    id: 'prefer_wifi',
    kind: 'manual',
    title: 'Use Wi-Fi instead of a weak mobile signal',
    why: 'A weak signal makes the radio work about 1.8× harder than a good one in this model.',
    tradeOff: 'Only possible where trusted Wi-Fi is available.',
    affectedTasks: (plan) => plan.tasks.filter((task) => task.network === 'cellular_weak' && usesRadio(task)),
    apply: (plan) => ({
      ...plan,
      tasks: plan.tasks.map((task) =>
        task.network === 'cellular_weak' && usesRadio(task) ? { ...task, network: 'wifi' } : task,
      ),
    }),
  },
  {
    id: 'low_power_mode',
    kind: 'manual',
    title: 'Turn on Low Power Mode',
    why: 'Reduces CPU performance, background activity and display refresh rate. BatteryTwin cannot switch it on for you: iOS does not allow apps to change it.',
    tradeOff: 'Slightly slower phone; some background features pause.',
    affectedTasks: () => [],
    planWide: (plan) => !plan.lowPowerMode,
    apply: (plan) => ({ ...plan, lowPowerMode: true }),
  },
  {
    id: 'lower_video_resolution',
    kind: 'manual',
    title: 'Record video in 1080p instead of 4K',
    why: '4K encoding and sensor readout are the heaviest parts of recording.',
    tradeOff: 'Lower video detail.',
    affectedTasks: (plan) =>
      plan.tasks.filter((task) => task.activityId === 'video_recording' && !task.factors?.compute),
    apply: (plan) => ({
      ...plan,
      tasks: plan.tasks.map((task) =>
        task.activityId === 'video_recording' && !task.factors?.compute
          ? { ...task, factors: { ...task.factors, compute: 0.5, sensors: 0.7 } }
          : task,
      ),
    }),
  },
  {
    id: 'postpone_low_priority',
    kind: 'simulated',
    title: 'Postpone low-priority tasks until after charging',
    why: 'Protects the battery for the tasks you marked as more important.',
    tradeOff: 'Those tasks happen later, after you reach a charger.',
    affectedTasks: (plan) => plan.tasks.filter((task) => task.priority === 'low'),
    apply: (plan) => ({ ...plan, tasks: plan.tasks.filter((task) => task.priority !== 'low') }),
  },
];

// Simulated plan change of last resort: the shortest top-up (in 5-min steps) that makes the plan fit.
function findChargingBreak(plan: WorkloadPlan): { plan: WorkloadPlan; minutes: number } | null {
  if (plan.chargingWindow) return null; // user already planned a charge
  for (let minutes = 5; minutes <= 120; minutes += 5) {
    const candidate: WorkloadPlan = {
      ...plan,
      chargingWindow: { startMinute: 0, durationMinutes: minutes, ratePercentPerMinute: DEFAULT_CHARGE_RATE_PERCENT_PER_MINUTE },
    };
    if (isFeasible(simulateWorkload(candidate))) return { plan: candidate, minutes };
  }
  return null;
}

export function optimizePlan(inputPlan: WorkloadPlan): OptimizationResult {
  const baselinePlan = sanitizePlan(inputPlan);
  const baseline = simulateWorkload(baselinePlan);
  const baselineEnergyNeed = estimateEnergyNeed(baselinePlan);

  let currentPlan = baselinePlan;
  let currentForecast = baseline;
  const recommendations: Recommendation[] = [];

  for (const candidate of CANDIDATES) {
    if (isFeasible(currentForecast)) break; // stop as soon as the plan fits

    const affected = candidate.affectedTasks(currentPlan);
    const applicable = candidate.planWide ? candidate.planWide(currentPlan) : affected.length > 0;
    if (!applicable) continue;

    const nextPlan = candidate.apply(currentPlan);
    const savings = estimateEnergyNeed(currentPlan) - estimateEnergyNeed(nextPlan);
    if (savings <= 0) continue; // never recommend something that does not help

    recommendations.push({
      id: candidate.id,
      title: candidate.title,
      why: candidate.why,
      affects: candidate.planWide ? 'All tasks' : labelsOf(affected),
      tradeOff: candidate.tradeOff,
      kind: candidate.kind,
      effect: 'reduces_energy',
      estimatedPercent: savings,
    });
    currentPlan = nextPlan;
    currentForecast = simulateWorkload(currentPlan);
  }

  // Still not enough? Suggest the shortest charging top-up. The simulated charging window covers the
  // FIRST N minutes of the plan, overlapping the first task(s) (phone plugged in while in use).
  if (!isFeasible(currentForecast)) {
    const chargingBreak = findChargingBreak(currentPlan);
    if (chargingBreak) {
      const charged = simulateWorkload(chargingBreak.plan);
      recommendations.push({
        id: 'charging_break',
        title: `Keep the phone charging for the first ${chargingBreak.minutes} min`,
        why: 'Even with the other changes, the plan does not fit the available battery. The simulation keeps the phone plugged in while the first part of the plan runs.',
        affects: `First ${chargingBreak.minutes} min of the plan`,
        tradeOff: 'Needs a charger or power bank available at the start.',
        kind: 'simulated',
        effect: 'adds_charge',
        estimatedPercent: charged.totalChargePercent,
      });
      currentPlan = chargingBreak.plan;
      currentForecast = charged;
    }
  }

  const optimizedEnergyNeed = estimateEnergyNeed(currentPlan);
  const sumOf = (effect: RecommendationEffect) =>
    recommendations.filter((rec) => rec.effect === effect).reduce((sum, rec) => sum + rec.estimatedPercent, 0);
  const keptTaskIds = new Set(currentPlan.tasks.map((task) => task.id));
  return {
    baselinePlan,
    optimizedPlan: currentPlan,
    baseline,
    optimized: currentForecast,
    recommendations,
    baselineFeasible: isFeasible(baseline),
    optimizedFeasible: isFeasible(currentForecast),
    baselineEnergyNeedPercent: baselineEnergyNeed,
    optimizedEnergyNeedPercent: optimizedEnergyNeed,
    energySavedPercent: sumOf('reduces_energy'),
    chargeAddedPercent: sumOf('adds_charge'),
    postponedTaskIds: baselinePlan.tasks.filter((task) => !keptTaskIds.has(task.id)).map((task) => task.id),
  };
}