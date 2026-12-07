// PlanContext: shares ONE workload plan between the Plan and Forecast screens.
// React Context is the built-in way to share state without Redux.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { buildDemoPlan } from '../constants/demoScenario';
import { readTelemetry } from '../services/batteryService';
import { createEmptyPlan } from '../services/planService';
import type { WorkloadPlan } from '../types';

export type PlanMode = 'live' | 'demo';

// Where the starting battery value came from (shown with a tag in the UI).
export type StartBatterySource = 'live' | 'simulated' | 'fallback';

const FALLBACK_START_PERCENT = 50; // used only if the phone cannot report battery

type PlanContextValue = {
  plan: WorkloadPlan;
  mode: PlanMode;
  startSource: StartBatterySource;
  updatePlan: (updater: (previous: WorkloadPlan) => WorkloadPlan) => void;
  switchMode: (mode: PlanMode) => Promise<void>;
  refreshLiveBattery: () => Promise<void>;
};

const PlanContext = createContext<PlanContextValue | null>(null);

export function PlanProvider({ children }: { children: ReactNode }) {
  const [plan, setPlan] = useState<WorkloadPlan>(() => createEmptyPlan(FALLBACK_START_PERCENT, false));
  const [mode, setMode] = useState<PlanMode>('live');
  const [startSource, setStartSource] = useState<StartBatterySource>('fallback');

  const updatePlan = useCallback((updater: (previous: WorkloadPlan) => WorkloadPlan) => {
    setPlan((previous) => updater(previous));
  }, []);

  // Live mode: start from the phone's REAL battery level and Low Power Mode state.
  const refreshLiveBattery = useCallback(async () => {
    const telemetry = await readTelemetry();
    const hasBattery = telemetry.batteryPercent !== null;
    setStartSource(hasBattery ? 'live' : 'fallback');
    setPlan((previous) => ({
      ...previous,
      startBatteryPercent: telemetry.batteryPercent ?? FALLBACK_START_PERCENT,
      lowPowerMode: telemetry.lowPowerMode ?? previous.lowPowerMode,
    }));
  }, []);

  const switchMode = useCallback(
    async (nextMode: PlanMode) => {
      setMode(nextMode);
      if (nextMode === 'demo') {
        setPlan(buildDemoPlan()); // fixed, reproducible inputs
        setStartSource('simulated');
      } else {
        await refreshLiveBattery(); // keep the tasks, swap in the real battery level
      }
    },
    [refreshLiveBattery],
  );

  // Read the real battery once when the app starts.
  useEffect(() => {
    refreshLiveBattery();
  }, [refreshLiveBattery]);

  return (
    <PlanContext.Provider value={{ plan, mode, startSource, updatePlan, switchMode, refreshLiveBattery }}>
      {children}
    </PlanContext.Provider>
  );
}

// Screens call usePlan() to read or change the shared plan.
export function usePlan(): PlanContextValue {
  const value = useContext(PlanContext);
  if (!value) throw new Error('usePlan must be used inside <PlanProvider>');
  return value;
}